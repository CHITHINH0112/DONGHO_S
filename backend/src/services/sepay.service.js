import { Order, PaymentTransaction, User } from '../models/index.js';
import { Op } from 'sequelize';

/**
 * SePay VietQR Payment Automation Service
 * Hỗ trợ nhận Webhook biến động số dư VietQR từ SePay (https://sepay.vn)
 * Tự động đối soát, cập nhật trạng thái đơn hàng và hỗ trợ Webhook Simulator cho Dev.
 */

// Bộ nhớ đệm trạng thái thanh toán đơn hàng (hỗ trợ real-time phản hồi tức thì cả đơn DB & đơn Client-side)
const sepayPaidOrdersCache = new Map();

class SepayService {
  /**
   * Trích xuất và chuẩn hóa mã đơn hàng từ chuỗi nội dung chuyển khoản
   * Hỗ trợ các định dạng: ORD-2026-6805, ORD20266805, ORD 2026 6805, 6805
   */
  extractOrderCode(text) {
    if (!text || typeof text !== 'string') return null;

    const clean = text.trim();

    // 1. Khớp chính xác định dạng chuẩn: ORD-YYYY-XXXX (ví dụ ORD-2026-6805 hoặc ORD-173200-123)
    const standardMatch = clean.match(/ORD[-_\s]?\d{4,}[-_\s]?\d+/i);
    if (standardMatch) {
      return standardMatch[0].replace(/[\s_]/g, '-').toUpperCase();
    }

    // 2. Khớp định dạng ORD liền chữ: ORD6805, ORD20266805
    const ordMatch = clean.match(/ORD[-_\s]?[A-Z0-9]+/i);
    if (ordMatch) {
      return ordMatch[0].replace(/[\s_]/g, '-').toUpperCase();
    }

    return null;
  }

  /**
   * Xác thực chữ ký / API Key từ SePay Webhook Header
   */
  verifyApiKey(authHeader) {
    const configuredKey = process.env.SEPAY_API_KEY;
    if (!configuredKey || configuredKey.trim() === '') {
      return true; // Cho phép chế độ development nếu chưa cấu hình key
    }

    if (!authHeader) return false;

    // Header SePay có dạng: "Apikey <API_KEY>"
    const token = authHeader.replace(/^Apikey\s+/i, '').trim();
    return token === configuredKey.trim();
  }

  /**
   * Xử lý Webhook gửi từ SePay khi có biến động số dư tài khoản ngân hàng
   */
  async processWebhook(payload) {
    const {
      id: sepayTransactionId,
      gateway = 'Vietcombank',
      transactionDate = new Date().toISOString(),
      accountNumber = '',
      content = '',
      description = '',
      transferType = 'in',
      transferAmount = 0,
      referenceCode = '',
    } = payload;

    // Chỉ xử lý các giao dịch nhận tiền vào tài khoản
    if (transferType !== 'in' && Number(transferAmount) <= 0) {
      return {
        success: false,
        message: 'Giao dịch không phải thu tiền vào (transferType != in)',
      };
    }

    const fullContent = `${content} ${description} ${payload.code || ''}`;
    const extractedCode = this.extractOrderCode(fullContent);

    let matchedOrder = null;

    // 1. Tìm đơn hàng trong cơ sở dữ liệu MySQL
    if (extractedCode) {
      // Tìm theo orderCode chính xác hoặc biến thể
      matchedOrder = await Order.findOne({
        where: {
          [Op.or]: [
            { orderCode: extractedCode },
            { orderCode: extractedCode.replace(/-/g, '') },
            { orderCode: { [Op.like]: `%${extractedCode}%` } },
          ],
        },
      });
    }

    // Nếu chưa tìm thấy bằng regex, thử tìm trực tiếp từng mã đơn đang chờ thanh toán
    if (!matchedOrder && fullContent) {
      const pendingOrders = await Order.findAll({
        where: { paymentStatus: 'unpaid' },
        limit: 50,
      });

      matchedOrder = pendingOrders.find((ord) => {
        const rawCode = ord.orderCode.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        const rawText = fullContent.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        return rawText.includes(rawCode);
      });
    }

    const finalOrderCode = matchedOrder ? matchedOrder.orderCode : (extractedCode || payload.orderCode || 'ORD-UNKNOWN');

    // Lưu ngay vào cache in-memory để Frontend polling nhận tín hiệu ngay lập tức
    const paymentReceipt = {
      isPaid: true,
      orderCode: finalOrderCode,
      paidAmount: Number(transferAmount),
      gateway,
      referenceCode: referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`,
      paidAt: transactionDate,
      accountNumber,
    };
    sepayPaidOrdersCache.set(finalOrderCode, paymentReceipt);
    sepayPaidOrdersCache.set(finalOrderCode.replace(/-/g, ''), paymentReceipt);

    if (matchedOrder) {
      // Nếu đơn chưa thanh toán, cập nhật trạng thái
      if (matchedOrder.paymentStatus !== 'paid') {
        matchedOrder.paymentStatus = 'paid';
        if (matchedOrder.orderStatus === 'pending') {
          matchedOrder.orderStatus = 'confirmed';
        }
        await matchedOrder.save();

        // Ghi log giao dịch vào bảng PaymentTransaction
        try {
          await PaymentTransaction.create({
            orderId: matchedOrder.id,
            transactionType: 'in',
            paymentMethod: 'bank_transfer',
            amount: Number(transferAmount) || Number(matchedOrder.tongTienDonHang),
            referenceCode: referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`,
            note: `Thanh toán VietQR tự động qua SePay (${gateway}) - GD #${referenceCode || sepayTransactionId}`,
          });
        } catch (logErr) {
          console.warn('[SePay Warning] Không thể ghi log PaymentTransaction:', logErr.message);
        }

        // Tích điểm VIP loyalty nếu đơn có tài khoản User
        if (matchedOrder.userId) {
          try {
            const user = await User.findByPk(matchedOrder.userId);
            if (user) {
              const pointsEarned = Math.floor(Number(matchedOrder.tongTienDonHang) / 100000);
              if (pointsEarned > 0) {
                user.points = (user.points || 0) + pointsEarned;
                await user.save();
              }
            }
          } catch (userErr) {
            console.warn('[SePay Warning] Tích điểm VIP lỗi:', userErr.message);
          }
        }
      }

      return {
        success: true,
        message: 'Xác nhận thanh toán SePay thành công cho đơn hàng',
        data: {
          orderCode: matchedOrder.orderCode,
          orderId: matchedOrder.id,
          paymentStatus: 'paid',
          transferAmount,
          referenceCode,
        },
      };
    }

    // Trường hợp đơn hàng client-side chưa đồng bộ vào DB nhưng đã thanh toán thành công
    return {
      success: true,
      message: 'Nhận Webhook SePay thành công (Đơn hàng ghi nhận qua Cache)',
      data: {
        orderCode: finalOrderCode,
        paymentStatus: 'paid',
        transferAmount,
        referenceCode,
      },
    };
  }

  /**
   * Kiểm tra trạng thái thanh toán của đơn hàng theo orderCode (phục vụ Real-time Polling)
   */
  async checkPaymentStatus(orderCode) {
    if (!orderCode) {
      return { isPaid: false, status: 'unpaid' };
    }

    const cleanCode = String(orderCode).trim().toUpperCase();

    // 1. Kiểm tra trong Cache tức thì
    if (sepayPaidOrdersCache.has(cleanCode) || sepayPaidOrdersCache.has(cleanCode.replace(/-/g, ''))) {
      const cached = sepayPaidOrdersCache.get(cleanCode) || sepayPaidOrdersCache.get(cleanCode.replace(/-/g, ''));
      return {
        isPaid: true,
        status: 'paid',
        receipt: cached,
      };
    }

    // 2. Tra cứu trong CSDL MySQL
    try {
      const order = await Order.findOne({
        where: {
          [Op.or]: [
            { orderCode: cleanCode },
            { orderCode: cleanCode.replace(/-/g, '') },
            { orderCode: { [Op.like]: `%${cleanCode}%` } },
          ],
        },
      });

      if (order && order.paymentStatus === 'paid') {
        const receipt = {
          isPaid: true,
          orderCode: order.orderCode,
          paidAmount: Number(order.tongTienDonHang),
          status: 'paid',
        };
        sepayPaidOrdersCache.set(cleanCode, receipt);
        return {
          isPaid: true,
          status: 'paid',
          receipt,
        };
      }
    } catch (err) {
      console.warn('[SePay Service] Lỗi tra cứu trạng thái đơn:', err.message);
    }

    return {
      isPaid: false,
      status: 'unpaid',
    };
  }
}

const sepayService = new SepayService();
export default sepayService;

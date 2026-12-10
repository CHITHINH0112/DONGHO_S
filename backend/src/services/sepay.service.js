import { sequelize, Order, PaymentTransaction } from '../models/index.js';
import { Op } from 'sequelize';
import { emitAdminEvent } from './realtime.service.js';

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
      return false; // Fail-closed nếu chưa cấu hình SEPAY_API_KEY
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

    // Chỉ xử lý các giao dịch nhận tiền vào tài khoản với số tiền dương
    if (transferType !== 'in' || Number(transferAmount) <= 0) {
      return {
        success: false,
        message: 'Giao dịch không phải thu tiền vào hợp lệ',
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
        where: { paymentStatus: 'unpaid', orderStatus: { [Op.ne]: 'cancelled' } },
        order: [['id', 'DESC']],
        limit: 100,
      });

      matchedOrder = pendingOrders.find((ord) => {
        const rawCode = ord.orderCode.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        const rawText = fullContent.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        return rawText.includes(rawCode);
      });
    }

    const finalOrderCode = matchedOrder ? matchedOrder.orderCode : (extractedCode || payload.orderCode || payload.content || 'ORD-UNKNOWN');
    const transferNum = Number(transferAmount) || 0;
    const expectedAmount = matchedOrder
      ? Number(matchedOrder.tongTienDonHang)
      : Number(payload.expectedAmount || payload.totalAmount || 0);

    // KIỂM TRA ĐỐI SOÁT SỐ TIỀN THANH TOÁN (Anti-Fraud / Underpaid Check)
    const isUnderpaid = expectedAmount > 0 ? transferNum < expectedAmount : false;
    const isFullPayment = !isUnderpaid;
    const remainingAmount = isUnderpaid ? (expectedAmount - transferNum) : 0;
    const isOverpaid = expectedAmount > 0 && transferNum > expectedAmount;
    const overpaidAmount = isOverpaid ? (transferNum - expectedAmount) : 0;

    if (isUnderpaid) {
      // Khách chuyển thiếu tiền: Cập nhật partially_paid nếu đơn chưa thanh toán đủ và chưa hủy
      const txRef = referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`;
      if (
        matchedOrder &&
        !['paid', 'refunded'].includes(matchedOrder.paymentStatus) &&
        matchedOrder.orderStatus !== 'cancelled'
      ) {
        const existingTx = await PaymentTransaction.findOne({
          where: { orderId: matchedOrder.id, referenceCode: txRef },
        });
        if (!existingTx) {
          matchedOrder.paymentStatus = 'partially_paid';
          await matchedOrder.save();

          try {
            await PaymentTransaction.create({
              orderId: matchedOrder.id,
              transactionType: 'in',
              paymentMethod: 'bank_transfer',
              amount: transferNum,
              referenceCode: txRef,
              note: `[THANH TOÁN THIẾU] Nhận ${transferNum.toLocaleString('vi-VN')}₫ trên tổng ${expectedAmount.toLocaleString('vi-VN')}₫ (Còn thiếu ${remainingAmount.toLocaleString('vi-VN')}₫) - GD #${txRef}`,
            });
          } catch (logErr) {
            console.warn('[SePay Warning] Không thể ghi log PaymentTransaction:', logErr.message);
          }
        }
      }

      const underpaidReceipt = {
        isPaid: false,
        isUnderpaid: true,
        orderCode: finalOrderCode,
        paidAmount: transferNum,
        expectedAmount,
        remainingAmount,
        gateway,
        referenceCode: referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`,
        paidAt: transactionDate,
        accountNumber,
      };

      sepayPaidOrdersCache.set(finalOrderCode, underpaidReceipt);
      sepayPaidOrdersCache.set(finalOrderCode.replace(/-/g, ''), underpaidReceipt);

      return {
        success: false,
        isUnderpaid: true,
        message: `Khách hàng chuyển thiếu tiền: Đã nhận ${transferNum.toLocaleString('vi-VN')}₫ / Tổng ${expectedAmount.toLocaleString('vi-VN')}₫. Còn thiếu ${remainingAmount.toLocaleString('vi-VN')}₫.`,
        data: underpaidReceipt,
      };
    }

    // Trường hợp thanh toán đủ hoặc thừa tiền:
    const paymentReceipt = {
      isPaid: true,
      isUnderpaid: false,
      isOverpaid,
      overpaidAmount,
      orderCode: finalOrderCode,
      paidAmount: transferNum,
      expectedAmount,
      gateway,
      referenceCode: referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`,
      paidAt: transactionDate,
      accountNumber,
    };
    sepayPaidOrdersCache.set(finalOrderCode, paymentReceipt);
    sepayPaidOrdersCache.set(finalOrderCode.replace(/-/g, ''), paymentReceipt);

    if (matchedOrder) {
      const transaction = await sequelize.transaction();
      let updatedPayment = false;
      try {
        const lockedOrder = await Order.findByPk(matchedOrder.id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        // Nếu đơn chưa hủy và chưa thanh toán, cập nhật trạng thái đã thanh toán đủ
        if (lockedOrder && lockedOrder.orderStatus !== 'cancelled' && lockedOrder.paymentStatus !== 'paid') {
          lockedOrder.paymentStatus = 'paid';
          // Lưu ý: Giữ nguyên orderStatus (pending) để Admin kiểm duyệt thông tin & tồn kho trước khi tự tay bấm "Duyệt Đơn"
          await lockedOrder.save({ transaction });

          // Ghi log giao dịch vào bảng PaymentTransaction
          await PaymentTransaction.create(
            {
              orderId: lockedOrder.id,
              transactionType: 'in',
              paymentMethod: 'bank_transfer',
              amount: transferNum || Number(lockedOrder.tongTienDonHang),
              referenceCode: referenceCode || `SEPAY_${sepayTransactionId || Date.now()}`,
              note: isOverpaid
                ? `Thanh toán VietQR SePay (${gateway}) [THỪA ${overpaidAmount.toLocaleString('vi-VN')}₫ CẦN HOÀN TRẢ] - GD #${referenceCode || sepayTransactionId}`
                : `Thanh toán VietQR tự động qua SePay (${gateway}) - GD #${referenceCode || sepayTransactionId}`,
            },
            { transaction }
          );
          updatedPayment = true;
        }
        await transaction.commit();
      } catch (txErr) {
        if (transaction && !transaction.finished) {
          await transaction.rollback().catch(() => {});
        }
        console.warn('[SePay Warning] Lỗi cập nhật thanh toán:', txErr.message);
      }

      if (updatedPayment) {
        emitAdminEvent({
          topic: 'orders',
          action: 'payment_updated',
          entityId: matchedOrder.id,
          summary: `Đơn #${matchedOrder.orderCode} đã thanh toán qua SePay VietQR`,
          positions: ['sales', 'warehouse'],
        });
      }

      return {
        success: true,
        message: isOverpaid
          ? `Xác nhận thanh toán SePay thành công (Khách chuyển thừa ${overpaidAmount.toLocaleString('vi-VN')}₫)`
          : 'Xác nhận thanh toán SePay thành công cho đơn hàng',
        data: {
          orderCode: matchedOrder.orderCode,
          orderId: matchedOrder.id,
          paymentStatus: 'paid',
          transferAmount: transferNum,
          expectedAmount,
          isOverpaid,
          overpaidAmount,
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
        isPaid: Boolean(cached.isPaid),
        isUnderpaid: Boolean(cached.isUnderpaid),
        status: cached.isPaid ? 'paid' : (cached.isUnderpaid ? 'partially_paid' : 'unpaid'),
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

      if (order) {
        if (order.paymentStatus === 'paid') {
          const receipt = {
            isPaid: true,
            isUnderpaid: false,
            orderCode: order.orderCode,
            paidAmount: Number(order.tongTienDonHang),
            expectedAmount: Number(order.tongTienDonHang),
            status: 'paid',
          };
          sepayPaidOrdersCache.set(cleanCode, receipt);
          return {
            isPaid: true,
            isUnderpaid: false,
            status: 'paid',
            receipt,
          };
        } else if (order.paymentStatus === 'partially_paid') {
          return {
            isPaid: false,
            isUnderpaid: true,
            status: 'partially_paid',
          };
        }
      }
    } catch (err) {
      console.warn('[SePay Service] Lỗi tra cứu trạng thái đơn:', err.message);
    }

    return {
      isPaid: false,
      status: 'unpaid',
    };
  }

  /**
   * Reset trạng thái đơn hàng và xóa bộ nhớ cache (Dành riêng cho Dev Test vòng lặp)
   */
  async resetOrderStatus(orderCode) {
    if (!orderCode) return false;
    const cleanCode = String(orderCode).trim().toUpperCase();
    sepayPaidOrdersCache.delete(cleanCode);
    sepayPaidOrdersCache.delete(cleanCode.replace(/-/g, ''));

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
      if (order) {
        order.paymentStatus = 'unpaid';
        order.orderStatus = 'pending';
        await order.save();
      }
      return true;
    } catch (err) {
      console.warn('[SePay Service] Lỗi reset trạng thái đơn:', err.message);
      return false;
    }
  }
}

const sepayService = new SepayService();
export default sepayService;

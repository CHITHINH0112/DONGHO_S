import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import vnpayService from '../services/vnpay.service.js';
import sepayService from '../services/sepay.service.js';
import { Order } from '../models/index.js';

export const createVNPayUrl = asyncHandler(async (req, res) => {
  const { orderId, targetType = 'order', targetId = null, amount: customAmount, bankCode, orderInfo } = req.body;

  const ipAddr =
    req.headers['x-forwarded-for'] ||
    req.connection.remoteAddress ||
    req.socket.remoteAddress ||
    '127.0.0.1';
  const cleanIp = typeof ipAddr === 'string' ? ipAddr.split(',')[0].trim() : '127.0.0.1';

  // Hỗ trợ thanh toán VNPay cho Phiếu Dịch Vụ (service_ticket) & Phiếu Đổi Trả (order_return) tại quầy
  if (targetType === 'service_ticket' || targetType === 'order_return') {
    const resolvedTargetId = Number(targetId || orderId);
    const payAmount = Number(customAmount || 0);
    if (!resolvedTargetId || !payAmount || payAmount <= 0) {
      return errorResponse(res, {
        statusCode: 400,
        message: 'Thiếu mã phiếu hoặc số tiền thanh toán VNPay không hợp lệ',
      });
    }
    const paymentUrl = vnpayService.createPaymentUrl({
      targetType,
      targetId: resolvedTargetId,
      amount: payAmount,
      bankCode: bankCode || '',
      orderInfo:
        orderInfo ||
        (targetType === 'service_ticket'
          ? `Thanh toan dich vu #${resolvedTargetId} tai BRU_WATCH`
          : `Thanh toan doi tra #${resolvedTargetId} tai BRU_WATCH`),
      ipAddr: cleanIp,
    });
    const txnRef = new URL(paymentUrl).searchParams.get('vnp_TxnRef') || '';
    return successResponse(res, {
      message: 'Tạo URL thanh toán VNPay thành công',
      data: { paymentUrl, txnRef },
    });
  }

  if (!orderId) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'orderId là bắt buộc',
    });
  }

  const { Order } = await import('../models/index.js');
  const { Op } = await import('sequelize');
  const order = await Order.findOne({
    where: isNaN(Number(orderId))
      ? { orderCode: String(orderId) }
      : {
          [Op.or]: [
            { id: Number(orderId) },
            { orderCode: String(orderId) },
          ],
        },
  });

  if (!order) {
    return errorResponse(res, {
      statusCode: 404,
      message: 'Không tìm thấy đơn hàng để tạo thanh toán',
    });
  }

  const isStaffOrAdmin =
    req.user &&
    (req.user.userType === 'admin' ||
      req.user.role === 'admin' ||
      req.user.role === 'staff' ||
      Boolean(req.user.position));

  if (!isStaffOrAdmin && order.userId && Number(order.userId) !== Number(req.user?.id)) {
    return errorResponse(res, {
      statusCode: 403,
      message: 'Bạn không có quyền thanh toán đơn hàng này',
    });
  }

  if (order.orderStatus === 'cancelled') {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Đơn hàng đã bị hủy, không thể tạo liên kết thanh toán',
    });
  }

  if (order.paymentStatus === 'paid') {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Đơn hàng đã được thanh toán thành công',
    });
  }

  const finalAmount = Number(order.tongTienDonHang);
  if (!finalAmount || finalAmount <= 0) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Số tiền thanh toán của đơn hàng không hợp lệ',
    });
  }

  // Chỉ nhân viên/quản lý tại quầy mới được truyền customAmount (thanh toán hỗn hợp) và không vượt quá tổng đơn
  const payAmount =
    isStaffOrAdmin && Number(customAmount) > 0
      ? Math.min(Number(customAmount), finalAmount)
      : finalAmount;

  if (payAmount < 5000 || payAmount >= 1000000000) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Số tiền thanh toán qua cổng VNPay phải từ 5.000 VNĐ đến dưới 1.000.000.000 VNĐ',
    });
  }

  const paymentUrl = vnpayService.createPaymentUrl({
    orderId: order.id,
    amount: payAmount,
    bankCode: bankCode || '',
    orderInfo: orderInfo || `Thanh toan don hang #${order.orderCode || order.id} tai BRU_WATCH`,
    ipAddr: cleanIp,
  });
  const txnRef = new URL(paymentUrl).searchParams.get('vnp_TxnRef') || '';

  return successResponse(res, {
    message: 'Tạo URL thanh toán VNPay thành công',
    data: {
      paymentUrl,
      txnRef,
    },
  });
});

export const vnpayReturn = asyncHandler(async (req, res) => {
  const result = await vnpayService.verifyReturnUrl(req.query);

  return successResponse(res, {
    message: result.isSuccess ? 'Thanh toán VNPay thành công' : 'Thanh toán thất bại hoặc chữ ký không hợp lệ',
    data: result,
  });
});

export const vnpayIpn = asyncHandler(async (req, res) => {
  const result = await vnpayService.verifyReturnUrl(req.query);
  if (result.isSuccess) {
    return res.status(200).json({ RspCode: '00', Message: 'Confirm Success' });
  } else {
    return res.status(200).json({ RspCode: '97', Message: 'Invalid Checksum' });
  }
});

/**
 * Endpoint tiếp nhận Webhook từ SePay (Napas 24/7 VietQR)
 * Hỗ trợ xác thực API Key và giả lập Simulator cho Dev
 */
export const handleSepayWebhook = asyncHandler(async (req, res) => {
  const authHeader = req.headers['authorization'];
  const allowDevSim =
    process.env.NODE_ENV === 'development' &&
    Boolean(req.body?.isSimulated) &&
    !process.env.SEPAY_API_KEY;

  // Luôn kiểm tra API Key SePay nếu có cấu hình hoặc ngoài dev simulator
  if (!allowDevSim && !sepayService.verifyApiKey(authHeader)) {
    return errorResponse(res, {
      statusCode: 401,
      message: 'Chữ ký hoặc API Key SePay không hợp lệ',
    });
  }

  const result = await sepayService.processWebhook(req.body);

  return successResponse(res, {
    statusCode: result.success ? 200 : 400,
    message: result.message,
    data: result.data || null,
  });
});

/**
 * Endpoint kiểm tra trạng thái thanh toán theo mã đơn hàng (Phục vụ Real-time Polling trên Frontend)
 */
export const checkOrderPaymentStatus = asyncHandler(async (req, res) => {
  const { orderCode } = req.params;
  const order = await Order.findOne({ where: { orderCode }, attributes: ['id', 'userId'] });
  if (!order) {
    return errorResponse(res, {
      statusCode: 404,
      message: 'Không tìm thấy đơn hàng',
    });
  }
  if (req.user?.role === 'customer' && order.userId !== req.user.id) {
    return errorResponse(res, {
      statusCode: 403,
      message: 'Bạn không có quyền xem trạng thái thanh toán đơn hàng này',
    });
  }
  const result = await sepayService.checkPaymentStatus(orderCode);

  return successResponse(res, {
    message: 'Tra cứu trạng thái thanh toán đơn hàng thành công',
    data: result,
  });
});

/**
 * Endpoint Reset trạng thái đơn hàng về Chưa Thanh Toán (Dành cho Dev Test)
 */
export const resetOrderPaymentStatus = asyncHandler(async (req, res) => {
  const { orderCode } = req.params;
  await sepayService.resetOrderStatus(orderCode);

  return successResponse(res, {
    message: `Đã reset trạng thái đơn hàng #${orderCode} về chưa thanh toán`,
  });
});

/**
 * Danh sách & đối soát giao dịch thanh toán qua cổng VNPay (Admin / Manager / Sales / Cashier)
 */
export const getVNPayTransactions = asyncHandler(async (req, res) => {
  const {
    search = '',
    fromDate = '',
    toDate = '',
    channel = 'all',
    orderStatus = 'all',
    amountRange = 'all',
    sortBy = 'newest',
    page = 1,
    limit = 15,
  } = req.query;
  const { PaymentTransaction, User, Admin } = await import('../models/index.js');
  const { Op } = await import('sequelize');

  const where = {
    paymentMethod: 'vnpay',
  };

  if (fromDate || toDate) {
    where.createdAt = {};
    if (fromDate) {
      where.createdAt[Op.gte] = new Date(`${fromDate}T00:00:00`);
    }
    if (toDate) {
      where.createdAt[Op.lte] = new Date(`${toDate}T23:59:59.999`);
    }
  }

  const allRows = await PaymentTransaction.findAll({
    where,
    include: [
      {
        model: Order,
        as: 'order',
        attributes: [
          'id',
          'orderCode',
          'tongTienDonHang',
          'paymentStatus',
          'orderStatus',
          'banOnlineHoacOffline',
          'shippingAddressSnapshot',
          'createdAt',
        ],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'phone', 'email'],
          },
        ],
      },
      {
        model: Admin,
        as: 'processor',
        attributes: ['id', 'name', 'staffCode'],
      },
    ],
    order: [['id', 'DESC']],
  });

  const q = String(search || '').trim().toLowerCase().replace(/^#/, '');
  const filtered = allRows.filter((tx) => {
    if (q) {
      const ref = String(tx.referenceCode || '').toLowerCase();
      const ordCode = String(tx.order?.orderCode || '').toLowerCase();
      const userName = String(tx.order?.user?.name || tx.order?.shippingAddressSnapshot?.fullName || '').toLowerCase();
      const userPhone = String(tx.order?.user?.phone || tx.order?.shippingAddressSnapshot?.phone || '').toLowerCase();
      const note = String(tx.note || '').toLowerCase();
      if (!ref.includes(q) && !ordCode.includes(q) && !userName.includes(q) && !userPhone.includes(q) && !note.includes(q)) {
        return false;
      }
    }

    if (channel && channel !== 'all') {
      if (tx.order?.banOnlineHoacOffline !== channel) return false;
    }

    if (orderStatus && orderStatus !== 'all') {
      if (tx.order?.orderStatus !== orderStatus) return false;
    }

    if (amountRange && amountRange !== 'all') {
      const amt = Number(tx.amount || 0);
      if (amountRange === 'under-10m' && amt >= 10_000_000) return false;
      if (amountRange === '10m-30m' && (amt < 10_000_000 || amt > 30_000_000)) return false;
      if (amountRange === 'above-30m' && amt <= 30_000_000) return false;
    }

    return true;
  });

  if (sortBy === 'amount-desc') {
    filtered.sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
  } else if (sortBy === 'amount-asc') {
    filtered.sort((a, b) => Number(a.amount || 0) - Number(b.amount || 0));
  }

  let totalInAmount = 0;
  let totalOutAmount = 0;
  let completedOrderAmount = 0;
  let cancelledOrderAmount = 0;

  for (const tx of filtered) {
    const amt = Number(tx.amount || 0);
    if (tx.transactionType === 'in') {
      totalInAmount += amt;
      if (tx.order?.orderStatus === 'cancelled') {
        cancelledOrderAmount += amt;
      } else {
        completedOrderAmount += amt;
      }
    } else {
      totalOutAmount += amt;
    }
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(limit) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const paginated = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return successResponse(res, {
    message: 'Lấy danh sách giao dịch VNPay thành công',
    data: paginated,
    meta: {
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
      },
      summary: {
        totalInAmount,
        totalOutAmount,
        netAmount: totalInAmount - totalOutAmount,
        totalCount: total,
        completedOrderAmount,
        cancelledOrderAmount,
      },
    },
  });
});

/**
 * Kiểm tra trạng thái giao dịch VNPay theo txnRef (phục vụ polling tại quầy Dịch vụ & Đổi trả)
 */
export const checkVNPayStatusByRef = asyncHandler(async (req, res) => {
  const { txnRef } = req.params;
  const { PaymentTransaction } = await import('../models/index.js');
  const { Op } = await import('sequelize');

  const tx = await PaymentTransaction.findOne({
    where: {
      paymentMethod: 'vnpay',
      note: { [Op.like]: `%[REF:${txnRef}]%` },
    },
    order: [['id', 'DESC']],
  });

  return successResponse(res, {
    message: 'Kiểm tra trạng thái VNPay thành công',
    data: {
      paid: Boolean(tx),
      transaction: tx || null,
    },
  });
});

export default {
  createVNPayUrl,
  vnpayReturn,
  vnpayIpn,
  handleSepayWebhook,
  checkOrderPaymentStatus,
  resetOrderPaymentStatus,
  getVNPayTransactions,
  checkVNPayStatusByRef,
};


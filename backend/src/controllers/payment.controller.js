import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import vnpayService from '../services/vnpay.service.js';
import sepayService from '../services/sepay.service.js';
import { Order } from '../models/index.js';

export const createVNPayUrl = asyncHandler(async (req, res) => {
  const { orderId, bankCode, orderInfo } = req.body;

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

  const ipAddr =
    req.headers['x-forwarded-for'] ||
    req.connection.remoteAddress ||
    req.socket.remoteAddress ||
    '127.0.0.1';

  const paymentUrl = vnpayService.createPaymentUrl({
    orderId: order.id,
    amount: finalAmount,
    bankCode: bankCode || '',
    orderInfo: orderInfo || `Thanh toan don hang #${order.orderCode || order.id} tai BRU_WATCH`,
    ipAddr: typeof ipAddr === 'string' ? ipAddr.split(',')[0].trim() : '127.0.0.1',
  });

  return successResponse(res, {
    message: 'Tạo URL thanh toán VNPay thành công',
    data: {
      paymentUrl,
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

export default {
  createVNPayUrl,
  vnpayReturn,
  vnpayIpn,
  handleSepayWebhook,
  checkOrderPaymentStatus,
  resetOrderPaymentStatus,
};


import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import vnpayService from '../services/vnpay.service.js';
import sepayService from '../services/sepay.service.js';

export const createVNPayUrl = asyncHandler(async (req, res) => {
  const { orderId, amount, bankCode, orderInfo } = req.body;

  if (!orderId) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'orderId là bắt buộc',
    });
  }

  let finalAmount = amount;
  if (!finalAmount) {
    const { Order } = await import('../models/index.js');
    const { Op } = await import('sequelize');
    const order = await Order.findOne({
      where: isNaN(Number(orderId))
        ? { orderCode: orderId }
        : {
            [Op.or]: [
              { id: Number(orderId) },
              { orderCode: String(orderId) },
            ],
          },
    });
    if (order) {
      finalAmount = Number(order.tongTienDonHang);
    }
  }

  if (!finalAmount) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Không tìm thấy số tiền cần thanh toán cho đơn hàng',
    });
  }

  const ipAddr =
    req.headers['x-forwarded-for'] ||
    req.connection.remoteAddress ||
    req.socket.remoteAddress ||
    '127.0.0.1';

  const paymentUrl = vnpayService.createPaymentUrl({
    orderId,
    amount: finalAmount,
    bankCode: bankCode || '',
    orderInfo: orderInfo || `Thanh toan don hang #${orderId} tai BRU_WATCH`,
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
  
  // Xác thực API Key nếu có cấu hình (bỏ qua nếu là request giả lập dev test)
  if (!req.body.isSimulated && !sepayService.verifyApiKey(authHeader)) {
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


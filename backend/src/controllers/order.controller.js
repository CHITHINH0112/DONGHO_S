import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import orderService from '../services/order.service.js';

export const createOrder = asyncHandler(async (req, res) => {
  const isStaffOrAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'staff' || req.user.position);
  // Nếu nhân viên/admin lập đơn cho khách, ưu tiên lấy userId từ req.body
  const userId = (isStaffOrAdmin && req.body.userId) ? req.body.userId : (req.user?.id || req.body.userId);
  const saleStaffId = isStaffOrAdmin ? req.user.id : (req.body.saleStaffId || null);

  const ipAddr =
    req.headers['x-forwarded-for'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    '127.0.0.1';

  const rawPaymentMethod = String(req.body.paymentMethod || 'cod').toLowerCase();
  const parsedShippingFee = Number(req.body.shippingFee ?? 0);
  if (!isStaffOrAdmin) {
    if (!Number.isFinite(parsedShippingFee) || parsedShippingFee < 0) {
      return errorResponse(res, {
        statusCode: 400,
        message: 'Phí vận chuyển không hợp lệ.',
      });
    }
    if (!['cod', 'vnpay'].includes(rawPaymentMethod)) {
      return errorResponse(res, {
        statusCode: 400,
        message: 'Phương thức thanh toán trực tuyến chỉ hỗ trợ COD hoặc VNPay.',
      });
    }
  }

  const payload = isStaffOrAdmin
    ? {
        ...req.body,
        userId,
        saleStaffId,
        ipAddr: typeof ipAddr === 'string' ? ipAddr.split(',')[0].trim() : '127.0.0.1',
      }
    : {
        orderCode: req.body.orderCode || null,
        userId,
        userAddressId: req.body.userAddressId || null,
        receiverName: req.body.receiverName,
        receiverPhone: req.body.receiverPhone,
        shippingAddress: req.body.shippingAddress,
        items: req.body.items,
        paymentMethod: rawPaymentMethod,
        banOnlineHoacOffline: 'online',
        saleStaffId: null,
        shiftId: null,
        voucherId: req.body.voucherId || null,
        orderStatus: 'pending',
        paymentStatus: null,
        shippingFee: parsedShippingFee,
        note: req.body.note || req.body.securityNotes || null,
        ipAddr: typeof ipAddr === 'string' ? ipAddr.split(',')[0].trim() : '127.0.0.1',
      };

  const result = await orderService.createOrder(payload);

  const orderData = result?.order || result;
  const paymentUrl = result?.paymentUrl;
  const responseData = orderData && typeof orderData.toJSON === 'function' ? orderData.toJSON() : (typeof orderData === 'object' && orderData !== null ? { ...orderData } : orderData);
  if (paymentUrl && typeof responseData === 'object' && responseData !== null) {
    responseData.paymentUrl = paymentUrl;
  }

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo đơn hàng thành công',
    data: responseData,
    meta: {
      paymentUrl,
    },
  });
});

export const getOrders = asyncHandler(async (req, res) => {
  const result = await orderService.getOrders(req.query, req.user);
  return successResponse(res, {
    message: 'Lấy danh sách đơn hàng thành công',
    data: result.orders,
    meta: result.pagination,
  });
});

export const getOrderDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const order = await orderService.getOrderById(id, req.user);

  if (!order) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy đơn hàng ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Lấy chi tiết đơn hàng thành công',
    data: order,
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { orderStatus, paymentStatus } = req.body;

  const updatedOrder = await orderService.updateOrderStatus(
    id,
    {
      orderStatus,
      paymentStatus,
    },
    req.user
  );

  if (!updatedOrder) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy đơn hàng ID '${id}' để cập nhật`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật trạng thái đơn hàng thành công',
    data: updatedOrder,
  });
});

export const requestOrderReturn = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const returnRecord = await orderService.createOrderReturn(
    {
      oldSerialNumberId: req.body.oldSerialNumberId,
      newSerialNumberId: req.body.newSerialNumberId,
      newSerialNumberIds: req.body.newSerialNumberIds,
      reason: req.body.reason,
      returnType: req.body.returnType || 'exchange',
      orderId: id,
    },
    req.user
  );

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo phiếu yêu cầu đổi/trả đồng hồ thành công',
    data: returnRecord,
  });
});

export const updateShipment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const shipment = await orderService.createOrUpdateShipment(id, req.body);

  return successResponse(res, {
    message: 'Cập nhật thông tin vận chuyển thành công',
    data: shipment,
  });
});

export const retryOrderPayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ipAddr =
    req.headers['x-forwarded-for'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    '127.0.0.1';

  const result = await orderService.retryOrderPayment(
    id,
    {
      paymentMethod: req.body?.paymentMethod,
      ipAddr: typeof ipAddr === 'string' ? ipAddr.split(',')[0].trim() : '127.0.0.1',
    },
    req.user
  );

  return successResponse(res, {
    message: 'Khởi tạo thanh toán lại thành công',
    data: result.order,
    meta: {
      paymentMethod: result.paymentMethod,
      paymentUrl: result.paymentUrl,
    },
  });
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body || {};
  const cancelledOrder = await orderService.cancelOrder(id, { reason }, req.user);

  return successResponse(res, {
    message: 'Hủy đơn hàng thành công',
    data: cancelledOrder,
  });
});

export const warehousePackOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { itemSerials } = req.body;
  const staffId = req.user?.id || null;

  const order = await orderService.warehousePackOrder(id, { itemSerials }, staffId, req.user);

  return successResponse(res, {
    message: 'Kho đã đóng gói & niêm phong đúng số Seri đồng hồ thành công',
    data: order,
  });
});

export const confirmSingleSerial = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { orderItemId, serialId, oldSerialId } = req.body;
  const staffId = req.user?.id || null;

  const order = await orderService.confirmSingleSerial(id, { orderItemId, serialId, oldSerialId }, staffId, req.user);

  return successResponse(res, {
    message: 'Kho đã xác nhận nắp lưng số Seri thành công',
    data: order,
  });
});

export const finalizeOrderPacking = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const staffId = req.user?.id || null;

  const order = await orderService.finalizeOrderPacking(id, staffId, req.user);

  return successResponse(res, {
    message: 'Kho đã xác nhận tổng kết niêm phong toàn bộ đơn hàng thành công',
    data: order,
  });
});

export const dispatchOrderToGHN = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const staffId = req.user?.id || null;

  const result = await orderService.dispatchOrderToGHN(id, staffId, staffId, req.user);

  return successResponse(res, {
    message: `Đã xuất đơn sang GHN Express thành công! Mã vận đơn: ${result.trackingCode}`,
    data: result,
  });
});

export default {
  createOrder,
  getOrders,
  getOrderDetail,
  updateOrderStatus,
  requestOrderReturn,
  updateShipment,
  retryOrderPayment,
  cancelOrder,
  warehousePackOrder,
  confirmSingleSerial,
  finalizeOrderPacking,
  dispatchOrderToGHN,
};

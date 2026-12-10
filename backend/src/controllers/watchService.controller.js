import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import watchServiceService from '../services/watchService.service.js';
import { OrderItemSerial, OrderItem, Order } from '../models/index.js';

export const getServices = asyncHandler(async (req, res) => {
  const services = await watchServiceService.getAllServices(req.query);
  return successResponse(res, {
    message: 'Lấy bảng giá dịch vụ sửa chữa thành công',
    data: services,
  });
});

export const createService = asyncHandler(async (req, res) => {
  const service = await watchServiceService.createService(req.body);
  return successResponse(res, {
    statusCode: 201,
    message: 'Thêm mới dịch vụ thành công',
    data: service,
  });
});

export const updateService = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const service = await watchServiceService.updateService(id, req.body);

  if (!service) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy dịch vụ ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật dịch vụ thành công',
    data: service,
  });
});

export const deleteService = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await watchServiceService.deleteService(id);

  if (!deleted) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy dịch vụ ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Xóa dịch vụ kỹ thuật thành công',
  });
});

export const createBooking = asyncHandler(async (req, res) => {
  const isStaffOrAdmin = Boolean(
    req.user && (req.user.userType === 'admin' || req.user.role === 'admin' || req.user.position)
  );
  const userId = isStaffOrAdmin ? (req.body.userId || null) : (req.user?.id || null);
  const {
    customerName,
    customerPhone,
    serviceId,
    watchInfo,
    serialNumberId,
    preferredDate,
    timeSlot,
    locationType,
    salonBranch,
    note,
  } = req.body;

  if (!customerName || !customerPhone || !preferredDate) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp Họ tên, Số điện thoại và Ngày hẹn mong muốn.',
    });
  }

  if (!isStaffOrAdmin && serialNumberId) {
    if (!req.user?.id) {
      return errorResponse(res, { statusCode: 403, message: 'Vui lòng đăng nhập để gắn mã Serial vào lịch hẹn' });
    }
    const ownedSerial = await OrderItemSerial.findOne({
      where: { serialNumberId: Number(serialNumberId) },
      include: [{ model: OrderItem, as: 'orderItem', required: true, include: [{ model: Order, as: 'order', where: { userId: req.user.id }, required: true }] }],
    });
    if (!ownedSerial) {
      return errorResponse(res, { statusCode: 403, message: 'Mã Serial này không thuộc tài khoản của bạn' });
    }
  }

  const booking = await watchServiceService.createServiceBooking({
    userId,
    customerName,
    customerPhone,
    serviceId: serviceId ? Number(serviceId) : null,
    watchInfo: watchInfo || null,
    serialNumberId: serialNumberId ? Number(serialNumberId) : null,
    preferredDate,
    timeSlot: timeSlot || '14:00',
    locationType: locationType || 'salon',
    salonBranch: salonBranch || 'Hà Nội Metropole',
    note: note || null,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Đặt lịch hẹn kiểm định & bảo dưỡng thành công',
    data: booking,
  });
});

export const getBookings = asyncHandler(async (req, res) => {
  const bookings = await watchServiceService.getServiceBookings(req.query, req.user);
  return successResponse(res, {
    message: 'Lấy danh sách lịch hẹn bảo dưỡng thành công',
    data: bookings,
  });
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const booking = await watchServiceService.updateServiceBookingStatus(id, req.body);

  if (!booking) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy lịch hẹn ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật trạng thái cuộc hẹn thành công',
    data: booking,
  });
});

export default {
  getServices,
  createService,
  updateService,
  createBooking,
  getBookings,
  updateBookingStatus,
};

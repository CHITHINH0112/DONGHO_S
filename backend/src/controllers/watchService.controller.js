import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import watchServiceService from '../services/watchService.service.js';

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

export const getRepairTickets = asyncHandler(async (req, res) => {
  const tickets = await watchServiceService.getRepairTickets(req.query, req.user);
  return successResponse(res, {
    message: 'Lấy danh sách phiếu sửa chữa thành công',
    data: tickets,
  });
});

export const createRepairTicket = asyncHandler(async (req, res) => {
  const isStaffOrAdmin =
    req.user?.role === 'staff' ||
    req.user?.role === 'admin' ||
    Boolean(req.user?.position);
  const staffId = isStaffOrAdmin ? req.user.id : null;
  const customerId = isStaffOrAdmin ? (req.body.customerId || null) : req.user.id;

  const payload = isStaffOrAdmin
    ? { ...req.body, staffId, customerId }
    : {
        serialNumberId: req.body.serialNumberId,
        serviceId: req.body.serviceId,
        issueDescription: req.body.issueDescription,
        appointmentDate: req.body.appointmentDate,
        note: req.body.note,
        staffId: null,
        customerId,
      };

  const ticket = await watchServiceService.createRepairTicket(payload);

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo phiếu sửa chữa đồng hồ thành công',
    data: ticket,
  });
});

export const updateTicketStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const ticket = await watchServiceService.updateRepairTicketStatus(id, req.body);
  if (!ticket) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy phiếu sửa chữa ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật trạng thái sửa chữa thành công',
    data: ticket,
  });
});

export const createBooking = asyncHandler(async (req, res) => {
  const userId = req.user?.role === 'customer' ? req.user.id : (req.body.userId || null);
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
  getRepairTickets,
  createRepairTicket,
  updateTicketStatus,
  createBooking,
  getBookings,
  updateBookingStatus,
};

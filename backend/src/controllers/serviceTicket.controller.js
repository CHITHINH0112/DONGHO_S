import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import serviceTicketService from '../services/serviceTicket.service.js';

export const getServiceTickets = asyncHandler(async (req, res) => {
  const tickets = await serviceTicketService.getServiceTickets(req.query, req.user);
  return successResponse(res, {
    message: 'Lấy danh sách phiếu tiếp nhận kỹ thuật thành công',
    data: tickets,
  });
});

export const getServiceTicketById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ticket = await serviceTicketService.getServiceTicketById(id, req.user);

  if (!ticket) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy phiếu dịch vụ #${id}`,
    });
  }

  return successResponse(res, {
    message: 'Lấy chi tiết phiếu dịch vụ thành công',
    data: ticket,
  });
});

export const createServiceTicket = asyncHandler(async (req, res) => {
  const creatorAdminId = req.user?.role === 'staff' || req.user?.role === 'admin' ? req.user.id : null;
  const ticket = await serviceTicketService.createServiceTicket(req.body, creatorAdminId);

  return successResponse(res, {
    statusCode: 201,
    message: 'Lập phiếu tiếp nhận kỹ thuật thành công',
    data: ticket,
  });
});

export const updateTicketStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ticket = await serviceTicketService.updateTicketStatus(id, req.body, req.user);

  return successResponse(res, {
    message: 'Cập nhật tiến trình kỹ thuật thành công',
    data: ticket,
  });
});

export const payServiceTicket = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userPos = (req.user?.position || '').toLowerCase();
  const userRole = (req.user?.role || '').toLowerCase();

  // Kỹ thuật viên tuyệt đối không có quyền bấm thu tiền
  if (userPos === 'technician' && userRole !== 'admin') {
    return errorResponse(res, {
      statusCode: 403,
      message: 'Kỹ thuật viên không có quyền thu tiền. Thao tác thu tiền bắt buộc do Thu Ngân (Sales) hoặc Quản Lý/Admin thực hiện.',
    });
  }

  // Chỉ cho phép Thu ngân (sales, cashier) hoặc Admin/Quản lý (manager, admin)
  const allowedPositions = ['manager', 'sales', 'cashier'];
  if (userRole !== 'admin' && !allowedPositions.includes(userPos)) {
    return errorResponse(res, {
      statusCode: 403,
      message: 'Bạn không có quyền thu tiền. Thao tác này chỉ dành cho Thu Ngân hoặc Quản Lý/Admin.',
    });
  }

  const cashierAdminId = req.user?.id;
  const ticket = await serviceTicketService.payServiceTicket(
    id,
    {
      ...req.body,
      cashierAdminId,
    },
    req.user
  );

  return successResponse(res, {
    message: 'Thanh toán & bàn giao máy thành công. Dòng tiền đã được ghi nhận vào ca trực.',
    data: ticket,
  });
});

export const trackTicket = asyncHandler(async (req, res) => {
  const { code } = req.params;
  const tickets = await serviceTicketService.trackTicketPublic(code);

  return successResponse(res, {
    message: 'Tra cứu tiến trình phiếu dịch vụ thành công',
    data: tickets || [],
  });
});

export default {
  getServiceTickets,
  getServiceTicketById,
  createServiceTicket,
  updateTicketStatus,
  payServiceTicket,
  trackTicket,
};

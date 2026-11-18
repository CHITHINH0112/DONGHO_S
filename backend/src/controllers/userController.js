import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import {
  getAllUserServices,
  updateUserStatus as updateStatusService,
  quickCreateCustomerService,
  searchCustomersService,
} from '../services/user.service.js';

/**
 * Controller lấy danh sách toàn bộ người dùng
 */
export const getAllUser = asyncHandler(async (req, res) => {
  const users = await getAllUserServices();
  return successResponse(res, {
    message: 'Lấy danh sách người dùng thành công',
    data: users,
  });
});

/**
 * Controller tìm kiếm khách hàng nhanh phục vụ POS
 */
export const searchCustomers = asyncHandler(async (req, res) => {
  const { q } = req.query;
  const customers = await searchCustomersService(q);
  return successResponse(res, {
    message: 'Tìm kiếm khách hàng thành công',
    data: customers,
  });
});

/**
 * Controller tạo nhanh tài khoản khách hàng tại quầy POS
 */
export const quickCreateCustomer = asyncHandler(async (req, res) => {
  const { name, phone, email, address } = req.body;

  if (!name || !name.trim()) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp họ và tên khách hàng',
    });
  }

  const result = await quickCreateCustomerService({ name, phone, email, address });

  return successResponse(res, {
    statusCode: result.isNew ? 201 : 200,
    message: result.message,
    data: result.user,
  });
});

/**
 * Controller cập nhật trạng thái người dùng (active / inactive / banned)
 */
export const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status || !['active', 'inactive', 'banned'].includes(status)) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Trạng thái không hợp lệ. Chỉ chấp nhận: active, inactive, banned.',
    });
  }

  const user = await updateStatusService(id, status);
  if (!user) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy người dùng có ID ${id}`,
    });
  }

  return successResponse(res, {
    message: `Đã cập nhật trạng thái người dùng thành: ${status}`,
    data: user,
  });
});

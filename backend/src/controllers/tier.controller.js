import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import tierService from '../services/tier.service.js';

export const getAllTiers = asyncHandler(async (req, res) => {
  const tiers = await tierService.getAllTiers();
  return successResponse(res, {
    message: 'Lấy danh sách hạng thành viên thành công',
    data: tiers,
  });
});

export const getTierById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const tier = await tierService.getTierById(id);

  if (!tier) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy hạng thành viên #${id}`,
    });
  }

  return successResponse(res, {
    message: 'Lấy thông tin hạng thành viên thành công',
    data: tier,
  });
});

export const createTier = asyncHandler(async (req, res) => {
  const { name, minSpending = 0, discountPercent = 0 } = req.body;

  if (!name) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Tên hạng thành viên không được để trống',
    });
  }

  const tier = await tierService.createTier({
    name: name.trim(),
    minSpending,
    discountPercent,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo hạng thành viên thành công',
    data: tier,
  });
});

export const updateTier = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updated = await tierService.updateTier(id, req.body);

  return successResponse(res, {
    message: 'Cập nhật hạng thành viên thành công',
    data: updated,
  });
});

export const deleteTier = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await tierService.deleteTier(id);

  return successResponse(res, {
    message: 'Đã xóa hạng thành viên thành công',
  });
});

export default {
  getAllTiers,
  getTierById,
  createTier,
  updateTier,
  deleteTier,
};


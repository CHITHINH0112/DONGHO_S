import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import bannerService from '../services/banner.service.js';

export const getBanners = asyncHandler(async (req, res) => {
  const { position = 'slider_home' } = req.query;
  const banners = await bannerService.getBanners(position);

  return successResponse(res, {
    message: 'Lấy danh sách banners thành công',
    data: banners,
  });
});

export const getBannersAdmin = asyncHandler(async (req, res) => {
  const banners = await bannerService.getBannersAdmin(req.query);

  return successResponse(res, {
    message: 'Lấy toàn bộ danh sách banners cho quản trị thành công',
    data: banners,
  });
});

export const createBanner = asyncHandler(async (req, res) => {
  const adminId = req.admin?.id || req.user?.id || null;
  const banner = await bannerService.createBanner(req.body, adminId);

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo banner / video cinema mới thành công',
    data: banner,
  });
});

export const updateBanner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const adminId = req.admin?.id || req.user?.id || null;
  const updatedBanner = await bannerService.updateBanner(id, req.body, adminId);

  if (!updatedBanner) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy banner ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật banner thành công',
    data: updatedBanner,
  });
});

export const toggleBannerStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const banner = await bannerService.toggleBannerStatus(id);

  if (!banner) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy banner ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: `Đã ${banner.status === 'active' ? 'bật hiển thị' : 'tắt ẩn'} banner thành công`,
    data: banner,
  });
});

export const deleteBanner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const success = await bannerService.deleteBanner(id);

  if (!success) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy banner ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Xóa banner thành công',
  });
});

export default {
  getBanners,
  getBannersAdmin,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  deleteBanner,
};

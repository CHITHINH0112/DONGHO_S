import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import * as systemSettingService from '../services/systemSetting.service.js';

export const getSettings = asyncHandler(async (req, res) => {
  const settings = await systemSettingService.getSystemSettings();
  return successResponse(res, {
    message: 'Lấy thiết lập hệ thống thành công',
    data: settings,
  });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const adminId = req.user?.id;
  const updated = await systemSettingService.updateSystemSettings(req.body, adminId);
  return successResponse(res, {
    message: 'Cập nhật thiết lập hệ thống thành công',
    data: updated,
  });
});

export default {
  getSettings,
  updateSettings,
};

import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import notificationService from '../services/notification.service.js';

export const getUserNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.getUserNotifications(req.user.id);

  return successResponse(res, {
    message: 'Lấy danh sách thông báo khách hàng thành công',
    data: result.notifications,
    meta: result.summary,
  });
});

export default {
  getUserNotifications,
};

import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import authService from '../services/auth.service.js';

export const register = asyncHandler(async (req, res) => {
  const { name, fullName, email, password, phone } = req.body;
  const result = await authService.register({ name, fullName, email, password, phone });

  return successResponse(res, {
    statusCode: 201,
    message: 'Đăng ký tài khoản thành công',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, phone, account, username, identifier, password } = req.body;
  const loginIdentifier = (email || phone || account || username || identifier || '').trim();
  const result = await authService.login({ identifier: loginIdentifier, email: loginIdentifier, password });

  return successResponse(res, {
    message: 'Đăng nhập thành công',
    data: result,
  });
});

export const googleLogin = asyncHandler(async (req, res) => {
  const { email, name, googleId, avatar, credential, accessToken, idToken } = req.body;
  const result = await authService.googleLogin({ email, name, googleId, avatar, credential, accessToken, idToken });

  return successResponse(res, {
    message: 'Đăng nhập Google thành công',
    data: result,
  });
});

export const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken: token } = req.body;
  const result = await authService.refreshToken(token);

  return successResponse(res, {
    message: 'Cấp mới token thành công',
    data: result,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const account = await authService.getProfile(req.user.id, req.userType);

  return successResponse(res, {
    message: 'Lấy thông tin tài khoản thành công',
    data: account,
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  const account = await authService.updateProfile(req.user.id, req.userType, { name, phone });

  return successResponse(res, {
    message: 'Cập nhật hồ sơ tài khoản thành công',
    data: account,
  });
});

export default {
  register,
  login,
  googleLogin,
  refreshToken,
  getMe,
  updateMe,
};

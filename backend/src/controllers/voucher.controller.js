import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import voucherService from '../services/voucher.service.js';

/**
 * Lấy danh sách Voucher công khai trên website (cho khách săn mã)
 */
export const getPublicVouchers = asyncHandler(async (req, res) => {
  const userId = req.user ? req.user.id : null;
  const vouchers = await voucherService.getPublicVouchers(userId);
  return successResponse(res, {
    message: 'Lấy danh sách voucher công khai thành công',
    data: vouchers,
  });
});

/**
 * Luồng 2: Lấy Ví Voucher của khách hàng
 */
export const getMyWallet = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { channel = 'online', subtotal = 0 } = req.query;

  const wallet = await voucherService.getUserWalletVouchers(userId, {
    channel,
    subtotal: Number(subtotal),
  });

  return successResponse(res, {
    message: 'Lấy danh sách voucher trong ví thành công',
    data: wallet,
  });
});

/**
 * Luồng 2: Khách bấm "Lưu mã" vào ví (chống Race Condition với FOR UPDATE)
 */
export const claimVoucher = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { voucherId } = req.body;

  if (!voucherId) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp voucherId',
    });
  }

  const result = await voucherService.claimVoucher(userId, Number(voucherId));

  return successResponse(res, {
    statusCode: 201,
    message: result.message,
    data: result,
  });
});

/**
 * Luồng 2: Kiểm tra & tính toán mã giảm giá khi thanh toán (Checkout)
 */
export const validateVoucher = asyncHandler(async (req, res) => {
  const userId = req.user ? req.user.id : null;
  const { voucherId, voucherCode, subtotal, channel = 'online' } = req.body;

  let resolvedVoucherId = voucherId ? Number(voucherId) : null;
  if (!resolvedVoucherId && voucherCode) {
    const { Voucher } = await import('../models/index.js');
    const matched = await Voucher.findOne({
      where: { code: String(voucherCode).trim().toUpperCase() },
      attributes: ['id'],
    });
    if (!matched) {
      return errorResponse(res, {
        statusCode: 404,
        message: `Mã ưu đãi "${String(voucherCode).trim().toUpperCase()}" không tồn tại`,
      });
    }
    resolvedVoucherId = matched.id;
  }

  if (!resolvedVoucherId) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp voucherId hoặc voucherCode',
    });
  }

  const result = await voucherService.validateVoucherForOrder({
    voucherId: resolvedVoucherId,
    userId,
    subtotal: Number(subtotal) || 0,
    channel,
  });

  return successResponse(res, {
    message: 'Áp dụng mã giảm giá thành công',
    data: result,
  });
});

/**
 * Luồng 3: Offline POS - Gợi ý voucher tự động theo SĐT & Tổng tiền
 */
export const suggestPOS = asyncHandler(async (req, res) => {
  const { phone, subtotal = 0 } = req.body;

  const result = await voucherService.suggestVouchersForPOS({
    phone,
    subtotal: Number(subtotal) || 0,
  });

  return successResponse(res, {
    message: 'Gợi ý voucher cho POS thành công',
    data: result,
  });
});

/**
 * Luồng 1: Admin - Lấy danh sách toàn bộ chiến dịch Voucher
 */
export const adminGetAllVouchers = asyncHandler(async (req, res) => {
  const result = await voucherService.getAllVouchers(req.query);
  return successResponse(res, {
    message: 'Lấy danh sách voucher thành công',
    data: result,
  });
});

/**
 * Luồng 1: Admin - Xem chi tiết 1 Voucher
 */
export const adminGetVoucherById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const voucher = await voucherService.getVoucherById(id);

  if (!voucher) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy mã giảm giá #${id}`,
    });
  }

  return successResponse(res, {
    message: 'Lấy thông tin voucher thành công',
    data: voucher,
  });
});

/**
 * Helper kiểm tra tính hợp lệ dữ liệu voucher (chặn số âm, phần trăm vượt quá 100%, thời gian ngược)
 */
const validateVoucherPayload = (data, isUpdate = false) => {
  const {
    code,
    discountType,
    discountValue,
    minOrderValue,
    maxDiscountAmount,
    startDate,
    endDate,
    usageLimit,
  } = data;

  if (!isUpdate && (!code || discountValue === undefined || !startDate || !endDate)) {
    return 'Vui lòng nhập đầy đủ: code, discountValue, startDate, endDate';
  }

  if (discountValue !== undefined) {
    const numDiscount = Number(discountValue);
    if (isNaN(numDiscount) || numDiscount <= 0) {
      return 'Mức giảm giá phải là số dương lớn hơn 0';
    }
    if (discountType === 'percent' && (numDiscount < 1 || numDiscount > 100)) {
      return 'Mức giảm giá theo phần trăm phải nằm trong khoảng từ 1% đến 100%';
    }
  }

  if (minOrderValue !== undefined && Number(minOrderValue) < 0) {
    return 'Đơn hàng tối thiểu không được là số âm';
  }

  if (maxDiscountAmount !== null && maxDiscountAmount !== undefined && Number(maxDiscountAmount) < 0) {
    return 'Mức giảm tối đa không được là số âm';
  }

  if (usageLimit !== undefined && Number(usageLimit) < 0) {
    return 'Tổng lượt dùng không được là số âm';
  }

  if (startDate && endDate) {
    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();
    if (isNaN(startMs) || isNaN(endMs) || startMs >= endMs) {
      return 'Thời gian kết thúc phải diễn ra sau thời gian bắt đầu';
    }
  }

  return null;
};

/**
 * Luồng 1: Admin - Tạo chiến dịch Voucher mới
 */
export const adminCreateVoucher = asyncHandler(async (req, res) => {
  const {
    code,
    discountType = 'fixed',
    discountValue,
    minOrderValue = 0,
    maxDiscountAmount = null,
    startDate,
    endDate,
    usageLimit = 0,
    applicableChannel = 'all',
    requiredTierId = 1,
    status = 'active',
  } = req.body;

  const validationError = validateVoucherPayload(req.body, false);
  if (validationError) {
    return errorResponse(res, {
      statusCode: 400,
      message: validationError,
    });
  }

  const voucher = await voucherService.createVoucher({
    code: code.trim().toUpperCase(),
    discountType,
    discountValue: Number(discountValue),
    minOrderValue: Number(minOrderValue) || 0,
    maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : null,
    startDate,
    endDate,
    usageLimit: Number(usageLimit) || 0,
    applicableChannel,
    requiredTierId,
    status,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo chiến dịch voucher thành công',
    data: voucher,
  });
});

/**
 * Luồng 1: Admin - Cập nhật Voucher
 */
export const adminUpdateVoucher = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const validationError = validateVoucherPayload(req.body, true);
  if (validationError) {
    return errorResponse(res, {
      statusCode: 400,
      message: validationError,
    });
  }

  const updated = await voucherService.updateVoucher(id, req.body);

  return successResponse(res, {
    message: 'Cập nhật voucher thành công',
    data: updated,
  });
});

/**
 * Luồng 1: Admin - Xóa Voucher
 */
export const adminDeleteVoucher = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await voucherService.deleteVoucher(id);

  return successResponse(res, {
    message: 'Đã xóa voucher thành công',
  });
});

export default {
  getPublicVouchers,
  getMyWallet,
  claimVoucher,
  validateVoucher,
  suggestPOS,
  adminGetAllVouchers,
  adminGetVoucherById,
  adminCreateVoucher,
  adminUpdateVoucher,
  adminDeleteVoucher,
};


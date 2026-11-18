import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import shiftService from '../services/shift.service.js';

/**
 * Lấy danh sách nhân viên phục vụ phân ca thu ngân
 */
export const getCashiersList = asyncHandler(async (req, res) => {
  const cashiers = await shiftService.getCashiersList();
  return successResponse(res, {
    message: 'Lấy danh sách thu ngân thành công',
    data: cashiers,
  });
});

/**
 * Admin mở ca đầu tiên trong ngày và bàn giao tiền quỹ
 */
export const openFirstShift = asyncHandler(async (req, res) => {
  const adminId = req.user.id;
  const { cashierId, tienGiaoDauCa, note, shiftType, workDate } = req.body;

  if (!cashierId || tienGiaoDauCa === undefined || tienGiaoDauCa === null) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp cashierId và số tiền quỹ bàn giao đầu ca (tienGiaoDauCa)',
    });
  }

  const shift = await shiftService.openFirstShift({
    cashierId,
    tienGiaoDauCa,
    note,
    adminId,
    shiftType,
    workDate,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Khởi tạo ca đầu tiên trong ngày thành công. Ca đang chờ thu ngân đếm tiền xác nhận.',
    data: shift,
  });
});

/**
 * Thu ngân mở ca sau (Tự động nhận bàn giao số tiền chốt từ ca trước, tự động gán cho nhân viên đang đăng nhập)
 */
export const openSubsequentShift = asyncHandler(async (req, res) => {
  const cashierId = req.user.id;
  const { note, shiftType, workDate } = req.body;

  const shift = await shiftService.openSubsequentShift({
    cashierId,
    note,
    shiftType,
    workDate,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Khởi tạo ca tiếp theo thành công. Đã kế thừa tiền chốt từ ca trước, vui lòng kiểm đếm để nhận ca.',
    data: shift,
  });
});

/**
 * Thu ngân kiểm đếm tiền két và gửi xác nhận (Khớp hoặc Báo sai lệch cho Admin)
 */
export const confirmOpeningCash = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const cashierId = req.user.id;
  const { tienMatDemDuoc, note } = req.body;

  if (tienMatDemDuoc === undefined || tienMatDemDuoc === null) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng nhập số tiền mặt thực tế đếm được trong két (tienMatDemDuoc)',
    });
  }

  const result = await shiftService.confirmOpeningCash({
    shiftId: id,
    cashierId,
    tienMatDemDuoc,
    note,
  });

  return successResponse(res, {
    message: result.message,
    data: result,
  });
});

/**
 * Admin giải quyết và phê duyệt sai lệch quỹ đầu ca
 */
export const adminResolveDiscrepancy = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const adminId = req.user.id;
  const { approvedAmount, resolutionNote } = req.body;

  if (approvedAmount === undefined || approvedAmount === null) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp approvedAmount (số tiền quỹ phê duyệt)',
    });
  }

  const shift = await shiftService.adminResolveDiscrepancy({
    shiftId: id,
    adminId,
    approvedAmount,
    resolutionNote,
  });

  return successResponse(res, {
    message: 'Đã giải quyết sai lệch tiền quỹ đầu ca thành công',
    data: shift,
  });
});

/**
 * Lấy ca trực hiện tại đang mở cùng chi tiết dòng tiền
 */
export const getCurrentShift = asyncHandler(async (req, res) => {
  const summary = await shiftService.getCurrentActiveShift();

  return successResponse(res, {
    message: summary ? 'Lấy thông tin ca đang hoạt động thành công' : 'Hiện tại không có ca nào đang mở',
    data: summary,
  });
});

/**
 * Thu ngân chốt ca và đóng két
 */
export const closeShift = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const cashierId = req.user.id;
  const { tienMatDemDuocKhiChotCa, note } = req.body;

  if (tienMatDemDuocKhiChotCa === undefined || tienMatDemDuocKhiChotCa === null) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng cung cấp số tiền mặt thực tế đếm được khi chốt ca (tienMatDemDuocKhiChotCa)',
    });
  }

  const result = await shiftService.closeShift({
    shiftId: id,
    cashierId,
    tienMatDemDuocKhiChotCa,
    note,
  });

  return successResponse(res, {
    message: result.message,
    data: result,
  });
});

/**
 * Xem lịch sử đối soát các ca làm việc
 */
export const getAllShifts = asyncHandler(async (req, res) => {
  const result = await shiftService.getAllShifts(req.query);

  return successResponse(res, {
    message: 'Lấy danh sách ca làm việc thành công',
    data: result.shifts,
    meta: result.pagination,
  });
});

/**
 * Xem chi tiết dòng tiền 1 ca
 */
export const getShiftDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const summary = await shiftService.getShiftFinancialSummary(id);

  if (!summary) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy ca làm việc #${id}`,
    });
  }

  return successResponse(res, {
    message: 'Lấy chi tiết ca làm việc thành công',
    data: summary,
  });
});

export default {
  openFirstShift,
  openSubsequentShift,
  confirmOpeningCash,
  adminResolveDiscrepancy,
  getCurrentShift,
  closeShift,
  getAllShifts,
  getShiftDetail,
};


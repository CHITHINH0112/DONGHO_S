import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import * as serialService from '../services/serial.service.js';

/**
 * Tải file mẫu Excel
 */
export const downloadSerialTemplate = asyncHandler(async (req, res) => {
  const buffer = await serialService.generateSerialTemplateBuffer();
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename=Template_Nhap_Kho_Serial_BRU_WATCH.xlsx'
  );
  return res.send(buffer);
});

/**
 * Admin tải file Excel chứa SKU và danh sách Seri lên
 */
export const importSerialsFromExcel = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng chọn file Excel (.xlsx hoặc .xls) để tải lên.',
    });
  }

  const result = await serialService.importSerialsFromExcel(
    req.file.buffer,
    req.user?.id
  );

  return successResponse(res, {
    statusCode: 201,
    message: `Đã xử lý xong file Excel: Nhập thành công ${result.successCount} số serial (chờ kho kiểm tra), ${result.failedCount} dòng lỗi.`,
    data: result,
  });
});

/**
 * Lấy danh sách số Serial (lọc theo trạng thái, sản phẩm, SKU)
 */
export const getSerialNumbers = asyncHandler(async (req, res) => {
  const result = await serialService.getSerialNumbers(req.query);
  return successResponse(res, {
    message: 'Lấy danh sách số Serial thành công',
    data: {
      serials: result.serials,
      stats: result.stats,
      pagination: result.pagination,
    },
    meta: result.pagination,
  });
});

/**
 * Lấy danh sách hàng đang chờ nhân viên kho kiểm tra
 */
export const getPendingWarehouseChecks = asyncHandler(async (req, res) => {
  const data = await serialService.getPendingWarehouseChecks();
  return successResponse(res, {
    message: 'Lấy danh sách hàng chờ kho kiểm tra thành công',
    data,
  });
});

/**
 * Nhân viên kho xác nhận đối chiếu hàng thực tế -> Chuyển sang available
 */
export const confirmWarehouseSerials = asyncHandler(async (req, res) => {
  const { serialIds } = req.body;
  const result = await serialService.confirmWarehouseSerials(
    serialIds,
    req.user?.id
  );

  return successResponse(res, {
    message: `Kho đã xác nhận kiểm tra thành công ${result.confirmedCount} chiếc đồng hồ. Số serial đã sẵn sàng mở bán!`,
    data: result,
  });
});

/**
 * Nhân viên kho báo cáo phát hiện sai lệch (thiếu hàng / hỏng)
 */
export const reportSerialDiscrepancy = asyncHandler(async (req, res) => {
  const { serialId, status, note } = req.body;
  const result = await serialService.reportSerialDiscrepancy(
    serialId,
    status,
    note,
    req.user?.id
  );

  return successResponse(res, {
    message: 'Đã ghi nhận báo cáo sai lệch lô hàng thành công.',
    data: result,
  });
});

/**
 * Lấy danh sách các cảnh báo sự cố kho (hàng lỗi / thiếu) cho Admin
 */
export const getSerialAlerts = asyncHandler(async (req, res) => {
  const alerts = await serialService.getSerialDiscrepancyAlerts();
  return successResponse(res, {
    message: 'Lấy danh sách cảnh báo sự cố kho thành công',
    data: alerts,
  });
});

/**
 * Lấy danh sách số Serial sẵn có theo biến thể sản phẩm (cho POS chọn máy)
 */
export const getAvailableSerialsByVariant = asyncHandler(async (req, res) => {
  const { variantId } = req.params;
  const serials = await serialService.getAvailableSerialsByVariant(variantId);
  return successResponse(res, {
    message: 'Lấy danh sách Serial khả dụng thành công',
    data: serials,
  });
});

/**
 * Thu ngân quầy POS gửi yêu cầu Kho đem đồng hồ ra quầy
 */
export const requestPosHandover = asyncHandler(async (req, res) => {
  const { serialId } = req.body;
  const result = await serialService.requestPosHandover({
    serialId,
    cashierId: req.user?.id,
    cashierName: req.user?.name,
  });
  return successResponse(res, {
    message: `Đã gửi yêu cầu nhân viên kho đem số Seri ${result.serialNumber} ra quầy showroom.`,
    data: result,
  });
});

/**
 * Nhân viên Kho xác nhận đã lấy hộp đồng hồ và bàn giao ra quầy Showroom
 */
export const warehouseConfirmPosHandover = asyncHandler(async (req, res) => {
  const { serialId } = req.body;
  const result = await serialService.warehouseConfirmPosHandover({
    serialId,
    warehouseStaffId: req.user?.id,
    warehouseStaffName: req.user?.name,
  });
  return successResponse(res, {
    message: `Kho đã xác nhận bàn giao số Seri ${result.serialNumber} ra quầy showroom!`,
    data: result,
  });
});

/**
 * Thu ngân đối chiếu số Seri thực tế trên đồng hồ: Xác nhận đúng hoặc Báo sai
 */
export const saleConfirmPosSerial = asyncHandler(async (req, res) => {
  const { serialId, isMatched, rejectReason } = req.body;
  const result = await serialService.saleConfirmPosSerial({
    serialId,
    cashierId: req.user?.id,
    cashierName: req.user?.name,
    isMatched,
    rejectReason,
  });
  return successResponse(res, {
    message: result.message,
    data: result,
  });
});

/**
 * Lấy danh sách yêu cầu xuất hàng POS đang chờ Kho lấy ra
 */
export const getPosPendingHandovers = asyncHandler(async (req, res) => {
  const data = await serialService.getPosPendingHandovers();
  return successResponse(res, {
    message: 'Lấy danh sách yêu cầu xuất hàng POS thành công',
    data,
  });
});

/**
 * Lấy danh sách đồng hồ Kho đã đưa ra showroom đang chờ Thu ngân đối soát
 */
export const getPosShowroomPendingChecks = asyncHandler(async (req, res) => {
  const data = await serialService.getPosShowroomPendingChecks();
  return successResponse(res, {
    message: 'Lấy danh sách đồng hồ chờ thu ngân đối soát thành công',
    data,
  });
});

/**
 * Thu ngân trả lại Serial từ quầy POS về kho (khi khách đổi ý / đổi seri khác)
 */
export const requestPosReturnToWarehouse = asyncHandler(async (req, res) => {
  const { serialId, reason } = req.body;
  const result = await serialService.requestPosReturnToWarehouse({
    serialId,
    cashierId: req.user?.id,
    cashierName: req.user?.name,
    reason,
  });
  return successResponse(res, {
    message: result.message,
    data: result,
  });
});

/**
 * Thủ kho xác nhận đã nhận lại Serial từ thu ngân và cất vào kho
 */
export const warehouseConfirmPosReturn = asyncHandler(async (req, res) => {
  const { serialId } = req.body;
  const result = await serialService.warehouseConfirmPosReturn({
    serialId,
    warehouseStaffId: req.user?.id,
    warehouseStaffName: req.user?.name,
  });
  return successResponse(res, {
    message: `Kho đã xác nhận nhận lại Serial ${result.serialNumber} và cất kho an toàn!`,
    data: result,
  });
});

/**
 * Lấy danh sách đồng hồ POS đang chờ Thủ kho thu hồi về kho
 */
export const getPosPendingReturns = asyncHandler(async (req, res) => {
  const data = await serialService.getPosPendingReturns();
  return successResponse(res, {
    message: 'Lấy danh sách đồng hồ chờ thu hồi về kho thành công',
    data,
  });
});

/**
 * Lấy chi tiết trạng thái bàn giao của 1 Serial
 */
export const getSerialStatus = asyncHandler(async (req, res) => {
  const { serialId } = req.params;
  const data = await serialService.getSerialStatusById(serialId);
  return successResponse(res, {
    message: 'Lấy trạng thái số Serial thành công',
    data,
  });
});

/**
 * Lấy danh sách các biến thể hàng đổi trả (Hàng 99%, 98%, 90%...) đang bán
 */
export const getResalePreOwnedVariants = asyncHandler(async (req, res) => {
  const data = await serialService.getResalePreOwnedVariants();
  return successResponse(res, {
    message: 'Lấy danh sách mục hàng đổi trả thành công',
    data,
  });
});

/**
 * Admin chọn serial đổi trả đưa vào mục hàng cũ (99% / 98% / 90%) với giá tự set
 */
export const assignReturnedSerialsForResale = asyncHandler(async (req, res) => {
  const { serialIds, conditionGrade, resalePrice, itemCondition } = req.body;
  const result = await serialService.assignReturnedSerialsForResale({
    serialIds,
    conditionGrade,
    resalePrice,
    itemCondition,
    adminId: req.user?.id,
  });

  return successResponse(res, {
    statusCode: 201,
    message: `Đã đưa ${result.updatedCount} chiếc vào mục Hàng ${result.resaleVariant.conditionGrade} (${result.resaleVariant.sku}) và mở bán lại!`,
    data: result,
  });
});

/**
 * Admin chỉnh sửa giá bán lại (và phân hạng) cho mục hàng cũ
 */
export const updateResaleVariantPrice = asyncHandler(async (req, res) => {
  const { variantId } = req.params;
  const { price, conditionGrade } = req.body;
  const updated = await serialService.updateResaleVariantPrice({
    variantId,
    price,
    conditionGrade,
  });

  return successResponse(res, {
    message: `Đã cập nhật giá bán cho ${updated.sku} thành ${Number(updated.price).toLocaleString('vi-VN')}đ`,
    data: updated,
  });
});





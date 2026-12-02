import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import warrantyService from '../services/warranty.service.js';

export const checkWarranty = asyncHandler(async (req, res) => {
  const { code } = req.params;
  const warranty = await warrantyService.checkWarranty(code);

  if (!warranty) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy thông tin bảo hành cho mã/serial '${code}'`,
    });
  }

  return successResponse(res, {
    message: 'Tra cứu thông tin bảo hành thành công',
    data: warranty,
  });
});

export const getAllWarranties = asyncHandler(async (req, res) => {
  const list = await warrantyService.getAllWarranties(req.query);
  return successResponse(res, {
    message: 'Lấy danh sách thẻ bảo hành điện tử thành công',
    data: list,
  });
});

export const createWarranty = asyncHandler(async (req, res) => {
  const warranty = await warrantyService.createWarranty(req.body);
  return successResponse(res, {
    statusCode: 201,
    message: 'Tạo thẻ bảo hành điện tử thành công',
    data: warranty,
  });
});

export const getClaims = asyncHandler(async (req, res) => {
  const claims = await warrantyService.getWarrantyClaims(req.query, req.user);
  return successResponse(res, {
    message: 'Lấy danh sách yêu cầu bảo hành thành công',
    data: claims,
  });
});

export const createClaim = asyncHandler(async (req, res) => {
  const isStaffOrAdmin =
    req.user?.role === 'staff' ||
    req.user?.role === 'admin' ||
    Boolean(req.user?.position);
  const staffId = isStaffOrAdmin ? req.user.id : null;
  const customerId = isStaffOrAdmin ? (req.body.customerId || null) : req.user.id;

  const payload = isStaffOrAdmin
    ? { ...req.body, staffId, customerId }
    : {
        serialNumberId: req.body.serialNumberId,
        warrantyId: req.body.warrantyId,
        issueDescription: req.body.issueDescription,
        appointmentDate: req.body.appointmentDate,
        note: req.body.note,
        staffId: null,
        customerId,
      };

  const claim = await warrantyService.createWarrantyClaim(payload);

  return successResponse(res, {
    statusCode: 201,
    message: 'Tiếp nhận xử lý bảo hành thành công',
    data: claim,
  });
});

export const updateClaimStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const claim = await warrantyService.updateClaimStatus(id, req.body);

  if (!claim) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy phiếu bảo hành ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Cập nhật tiến độ bảo hành thành công',
    data: claim,
  });
});

export const getMyWarranties = asyncHandler(async (req, res) => {
  const warranties = await warrantyService.getUserWarranties(req.user.id);
  return successResponse(res, {
    message: 'Lấy danh sách thẻ bảo hành của bạn thành công',
    data: warranties,
  });
});

export const activateWarranty = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await warrantyService.activateWarranty(id, req.user?.id, req.user?.role);
  return successResponse(res, {
    message: result.message,
    data: result.warranty,
  });
});

export default {
  checkWarranty,
  getAllWarranties,
  createWarranty,
  getClaims,
  createClaim,
  updateClaimStatus,
  getMyWarranties,
  activateWarranty,
};

import express from 'express';
import {
  checkWarranty,
  getAllWarranties,
  createWarranty,
  getMyWarranties,
  activateWarranty,
} from '../controllers/warranty.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';
import { requireFields } from '../middlewares/validate.middleware.js';

const router = express.Router();

// Tra cứu bảo hành công khai (khách tra theo serial hoặc mã thẻ)
router.get('/check/:code', checkWarranty);

// Khách hàng lấy danh sách thẻ bảo hành của chính mình
router.get('/my-warranties', verifyToken, getMyWarranties);

// Khách hàng bấm Active kích hoạt thẻ bảo hành
router.put('/:id/activate', verifyToken, activateWarranty);

// Lấy danh sách toàn bộ thẻ bảo hành điện tử (Staff / Admin)
router.get(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getAllWarranties
);

// Tạo thẻ bảo hành khi xuất xưởng/bán hàng (Staff / Admin)
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales', 'technician'),
  requireFields('serialNumberId', 'cardCode', 'startDate', 'ngayHetBaoHanh'),
  createWarranty
);

export default router;

import { Router } from 'express';
import {
  getReturns,
  getReturnById,
  getEligibleSerials,
  getExchangeSerials,
  createReturn,
  inspectReturn,
  approveReturn,
  completeReturn,
  finalizePosExchange,
} from '../controllers/orderReturn.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';

const router = Router();

// Yêu cầu xác thực tài khoản nội bộ (Admin / Staff)
router.use(verifyToken, authorizeRoles('admin', 'staff'));

// 1. Lấy danh sách phiếu đổi trả
router.get('/', getReturns);

// 2. Lấy danh sách Serial hợp lệ có thể đổi/trả từ đơn hàng
router.get('/eligible-serials/:orderId', getEligibleSerials);

// 3. Lấy danh sách Serial có sẵn trong kho để chọn đổi mẫu mới
router.get('/exchange-serials', getExchangeSerials);

// 4. Chi tiết phiếu đổi trả
router.get('/:id', getReturnById);

// 5. Bước 1: Khởi tạo phiếu đổi trả (Sale / Thu ngân / KTV / Quản lý - Kho không có quyền)
router.post('/', authorizePositions('manager', 'sales', 'cashier', 'technician'), createReturn);

// 6. Bước 2: Thẩm định kỹ thuật & tính hao mòn (Technician / Manager)
router.put('/:id/inspect', authorizePositions('manager', 'technician'), inspectReturn);

// 7. Bước 3: Phê duyệt quản lý (Manager Approval only)
router.put('/:id/approve', authorizePositions('manager'), approveReturn);

// 8. Bước 3.5: Nhân viên Sale tạo Đơn Đổi Sản Phẩm Mới tại quầy POS (POS Counter Exchange)
router.post('/:id/pos-exchange', authorizePositions('manager', 'sales'), finalizePosExchange);

// 9. Bước 4: Hoàn tất kho & hạch toán ca thu ngân (Warehouse & Cashier Completion)
router.put('/:id/complete', authorizePositions('manager', 'sales', 'warehouse'), completeReturn);

export default router;

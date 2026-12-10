import { Router } from 'express';
import {
  getCashiersList,
  openFirstShift,
  openSubsequentShift,
  confirmOpeningCash,
  adminResolveDiscrepancy,
  getCurrentShift,
  closeShift,
  getAllShifts,
  getShiftDetail,
} from '../controllers/shift.controller.js';
import {
  verifyToken,
  authorizeRoles,
  authorizePositions,
} from '../middlewares/auth.middleware.js';

const router = Router();

// Toàn bộ các API về ca thu ngân yêu cầu đăng nhập nhân viên/admin
router.use(verifyToken, authorizeRoles('admin', 'staff'));

// 0. Danh sách thu ngân phục vụ chọn phân ca
router.get('/cashiers', getCashiersList);

// 1. Lấy ca hiện tại đang mở cùng chi tiết dòng tiền (Hỗ trợ cả /current và /active-shift)
router.get('/current', getCurrentShift);
router.get('/active-shift', getCurrentShift);

// 2. Lịch sử ca làm việc & đối soát
router.get('/history', getAllShifts);
router.get('/:id', getShiftDetail);

// 3. Admin mở ca đầu tiên trong ngày (Chỉ manager/admin được phép)
router.post('/first-shift', authorizePositions('manager'), openFirstShift);

// 4. Thu ngân mở ca tiếp theo (Kế thừa tiền chốt từ ca trước)
router.post('/subsequent-shift', authorizePositions('manager', 'sales'), openSubsequentShift);

// 5. Thu ngân kiểm đếm két và xác nhận (Khớp hoặc Báo sai lệch)
router.post('/:id/confirm-cash', authorizePositions('manager', 'sales'), confirmOpeningCash);

// 6. Admin giải quyết & phê duyệt sai lệch quỹ đầu ca
router.put('/:id/resolve-discrepancy', authorizePositions('manager'), adminResolveDiscrepancy);

// 7. Thu ngân chốt ca & đóng két
router.post('/:id/close', authorizePositions('manager', 'sales'), closeShift);

export default router;


import express from 'express';
import {
  getServiceTickets,
  getServiceTicketById,
  createServiceTicket,
  updateTicketStatus,
  payServiceTicket,
  trackTicket,
} from '../controllers/serviceTicket.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';
import { requireFields } from '../middlewares/validate.middleware.js';

const router = express.Router();

// Tra cứu công khai tiến trình sửa chữa theo mã phiếu hoặc SĐT (không cần đăng nhập)
router.get('/track/:code', trackTicket);

// Lấy danh sách phiếu dịch vụ (Yêu cầu đăng nhập)
router.get('/', verifyToken, getServiceTickets);

// Lấy chi tiết một phiếu
router.get('/:id', verifyToken, getServiceTicketById);

// Lập phiếu tiếp nhận mới (Staff / Admin)
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  requireFields('customerName', 'customerPhone', 'items'),
  createServiceTicket
);

// Cập nhật tiến độ kỹ thuật (Manager / Technician)
router.put(
  '/:id/status',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'technician'),
  updateTicketStatus
);

// Thu ngân thanh toán & bàn giao máy (Chỉ Thu Ngân / Sales hoặc Admin / Manager có quyền)
router.post(
  '/:id/pay',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales', 'cashier'),
  payServiceTicket
);

export default router;

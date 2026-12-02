import express from 'express';
import {
  getAllUser,
  updateUserStatus,
  quickCreateCustomer,
  searchCustomers,
} from '../controllers/userController.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Yêu cầu đăng nhập tài khoản có role là admin hoặc staff
router.use(verifyToken);
router.use(authorizeRoles('admin', 'staff'));

// Tìm kiếm khách hàng theo từ khóa (SĐT, tên, email)
router.get('/search', searchCustomers);

// Tạo nhanh khách hàng tại quầy POS
router.post('/quick-create', quickCreateCustomer);
router.post('/', quickCreateCustomer);

// GET /api/v1/users hoặc GET /api/v1/users/user
router.get('/', getAllUser);
router.get('/user', getAllUser);

// PUT /api/v1/users/:id/status (Chỉ Quản lý / Admin)
router.put('/:id/status', authorizePositions('manager'), updateUserStatus);

export default router;

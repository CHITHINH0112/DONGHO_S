import express from 'express';
import { getUserNotifications } from '../controllers/notification.controller.js';
import { verifyToken } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Lấy toàn bộ thông báo của tài khoản đang đăng nhập (Đơn hàng, Bảo hành, Sửa chữa, Nhắc đánh giá)
router.get('/', verifyToken, getUserNotifications);

export default router;

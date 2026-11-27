import express from 'express';
import { verifyToken, authorizePositions } from '../middlewares/auth.middleware.js';
import { getSettings, updateSettings } from '../controllers/systemSetting.controller.js';

const router = express.Router();

// Lấy cài đặt hệ thống (Công khai cho toàn bộ khách hàng và nhân viên xem thông tin boutique)
router.get('/', getSettings);

// Cập nhật cài đặt hệ thống (Chỉ Admin / Manager có quyền)
router.put('/', verifyToken, authorizePositions('manager'), updateSettings);

export default router;

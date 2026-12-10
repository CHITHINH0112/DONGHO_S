import express from 'express';
import {
  getBanners,
  getBannersAdmin,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  deleteBanner,
} from '../controllers/banner.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';
import { requireFields } from '../middlewares/validate.middleware.js';

const router = express.Router();

// 1. Public route: Website lấy banners đang active & trong hạn
router.get('/', getBanners);

// 2. Admin routes: Quản lý đầy đủ danh sách, xem trước, tạo mới, chỉnh sửa, bật/tắt
router.get('/admin', verifyToken, authorizeRoles('admin', 'staff'), getBannersAdmin);
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  requireFields('title'),
  createBanner
);
router.put('/:id', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), updateBanner);
router.patch('/:id/toggle', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), toggleBannerStatus);
router.delete('/:id', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), deleteBanner);

export default router;

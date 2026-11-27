import express from 'express';
import {
  handleUploadImage,
  handleUploadMultipleImages,
  handleUploadBannerMedia,
} from '../controllers/upload.controller.js';
import { uploadSingleImage, uploadBannerMedia } from '../middlewares/upload.middleware.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = express.Router();

// 1. Tải lên 1 ảnh sản phẩm (tối đa 10MB)
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  (req, res, next) => {
    uploadSingleImage.single('image')(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message: err.message || 'Lỗi khi tải lên tệp ảnh. Dung lượng tối đa là 10MB.',
        });
      }
      next();
    });
  },
  handleUploadImage
);

// 2. Tải lên nhiều ảnh sản phẩm (tối đa 10 ảnh)
router.post(
  '/multiple',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  (req, res, next) => {
    uploadSingleImage.array('images', 10)(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message: err.message || 'Lỗi khi tải lên danh sách tệp ảnh.',
        });
      }
      next();
    });
  },
  handleUploadMultipleImages
);

// 3. Tải lên Media Banner / Video Cinema (Ảnh tới 10MB, Video tới 100MB)
router.post(
  '/media',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  (req, res, next) => {
    uploadBannerMedia.single('media')(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message:
            err.message ||
            'Lỗi khi tải lên tệp media (ảnh tối đa 10MB, video MP4/WebM tối đa 100MB).',
        });
      }
      next();
    });
  },
  handleUploadBannerMedia
);

// Alias cho video riêng biệt
router.post(
  '/video',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  (req, res, next) => {
    uploadBannerMedia.single('video')(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message: err.message || 'Lỗi khi tải lên tệp video MP4/WebM (tối đa 100MB).',
        });
      }
      next();
    });
  },
  handleUploadBannerMedia
);

export default router;

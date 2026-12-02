import express from 'express';
import {
  getProductReviews,
  getMyEligibleReviewItems,
  createReview,
  updateMyReview,
  getAdminReviews,
  moderateReview,
  deleteReview,
} from '../controllers/review.controller.js';
import { handleUploadReviewImages } from '../controllers/upload.controller.js';
import { uploadReviewImages } from '../middlewares/upload.middleware.js';
import {
  verifyToken,
  optionalToken,
  authorizeRoles,
  authorizePositions,
} from '../middlewares/auth.middleware.js';

const router = express.Router();

// 1. Admin: Lấy toàn bộ đánh giá để duyệt & phản hồi
router.get(
  '/admin',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  getAdminReviews
);

// 2. Customer: Lấy các đơn hàng/sản phẩm đủ điều kiện đánh giá
router.get('/my-eligible', verifyToken, getMyEligibleReviewItems);

// 3. Customer: Tải lên ảnh thực tế khi đánh giá (tối đa 4 ảnh, 5MB/ảnh, lưu riêng uploads/reviews)
router.post(
  '/upload-images',
  verifyToken,
  (req, res, next) => {
    uploadReviewImages.array('images', 4)(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message: err.message || 'Lỗi tải ảnh đánh giá (tối đa 4 ảnh, mỗi ảnh dưới 5MB).',
        });
      }
      next();
    });
  },
  handleUploadReviewImages
);

// 4. Public (+ optionalToken để kèm review đang chờ của chính user): Đánh giá theo sản phẩm
router.get('/product/:productId', optionalToken, getProductReviews);

// 5. Customer: Tạo mới hoặc sửa đánh giá
router.post('/', verifyToken, createReview);
router.put('/:id', verifyToken, updateMyReview);

// 6. Admin: Duyệt / Ẩn / Trả lời / Xóa đánh giá
router.put(
  '/:id/moderate',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  moderateReview
);

router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  deleteReview
);

export default router;

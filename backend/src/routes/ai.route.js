import express from 'express';
import multer from 'multer';
import {
  chatWithAdvisor,
  chatWithImage,
  generateBannerCopy,
  searchWatchImages,
  proxyExternalImage,
  syncVectorStore,
} from '../controllers/ai.controller.js';
import { verifyToken, optionalToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = express.Router();

const uploadChatImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF'));
  },
});

const aiRateWindow = new Map();
const aiRateLimiter = (req, res, next) => {
  const key = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const now = Date.now();
  const entry = aiRateWindow.get(key) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count += 1;
  aiRateWindow.set(key, entry);
  if (entry.count > 20) {
    return res.status(429).json({
      success: false,
      message: 'Quý khách đang gửi quá nhiều yêu cầu AI. Vui lòng thử lại sau 1 phút.',
    });
  }
  return next();
};

// Public AI chat endpoint (optionalToken để hỗ trợ tra cứu đơn hàng/voucher nếu đã đăng nhập)
router.post('/chat', aiRateLimiter, optionalToken, chatWithAdvisor);

// Tìm kiếm & tư vấn đồng hồ bằng hình ảnh (Gemini Vision + Pinecone)
router.post('/chat-image', aiRateLimiter, optionalToken, uploadChatImage.single('image'), chatWithImage);

// Admin/Staff endpoint to manually re-sync catalog vectors to Pinecone
router.post('/sync', verifyToken, authorizeRoles('admin', 'staff'), syncVectorStore);

// Admin/Staff: AI tạo nội dung quảng cáo cho Banner Studio
router.post(
  '/banner-copy',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  uploadChatImage.single('image'),
  generateBannerCopy
);

// Admin/Staff: Tìm ảnh đồng hồ trên Internet qua Serper Google Images
router.post('/search-images', verifyToken, authorizeRoles('admin', 'staff'), searchWatchImages);

// Admin/Staff: Proxy ảnh ngoài về để vẽ lên Canvas không lỗi CORS
router.get('/proxy-image', verifyToken, authorizeRoles('admin', 'staff'), proxyExternalImage);

export default router;

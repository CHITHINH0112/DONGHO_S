import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Thư mục ảnh sản phẩm
const productUploadDir = path.resolve(__dirname, '../../uploads/products');
if (!fs.existsSync(productUploadDir)) {
  fs.mkdirSync(productUploadDir, { recursive: true });
}

// 2. Thư mục banner & video đa phương tiện
const bannerUploadDir = path.resolve(__dirname, '../../uploads/banners');
if (!fs.existsSync(bannerUploadDir)) {
  fs.mkdirSync(bannerUploadDir, { recursive: true });
}

// 3. Thư mục ảnh đánh giá thực tế từ khách hàng (tách riêng khỏi kho/sản phẩm)
const reviewUploadDir = path.resolve(__dirname, '../../uploads/reviews');
if (!fs.existsSync(reviewUploadDir)) {
  fs.mkdirSync(reviewUploadDir, { recursive: true });
}

// Storage sản phẩm
const productStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, productUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .substring(0, 30);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e5)}`;
    cb(null, `watch-${cleanName}-${uniqueSuffix}${ext}`);
  },
});

const imageFileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg'];
  if (allowedMimes.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error('Chỉ chấp nhận các tệp định dạng ảnh (JPEG, JPG, PNG, WEBP, GIF)!'), false);
  }
};

export const uploadSingleImage = multer({
  storage: productStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

// Storage Banner & Video
const bannerStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, bannerUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .substring(0, 30);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e5)}`;
    const isVideo = file.mimetype.startsWith('video/');
    const prefix = isVideo ? 'video-banner' : 'banner';
    cb(null, `${prefix}-${cleanName}-${uniqueSuffix}${ext}`);
  },
});

const mediaFileFilter = (req, file, cb) => {
  const allowedImageMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg'];
  const allowedVideoMimes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];
  const mime = file.mimetype.toLowerCase();

  if (allowedImageMimes.includes(mime) || allowedVideoMimes.includes(mime)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        'Định dạng tệp không hợp lệ! Chỉ chấp nhận ảnh (JPEG, PNG, WEBP, GIF) hoặc video (MP4, WebM, MOV).'
      ),
      false
    );
  }
};

export const uploadBannerMedia = multer({
  storage: bannerStorage,
  fileFilter: mediaFileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // Tối đa 100MB cho video / ảnh chất lượng cao
  },
});

// Storage ảnh đánh giá khách hàng (giới hạn 5MB/ảnh)
const reviewStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, reviewUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanName = path
      .basename(file.originalname, ext)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .substring(0, 24);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e5)}`;
    cb(null, `review-${cleanName}-${uniqueSuffix}${ext}`);
  },
});

export const uploadReviewImages = multer({
  storage: reviewStorage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // Tối đa 5MB mỗi ảnh
  },
});

export default uploadSingleImage;

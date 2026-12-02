import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

export const handleUploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng đính kèm tệp hình ảnh hợp lệ (dưới 10MB).',
    });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const relativePath = `/uploads/products/${req.file.filename}`;
  const fullUrl = `${baseUrl}${relativePath}`;

  return successResponse(res, {
    statusCode: 201,
    message: 'Tải lên hình ảnh thành công',
    data: {
      url: fullUrl,
      relativePath,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
    },
  });
});

export const handleUploadMultipleImages = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng đính kèm ít nhất một tệp hình ảnh hợp lệ.',
    });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const filesData = req.files.map((file) => {
    const relativePath = `/uploads/products/${file.filename}`;
    const fullUrl = `${baseUrl}${relativePath}`;
    return {
      url: fullUrl,
      relativePath,
      filename: file.filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  });

  return successResponse(res, {
    statusCode: 201,
    message: `Đã tải lên thành công ${filesData.length} hình ảnh`,
    data: filesData,
  });
});

export const handleUploadBannerMedia = asyncHandler(async (req, res) => {
  if (!req.file) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng đính kèm tệp hình ảnh hoặc video hợp lệ (ảnh tối đa 10MB, video tối đa 100MB).',
    });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const relativePath = `/uploads/banners/${req.file.filename}`;
  const fullUrl = `${baseUrl}${relativePath}`;
  const isVideo = req.file.mimetype.startsWith('video/');

  return successResponse(res, {
    statusCode: 201,
    message: isVideo ? 'Tải lên video clip thành công' : 'Tải lên hình ảnh banner thành công',
    data: {
      url: fullUrl,
      relativePath,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      mediaType: isVideo ? 'video' : 'image',
    },
  });
});

export const handleUploadReviewImages = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return errorResponse(res, {
      statusCode: 400,
      message: 'Vui lòng chọn ít nhất 1 ảnh hợp lệ (JPEG, PNG, WEBP, tối đa 5MB/ảnh).',
    });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const filesData = req.files.map((file) => {
    const relativePath = `/uploads/reviews/${file.filename}`;
    return {
      url: `${baseUrl}${relativePath}`,
      relativePath,
      filename: file.filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  });

  return successResponse(res, {
    statusCode: 201,
    message: `Đã tải lên ${filesData.length} ảnh đánh giá thành công`,
    data: filesData,
  });
});

export default {
  handleUploadImage,
  handleUploadMultipleImages,
  handleUploadBannerMedia,
  handleUploadReviewImages,
};

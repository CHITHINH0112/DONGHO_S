import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import reviewService from '../services/review.service.js';

export const getProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const result = await reviewService.getProductReviews(productId, req.query, req.user);

  return successResponse(res, {
    message: 'Lấy danh sách đánh giá sản phẩm thành công',
    data: result.reviews,
    meta: {
      summary: result.summary,
      myReviews: result.myReviews,
      pagination: result.pagination,
    },
  });
});

export const getMyEligibleReviewItems = asyncHandler(async (req, res) => {
  const { productId } = req.query;
  const items = await reviewService.getMyEligibleReviewItems(req.user.id, productId || null);

  return successResponse(res, {
    message: 'Lấy danh sách sản phẩm đủ điều kiện đánh giá thành công',
    data: items,
  });
});

export const createReview = asyncHandler(async (req, res) => {
  const { orderItemId, rating, title, comment, images } = req.body;
  const review = await reviewService.createReview({
    userId: req.user.id,
    orderItemId,
    rating,
    title,
    comment,
    images,
  });

  return successResponse(res, {
    statusCode: 201,
    message: 'Gửi đánh giá thành công! Đánh giá đang chờ Quản trị viên kiểm duyệt.',
    data: review,
  });
});

export const updateMyReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { rating, title, comment, images } = req.body;
  const updated = await reviewService.updateMyReview({
    reviewId: id,
    userId: req.user.id,
    rating,
    title,
    comment,
    images,
  });

  return successResponse(res, {
    message: 'Đã cập nhật đánh giá! Đánh giá sẽ hiển thị lại sau khi Quản trị viên duyệt.',
    data: updated,
  });
});

export const getAdminReviews = asyncHandler(async (req, res) => {
  const result = await reviewService.getAdminReviews(req.query);
  return successResponse(res, {
    message: 'Lấy danh sách quản lý đánh giá thành công',
    data: result.reviews,
    meta: {
      stats: result.stats,
      pagination: result.pagination,
    },
  });
});

export const moderateReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, adminReply } = req.body;
  const updated = await reviewService.moderateReview({
    reviewId: id,
    adminId: req.user?.id,
    status,
    adminReply,
  });

  return successResponse(res, {
    message: 'Đã cập nhật kiểm duyệt & phản hồi đánh giá thành công',
    data: updated,
  });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await reviewService.deleteReview(id);
  if (!deleted) {
    return errorResponse(res, {
      statusCode: 404,
      message: `Không tìm thấy đánh giá ID '${id}'`,
    });
  }

  return successResponse(res, {
    message: 'Đã xóa đánh giá thành công',
  });
});

export default {
  getProductReviews,
  getMyEligibleReviewItems,
  createReview,
  updateMyReview,
  getAdminReviews,
  moderateReview,
  deleteReview,
};

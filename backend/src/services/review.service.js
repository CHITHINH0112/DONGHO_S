import { Op } from 'sequelize';
import { emitAdminEvent } from './realtime.service.js';
import {
  sequelize,
  ProductReview,
  Product,
  ProductVariant,
  ProductVariantImage,
  Order,
  OrderItem,
  User,
  Admin,
} from '../models/index.js';

const reviewIncludeConfig = [
  {
    model: User,
    as: 'user',
    attributes: ['id', 'name', 'email'],
  },
  {
    model: ProductVariant,
    as: 'variant',
    attributes: ['id', 'sku', 'mauMatSo', 'mauDayDeo', 'mauNieng', 'conditionGrade'],
  },
  {
    model: Product,
    as: 'product',
    attributes: ['id', 'name', 'slug', 'imageUrl'],
  },
  {
    model: Order,
    as: 'order',
    attributes: ['id', 'orderCode', 'createdAt'],
  },
  {
    model: Admin,
    as: 'replyAdmin',
    attributes: ['id', 'name', 'staffCode'],
  },
];

/**
 * Lấy thống kê & danh sách đánh giá công khai (chỉ approved) cho trang chi tiết sản phẩm
 */
export const getProductReviews = async (productId, query = {}, reqUser = null) => {
  const numericProductId = Number(productId);
  if (!Number.isInteger(numericProductId) || numericProductId <= 0) {
    throw new Error('Mã sản phẩm không hợp lệ.');
  }

  const {
    rating,
    hasImages,
    variantId,
    sort = 'newest',
    page = 1,
    limit = 10,
  } = query;

  const where = {
    productId: numericProductId,
    status: 'approved',
  };

  if (rating && Number(rating) >= 1 && Number(rating) <= 5) {
    where.rating = Number(rating);
  }
  if (variantId && Number(variantId) > 0) {
    where.variantId = Number(variantId);
  }
  if (hasImages === 'true' || hasImages === true) {
    where[Op.and] = [
      sequelize.where(sequelize.fn('JSON_LENGTH', sequelize.col('ProductReview.images')), {
        [Op.gt]: 0,
      }),
    ];
  }

  let orderClause = [['createdAt', 'DESC'], ['id', 'DESC']];
  if (sort === 'highest') {
    orderClause = [['rating', 'DESC'], ['createdAt', 'DESC']];
  } else if (sort === 'lowest') {
    orderClause = [['rating', 'ASC'], ['createdAt', 'DESC']];
  }

  const offset = (Number(page) - 1) * Number(limit);

  const [listResult, breakdownRows] = await Promise.all([
    ProductReview.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name'],
        },
        {
          model: ProductVariant,
          as: 'variant',
          attributes: ['id', 'sku', 'mauMatSo', 'mauDayDeo', 'mauNieng', 'conditionGrade'],
        },
        {
          model: Admin,
          as: 'replyAdmin',
          attributes: ['id', 'name'],
        },
      ],
      order: orderClause,
      limit: Number(limit),
      offset,
    }),
    ProductReview.findAll({
      where: { productId: numericProductId, status: 'approved' },
      attributes: [
        'rating',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: ['rating'],
      raw: true,
    }),
  ]);

  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let totalApproved = 0;
  let weightedSum = 0;

  breakdownRows.forEach((row) => {
    const r = Number(row.rating);
    const c = Number(row.count) || 0;
    if (r >= 1 && r <= 5) {
      breakdown[r] = c;
      totalApproved += c;
      weightedSum += r * c;
    }
  });

  const averageRating =
    totalApproved > 0 ? Number((weightedSum / totalApproved).toFixed(1)) : 0;

  // Nếu user đã đăng nhập, trả về luôn đánh giá của chính user (kể cả đang pending/hidden)
  let myReviews = [];
  if (reqUser?.id) {
    myReviews = await ProductReview.findAll({
      where: {
        productId: numericProductId,
        userId: reqUser.id,
      },
      include: [
        {
          model: ProductVariant,
          as: 'variant',
          attributes: ['id', 'sku', 'mauMatSo', 'conditionGrade'],
        },
      ],
      order: [['id', 'DESC']],
    });
  }

  return {
    reviews: listResult.rows,
    summary: {
      averageRating,
      totalReviews: totalApproved,
      breakdown,
    },
    myReviews,
    pagination: {
      totalItems: listResult.count,
      totalPages: Math.ceil(listResult.count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

/**
 * Lấy danh sách các sản phẩm khách hàng đã mua (orderStatus = 'completed') kèm trạng thái đã đánh giá / chưa đánh giá
 */
export const getMyEligibleReviewItems = async (userId, productId = null) => {
  const variantInclude = {
    model: ProductVariant,
    as: 'variant',
    where: productId ? { productId: Number(productId) } : undefined,
    required: Boolean(productId),
    include: [
      {
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'slug', 'imageUrl'],
      },
      {
        model: ProductVariantImage,
        as: 'images',
      },
    ],
  };

  const items = await OrderItem.findAll({
    include: [
      {
        model: Order,
        as: 'order',
        where: {
          userId,
          orderStatus: 'completed',
        },
        attributes: ['id', 'orderCode', 'createdAt', 'orderStatus'],
      },
      variantInclude,
      {
        model: ProductReview,
        as: 'review',
        required: false,
      },
    ],
    order: [['id', 'DESC']],
  });

  return items;
};

/**
 * Khách hàng tạo đánh giá mới (mặc định status = 'pending' chờ Admin duyệt)
 */
export const createReview = async ({ userId, orderItemId, rating, title, comment, images }) => {
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new Error('Điểm đánh giá phải là số nguyên từ 1 đến 5 sao.');
  }

  const numericItemId = Number(orderItemId);
  if (!Number.isInteger(numericItemId) || numericItemId <= 0) {
    throw new Error('Vui lòng chọn sản phẩm trong đơn hàng hợp lệ để đánh giá.');
  }

  const orderItem = await OrderItem.findByPk(numericItemId, {
    include: [
      {
        model: Order,
        as: 'order',
      },
      {
        model: ProductVariant,
        as: 'variant',
      },
    ],
  });

  if (!orderItem || !orderItem.order) {
    throw new Error('Không tìm thấy thông tin sản phẩm trong đơn hàng.');
  }

  if (Number(orderItem.order.userId) !== Number(userId)) {
    const err = new Error('Bạn chỉ có thể đánh giá sản phẩm từ đơn hàng của chính tài khoản mình.');
    err.statusCode = 403;
    throw err;
  }

  if (orderItem.order.orderStatus !== 'completed') {
    throw new Error('Chỉ có thể đánh giá sau khi đơn hàng đã được giao thành công (Hoàn tất).');
  }

  const existing = await ProductReview.findOne({
    where: { orderItemId: numericItemId },
  });
  if (existing) {
    throw new Error('Bạn đã gửi đánh giá cho sản phẩm này trong đơn hàng rồi.');
  }

  const cleanImages = Array.isArray(images)
    ? images
        .filter((u) => typeof u === 'string' && u.trim() !== '')
        .map((u) => u.trim())
        .slice(0, 4)
    : [];

  const review = await ProductReview.create({
    productId: orderItem.variant.productId,
    variantId: orderItem.variantId,
    orderId: orderItem.orderId,
    orderItemId: orderItem.id,
    userId,
    rating: numericRating,
    title: title ? String(title).trim().slice(0, 150) : null,
    comment: comment ? String(comment).trim() : null,
    images: cleanImages,
    isVerifiedPurchase: true,
    status: 'pending', // Chờ Admin kiểm duyệt trước khi hiển thị công khai
  });

  emitAdminEvent({
    topic: 'reviews',
    action: 'created',
    entityId: review.id,
    summary: `Khách hàng vừa gửi đánh giá mới (${numericRating} sao) cần kiểm duyệt`,
    positions: ['sales'],
  });

  return await ProductReview.findByPk(review.id, {
    include: reviewIncludeConfig,
  });
};

/**
 * Khách hàng chỉnh sửa đánh giá của chính mình (chuyển lại chờ duyệt nếu đã chỉnh sửa)
 */
export const updateMyReview = async ({ reviewId, userId, rating, title, comment, images }) => {
  const review = await ProductReview.findByPk(reviewId);
  if (!review) {
    throw new Error('Không tìm thấy đánh giá để cập nhật.');
  }
  if (Number(review.userId) !== Number(userId)) {
    const err = new Error('Bạn không có quyền chỉnh sửa đánh giá này.');
    err.statusCode = 403;
    throw err;
  }

  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new Error('Điểm đánh giá phải từ 1 đến 5 sao.');
  }

  const cleanImages = Array.isArray(images)
    ? images
        .filter((u) => typeof u === 'string' && u.trim() !== '')
        .map((u) => u.trim())
        .slice(0, 4)
    : review.images;

  await review.update({
    rating: numericRating,
    title: title !== undefined ? (title ? String(title).trim().slice(0, 150) : null) : review.title,
    comment: comment !== undefined ? (comment ? String(comment).trim() : null) : review.comment,
    images: cleanImages,
    status: 'pending', // Đưa về trạng thái chờ Admin duyệt lại sau chỉnh sửa
    editedAt: new Date(),
    updatedAt: new Date(),
  });

  emitAdminEvent({
    topic: 'reviews',
    action: 'updated_by_customer',
    entityId: review.id,
    summary: `Khách hàng vừa cập nhật đánh giá #${review.id} (chờ duyệt lại)`,
    positions: ['sales'],
  });

  return await ProductReview.findByPk(review.id, {
    include: reviewIncludeConfig,
  });
};

/**
 * Admin: Lấy danh sách toàn bộ đánh giá (chờ duyệt, đã duyệt, đã ẩn)
 */
export const getAdminReviews = async (query = {}) => {
  const {
    status = 'all',
    rating,
    productId,
    search,
    page = 1,
    limit = 20,
  } = query;

  const where = {};
  if (status && status !== 'all') {
    where.status = status;
  }
  if (rating && rating !== 'all') {
    where.rating = Number(rating);
  }
  if (productId) {
    where.productId = Number(productId);
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    where[Op.or] = [
      { title: { [Op.like]: q } },
      { comment: { [Op.like]: q } },
      { '$user.name$': { [Op.like]: q } },
      { '$product.name$': { [Op.like]: q } },
      { '$order.order_code$': { [Op.like]: q } },
    ];
  }

  const offset = (Number(page) - 1) * Number(limit);

  const [listResult, statusCounts, avgRow] = await Promise.all([
    ProductReview.findAndCountAll({
      where,
      include: reviewIncludeConfig,
      order: [
        [sequelize.literal("CASE WHEN ProductReview.status = 'pending' THEN 0 WHEN ProductReview.status = 'approved' THEN 1 ELSE 2 END"), 'ASC'],
        ['createdAt', 'DESC'],
      ],
      limit: Number(limit),
      offset,
      subQuery: false,
    }),
    ProductReview.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      group: ['status'],
      raw: true,
    }),
    ProductReview.findOne({
      attributes: [[sequelize.fn('AVG', sequelize.col('rating')), 'avg']],
      where: { status: 'approved' },
      raw: true,
    }),
  ]);

  const stats = {
    total: 0,
    pending: 0,
    approved: 0,
    hidden: 0,
    avgRating: avgRow?.avg ? Number(Number(avgRow.avg).toFixed(1)) : 0,
  };

  statusCounts.forEach((sc) => {
    const c = Number(sc.count) || 0;
    stats.total += c;
    if (sc.status === 'pending') stats.pending = c;
    if (sc.status === 'approved') stats.approved = c;
    if (sc.status === 'hidden') stats.hidden = c;
  });

  return {
    reviews: listResult.rows,
    stats,
    pagination: {
      totalItems: listResult.count,
      totalPages: Math.ceil(listResult.count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

/**
 * Admin: Duyệt / Ẩn đánh giá và Gửi phản hồi chính thức
 */
export const moderateReview = async ({ reviewId, adminId, status, adminReply }) => {
  const review = await ProductReview.findByPk(reviewId);
  if (!review) {
    throw new Error(`Không tìm thấy đánh giá ID '${reviewId}'.`);
  }

  const updates = { updatedAt: new Date() };
  if (status && ['pending', 'approved', 'hidden'].includes(status)) {
    updates.status = status;
  }

  if (adminReply !== undefined) {
    const trimmedReply = adminReply ? String(adminReply).trim() : null;
    updates.adminReply = trimmedReply;
    updates.adminRepliedBy = trimmedReply ? adminId : null;
    updates.adminRepliedAt = trimmedReply ? new Date() : null;
  }

  await review.update(updates);

  emitAdminEvent({
    topic: 'reviews',
    action: 'moderated',
    entityId: review.id,
    summary: `Đánh giá #${review.id} đã được cập nhật trạng thái (${updates.status || review.status})`,
    positions: ['sales'],
    actorAdminId: Number(adminId),
  });

  return await ProductReview.findByPk(review.id, {
    include: reviewIncludeConfig,
  });
};

export const deleteReview = async (reviewId) => {
  const review = await ProductReview.findByPk(reviewId);
  if (!review) return null;
  await review.destroy();

  emitAdminEvent({
    topic: 'reviews',
    action: 'deleted',
    entityId: Number(reviewId),
    summary: `Đánh giá #${reviewId} đã bị xóa`,
    positions: ['sales'],
  });

  return true;
};

export default {
  getProductReviews,
  getMyEligibleReviewItems,
  createReview,
  updateMyReview,
  getAdminReviews,
  moderateReview,
  deleteReview,
};

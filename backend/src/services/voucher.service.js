import { Op } from 'sequelize';
import { emitAdminEvent } from './realtime.service.js';
import {
  sequelize,
  Voucher,
  UserVoucher,
  MemberTier,
  User,
  Order,
  OrderVoucher,
} from '../models/index.js';

/**
 * Luồng 2: Thu thập mã (Ví Voucher) với Khóa dòng FOR UPDATE chống Race Condition
 */
export const claimVoucher = async (userId, voucherId) => {
  return await sequelize.transaction(async (t) => {
    // 1. Khóa dòng voucher để kiểm tra số lượng chính xác tuyệt đối (FOR UPDATE)
    const voucher = await Voucher.findByPk(voucherId, {
      lock: t.LOCK.UPDATE,
      transaction: t,
    });

    if (!voucher) {
      const error = new Error('Mã giảm giá không tồn tại');
      error.statusCode = 404;
      throw error;
    }

    if (voucher.status !== 'active') {
      const error = new Error('Mã giảm giá hiện đang tạm khóa hoặc không hoạt động');
      error.statusCode = 400;
      throw error;
    }

    const now = new Date();
    if (new Date(voucher.startDate) > now) {
      const error = new Error('Chiến dịch khuyến mãi chưa bắt đầu');
      error.statusCode = 400;
      throw error;
    }

    if (new Date(voucher.endDate) < now) {
      const error = new Error('Mã giảm giá đã hết hạn sử dụng');
      error.statusCode = 400;
      throw error;
    }

    // Kiểm tra giới hạn số lượt phát hành/sử dụng chung
    if (voucher.usageLimit > 0 && voucher.usedCount >= voucher.usageLimit) {
      const error = new Error('Mã giảm giá đã hết lượt phát hành / sử dụng');
      error.statusCode = 400;
      throw error;
    }

    // 2. Kiểm tra khách hàng đã lưu mã này chưa (UNIQUE constraint user_id, voucher_id)
    const existingUserVoucher = await UserVoucher.findOne({
      where: {
        userId,
        voucherId,
      },
      transaction: t,
    });

    if (existingUserVoucher) {
      if (existingUserVoucher.status === 'used') {
        const error = new Error('Bạn đã sử dụng mã giảm giá này rồi');
        error.statusCode = 400;
        throw error;
      }
      const error = new Error('Bạn đã lưu mã giảm giá này vào ví rồi');
      error.statusCode = 400;
      throw error;
    }

    // 3. Kiểm tra hạng thành viên tối thiểu nếu voucher yêu cầu
    if (voucher.requiredTierId) {
      const user = await User.findByPk(userId, {
        include: [{ model: MemberTier, as: 'tier' }],
        transaction: t,
      });

      const userTierId = user ? user.tierId || 1 : 1;
      const requiredTier = await MemberTier.findByPk(voucher.requiredTierId, { transaction: t });
      const userTier = await MemberTier.findByPk(userTierId, { transaction: t });

      if (requiredTier && userTier && Number(userTier.minSpending) < Number(requiredTier.minSpending)) {
        const error = new Error(`Mã giảm giá này chỉ dành riêng cho thành viên đạt hạng ${requiredTier.name} trở lên`);
        error.statusCode = 403;
        throw error;
      }
    }

    // 4. Lưu bản ghi vào user_vouchers với trạng thái 'saved'
    const userVoucher = await UserVoucher.create(
      {
        userId,
        voucherId,
        status: 'saved',
        savedAt: new Date(),
      },
      { transaction: t }
    );

    return {
      message: 'Lưu mã giảm giá vào ví thành công',
      userVoucher,
      voucher,
    };
  });
};

/**
 * Tính toán số tiền được giảm từ Voucher
 */
export const calculateDiscount = (voucher, subtotal) => {
  const numSubtotal = Number(subtotal) || 0;
  let discount = 0;

  if (voucher.discountType === 'percent') {
    discount = (numSubtotal * Number(voucher.discountValue)) / 100;
    if (voucher.maxDiscountAmount && Number(voucher.maxDiscountAmount) > 0) {
      discount = Math.min(discount, Number(voucher.maxDiscountAmount));
    }
  } else {
    // Fixed amount
    discount = Math.min(numSubtotal, Number(voucher.discountValue));
  }

  return Math.round(discount);
};

/**
 * Luồng 2: Lấy Ví Voucher của khách & kiểm tra điều kiện sáng/mờ cho Checkout
 */
export const getUserWalletVouchers = async (userId, { channel = 'online', subtotal = 0 } = {}) => {
  const user = await User.findByPk(userId, {
    include: [{ model: MemberTier, as: 'tier' }],
  });

  const userTier = user ? user.tier : null;
  const userTierSpending = userTier ? Number(userTier.minSpending) : 0;
  const numSubtotal = Number(subtotal) || 0;
  const now = new Date();

  const userVouchers = await UserVoucher.findAll({
    where: {
      userId,
      status: 'saved',
    },
    include: [
      {
        model: Voucher,
        as: 'voucher',
        include: [{ model: MemberTier, as: 'requiredTier' }],
      },
    ],
    order: [['savedAt', 'DESC']],
  });

  return userVouchers.map((uv) => {
    const v = uv.voucher;
    if (!v) return null;

    let isApplicable = true;
    let inapplicableReason = '';

    if (v.status !== 'active') {
      isApplicable = false;
      inapplicableReason = 'Mã hiện đang tạm khóa';
    } else if (new Date(v.startDate) > now) {
      isApplicable = false;
      inapplicableReason = 'Chưa đến thời gian áp dụng';
    } else if (new Date(v.endDate) < now) {
      isApplicable = false;
      inapplicableReason = 'Mã đã hết hạn sử dụng';
    } else if (v.applicableChannel !== 'all' && v.applicableChannel !== channel) {
      isApplicable = false;
      inapplicableReason = `Chỉ áp dụng cho kênh mua sắm ${v.applicableChannel === 'offline' ? 'tại cửa hàng' : 'trực tuyến'}`;
    } else if (v.requiredTier && Number(v.requiredTier.minSpending) > userTierSpending) {
      isApplicable = false;
      inapplicableReason = `Chỉ dành riêng cho thành viên hạng ${v.requiredTier.name}`;
    } else if (numSubtotal < Number(v.minOrderValue)) {
      isApplicable = false;
      const diff = Number(v.minOrderValue) - numSubtotal;
      inapplicableReason = `Cần mua thêm ${diff.toLocaleString('vi-VN')}₫ để áp dụng (Đơn tối thiểu ${Number(v.minOrderValue).toLocaleString('vi-VN')}₫)`;
    } else if (v.usageLimit > 0 && v.usedCount >= v.usageLimit) {
      isApplicable = false;
      inapplicableReason = 'Mã đã hết lượt dùng chung';
    }

    const estimatedDiscount = isApplicable ? calculateDiscount(v, numSubtotal) : 0;

    return {
      userVoucherId: uv.id,
      voucherId: v.id,
      code: v.code,
      discountType: v.discountType,
      discountValue: Number(v.discountValue),
      minOrderValue: Number(v.minOrderValue),
      maxDiscountAmount: v.maxDiscountAmount ? Number(v.maxDiscountAmount) : null,
      startDate: v.startDate,
      endDate: v.endDate,
      applicableChannel: v.applicableChannel,
      requiredTierName: v.requiredTier ? v.requiredTier.name : 'Tất cả thành viên',
      isApplicable,
      inapplicableReason,
      estimatedDiscount,
      savedAt: uv.savedAt,
    };
  }).filter(Boolean);
};

/**
 * Luồng 2: Xác thực & Tính toán Voucher hợp lệ cho đơn hàng
 */
export const validateVoucherForOrder = async ({ voucherId, userId, subtotal, channel = 'online', transaction = null }) => {
  const voucher = await Voucher.findByPk(voucherId, {
    include: [{ model: MemberTier, as: 'requiredTier' }],
    transaction,
  });

  if (!voucher) {
    const error = new Error('Mã giảm giá không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  if (voucher.status !== 'active') {
    const error = new Error('Mã giảm giá đang tạm khóa hoặc không hoạt động');
    error.statusCode = 400;
    throw error;
  }

  const now = new Date();
  if (new Date(voucher.startDate) > now || new Date(voucher.endDate) < now) {
    const error = new Error('Mã giảm giá đã hết hạn hoặc chưa đến ngày áp dụng');
    error.statusCode = 400;
    throw error;
  }

  if (voucher.applicableChannel !== 'all' && voucher.applicableChannel !== channel) {
    const error = new Error(`Mã giảm giá chỉ áp dụng cho kênh ${voucher.applicableChannel}`);
    error.statusCode = 400;
    throw error;
  }

  const numSubtotal = Number(subtotal) || 0;
  if (numSubtotal < Number(voucher.minOrderValue)) {
    const error = new Error(`Đơn hàng chưa đạt giá trị tối thiểu ${Number(voucher.minOrderValue).toLocaleString('vi-VN')}₫`);
    error.statusCode = 400;
    throw error;
  }

  if (voucher.usageLimit > 0 && voucher.usedCount >= voucher.usageLimit) {
    const error = new Error('Mã giảm giá đã hết lượt sử dụng chung');
    error.statusCode = 400;
    throw error;
  }

  // Chống gian lận: Mỗi khách hàng chỉ được dùng 1 mã voucher đúng 1 lần
  if (userId) {
    const existingOrderUsage = await OrderVoucher.findOne({
      where: { voucherId: voucher.id },
      include: [
        {
          model: Order,
          as: 'order',
          where: {
            userId,
            orderStatus: { [Op.ne]: 'cancelled' },
          },
        },
      ],
      transaction,
    });

    if (existingOrderUsage) {
      const error = new Error(
        `Bạn đã sử dụng mã giảm giá "${voucher.code}" cho đơn hàng #${existingOrderUsage.orderId}. Mỗi tài khoản chỉ được áp dụng mã này 1 lần duy nhất.`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // Nếu có userId, kiểm tra hạng thành viên
  if (userId && voucher.requiredTierId) {
    const user = await User.findByPk(userId, {
      include: [{ model: MemberTier, as: 'tier' }],
      transaction,
    });
    const userTierSpending = user && user.tier ? Number(user.tier.minSpending) : 0;
    const reqSpending = voucher.requiredTier ? Number(voucher.requiredTier.minSpending) : 0;

    if (userTierSpending < reqSpending) {
      const error = new Error(`Mã giảm giá này chỉ dành cho thành viên hạng ${voucher.requiredTier.name}`);
      error.statusCode = 403;
      throw error;
    }
  }

  const discountAmount = calculateDiscount(voucher, numSubtotal);

  return {
    voucher,
    discountAmount,
    newTotal: Math.max(0, numSubtotal - discountAmount),
  };
};

/**
 * Luồng 3: Offline POS - Tự động gợi ý Voucher (Auto-Suggest)
 * Tìm kiếm khách theo SĐT, đối chiếu hạng và tổng tiền, trả về các mã Offline tốt nhất
 */
export const suggestVouchersForPOS = async ({ phone, subtotal = 0 }) => {
  const numSubtotal = Number(subtotal) || 0;
  let user = null;
  let userTier = null;

  if (phone) {
    user = await User.findOne({
      where: { phone },
      include: [{ model: MemberTier, as: 'tier' }],
    });
    if (user) {
      userTier = user.tier;
    }
  }

  // Nếu không có hạng hoặc khách mới, lấy hạng mặc định (Tier 1)
  if (!userTier) {
    userTier = await MemberTier.findByPk(1) || {
      id: 1,
      name: 'Thành viên Mới',
      minSpending: 0,
      discountPercent: 0,
    };
  }

  const userTierSpending = Number(userTier.minSpending || 0);
  const now = new Date();

  // Quét kho vouchers chỉ lấy các mã cho phép offline hoặc all
  const availableVouchers = await Voucher.findAll({
    where: {
      status: 'active',
      applicableChannel: { [Op.in]: ['offline', 'all'] },
      startDate: { [Op.lte]: now },
      endDate: { [Op.gte]: now },
    },
    include: [{ model: MemberTier, as: 'requiredTier' }],
    order: [['discountValue', 'DESC']],
  });

  const eligibleVouchers = [];
  const otherVouchers = [];

  for (const v of availableVouchers) {
    // Chống gian lận: Kiểm tra xem khách hàng này đã từng sử dụng voucher này trong đơn hàng trước đó chưa
    let alreadyUsed = false;
    let usedInOrderCode = null;
    if (user) {
      const existingUsage = await OrderVoucher.findOne({
        where: { voucherId: v.id },
        include: [
          {
            model: Order,
            as: 'order',
            where: {
              userId: user.id,
              orderStatus: { [Op.ne]: 'cancelled' },
            },
          },
        ],
      });
      if (existingUsage) {
        alreadyUsed = true;
        usedInOrderCode = existingUsage.orderId;
      }
    }

    const reqSpending = v.requiredTier ? Number(v.requiredTier.minSpending) : 0;
    const isTierMet = userTierSpending >= reqSpending;
    const isMinOrderMet = numSubtotal >= Number(v.minOrderValue);
    const hasRemainingUsage = v.usageLimit === 0 || v.usedCount < v.usageLimit;

    const discountAmount = calculateDiscount(v, numSubtotal);

    const voucherInfo = {
      id: v.id,
      code: v.code,
      discountType: v.discountType,
      discountValue: Number(v.discountValue),
      minOrderValue: Number(v.minOrderValue),
      maxDiscountAmount: v.maxDiscountAmount ? Number(v.maxDiscountAmount) : null,
      requiredTierName: v.requiredTier ? v.requiredTier.name : 'Tất cả thành viên',
      applicableChannel: v.applicableChannel,
      usageLimit: v.usageLimit,
      usedCount: v.usedCount,
      discountAmount,
    };

    if (isTierMet && isMinOrderMet && hasRemainingUsage && !alreadyUsed) {
      eligibleVouchers.push({
        ...voucherInfo,
        isEligible: true,
      });
    } else {
      let reason = '';
      if (alreadyUsed) reason = `Đã sử dụng trong đơn hàng #${usedInOrderCode} (Mỗi khách chỉ dùng 1 lần)`;
      else if (!isTierMet) reason = `Cần hạng ${v.requiredTier?.name || ''}`;
      else if (!isMinOrderMet) reason = `Đơn tối thiểu ${Number(v.minOrderValue).toLocaleString('vi-VN')}₫`;
      else if (!hasRemainingUsage) reason = 'Đã hết lượt sử dụng';

      otherVouchers.push({
        ...voucherInfo,
        isEligible: false,
        ineligibleReason: reason,
      });
    }
  }

  // Sắp xếp mã hợp lệ theo số tiền giảm nhiều nhất lên đầu
  eligibleVouchers.sort((a, b) => b.discountAmount - a.discountAmount);

  return {
    customer: user ? {
      id: user.id,
      name: user.name,
      phone: user.phone,
      tier: userTier,
      totalSpending: Number(user.totalSpending || 0),
    } : {
      id: null,
      name: 'Khách vãng lai',
      phone: phone || '',
      tier: userTier,
      totalSpending: 0,
    },
    bestVoucher: eligibleVouchers.length > 0 ? eligibleVouchers[0] : null,
    eligibleVouchers,
    otherVouchers,
  };
};

/**
 * Lấy danh sách Voucher công khai trên website cho khách săn mã
 */
export const getPublicVouchers = async (userId = null) => {
  const now = new Date();
  const vouchers = await Voucher.findAll({
    where: {
      status: 'active',
      applicableChannel: { [Op.in]: ['online', 'all'] },
      endDate: { [Op.gte]: now },
    },
    include: [{ model: MemberTier, as: 'requiredTier' }],
    order: [['createdAt', 'DESC']],
  });

  let savedVoucherIds = new Set();
  if (userId) {
    const userSaved = await UserVoucher.findAll({
      where: { userId },
      attributes: ['voucherId'],
    });
    savedVoucherIds = new Set(userSaved.map((uv) => uv.voucherId));
  }

  return vouchers.map((v) => {
    const isExpired = new Date(v.endDate) < now;
    const isOut = v.usageLimit > 0 && v.usedCount >= v.usageLimit;
    const isSaved = savedVoucherIds.has(v.id);

    return {
      id: v.id,
      code: v.code,
      discountType: v.discountType,
      discountValue: Number(v.discountValue),
      minOrderValue: Number(v.minOrderValue),
      maxDiscountAmount: v.maxDiscountAmount ? Number(v.maxDiscountAmount) : null,
      startDate: v.startDate,
      endDate: v.endDate,
      applicableChannel: v.applicableChannel,
      usageLimit: v.usageLimit,
      usedCount: v.usedCount,
      remainingCount: v.usageLimit > 0 ? Math.max(0, v.usageLimit - v.usedCount) : null,
      requiredTierName: v.requiredTier ? v.requiredTier.name : 'Tất cả thành viên',
      requiredTierId: v.requiredTierId,
      isExpired,
      isOut,
      isSaved,
      canClaim: !isExpired && !isOut && !isSaved,
    };
  });
};

/**
 * Luồng 1: Admin CRUD Vouchers
 */
export const getAllVouchers = async (query = {}) => {
  const { page = 1, limit = 20, search, status, channel, tierId } = query;
  const where = {};

  if (search) {
    where.code = { [Op.like]: `%${search}%` };
  }
  if (status) {
    where.status = status;
  }
  if (channel) {
    where.applicableChannel = channel;
  }
  if (tierId) {
    where.requiredTierId = tierId;
  }

  const offset = (Number(page) - 1) * Number(limit);
  const { count, rows } = await Voucher.findAndCountAll({
    where,
    include: [{ model: MemberTier, as: 'requiredTier' }],
    order: [['createdAt', 'DESC']],
    limit: Number(limit),
    offset,
  });

  return {
    totalItems: count,
    totalPages: Math.ceil(count / Number(limit)),
    currentPage: Number(page),
    vouchers: rows,
  };
};

export const getVoucherById = async (id) => {
  return await Voucher.findByPk(id, {
    include: [{ model: MemberTier, as: 'requiredTier' }],
  });
};

export const createVoucher = async (data) => {
  const created = await Voucher.create(data);
  emitAdminEvent({ topic: 'vouchers', action: 'created', entityId: created.id });
  return created;
};

export const updateVoucher = async (id, data) => {
  const voucher = await Voucher.findByPk(id);
  if (!voucher) {
    const error = new Error('Mã giảm giá không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  const allowedFields = [
    'code',
    'discountType',
    'discountValue',
    'minOrderValue',
    'maxDiscountAmount',
    'startDate',
    'endDate',
    'usageLimit',
    'applicableChannel',
    'requiredTierId',
    'status',
  ];
  const payload = {};
  for (const key of allowedFields) {
    if (data[key] !== undefined) {
      payload[key] = key === 'code' ? String(data[key]).trim().toUpperCase() : data[key];
    }
  }

  const effectiveType = payload.discountType ?? voucher.discountType;
  const effectiveValue =
    payload.discountValue !== undefined ? Number(payload.discountValue) : Number(voucher.discountValue);
  if (effectiveType === 'percent' && (effectiveValue < 1 || effectiveValue > 100)) {
    const error = new Error('Mức giảm giá theo phần trăm phải nằm trong khoảng từ 1% đến 100%');
    error.statusCode = 400;
    throw error;
  }

  const effectiveStart = new Date(payload.startDate ?? voucher.startDate).getTime();
  const effectiveEnd = new Date(payload.endDate ?? voucher.endDate).getTime();
  if (!Number.isNaN(effectiveStart) && !Number.isNaN(effectiveEnd) && effectiveStart >= effectiveEnd) {
    const error = new Error('Thời gian kết thúc phải diễn ra sau thời gian bắt đầu');
    error.statusCode = 400;
    throw error;
  }

  const updated = await voucher.update(payload);
  emitAdminEvent({ topic: 'vouchers', action: 'updated', entityId: updated.id });
  return updated;
};

export const deleteVoucher = async (id) => {
  const voucher = await Voucher.findByPk(id);
  if (!voucher) {
    const error = new Error('Mã giảm giá không tồn tại');
    error.statusCode = 404;
    throw error;
  }
  await voucher.destroy();
  emitAdminEvent({ topic: 'vouchers', action: 'deleted', entityId: Number(id) });
  return true;
};

export default {
  claimVoucher,
  calculateDiscount,
  getUserWalletVouchers,
  validateVoucherForOrder,
  suggestVouchersForPOS,
  getPublicVouchers,
  getAllVouchers,
  getVoucherById,
  createVoucher,
  updateVoucher,
  deleteVoucher,
};


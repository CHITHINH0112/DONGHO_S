import { User, MemberTier, Voucher, UserVoucher, OrderVoucher, Order } from '../models/index.js';

/**
 * Luồng 5: Tự động Thăng hạng (Auto Rank-up CRM)
 * Kích hoạt khi đơn hàng chuyển sang trạng thái 'completed' (đã giao & thanh toán đủ)
 * 
 * @param {number} userId - ID người dùng
 * @param {number|string} orderPaidAmount - Số tiền thực tế khách trả (Tong_Tien_Don_Hang)
 * @param {object} [transaction] - Sequelize transaction nếu có
 */
export const checkAndRankUpUser = async (userId, orderPaidAmount, transaction = null) => {
  if (!userId) return null;

  const paidAmount = Number(orderPaidAmount) || 0;
  if (paidAmount <= 0) return null;

  const user = await User.findByPk(userId, { transaction });
  if (!user) return null;

  const oldTotal = Number(user.totalSpending || 0);
  const newTotal = oldTotal + paidAmount;
  const oldTierId = user.tierId;

  // Cập nhật tổng chi tiêu tích lũy
  user.totalSpending = newTotal;

  // Lấy toàn bộ danh sách hạng thành viên, sắp xếp chi tiêu tối thiểu từ cao xuống thấp
  const tiers = await MemberTier.findAll({
    order: [['minSpending', 'DESC']],
    transaction,
  });

  // Tìm hạng cao nhất mà khách đủ điều kiện
  let eligibleTier = null;
  for (const tier of tiers) {
    if (newTotal >= Number(tier.minSpending)) {
      eligibleTier = tier;
      break;
    }
  }

  let rankedUp = false;
  if (eligibleTier && eligibleTier.id !== oldTierId) {
    user.tierId = eligibleTier.id;
    rankedUp = true;
  }

  await user.save({ transaction });

  return {
    userId,
    oldTotal,
    newTotal,
    oldTierId,
    newTierId: user.tierId,
    rankedUp,
    tierName: eligibleTier ? eligibleTier.name : null,
  };
};

/**
 * Luồng 4: Hủy đơn & Hoàn mã (Refund Voucher)
 * Kích hoạt khi đơn chuyển sang trạng thái 'cancelled'
 * 
 * @param {number} orderId - ID đơn hàng bị hủy
 * @param {object} [transaction] - Sequelize transaction nếu có
 */
export const refundOrderVouchers = async (orderId, transaction = null) => {
  const order = await Order.findByPk(orderId, {
    include: [
      {
        model: OrderVoucher,
        as: 'orderVouchers',
      },
    ],
    transaction,
  });

  if (!order || !order.orderVouchers || order.orderVouchers.length === 0) {
    return { refundedCount: 0 };
  }

  let refundedCount = 0;

  for (const ov of order.orderVouchers) {
    const voucherId = ov.voucherId;

    // 1. Hoàn lại 1 lượt dùng vào tổng ngân sách chiến dịch (used_count = used_count - 1)
    const voucher = await Voucher.findByPk(voucherId, { transaction });
    if (voucher) {
      voucher.usedCount = Math.max(0, (voucher.usedCount || 1) - 1);
      await voucher.save({ transaction });
    }

    // 2. Bật sáng lại mã đó trong ví của khách (status = 'saved', used_at = null)
    if (order.userId) {
      const userVoucher = await UserVoucher.findOne({
        where: {
          userId: order.userId,
          voucherId: voucherId,
        },
        transaction,
      });

      if (userVoucher) {
        userVoucher.status = 'saved';
        userVoucher.usedAt = null;
        await userVoucher.save({ transaction });
      }
    }

    refundedCount++;
  }

  return { refundedCount };
};

export default {
  checkAndRankUpUser,
  refundOrderVouchers,
};


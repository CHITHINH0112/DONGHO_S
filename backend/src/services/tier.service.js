import { sequelize, MemberTier, User } from '../models/index.js';

const validateTierPayload = ({ name, minSpending, discountPercent }, isCreate = false) => {
  if (isCreate && (!name || !String(name).trim())) {
    const error = new Error('Tên hạng thành viên là bắt buộc');
    error.statusCode = 400;
    throw error;
  }
  if (minSpending !== undefined) {
    const min = Number(minSpending);
    if (!Number.isFinite(min) || min < 0) {
      const error = new Error('Mức chi tiêu tối thiểu phải là số >= 0');
      error.statusCode = 400;
      throw error;
    }
  }
  if (discountPercent !== undefined) {
    const pct = Number(discountPercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      const error = new Error('Phần trăm giảm giá theo hạng phải nằm trong khoảng 0 - 100%');
      error.statusCode = 400;
      throw error;
    }
  }
};

/**
 * Tự động đồng bộ lại hạng (tierId) cho toàn bộ khách hàng dựa trên totalSpending hiện tại
 */
export const recalculateAllUserTiers = async (transaction = null) => {
  const tiers = await MemberTier.findAll({
    order: [['minSpending', 'DESC']],
    transaction,
  });
  const users = await User.findAll({
    attributes: ['id', 'totalSpending', 'tierId'],
    transaction,
  });

  let updatedCount = 0;
  for (const user of users) {
    const spending = Number(user.totalSpending || 0);
    const matched = tiers.find((t) => spending >= Number(t.minSpending));
    const nextTierId = matched ? matched.id : null;
    if (user.tierId !== nextTierId) {
      await user.update({ tierId: nextTierId }, { transaction });
      updatedCount++;
    }
  }
  return updatedCount;
};

export const getAllTiers = async () => {
  return await MemberTier.findAll({
    order: [['minSpending', 'ASC']],
  });
};

export const getTierById = async (id) => {
  return await MemberTier.findByPk(id);
};

export const createTier = async (data) => {
  validateTierPayload(data, true);
  return await sequelize.transaction(async (transaction) => {
    const created = await MemberTier.create(
      {
        name: String(data.name).trim(),
        minSpending: Number(data.minSpending || 0),
        discountPercent: Number(data.discountPercent || 0),
      },
      { transaction }
    );
    await recalculateAllUserTiers(transaction);
    return created;
  });
};

export const updateTier = async (id, data) => {
  validateTierPayload(data, false);
  return await sequelize.transaction(async (transaction) => {
    const tier = await MemberTier.findByPk(id, { transaction });
    if (!tier) {
      const error = new Error('Hạng thành viên không tồn tại');
      error.statusCode = 404;
      throw error;
    }
    const updatePayload = {};
    if (data.name !== undefined) updatePayload.name = String(data.name).trim();
    if (data.minSpending !== undefined) updatePayload.minSpending = Number(data.minSpending);
    if (data.discountPercent !== undefined) updatePayload.discountPercent = Number(data.discountPercent);

    await tier.update(updatePayload, { transaction });
    await recalculateAllUserTiers(transaction);
    return tier;
  });
};

export const deleteTier = async (id) => {
  return await sequelize.transaction(async (transaction) => {
    const tier = await MemberTier.findByPk(id, { transaction });
    if (!tier) {
      const error = new Error('Hạng thành viên không tồn tại');
      error.statusCode = 404;
      throw error;
    }
    const usersWithTier = await User.count({ where: { tierId: id }, transaction });
    if (usersWithTier > 0) {
      const error = new Error(`Không thể xóa hạng thành viên này vì đang có ${usersWithTier} khách hàng thuộc hạng này.`);
      error.statusCode = 400;
      throw error;
    }

    await tier.destroy({ transaction });
    await recalculateAllUserTiers(transaction);
    return true;
  });
};

export default {
  getAllTiers,
  getTierById,
  createTier,
  updateTier,
  deleteTier,
  recalculateAllUserTiers,
};


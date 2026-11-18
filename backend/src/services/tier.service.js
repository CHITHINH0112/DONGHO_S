import { MemberTier, User } from '../models/index.js';

export const getAllTiers = async () => {
  return await MemberTier.findAll({
    order: [['minSpending', 'ASC']],
  });
};

export const getTierById = async (id) => {
  return await MemberTier.findByPk(id);
};

export const createTier = async (data) => {
  return await MemberTier.create(data);
};

export const updateTier = async (id, data) => {
  const tier = await MemberTier.findByPk(id);
  if (!tier) {
    const error = new Error('Hạng thành viên không tồn tại');
    error.statusCode = 404;
    throw error;
  }
  return await tier.update(data);
};

export const deleteTier = async (id) => {
  const tier = await MemberTier.findByPk(id);
  if (!tier) {
    const error = new Error('Hạng thành viên không tồn tại');
    error.statusCode = 404;
    throw error;
  }
  // Kiểm tra xem có người dùng hoặc voucher nào đang gán hạng này không
  const usersWithTier = await User.count({ where: { tierId: id } });
  if (usersWithTier > 0) {
    const error = new Error(`Không thể xóa hạng thành viên này vì đang có ${usersWithTier} khách hàng thuộc hạng này.`);
    error.statusCode = 400;
    throw error;
  }

  return await tier.destroy();
};

export default {
  getAllTiers,
  getTierById,
  createTier,
  updateTier,
  deleteTier,
};


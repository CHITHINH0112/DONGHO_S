import { UserAddress } from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';

export const getAddressesByUser = async (userId) => {
  return await UserAddress.findAll({
    where: { userId },
    order: [['isDefault', 'DESC'], ['id', 'DESC']],
  });
};

export const createAddress = async (userId, data) => {
  const payload = { ...data };
  if (payload.phone) {
    payload.phone = normalizeVietnamPhone(payload.phone);
    if (!isValidVietnamPhone(payload.phone)) {
      const error = new Error('Số điện thoại nhận hàng không hợp lệ (yêu cầu 10 chữ số di động Việt Nam)');
      error.statusCode = 400;
      throw error;
    }
  }

  if (payload.isDefault) {
    // Nếu địa chỉ này là mặc định, reset các địa chỉ cũ về false
    await UserAddress.update({ isDefault: false }, { where: { userId } });
  }
  return await UserAddress.create({ ...payload, userId });
};

export const updateAddress = async (id, userId, data) => {
  const address = await UserAddress.findOne({ where: { id, userId } });
  if (!address) return null;

  const { userId: _ignoredUserId, id: _ignoredId, ...safeData } = data || {};
  const payload = { ...safeData };
  if (payload.phone) {
    payload.phone = normalizeVietnamPhone(payload.phone);
    if (!isValidVietnamPhone(payload.phone)) {
      const error = new Error('Số điện thoại nhận hàng không hợp lệ (yêu cầu 10 chữ số di động Việt Nam)');
      error.statusCode = 400;
      throw error;
    }
  }

  if (payload.isDefault) {
    await UserAddress.update({ isDefault: false }, { where: { userId } });
  }

  await address.update(payload);
  return address;
};

export const deleteAddress = async (id, userId) => {
  const address = await UserAddress.findOne({ where: { id, userId } });
  if (!address) return null;
  await address.destroy();
  return true;
};

export default {
  getAddressesByUser,
  createAddress,
  updateAddress,
  deleteAddress,
};

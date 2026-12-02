import { Op } from 'sequelize';
import { Banner, Admin } from '../models/index.js';
import { emitAdminEvent } from './realtime.service.js';

/**
 * Lấy danh sách banner công khai cho khách hàng xem trên Website
 */
export const getBanners = async (position = 'slider_home') => {
  const now = new Date();
  const whereClause = {
    status: 'active',
    [Op.and]: [
      {
        [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: now } }],
      },
      {
        [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }],
      },
    ],
  };

  if (position && position !== 'all') {
    whereClause.position = position;
  }

  return await Banner.findAll({
    where: whereClause,
    order: [
      ['sortOrder', 'ASC'],
      ['id', 'DESC'],
    ],
  });
};

/**
 * Lấy danh sách toàn bộ banner cho Admin quản lý (kèm lọc trạng thái, vị trí, tìm kiếm)
 */
export const getBannersAdmin = async (filters = {}) => {
  const { position, status, search } = filters;
  const whereClause = {};

  if (position && position !== 'all') {
    whereClause.position = position;
  }

  if (status && status !== 'all') {
    whereClause.status = status;
  }

  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    whereClause[Op.or] = [
      { title: { [Op.like]: q } },
      { subtitle: { [Op.like]: q } },
      { linkUrl: { [Op.like]: q } },
    ];
  }

  return await Banner.findAll({
    where: whereClause,
    include: [
      {
        model: Admin,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'position'],
      },
    ],
    order: [
      ['position', 'ASC'],
      ['sortOrder', 'ASC'],
      ['id', 'DESC'],
    ],
  });
};

/**
 * Tạo mới banner / video cinema
 */
export const createBanner = async (data, adminId) => {
  const payload = {
    ...data,
    createdByAdminId: adminId || data.createdByAdminId || null,
  };

  // Nếu là dạng video thuần mà chưa có imageUrl, có thể để trống
  if (payload.mediaType === 'video' && !payload.imageUrl) {
    payload.imageUrl = null;
  }

  const banner = await Banner.create(payload);
  emitAdminEvent({ topic: 'banners', action: 'created', entityId: banner.id });
  return banner;
};

/**
 * Cập nhật banner
 */
export const updateBanner = async (id, data, adminId) => {
  const banner = await Banner.findByPk(id);
  if (!banner) return null;

  const payload = {
    ...data,
    createdByAdminId: adminId || banner.createdByAdminId,
  };

  await banner.update(payload);
  emitAdminEvent({ topic: 'banners', action: 'updated', entityId: banner.id });
  return await Banner.findByPk(id, {
    include: [
      {
        model: Admin,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'position'],
      },
    ],
  });
};

/**
 * Bật / Tắt trạng thái hiển thị nhanh 1-Click
 */
export const toggleBannerStatus = async (id) => {
  const banner = await Banner.findByPk(id);
  if (!banner) return null;

  const newStatus = banner.status === 'active' ? 'inactive' : 'active';
  await banner.update({ status: newStatus });
  emitAdminEvent({ topic: 'banners', action: 'toggled', entityId: banner.id });
  return banner;
};

/**
 * Xóa banner
 */
export const deleteBanner = async (id) => {
  const banner = await Banner.findByPk(id);
  if (!banner) return null;
  await banner.destroy();
  emitAdminEvent({ topic: 'banners', action: 'deleted', entityId: Number(id) });
  return true;
};

export default {
  getBanners,
  getBannersAdmin,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  deleteBanner,
};

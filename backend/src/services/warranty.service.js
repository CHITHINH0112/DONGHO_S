import { Op } from 'sequelize';
import {
  Warranty,
  WarrantyClaim,
  WatchService,
  SerialNumber,
  ProductVariant,
  Product,
  User,
  Admin,
} from '../models/index.js';

export const checkWarranty = async (identifier) => {
  // Tìm kiếm theo mã thẻ bảo hành hoặc số serial máy
  const warranty = await Warranty.findOne({
    where: {
      [Op.or]: [
        { cardCode: identifier },
        { '$serialNumber.serial_number$': identifier },
      ],
    },
    include: [
      {
        model: SerialNumber,
        as: 'serialNumber',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl', 'warrantyMonths'],
              },
            ],
          },
        ],
      },
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'phone'],
      },
    ],
  });

  return warranty;
};

export const getAllWarranties = async (query = {}) => {
  const where = {};
  if (query.status) where.status = query.status;

  return await Warranty.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: SerialNumber,
        as: 'serialNumber',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl', 'warrantyMonths'],
              },
            ],
          },
        ],
      },
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'phone', 'email'],
      },
    ],
  });
};

export const createWarranty = async (data) => {
  return await Warranty.create(data);
};

export const createWarrantyClaim = async (data) => {
  return await WarrantyClaim.create(data);
};

export const getWarrantyClaims = async (query = {}, reqUser = null) => {
  const where = {};
  if (query.status) where.status = query.status;
  if (reqUser && reqUser.role === 'customer') {
    where.customerId = reqUser.id;
  }

  return await WarrantyClaim.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: SerialNumber,
        as: 'serialNumber',
      },
      {
        model: Warranty,
        as: 'warranty',
      },
      {
        model: WatchService,
        as: 'service',
        attributes: ['id', 'name', 'serviceType', 'basePrice', 'isWarrantyEligible'],
      },
      {
        model: User,
        as: 'customer',
        attributes: ['id', 'name', 'phone'],
      },
      {
        model: Admin,
        as: 'staff',
        attributes: ['id', 'staffCode', 'name'],
      },
    ],
  });
};

export const updateClaimStatus = async (id, { status, returnedDate, note }) => {
  const claim = await WarrantyClaim.findByPk(id);
  if (!claim) return null;

  if (status) claim.status = status;
  if (returnedDate !== undefined) claim.returnedDate = returnedDate;
  if (note !== undefined) claim.note = note;

  await claim.save();
  return claim;
};

/**
 * Lấy danh sách thẻ bảo hành của riêng tài khoản khách hàng
 */
export const getUserWarranties = async (userId) => {
  return await Warranty.findAll({
    where: { userId },
    order: [['id', 'DESC']],
    include: [
      {
        model: SerialNumber,
        as: 'serialNumber',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'slug', 'imageUrl', 'warrantyMonths', 'chatLieuKinh', 'khaNangChongNuoc'],
              },
            ],
          },
        ],
      },
    ],
  });
};

/**
 * Khách hàng bấm Active kích hoạt thẻ bảo hành điện tử
 */
export const activateWarranty = async (warrantyId, userId, userRole) => {
  const warranty = await Warranty.findByPk(warrantyId, {
    include: [
      {
        model: SerialNumber,
        as: 'serialNumber',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
        ],
      },
    ],
  });

  if (!warranty) {
    const error = new Error('Không tìm thấy thẻ bảo hành');
    error.statusCode = 404;
    throw error;
  }

  // Nếu là khách hàng, phải sở hữu thẻ này
  if (userRole === 'customer' && Number(warranty.userId) !== Number(userId)) {
    const error = new Error('Bạn không có quyền kích hoạt thẻ bảo hành này');
    error.statusCode = 403;
    throw error;
  }

  if (warranty.status === 'active') {
    return { warranty, alreadyActive: true, message: 'Thẻ bảo hành này đã được kích hoạt trước đó.' };
  }

  warranty.status = 'active';
  warranty.activatedAt = new Date();
  await warranty.save();

  return { warranty, alreadyActive: false, message: 'Kích hoạt thẻ bảo hành điện tử thành công! Chế độ bảo hành chính hãng đã có hiệu lực.' };
};

export default {
  checkWarranty,
  getAllWarranties,
  createWarranty,
  createWarrantyClaim,
  getWarrantyClaims,
  updateClaimStatus,
  getUserWarranties,
  activateWarranty,
};

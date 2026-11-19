import { Op } from 'sequelize';
import {
  Warranty,
  WarrantyClaim,
  WatchService,
  SerialNumber,
  ProductVariant,
  Product,
  Brand,
  User,
  Admin,
} from '../models/index.js';

export const checkWarranty = async (rawIdentifier) => {
  if (!rawIdentifier || typeof rawIdentifier !== 'string') return null;
  const identifier = rawIdentifier.trim();
  if (!identifier) return null;

  const defaultIncludes = [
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
              include: [{ model: Brand, as: 'brand', attributes: ['id', 'name'] }],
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
  ];

  // 1. Tìm chính xác hoặc gần đúng theo mã thẻ bảo hành (cardCode)
  let warranty = await Warranty.findOne({
    where: {
      [Op.or]: [
        { cardCode: identifier },
        { cardCode: { [Op.like]: `%${identifier}%` } },
      ],
    },
    order: [['id', 'DESC']],
    include: defaultIncludes,
  });

  if (warranty) return warranty;

  // 2. Tìm theo số Serial máy (SerialNumber) - Tìm chính xác hoặc chứa chuỗi (Fuzzy / Partial match)
  const matchedSerial = await SerialNumber.findOne({
    where: {
      [Op.or]: [
        { serialNumber: identifier },
        { serialNumber: { [Op.like]: `%${identifier}%` } },
      ],
    },
    order: [['id', 'DESC']],
  });

  if (matchedSerial) {
    warranty = await Warranty.findOne({
      where: { serialNumberId: matchedSerial.id },
      order: [['id', 'DESC']],
      include: defaultIncludes,
    });
    if (warranty) return warranty;
  }

  // 3. Tìm theo Mã Đơn Hàng (orderCode - VD: ORD-2026-4998)
  try {
    const { Order } = await import('../models/index.js');
    const matchedOrder = await Order.findOne({
      where: {
        [Op.or]: [
          { orderCode: identifier },
          { orderCode: { [Op.like]: `%${identifier}%` } },
        ],
      },
      order: [['id', 'DESC']],
    });

    if (matchedOrder) {
      warranty = await Warranty.findOne({
        where: { orderId: matchedOrder.id },
        order: [['id', 'DESC']],
        include: defaultIncludes,
      });
      if (warranty) return warranty;
    }
  } catch (err) {
    console.warn('[CheckWarranty Order Lookup Warning]:', err.message);
  }

  // 4. Tìm theo Số Điện Thoại khách hàng nếu là chuỗi số (VD: 0964694715)
  if (/^[0-9]{9,11}$/.test(identifier)) {
    try {
      let matchedUser = await User.findOne({ where: { phone: identifier } });
      if (!matchedUser) {
        const { UserAddress } = await import('../models/index.js');
        const addr = await UserAddress.findOne({ where: { phone: identifier } });
        if (addr?.userId) {
          matchedUser = await User.findByPk(addr.userId);
        }
      }
      if (matchedUser) {
        warranty = await Warranty.findOne({
          where: { userId: matchedUser.id },
          order: [['id', 'DESC']],
          include: defaultIncludes,
        });
        if (warranty) return warranty;
      }
    } catch (err) {
      console.warn('[CheckWarranty Phone Lookup Warning]:', err.message);
    }
  }

  return null;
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
              include: [{ model: Brand, as: 'brand', attributes: ['id', 'name'] }],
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

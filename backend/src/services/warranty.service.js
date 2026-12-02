import { Op } from 'sequelize';
import {
  Warranty,
  WarrantyClaim,
  WatchService,
  SerialNumber,
  ProductVariant,
  ProductVariantImage,
  Product,
  Brand,
  User,
  Admin,
} from '../models/index.js';
import { emitAdminEvent } from './realtime.service.js';

export const checkWarranty = async (rawIdentifier) => {
  if (!rawIdentifier || typeof rawIdentifier !== 'string') return [];
  const identifier = rawIdentifier.trim();
  if (!identifier) return [];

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
              model: ProductVariantImage,
              as: 'images',
              attributes: ['id', 'imageUrl'],
            },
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
  let warranties = await Warranty.findAll({
    where: {
      [Op.or]: [
        { cardCode: identifier },
        { cardCode: { [Op.like]: `%${identifier}%` } },
      ],
    },
    order: [['id', 'DESC']],
    include: defaultIncludes,
  });

  if (warranties && warranties.length > 0) return warranties;

  // 2. Tìm theo số Serial máy (SerialNumber) - Tìm chính xác hoặc chứa chuỗi (Fuzzy / Partial match)
  const matchedSerials = await SerialNumber.findAll({
    where: {
      [Op.or]: [
        { serialNumber: identifier },
        { serialNumber: { [Op.like]: `%${identifier}%` } },
      ],
    },
    order: [['id', 'DESC']],
  });

  if (matchedSerials && matchedSerials.length > 0) {
    const serialIds = matchedSerials.map((s) => s.id);
    warranties = await Warranty.findAll({
      where: { serialNumberId: { [Op.in]: serialIds } },
      order: [['id', 'DESC']],
      include: defaultIncludes,
    });
    if (warranties && warranties.length > 0) return warranties;
  }

  // 3. Tìm theo Mã Đơn Hàng (orderCode - VD: ORD-2026-4998)
  try {
    const { Order } = await import('../models/index.js');
    const matchedOrders = await Order.findAll({
      where: {
        [Op.or]: [
          { orderCode: identifier },
          { orderCode: { [Op.like]: `%${identifier}%` } },
        ],
      },
      order: [['id', 'DESC']],
    });

    if (matchedOrders && matchedOrders.length > 0) {
      const orderIds = matchedOrders.map((o) => o.id);
      warranties = await Warranty.findAll({
        where: { orderId: { [Op.in]: orderIds } },
        order: [['id', 'DESC']],
        include: defaultIncludes,
      });
      if (warranties && warranties.length > 0) return warranties;
    }
  } catch (err) {
    console.warn('[CheckWarranty Order Lookup Warning]:', err.message);
  }

  // 4. Tìm theo Số Điện Thoại khách hàng nếu là chuỗi số (VD: 0964694715)
  if (/^[0-9]{9,11}$/.test(identifier)) {
    try {
      const userIds = new Set();
      const matchedUsers = await User.findAll({ where: { phone: identifier } });
      matchedUsers.forEach((u) => userIds.add(u.id));

      const { UserAddress } = await import('../models/index.js');
      const addrs = await UserAddress.findAll({ where: { phone: identifier } });
      addrs.forEach((a) => {
        if (a.userId) userIds.add(a.userId);
      });

      if (userIds.size > 0) {
        warranties = await Warranty.findAll({
          where: { userId: { [Op.in]: Array.from(userIds) } },
          order: [['id', 'DESC']],
          include: defaultIncludes,
        });
        if (warranties && warranties.length > 0) return warranties;
      }
    } catch (err) {
      console.warn('[CheckWarranty Phone Lookup Warning]:', err.message);
    }
  }

  return [];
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
  const claim = await WarrantyClaim.create(data);
  emitAdminEvent({
    topic: 'warranties',
    action: 'claim_created',
    entityId: claim.id,
    positions: ['technician', 'sales'],
  });
  return claim;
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
  emitAdminEvent({
    topic: 'warranties',
    action: 'claim_updated',
    entityId: claim.id,
    positions: ['technician', 'sales'],
  });
  return claim;
};

/**
 * Lấy danh sách thẻ bảo hành của riêng tài khoản khách hàng
 */
export const getUserWarranties = async (userId) => {
  return await Warranty.findAll({
    where: {
      userId,
      status: { [Op.ne]: 'void' }, // Loại trừ thẻ đã bị thu hồi/vô hiệu do khách đã hoàn tất đổi/trả cỗ máy
    },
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

  if (warranty.status === 'void') {
    const error = new Error('Thẻ bảo hành này đã bị thu hồi do đổi/trả cỗ máy, không thể kích hoạt lại.');
    error.statusCode = 400;
    throw error;
  }

  if (warranty.status === 'expired' || (warranty.ngayHetBaoHanh && new Date(warranty.ngayHetBaoHanh) < new Date())) {
    const error = new Error('Thẻ bảo hành này đã hết thời hạn hiệu lực, không thể kích hoạt.');
    error.statusCode = 400;
    throw error;
  }

  if (warranty.status === 'active') {
    return { warranty, alreadyActive: true, message: 'Thẻ bảo hành này đã được kích hoạt trước đó.' };
  }

  warranty.status = 'active';
  warranty.activatedAt = new Date();
  await warranty.save();

  emitAdminEvent({
    topic: 'warranties',
    action: 'activated',
    entityId: warranty.id,
    summary: `Thẻ bảo hành #${warranty.id} vừa được kích hoạt`,
    positions: ['technician', 'sales'],
    actorAdminId: userRole !== 'customer' ? Number(userId) : null,
  });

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

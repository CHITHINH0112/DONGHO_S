import { Op } from 'sequelize';
import {
  sequelize,
  OrderReturn,
  Order,
  OrderItem,
  OrderItemSerial,
  SerialNumber,
  ProductVariant,
  Product,
  Warranty,
  PaymentTransaction,
  CashierShift,
  Admin,
  User,
  SystemSetting,
} from '../models/index.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';
import { requireConfirmedOpenShift } from './shift.service.js';
import { checkAndRankUpUser } from './crm.service.js';

/**
 * Helper: Kiểm tra mức khấu trừ (%) có nằm trong khung Min–Max tự duyệt của SystemSetting không
 */
const resolvePostInspectionApproval = async (pct) => {
  const settings = await SystemSetting.findOne({
    attributes: ['autoApproveReturn', 'min', 'max'],
  });
  const enabled = Boolean(settings?.autoApproveReturn);
  const minPct = Number(settings?.min ?? 10);
  const maxPct = Number(settings?.max ?? 30);
  const numericPct = Number(pct);

  if (enabled && !Number.isNaN(numericPct) && numericPct >= minPct && numericPct <= maxPct) {
    return {
      isAutoApproved: true,
      status: 'approved',
      minPct,
      maxPct,
      autoNote: `[TỰ ĐỘNG DUYỆT]: Mức khấu trừ ${numericPct}% nằm trong khung (${minPct}%–${maxPct}%).`,
    };
  }

  return {
    isAutoApproved: false,
    status: 'pending_admin_approval',
    minPct,
    maxPct,
    autoNote: '',
  };
};

/**
 * Helper: Đính kèm danh sách cỗ máy mới (newSerials) vào các bản ghi phiếu đổi trả
 */
const populateNewSerials = async (returnItems) => {
  if (!returnItems) return returnItems;
  const isArray = Array.isArray(returnItems);
  const items = isArray ? returnItems : [returnItems];

  const allSerialIds = new Set();
  const addIds = (arr) => {
    if (Array.isArray(arr)) arr.forEach((id) => allSerialIds.add(Number(id)));
  };
  for (const item of items) {
    if (item.newSerialNumberIds && Array.isArray(item.newSerialNumberIds)) {
      addIds(item.newSerialNumberIds);
    } else if (item.newSerialNumberId) {
      allSerialIds.add(Number(item.newSerialNumberId));
    }
    addIds(item.confirmedAtCounterSerialIds);
    addIds(item.pendingBringOutSerialIds);
    addIds(item.pendingReturnSerialIds);
  }

  if (allSerialIds.size > 0) {
    const serials = await SerialNumber.findAll({
      where: { id: Array.from(allSerialIds) },
      include: [
        {
          model: ProductVariant,
          as: 'variant',
          attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo'],
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['id', 'name', 'brandId', 'warrantyMonths'],
            },
          ],
        },
      ],
    });
    const serialMap = new Map(serials.map((s) => [s.id, s]));
    const mapIds = (arr) => (Array.isArray(arr) ? arr.map((id) => serialMap.get(Number(id))).filter(Boolean) : []);

    for (const item of items) {
      if (item.newSerialNumberIds && Array.isArray(item.newSerialNumberIds) && item.newSerialNumberIds.length > 0) {
        item.dataValues.newSerials = mapIds(item.newSerialNumberIds);
      } else if (item.newSerial) {
        item.dataValues.newSerials = [item.newSerial];
      } else {
        item.dataValues.newSerials = [];
      }
      item.dataValues.confirmedAtCounterSerials = mapIds(item.confirmedAtCounterSerialIds);
      item.dataValues.pendingBringOutSerials = Array.isArray(item.pendingBringOutSerialIds)
        ? mapIds(item.pendingBringOutSerialIds)
        : item.dataValues.newSerials;
      item.dataValues.pendingReturnSerials = mapIds(item.pendingReturnSerialIds);
    }
  } else {
    for (const item of items) {
      item.dataValues.newSerials = item.newSerial ? [item.newSerial] : [];
      item.dataValues.confirmedAtCounterSerials = [];
      item.dataValues.pendingBringOutSerials = item.dataValues.newSerials;
      item.dataValues.pendingReturnSerials = [];
    }
  }

  return isArray ? items : items[0];
};

/**
 * Lấy danh sách phiếu đổi trả với bộ lọc & phân trang
 */
export const getReturnRequests = async ({
  page = 1,
  limit = 10,
  status,
  returnType,
  search,
}) => {
  const offset = (Number(page) - 1) * Number(limit);
  const where = {};

  if (status && status !== 'ALL') {
    where.status = status;
  }

  if (returnType && returnType !== 'ALL') {
    where.returnType = returnType;
  }

  if (search) {
    const s = search.trim();
    if (!isNaN(s)) {
      where[Op.or] = [
        { id: Number(s) },
        { orderId: Number(s) },
      ];
    }
  }

  const { count, rows } = await OrderReturn.findAndCountAll({
    where,
    include: [
      {
        model: Order,
        as: 'order',
        attributes: [
          'id',
          'orderCode',
          'orderStatus',
          'paymentStatus',
          'paymentMethod',
          'tongTienDonHang',
          'createdAt',
        ],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'phone', 'email'],
          },
        ],
      },
      {
        model: Order,
        as: 'exchangeOrder',
        attributes: [
          'id',
          'orderCode',
          'orderStatus',
          'paymentStatus',
          'paymentMethod',
          'tongTienDonHang',
          'createdAt',
        ],
      },
      {
        model: SerialNumber,
        as: 'oldSerial',
        attributes: ['id', 'serialNumber', 'status', 'itemCondition', 'location'],
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo'],
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'brandId', 'warrantyMonths'],
              },
            ],
          },
        ],
      },
      {
        model: SerialNumber,
        as: 'newSerial',
        attributes: ['id', 'serialNumber', 'status', 'itemCondition', 'location'],
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo'],
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'brandId', 'warrantyMonths'],
              },
            ],
          },
        ],
      },
      {
        model: Admin,
        as: 'technician',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'approver',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'warehouseStaff',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'cashierStaff',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
        attributes: [
          'id',
          'transactionType',
          'paymentMethod',
          'amount',
          'referenceCode',
          'note',
          'createdAt',
        ],
      },
    ],
    order: [['id', 'DESC']],
    limit: Number(limit),
    offset: Number(offset),
    distinct: true,
  });

  await populateNewSerials(rows);

  return {
    returns: rows,
    pagination: {
      total: count,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(count / Number(limit)),
    },
  };
};

/**
 * Lấy chi tiết một phiếu đổi trả
 */
export const getReturnDetail = async (id) => {
  const returnItem = await OrderReturn.findByPk(id, {
    include: [
      {
        model: Order,
        as: 'order',
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'phone', 'email'],
          },
        ],
      },
      {
        model: Order,
        as: 'exchangeOrder',
        attributes: [
          'id',
          'orderCode',
          'orderStatus',
          'paymentStatus',
          'paymentMethod',
          'tongTienDonHang',
          'createdAt',
        ],
      },
      {
        model: SerialNumber,
        as: 'oldSerial',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
        ],
      },
      {
        model: SerialNumber,
        as: 'newSerial',
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
        ],
      },
      {
        model: Admin,
        as: 'technician',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'approver',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'warehouseStaff',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'cashierStaff',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: PaymentTransaction,
        as: 'paymentTransactions',
      },
    ],
  });

  if (!returnItem) {
    const error = new Error('Phiếu đổi trả không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  await populateNewSerials(returnItem);
  return returnItem;
};

/**
 * Lấy danh sách Serial hợp lệ có thể đổi/trả từ một đơn hàng (Tra cứu thông minh)
 */
export const getEligibleSerialsForOrder = async (orderId) => {
  const cleanCode = String(orderId || '').trim().replace(/^#/, '');

  const orderInclude = [
    {
      model: OrderItem,
      as: 'items',
      include: [
        {
          model: SerialNumber,
          as: 'serials',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [{ model: Product, as: 'product' }],
            },
          ],
        },
      ],
    },
  ];

  // 1. Thử tìm theo Mã Đơn hoặc ID Đơn hàng (Khớp chính xác hoặc khớp LIKE)
  let order = await Order.findOne({
    where: isNaN(Number(cleanCode))
      ? { [Op.or]: [{ orderCode: cleanCode }, { orderCode: { [Op.like]: `%${cleanCode}%` } }] }
      : { [Op.or]: [{ id: Number(cleanCode) }, { orderCode: cleanCode }] },
    include: orderInclude,
  });

  // 2. Tra cứu thông minh: Tìm theo Số Serial (Khớp chính xác hoặc Khớp một phần như SN-RLX-SUB41, SNCAR25694-004)
  if (!order) {
    const serialRecord = await SerialNumber.findOne({
      where: {
        [Op.or]: [
          { serialNumber: cleanCode },
          { serialNumber: { [Op.like]: `%${cleanCode}%` } },
        ],
      },
      order: [['id', 'DESC']],
    });

    const itemSerialWhere = serialRecord
      ? {
          [Op.or]: [
            { serialNumberId: serialRecord.id },
            { serialNumberSnapshot: cleanCode },
            { serialNumberSnapshot: { [Op.like]: `%${cleanCode}%` } },
          ],
        }
      : {
          [Op.or]: [
            { serialNumberSnapshot: cleanCode },
            { serialNumberSnapshot: { [Op.like]: `%${cleanCode}%` } },
          ],
        };

    const itemSerial = await OrderItemSerial.findOne({
      where: itemSerialWhere,
      include: [{ model: OrderItem, as: 'orderItem' }],
      order: [['id', 'DESC']],
    });

    if (itemSerial && itemSerial.orderItem?.orderId) {
      order = await Order.findByPk(itemSerial.orderItem.orderId, {
        include: orderInclude,
      });
    }

    // Fallback 2.1: Nếu chưa có trong OrderItemSerial (ví dụ máy đổi từ phiếu đổi trước)
    if (!order && serialRecord) {
      const returnMatch = await OrderReturn.findOne({
        where: {
          [Op.or]: [
            { newSerialNumberId: serialRecord.id },
            sequelize.literal(`JSON_CONTAINS(new_serial_number_ids, '${serialRecord.id}')`),
          ],
          status: 'completed',
        },
        order: [['id', 'DESC']],
      });

      if (returnMatch) {
        const targetOrderId = returnMatch.exchangeOrderId || returnMatch.orderId;
        if (targetOrderId) {
          order = await Order.findByPk(targetOrderId, { include: orderInclude });
        }
      }

      // Fallback 2.2: Thử tìm qua Warranty
      if (!order) {
        const warrantyRecord = await Warranty.findOne({
          where: { serialNumberId: serialRecord.id },
          order: [['id', 'DESC']],
        });
        if (warrantyRecord?.orderId) {
          order = await Order.findByPk(warrantyRecord.orderId, { include: orderInclude });
        }
      }
    }
  }

  // 3. Tra cứu thông minh: Tìm theo Số điện thoại khách hàng qua bảng User
  if (!order) {
    const matchedUser = await User.findOne({
      where: { phone: cleanCode },
    });
    if (matchedUser) {
      order = await Order.findOne({
        where: { userId: matchedUser.id },
        order: [['id', 'DESC']],
        include: orderInclude,
      });
    }
  }

  if (!order) {
    const error = new Error('Không tìm thấy đơn hàng tương ứng với thông tin đã nhập (Mã đơn / Số Serial / SĐT)');
    error.statusCode = 404;
    throw error;
  }

  // Lấy các serial đang có yêu cầu đổi/trả chưa kết thúc hoặc đã hoàn tất
  const existingReturns = await OrderReturn.findAll({
    where: {
      orderId: order.id,
      status: {
        [Op.in]: ['pending_inspection', 'pending_admin_approval', 'approved', 'completed'],
      },
    },
    attributes: ['oldSerialNumberId'],
  });

  const returnedSerialIds = new Set(existingReturns.map((r) => r.oldSerialNumberId));

  const eligibleSerials = [];
  for (const item of order.items || []) {
    for (const serial of item.serials || []) {
      if (!returnedSerialIds.has(serial.id)) {
        eligibleSerials.push({
          orderId: order.id,
          orderCode: order.orderCode || order.order_code,
          serialId: serial.id,
          serialNumber: serial.serialNumber,
          variantId: serial.variant?.id,
          sku: serial.variant?.sku,
          productName: serial.variant?.product?.name,
          variantPrice: Number(item.giaSanPhamTaiLucDo || serial.variant?.price || 0),
          status: serial.status,
          location: serial.location,
        });
      }
    }
  }

  // Fallback: nếu order.items chưa có serial này nhưng đây là máy đổi của phiếu cũ
  if (eligibleSerials.length === 0) {
    const historicalExchanges = await OrderReturn.findAll({
      where: {
        orderId: order.id,
        status: 'completed',
        returnType: 'exchange',
      },
    });
    for (const hex of historicalExchanges) {
      const serialIds = [];
      if (hex.newSerialNumberIds && Array.isArray(hex.newSerialNumberIds)) {
        serialIds.push(...hex.newSerialNumberIds);
      } else if (hex.newSerialNumberId) {
        serialIds.push(hex.newSerialNumberId);
      }
      for (const sid of serialIds) {
        if (!returnedSerialIds.has(sid)) {
          const sObj = await SerialNumber.findByPk(sid, {
            include: [{
              model: ProductVariant,
              as: 'variant',
              include: [{ model: Product, as: 'product' }],
            }],
          });
          if (sObj) {
            eligibleSerials.push({
              orderId: order.id,
              orderCode: order.orderCode || order.order_code,
              serialId: sObj.id,
              serialNumber: sObj.serialNumber,
              variantId: sObj.variant?.id,
              sku: sObj.variant?.sku,
              productName: sObj.variant?.product?.name,
              variantPrice: Number(sObj.variant?.price || 0),
              status: sObj.status,
              location: sObj.location,
            });
          }
        }
      }
    }
  }

  return eligibleSerials;
};

/**
 * Lấy danh sách Serial sẵn sàng trong kho để đổi sang (dành cho exchange)
 */
export const getAvailableSerialsForExchange = async (variantId, search) => {
  const where = {
    status: 'available',
  };

  if (variantId) {
    where.variantId = variantId;
  }

  const rows = await SerialNumber.findAll({
    where,
    attributes: ['id', 'variantId', 'serialNumber', 'status', 'itemCondition', 'location', 'note'],
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo', 'parentVariantId', 'conditionGrade'],
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'brandId', 'warrantyMonths'],
          },
        ],
      },
    ],
    order: [['id', 'DESC']],
  });

  const kw = String(search || '').trim().toLowerCase();
  if (!kw) return rows;

  return rows.filter((s) => {
    const serialNum = String(s.serialNumber || '').toLowerCase();
    const sku = String(s.variant?.sku || '').toLowerCase();
    const prodName = String(s.variant?.product?.name || '').toLowerCase();
    const grade = String(s.variant?.conditionGrade || '').toLowerCase();
    return serialNum.includes(kw) || sku.includes(kw) || prodName.includes(kw) || grade.includes(kw);
  });
};

const calculateProratedItemPaidPrice = (order, orderItemSerial, fallbackVariantPrice = 0) => {
  const rawPrice = Number(orderItemSerial?.orderItem?.giaSanPhamTaiLucDo || fallbackVariantPrice || 0);
  if (String(order?.orderCode || '').startsWith('ORD-EXC-')) {
    return rawPrice;
  }
  const rawTotal = Number(order?.tongTienBanDau || 0);
  const finalTotal = Number(order?.tongTienDonHang || 0);
  const shippingFee = Number(order?.shippingFee || 0);
  if (rawTotal <= 0 || rawPrice <= 0) return rawPrice;
  const voucherDiscount = Math.max(0, rawTotal + shippingFee - finalTotal);
  if (voucherDiscount <= 0) return rawPrice;
  const ratio = Math.max(0, Math.min(1, (rawTotal - voucherDiscount) / rawTotal));
  return Math.round(rawPrice * ratio);
};

/**
 * Bước 1: Khởi tạo phiếu Đổi/Trả (Hỗ trợ đổi 1 hoặc NHIỀU sản phẩm mới)
 */
export const createReturnRequest = async ({
  orderId,
  returnType = 'exchange',
  oldSerialNumberId,
  newSerialNumberId = null,
  newSerialNumberIds = null,
  reason,
  creatorId,
  creatorRole = '',
  creatorPosition = '',
  phanTramKhauTru,
  inspectionNote,
}) => {
  if (!orderId || !oldSerialNumberId || !reason?.trim()) {
    const error = new Error('Vui lòng cung cấp đầy đủ thông tin: Mã đơn hàng, Serial trả và Lý do đổi trả');
    error.statusCode = 400;
    throw error;
  }

  const cleanOrderId = String(orderId || '').trim().replace(/^#/, '');
  const orderWhere = isNaN(Number(cleanOrderId))
    ? { orderCode: cleanOrderId }
    : { [Op.or]: [{ id: Number(cleanOrderId) }, { orderCode: cleanOrderId }] };
  const order = await Order.findOne({ where: orderWhere });
  if (!order) {
    const error = new Error('Đơn hàng không tồn tại');
    error.statusCode = 404;
    throw error;
  }
  if (order.orderStatus !== 'completed') {
    const error = new Error('Chỉ đơn hàng đã bàn giao hoàn tất mới có thể khởi tạo đổi trả');
    error.statusCode = 400;
    throw error;
  }
  const resolvedOrderId = order.id;

  // Kiểm tra serial cũ
  const oldSerial = await SerialNumber.findByPk(oldSerialNumberId, {
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [{ model: Product, as: 'product' }],
      },
    ],
  });

  if (!oldSerial) {
    const error = new Error('Serial đồng hồ mang trả không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // Xác minh Serial cũ thuộc đúng đơn hàng này
  const orderItemSerial = await OrderItemSerial.findOne({
    where: { serialNumberId: oldSerialNumberId },
    include: [
      {
        model: OrderItem,
        as: 'orderItem',
        where: { orderId: resolvedOrderId },
        required: true,
      },
    ],
  });

  if (!orderItemSerial) {
    const error = new Error(`Serial ${oldSerial.serialNumber} không thuộc đơn hàng #${order.orderCode}`);
    error.statusCode = 400;
    throw error;
  }

  // Kiểm tra xem Serial này đã có phiếu đổi trả nào đang xử lý hoặc đã hoàn tất chưa
  const ongoingReturn = await OrderReturn.findOne({
    where: {
      oldSerialNumberId,
      status: {
        [Op.in]: ['pending_inspection', 'pending_admin_approval', 'approved', 'completed'],
      },
    },
  });

  if (ongoingReturn) {
    const error = new Error(`Serial ${oldSerial.serialNumber} đã có phiếu đổi trả #${ongoingReturn.id} (${ongoingReturn.status})`);
    error.statusCode = 400;
    throw error;
  }

  // Nếu là Đổi hàng (exchange), kiểm tra danh sách Serial mới (nếu có chọn trước)
  let resolvedNewSerialIds = [];
  let newSerialsList = [];
  if (returnType === 'exchange') {
    if (Array.isArray(newSerialNumberIds) && newSerialNumberIds.length > 0) {
      resolvedNewSerialIds = newSerialNumberIds.map(Number).filter((id) => !isNaN(id) && id > 0);
    } else if (newSerialNumberId) {
      resolvedNewSerialIds = [Number(newSerialNumberId)];
    }

    if (resolvedNewSerialIds.length > 0) {
      if (resolvedNewSerialIds.includes(Number(oldSerialNumberId))) {
        const error = new Error('Serial đồng hồ mới không được trùng với Serial mang trả');
        error.statusCode = 400;
        throw error;
      }

      newSerialsList = await SerialNumber.findAll({
        where: { id: resolvedNewSerialIds },
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
        ],
      });

      if (newSerialsList.length !== resolvedNewSerialIds.length) {
        const error = new Error('Một số Serial đồng hồ mới không tìm thấy trong hệ thống');
        error.statusCode = 400;
        throw error;
      }

      for (const ns of newSerialsList) {
        if (ns.status !== 'available') {
          const error = new Error(`Serial ${ns.serialNumber} không khả dụng hoặc đã xuất bán`);
          error.statusCode = 400;
          throw error;
        }
      }
    }
  }

  const oldPrice = calculateProratedItemPaidPrice(order, orderItemSerial, oldSerial.variant?.price);

  // Tính toán khấu trừ (Kỹ thuật viên/Quản lý)
  const canDirectInspect =
    creatorRole === 'admin' ||
    ['manager', 'technician'].includes(String(creatorPosition || '').toLowerCase());
  const hasDirectInspection =
    canDirectInspect &&
    phanTramKhauTru !== undefined &&
    phanTramKhauTru !== null &&
    phanTramKhauTru !== '';
  const finalKhauTruPct = hasDirectInspection
    ? Math.max(0, Math.min(100, Number(phanTramKhauTru) || 0))
    : 20.00;
  const initialKhauTruAmount = Math.round((oldPrice * finalKhauTruPct) / 100);
  const initialSauTruPhi = oldPrice - initialKhauTruAmount;

  let initialBuThem = 0;
  if (returnType === 'exchange' && newSerialsList.length > 0) {
    const totalNewPrice = newSerialsList.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
    initialBuThem = totalNewPrice - initialSauTruPhi;
  }

  const directAutoDecision = hasDirectInspection
    ? await resolvePostInspectionApproval(finalKhauTruPct)
    : null;
  const baseDirectNote = hasDirectInspection
    ? (inspectionNote?.trim() || 'Kỹ thuật viên đã thẩm định cỗ máy và đề xuất mức khấu trừ hao mòn.')
    : null;
  const combinedDirectNote = directAutoDecision?.isAutoApproved
    ? `${baseDirectNote}\n${directAutoDecision.autoNote}`.trim()
    : baseDirectNote;

  const returnRecord = await OrderReturn.create({
    orderId: resolvedOrderId,
    returnType,
    oldSerialNumberId,
    newSerialNumberId: returnType === 'exchange' ? (resolvedNewSerialIds[0] || null) : null,
    newSerialNumberIds: returnType === 'exchange' ? (resolvedNewSerialIds.length > 0 ? resolvedNewSerialIds : null) : null,
    reason: reason.trim(),
    phanTramKhauTru: finalKhauTruPct,
    soTienKhauTruMayCu: initialKhauTruAmount,
    soTienSauTruPhi: initialSauTruPhi,
    soTienBuThemNeuCan: initialBuThem,
    technicianId: hasDirectInspection ? (creatorId || null) : null,
    inspectionNote: combinedDirectNote,
    inspectedAt: hasDirectInspection ? new Date() : null,
    approvedByAdminId: null,
    approvedAt: directAutoDecision?.isAutoApproved ? new Date() : null,
    status: hasDirectInspection ? directAutoDecision.status : 'pending_inspection',
    createdAt: new Date(),
  });

  // Ghi nhật ký kiểm toán: Tạo phiếu đổi trả
  try {
    const returnTypeLabel = returnType === 'exchange' ? 'Đổi hàng mới' : 'Trả hàng hoàn tiền';
    const autoSuffix = directAutoDecision?.isAutoApproved
      ? ` -> ${directAutoDecision.autoNote}`
      : '';
    await recordAuditLog({
      actorType: creatorId ? 'admin' : 'system',
      actorId: creatorId || null,
      action: 'insert',
      tableName: 'order_returns',
      recordId: returnRecord.id,
      note: `Tạo phiếu đổi trả #${returnRecord.id} [${returnTypeLabel}] cho Đơn #${resolvedOrderId} (Serial: ${oldSerial?.serialNumber || oldSerialNumberId}). Khấu trừ: ${finalKhauTruPct}%. Lý do: ${reason.trim()}${autoSuffix}`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log tạo phiếu đổi trả:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'returns',
    action: directAutoDecision?.isAutoApproved ? 'auto_approved' : 'created',
    entityId: returnRecord.id,
    summary: directAutoDecision?.isAutoApproved
      ? `Phiếu đổi trả #${returnRecord.id} tự động duyệt (${finalKhauTruPct}%)`
      : hasDirectInspection
      ? `Phiếu đổi trả #${returnRecord.id} mới (chờ Quản lý duyệt)`
      : `Phiếu đổi trả #${returnRecord.id} mới (chờ KTV thẩm định)`,
    positions: directAutoDecision?.isAutoApproved
      ? ['sales', 'cashier', 'warehouse', 'technician']
      : ['technician', 'sales', 'cashier'],
    actorAdminId: creatorId || null,
  });

  return await getReturnDetail(returnRecord.id);
};

/**
 * Bước 2: Thẩm định Kỹ thuật (Technician Inspection)
 */
export const inspectReturnRequest = async ({
  returnId,
  technicianId,
  phanTramKhauTru,
  inspectionNote,
}) => {
  const returnItem = await OrderReturn.findByPk(returnId, {
    include: [
      {
        model: SerialNumber,
        as: 'oldSerial',
        include: [{ model: ProductVariant, as: 'variant' }],
      },
      {
        model: SerialNumber,
        as: 'newSerial',
        include: [{ model: ProductVariant, as: 'variant' }],
      },
    ],
  });

  if (!returnItem) {
    const error = new Error('Phiếu đổi trả không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  if (returnItem.status !== 'pending_inspection') {
    const error = new Error(`Phiếu đổi trả đang ở trạng thái "${returnItem.status}", không thể thẩm định`);
    error.statusCode = 400;
    throw error;
  }

  // Tìm giá bán của máy cũ trong đúng đơn hàng
  const orderItemSerial = await OrderItemSerial.findOne({
    where: { serialNumberId: returnItem.oldSerialNumberId },
    include: [{ model: OrderItem, as: 'orderItem', where: { orderId: returnItem.orderId }, required: true }],
  });

  const oldPrice = calculateProratedItemPaidPrice(returnItem.order, orderItemSerial, returnItem.oldSerial?.variant?.price);

  // Tính toán khấu trừ
  const pct = Math.max(0, Math.min(100, Number(phanTramKhauTru) || 0));
  const khauTruAmount = Math.round((oldPrice * pct) / 100);
  const sauTruPhi = oldPrice - khauTruAmount;

  let buThem = 0;
  if (returnItem.returnType === 'exchange') {
    let totalNewPrice = 0;
    if (Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0) {
      const newSerials = await SerialNumber.findAll({
        where: { id: returnItem.newSerialNumberIds },
        include: [{ model: ProductVariant, as: 'variant' }],
      });
      totalNewPrice = newSerials.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
    } else if (returnItem.newSerial?.variant?.price) {
      totalNewPrice = Number(returnItem.newSerial.variant.price);
    }
    buThem = totalNewPrice - sauTruPhi;
  }

  const autoDecision = await resolvePostInspectionApproval(pct);
  const baseInspectionNote = inspectionNote?.trim() || 'Kỹ thuật viên đã kiểm tra tình trạng máy.';

  returnItem.technicianId = technicianId;
  returnItem.inspectionNote = autoDecision.isAutoApproved
    ? `${baseInspectionNote}\n${autoDecision.autoNote}`.trim()
    : baseInspectionNote;
  returnItem.inspectedAt = new Date();
  returnItem.phanTramKhauTru = pct;
  returnItem.soTienKhauTruMayCu = khauTruAmount;
  returnItem.soTienSauTruPhi = sauTruPhi;
  returnItem.soTienBuThemNeuCan = buThem;
  returnItem.status = autoDecision.status;
  if (autoDecision.isAutoApproved) {
    returnItem.approvedByAdminId = null;
    returnItem.approvedAt = new Date();
  }

  await returnItem.save();

  // Ghi nhật ký kiểm toán: Thẩm định kỹ thuật
  try {
    const autoLogText = autoDecision.isAutoApproved
      ? ` -> ${autoDecision.autoNote}`
      : '';
    await recordAuditLog({
      actorType: 'admin',
      actorId: technicianId,
      action: 'update',
      tableName: 'order_returns',
      recordId: returnId,
      note: `Kỹ thuật viên thẩm định phiếu #${returnId}: Khấu trừ ${pct}% (${khauTruAmount.toLocaleString('vi-VN')}₫). Ghi chú: ${baseInspectionNote}${autoLogText}`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log thẩm định:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'returns',
    action: autoDecision.isAutoApproved ? 'auto_approved' : 'inspected',
    entityId: returnId,
    summary: autoDecision.isAutoApproved
      ? `Phiếu đổi trả #${returnId} tự động duyệt (${pct}% trong khung ${autoDecision.minPct}%–${autoDecision.maxPct}%)`
      : `KTV đã thẩm định phiếu đổi trả #${returnId} (chờ Manager duyệt)`,
    positions: autoDecision.isAutoApproved
      ? ['sales', 'cashier', 'warehouse', 'technician']
      : ['sales', 'cashier', 'technician'],
    actorAdminId: technicianId || null,
  });

  return await getReturnDetail(returnId);
};

/**
 * Bước 3: Phê duyệt Quản lý (Manager Approval)
 */
export const approveReturnRequest = async ({
  returnId,
  adminId,
  action = 'approve',
  isApproved,
  adjustedKhauTruPct,
  note = '',
  rejectReason = '',
}) => {
  const returnItem = await OrderReturn.findByPk(returnId, {
    include: [
      {
        model: SerialNumber,
        as: 'oldSerial',
        include: [{ model: ProductVariant, as: 'variant' }],
      },
      {
        model: SerialNumber,
        as: 'newSerial',
        include: [{ model: ProductVariant, as: 'variant' }],
      },
    ],
  });

  if (!returnItem) {
    const error = new Error('Phiếu đổi trả không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  if (returnItem.status !== 'pending_admin_approval') {
    const error = new Error(`Phiếu đổi trả đang ở trạng thái "${returnItem.status}", không thể phê duyệt`);
    error.statusCode = 400;
    throw error;
  }

  let effectiveAction = action;
  if (!effectiveAction) {
    effectiveAction = isApproved ? 'approve' : 'reject';
  }

  if (effectiveAction === 'request_reinspect') {
    returnItem.status = 'pending_inspection';
    const message = (note || rejectReason || 'Quản lý yêu cầu điều chỉnh lại % khấu trừ').trim();
    returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[YÊU CẦU THẨM ĐỊNH LẠI BỞI QUẢN LÝ]: ${message}`.trim();
    await returnItem.save();
    emitAdminEvent({
      topic: 'returns',
      action: 'reinspect_requested',
      entityId: returnId,
      summary: `Quản lý yêu cầu KTV thẩm định lại phiếu #${returnId}`,
      positions: ['technician', 'sales', 'cashier'],
      actorAdminId: adminId || null,
    });
    return await getReturnDetail(returnId);
  }

  if (effectiveAction === 'reject' || isApproved === false) {
    returnItem.status = 'rejected';
    returnItem.approvedByAdminId = adminId;
    returnItem.approvedAt = new Date();
    const message = (note || rejectReason || 'Không đủ điều kiện đổi trả').trim();
    returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[TỪ CHỐI BỞI QUẢN LÝ]: ${message}`.trim();
    await returnItem.save();
    emitAdminEvent({
      topic: 'returns',
      action: 'rejected',
      entityId: returnId,
      summary: `Phiếu đổi trả #${returnId} đã bị từ chối`,
      positions: ['sales', 'cashier', 'technician'],
      actorAdminId: adminId || null,
    });
    return await getReturnDetail(returnId);
  }

  // Case 3: Phê duyệt (Approve)
  if (adjustedKhauTruPct !== undefined && adjustedKhauTruPct !== null && adjustedKhauTruPct !== '') {
    const newPct = Math.max(0, Math.min(100, Number(adjustedKhauTruPct) || 0));

    const orderItemSerial = await OrderItemSerial.findOne({
      where: { serialNumberId: returnItem.oldSerialNumberId },
      include: [{ model: OrderItem, as: 'orderItem', where: { orderId: returnItem.orderId }, required: true }],
    });
    const oldPrice = calculateProratedItemPaidPrice(returnItem.order, orderItemSerial, returnItem.oldSerial?.variant?.price);
    const khauTruAmount = Math.round((oldPrice * newPct) / 100);
    const sauTruPhi = oldPrice - khauTruAmount;

    let buThem = 0;
    if (returnItem.returnType === 'exchange') {
      let totalNewPrice = 0;
      if (Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0) {
        const newSerials = await SerialNumber.findAll({
          where: { id: returnItem.newSerialNumberIds },
          include: [{ model: ProductVariant, as: 'variant' }],
        });
        totalNewPrice = newSerials.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
      } else if (returnItem.newSerial?.variant?.price) {
        totalNewPrice = Number(returnItem.newSerial.variant.price);
      }
      buThem = totalNewPrice - sauTruPhi;
    }

    returnItem.phanTramKhauTru = newPct;
    returnItem.soTienKhauTruMayCu = khauTruAmount;
    returnItem.soTienSauTruPhi = sauTruPhi;
    returnItem.soTienBuThemNeuCan = buThem;
  }

  returnItem.approvedByAdminId = adminId;
  returnItem.approvedAt = new Date();
  returnItem.status = 'approved';

  if (note?.trim()) {
    returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[GHI CHÚ DUYỆT CỦA QUẢN LÝ]: ${note.trim()}`.trim();
  }

  await returnItem.save();

  // Ghi nhật ký kiểm toán: Quản lý phê duyệt
  try {
    await recordAuditLog({
      actorType: 'admin',
      actorId: adminId,
      action: 'update',
      tableName: 'order_returns',
      recordId: returnId,
      note: `Quản lý đã phê duyệt phiếu đổi trả #${returnId}. Mức khấu trừ: ${returnItem.phanTramKhauTru}%.`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log duyệt phiếu:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'returns',
    action: 'approved',
    entityId: returnId,
    summary: `Quản lý đã duyệt phiếu đổi trả #${returnId}`,
    positions: ['sales', 'cashier', 'warehouse', 'technician'],
    actorAdminId: adminId || null,
  });

  return await getReturnDetail(returnId);
};

/**
 * Bước 4: Hoàn tất Thực Hiện (Thu ngân thanh toán, Kho bàn giao Serial, Thu ngân trao khách, Tự động sinh Đơn Hàng Mới)
 */
export const completeReturnProcess = async ({
  returnId,
  staffId,
  userRole = '',
  userPosition,
  step = 'complete_all',
  paymentMethod = 'cash',
  splitCashAmount = 0,
  splitBankAmount = 0,
  newSerialNumberIds = [],
  shiftId = null,
  oldItemCondition = 'returned_to_warehouse', // 'returned_to_warehouse' | 'defective'
  confirmNewSerial = true,
  confirmOldSerial = true,
  note = '',
}) => {
  await sequelize.transaction(async (t) => {
    const returnItem = await OrderReturn.findByPk(returnId, {
      include: [
        { model: Order, as: 'order' },
        {
          model: SerialNumber,
          as: 'oldSerial',
          include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
        },
        {
          model: SerialNumber,
          as: 'newSerial',
          include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
        },
      ],
      transaction: t,
      lock: true,
    });

    if (!returnItem) {
      const error = new Error('Phiếu đổi trả không tồn tại');
      error.statusCode = 404;
      throw error;
    }

    if (returnItem.status !== 'approved' && returnItem.status !== 'completed') {
      const error = new Error(`Phiếu đổi trả đang ở trạng thái "${returnItem.status}", chỉ phiếu "approved" mới có thể thực hiện`);
      error.statusCode = 400;
      throw error;
    }

    const pos = String(userPosition || '').toLowerCase();
    const isManagerOrAdmin = userRoleIsAdmin(userRole) || userRoleIsAdmin(userPosition) || pos === 'manager';
    const isCashier = isManagerOrAdmin || pos === 'cashier' || pos === 'sales';
    const isWarehouse = isManagerOrAdmin || pos === 'warehouse';

    if ((step === 'sale_request_warehouse' || step === 'sale_receive_new_serials' || step === 'sale_receive_serial') && !isCashier) {
      const error = new Error('Chỉ Nhân viên Bán hàng / Thu ngân hoặc Quản lý mới có quyền thực hiện bước này');
      error.statusCode = 403;
      throw error;
    }
    if ((step === 'warehouse_bring_new_serials' || step === 'warehouse_receive_old_serial' || step === 'warehouse_receive_rejected_serials' || step === 'warehouse_confirm') && !isWarehouse) {
      const error = new Error('Chỉ Thủ kho hoặc Quản lý mới có quyền duyệt thao tác kho này');
      error.statusCode = 403;
      throw error;
    }
    if ((step === 'cashier_settle_payment' || step === 'cashier_payment' || step === 'cashier_handover' || step === 'cashier_call_warehouse_for_refund') && !isCashier) {
      const error = new Error('Bạn không có quyền xác nhận thanh toán/hoàn tiền. Kỹ thuật viên và Thủ kho tuyệt đối không có thẩm quyền chi tiền hoàn trả.');
      error.statusCode = 403;
      throw error;
    }
    if (step === 'complete_all' && !isManagerOrAdmin) {
      const error = new Error('Chỉ Quản lý hoặc Admin mới có quyền duyệt hoàn tất gộp quy trình đổi trả');
      error.statusCode = 403;
      throw error;
    }

    // Helper: Hạch toán tài chính (nếu chưa thanh toán) - Bắt buộc có ca mở & đã xác nhận quỹ két
    const processFinancials = async () => {
      if (returnItem.paymentSettledAt) return;

      const openShift = await requireConfirmedOpenShift({
        shiftId,
        transaction: t,
        actionLabel: 'thu/chi tiền đổi trả hàng',
      });
      const targetShiftId = openShift.id;

      if (returnItem.returnType === 'exchange') {
        const buThemAmount = Number(returnItem.soTienBuThemNeuCan || 0);
        const serialDesc = returnItem.newSerial?.serialNumber || returnItem.newSerialNumberId;
        if (buThemAmount > 0) {
          if (paymentMethod === 'split') {
            const cashPart = Number(splitCashAmount ?? 0);
            const bankPart = Number(splitBankAmount ?? 0);
            if (!Number.isFinite(cashPart) || !Number.isFinite(bankPart) || cashPart < 0 || bankPart < 0) {
              const error = new Error('Số tiền mặt và chuyển khoản chia tiền phải là số hợp lệ >= 0');
              error.statusCode = 400;
              throw error;
            }
            if (Math.abs(cashPart + bankPart - buThemAmount) > 100) {
              const error = new Error(
                `Tổng tiền mặt (${cashPart.toLocaleString('vi-VN')}₫) và chuyển khoản (${bankPart.toLocaleString('vi-VN')}₫) phải bằng số tiền khách bù (${buThemAmount.toLocaleString('vi-VN')}₫)`
              );
              error.statusCode = 400;
              throw error;
            }
            if (cashPart > 0) {
              await PaymentTransaction.create(
                {
                  orderId: returnItem.orderId,
                  orderReturnId: returnItem.id,
                  shiftId: targetShiftId,
                  processedByAdminId: staffId,
                  transactionType: 'in',
                  paymentMethod: 'cash',
                  amount: cashPart,
                  note: note?.trim() || `[Thanh toán kết hợp] Thu tiền mặt vào két ca khi đổi hàng (Phiếu #${returnItem.id})`,
                  createdAt: new Date(),
                },
                { transaction: t }
              );
            }
            if (bankPart > 0) {
              await PaymentTransaction.create(
                {
                  orderId: returnItem.orderId,
                  orderReturnId: returnItem.id,
                  shiftId: targetShiftId,
                  processedByAdminId: staffId,
                  transactionType: 'in',
                  paymentMethod: 'bank_transfer',
                  amount: bankPart,
                  note: note?.trim() || `[Thanh toán kết hợp] Khách chuyển khoản ngân hàng khi đổi hàng (Phiếu #${returnItem.id})`,
                  createdAt: new Date(),
                },
                { transaction: t }
              );
            }
            returnItem.splitCashAmount = cashPart;
            returnItem.splitBankAmount = bankPart;
            returnItem.paymentMethodUsed = 'split';
          } else {
            await PaymentTransaction.create(
              {
                orderId: returnItem.orderId,
                orderReturnId: returnItem.id,
                shiftId: targetShiftId,
                processedByAdminId: staffId,
                transactionType: 'in',
                paymentMethod,
                amount: buThemAmount,
                note: note?.trim() || `Khách bù tiền đổi hàng sang Serial mới (Phiếu #${returnItem.id})`,
                createdAt: new Date(),
              },
              { transaction: t }
            );
            returnItem.paymentMethodUsed = paymentMethod;
          }
        } else if (buThemAmount < 0) {
          await PaymentTransaction.create(
            {
              orderId: returnItem.orderId,
              orderReturnId: returnItem.id,
              shiftId: targetShiftId,
              processedByAdminId: staffId,
              transactionType: 'out',
              paymentMethod: paymentMethod === 'split' ? 'cash' : paymentMethod,
              amount: Math.abs(buThemAmount),
              note: note?.trim() || `Shop hoàn tiền chênh lệch đổi hàng (Phiếu #${returnItem.id})`,
              createdAt: new Date(),
            },
            { transaction: t }
          );
          returnItem.paymentMethodUsed = paymentMethod;
        }
      } else if (returnItem.returnType === 'refund') {
        const refundAmount = Number(returnItem.soTienSauTruPhi);
        if (refundAmount > 0) {
          await PaymentTransaction.create(
            {
              orderId: returnItem.orderId,
              orderReturnId: returnItem.id,
              shiftId: targetShiftId,
              processedByAdminId: staffId,
              transactionType: 'out',
              paymentMethod: paymentMethod === 'split' ? 'cash' : paymentMethod,
              amount: refundAmount,
              note: note?.trim() || `Hoàn tiền trả hàng cho Serial ${returnItem.oldSerial?.serialNumber || returnItem.oldSerialNumberId}`,
              createdAt: new Date(),
            },
            { transaction: t }
          );
          returnItem.paymentMethodUsed = paymentMethod;
        }
      }

      returnItem.cashierStaffId = staffId;
      returnItem.paymentSettledAt = new Date();
    };

    // Helper: Xử lý Serial cũ về kho và hủy bảo hành
    const processOldSerial = async () => {
      if (returnItem.warehouseOldConfirmedAt) return;

      const oldSerial = returnItem.oldSerial;
      if (oldSerial) {
        oldSerial.status = oldItemCondition === 'defective' ? 'defective' : 'returned_to_warehouse';
        oldSerial.itemCondition = 'pre_owned'; // Tự động cập nhật tình trạng sang Hàng Cũ (Đã qua sử dụng)
        oldSerial.location = 'warehouse';
        oldSerial.warehouseConfirmedById = staffId;
        oldSerial.warehouseConfirmedAt = new Date();
        oldSerial.note = `[THU HỒI ĐỔI/TRẢ]: Nhập kho từ đơn #${returnItem.orderId} (Phiếu #${returnItem.id}). Tình trạng: Hàng cũ (Pre-owned). Tiếp nhận: ${oldItemCondition === 'defective' ? 'Hàng lỗi' : 'Hàng hoàn trả'}. Ghi chú: ${note?.trim() || returnItem.reason}`;
        await oldSerial.save({ transaction: t });
      }

      await Warranty.update(
        { status: 'void' },
        {
          where: {
            serialNumberId: returnItem.oldSerialNumberId,
            status: { [Op.in]: ['active', 'pending_activation'] },
          },
          transaction: t,
        }
      );

      // Cập nhật trạng thái 'returned' hoặc 'exchanged' trong order_item_serials của đơn cũ
      await OrderItemSerial.update(
        { itemStatus: returnItem.returnType === 'exchange' ? 'exchanged' : 'returned' },
        {
          where: { serialNumberId: returnItem.oldSerialNumberId },
          transaction: t,
        }
      );

      returnItem.warehouseOldConfirmedAt = new Date();
    };

    // Helper: Xuất Serial mới và TỰ ĐỘNG SINH ĐƠN HÀNG MỚI (kèm bảo hành mới)
    const processNewSerialHandover = async () => {
      if (returnItem.returnType !== 'exchange') return;

      let targetSerialIds = [];
      if (Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0) {
        targetSerialIds = returnItem.newSerialNumberIds.map(Number);
      } else if (returnItem.newSerialNumberId) {
        targetSerialIds = [Number(returnItem.newSerialNumberId)];
      }

      if (targetSerialIds.length === 0) {
        const error = new Error('Phiếu đổi hàng không có Serial mới nào được chọn');
        error.statusCode = 400;
        throw error;
      }

      const newSerials = await SerialNumber.findAll({
        where: { id: targetSerialIds },
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product' }],
          },
        ],
        transaction: t,
      });

      if (newSerials.length !== targetSerialIds.length) {
        const error = new Error('Một số Serial mới không tìm thấy trong hệ thống');
        error.statusCode = 400;
        throw error;
      }

      for (const s of newSerials) {
        if (s.status !== 'available' && s.status !== 'reserved' && s.status !== 'sold') {
          const error = new Error(`Serial ${s.serialNumber} không khả dụng (trạng thái: ${s.status})`);
          error.statusCode = 400;
          throw error;
        }
      }

      // Đánh dấu các Serial mới đã bán & giao tận tay khách hàng
      for (const s of newSerials) {
        if (s.status === 'available' || s.status === 'reserved') {
          s.status = 'sold';
          s.location = 'customer';
          await s.save({ transaction: t });
        }
      }

      // TỰ ĐỘNG TẠO ĐƠN HÀNG MỚI (nếu chưa tạo)
      let exchangeOrder = null;
      if (returnItem.exchangeOrderId) {
        exchangeOrder = await Order.findByPk(returnItem.exchangeOrderId, { transaction: t });
      }

      if (!exchangeOrder) {
        const totalNewPrice = newSerials.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
        const buThemAmount = Number(returnItem.soTienBuThemNeuCan || 0);
        const finalOrderTotal = buThemAmount > 0 ? buThemAmount : 0;
        const exchangeOrderCode = `ORD-EXC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

        const openShift = await requireConfirmedOpenShift({
          shiftId,
          transaction: t,
          actionLabel: 'tạo đơn đổi hàng tại quầy',
        });
        const targetShiftId = openShift.id;

        exchangeOrder = await Order.create(
          {
            orderCode: exchangeOrderCode,
            banOnlineHoacOffline: 'offline',
            userId: returnItem.order?.userId || null,
            userAddressId: returnItem.order?.userAddressId || null,
            shippingAddressSnapshot: returnItem.order?.shippingAddressSnapshot || null,
            saleStaffId: returnItem.cashierStaffId || staffId,
            shiftId: targetShiftId,
            tongTienBanDau: totalNewPrice,
            tongTienDonHang: finalOrderTotal,
            paymentMethod: paymentMethod || returnItem.order?.paymentMethod || 'cash',
            paymentStatus: 'paid',
            orderStatus: 'completed',
            createdAt: new Date(),
          },
          { transaction: t }
        );

        returnItem.exchangeOrderId = exchangeOrder.id;

        // Cộng đúng giá trị sản phẩm mới vào tích lũy hạng thành viên (CRM)
        if (returnItem.order?.userId && totalNewPrice > 0) {
          await checkAndRankUpUser(returnItem.order.userId, totalNewPrice, t);
        }

        // Tạo OrderItem & OrderItemSerial cho từng Serial mới
        for (const s of newSerials) {
          const itemPrice = Number(s.variant?.price || 0);
          const orderItem = await OrderItem.create(
            {
              orderId: exchangeOrder.id,
              variantId: s.variantId,
              giaSanPhamTaiLucDo: itemPrice,
              quantity: 1,
            },
            { transaction: t }
          );

          await OrderItemSerial.create(
            {
              orderItemId: orderItem.id,
              serialNumberId: s.id,
              serialNumberSnapshot: s.serialNumber,
              warehouseStaffId: returnItem.warehouseStaffId || staffId,
              handoverToSaleAt: new Date(),
              saleConfirmedReceived: true,
              saleConfirmedByAdminId: staffId,
              saleConfirmedAt: new Date(),
              itemStatus: 'normal',
            },
            { transaction: t }
          );

          // Cấp Thẻ Bảo Hành Mới gắn vào Đơn Hàng Mới
          const existingWarranty = await Warranty.findOne({
            where: { serialNumberId: s.id, status: 'active' },
            transaction: t,
          });

          if (!existingWarranty) {
            const warrantyMonths = s.variant?.product?.warrantyMonths || 60;
            const startDate = new Date();
            const endDate = new Date(startDate.getTime() + warrantyMonths * 30 * 24 * 60 * 60 * 1000);
            const cardCode = `WRT-${s.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

            await Warranty.create(
              {
                serialNumberId: s.id,
                userId: returnItem.order?.userId || null,
                orderId: exchangeOrder.id,
                cardCode,
                startDate,
                ngayHetBaoHanh: endDate,
                status: 'active',
                activatedAt: new Date(),
              },
              { transaction: t }
            );
          } else if (existingWarranty.orderId !== exchangeOrder.id) {
            existingWarranty.orderId = exchangeOrder.id;
            await existingWarranty.save({ transaction: t });
          }
        }
      }
    };

    // Helper: phân quyền admin/manager
    function userRoleIsAdmin(position) {
      const p = String(position || '').toLowerCase();
      return p === 'admin' || p === 'manager';
    }

    // Helper: Kiểm tra điều kiện hoàn tất tự động
    const checkAndFinalizeOrder = async () => {
      const isExchange = returnItem.returnType === 'exchange';
      const hasPendingReturn = Array.isArray(returnItem.pendingReturnSerialIds) && returnItem.pendingReturnSerialIds.length > 0;
      const hasPendingBringOut = Array.isArray(returnItem.pendingBringOutSerialIds) && returnItem.pendingBringOutSerialIds.length > 0;
      const isReadyToComplete = isExchange
        ? (returnItem.paymentSettledAt && returnItem.warehouseOldConfirmedAt && returnItem.warehouseNewConfirmedAt && returnItem.saleReceivedSerialAt && !hasPendingBringOut && !hasPendingReturn)
        : (returnItem.paymentSettledAt && returnItem.warehouseOldConfirmedAt);

      if (isReadyToComplete && returnItem.status !== 'completed') {
        if (isExchange) {
          await processNewSerialHandover();
        }
        returnItem.cashierHandoverAt = new Date();
        returnItem.warehouseConfirmedAt = returnItem.warehouseConfirmedAt || new Date();
        returnItem.status = 'completed';

        if (!isExchange && returnItem.order) {
          const orderSerials = await OrderItemSerial.findAll({
            include: [{ model: OrderItem, as: 'orderItem', where: { orderId: returnItem.orderId } }],
            transaction: t,
          });
          const allSerialIds = orderSerials.map((s) => s.serialNumberId);
          const completedReturns = await OrderReturn.findAll({
            where: { orderId: returnItem.orderId, status: 'completed' },
            attributes: ['oldSerialNumberId'],
            transaction: t,
          });
          const returnedSet = new Set(completedReturns.map((r) => r.oldSerialNumberId));
          returnedSet.add(returnItem.oldSerialNumberId);

          const allReturned = allSerialIds.length > 0 && allSerialIds.every((id) => returnedSet.has(id));
          if (allReturned) {
            returnItem.order.orderStatus = 'returned';
            returnItem.order.paymentStatus = 'refunded';
            await returnItem.order.save({ transaction: t });
          }
        }
      }
    };

    // === XỬ LÝ THEO STEP ===

    // BƯỚC A: SALE CHỌN SERIAL MỚI & YÊU CẦU KHO ĐEM RA QUẦY
    if (step === 'sale_request_warehouse') {
      let targetSerialIds = [];
      if (Array.isArray(newSerialNumberIds) && newSerialNumberIds.length > 0) {
        targetSerialIds = newSerialNumberIds.map(Number).filter((id) => !isNaN(id) && id > 0);
      }
      if (targetSerialIds.length === 0) {
        const error = new Error('Vui lòng chọn ít nhất 1 cỗ máy mới trên quầy để yêu cầu kho đem ra');
        error.statusCode = 400;
        throw error;
      }
      const newSerials = await SerialNumber.findAll({
        where: { id: targetSerialIds },
        include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
        transaction: t,
      });
      if (newSerials.length !== targetSerialIds.length) {
        const error = new Error('Một số Serial mới được chọn không tìm thấy trong hệ thống');
        error.statusCode = 400;
        throw error;
      }
      const prevIdsRaw = Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0
        ? returnItem.newSerialNumberIds
        : (returnItem.newSerialNumberId ? [returnItem.newSerialNumberId] : []);
      const prevAtCounterRaw = Array.isArray(returnItem.confirmedAtCounterSerialIds)
        ? returnItem.confirmedAtCounterSerialIds
        : (returnItem.saleReceivedSerialAt ? prevIdsRaw : []);
      const prevAtCounterSet = new Set(prevAtCounterRaw.map(Number).filter((id) => !isNaN(id) && id > 0));
      const existingPendingReturnSet = new Set(
        (Array.isArray(returnItem.pendingReturnSerialIds) ? returnItem.pendingReturnSerialIds : [])
          .map(Number)
          .filter((id) => !isNaN(id) && id > 0)
      );

      for (const s of newSerials) {
        const isAlreadyAtCounterForThisTicket = prevAtCounterSet.has(s.id) || existingPendingReturnSet.has(s.id);
        if (s.status !== 'available' && !isAlreadyAtCounterForThisTicket) {
          const error = new Error(`Serial ${s.serialNumber} hiện không khả dụng trong kho`);
          error.statusCode = 400;
          throw error;
        }
      }

      const uniqueTargetIds = [...new Set(targetSerialIds)];
      // Các máy đã có sẵn ở quầy từ đợt trước (cũng tính cả máy từng bị từ chối nhưng khách đổi ý chọn lại ngay tại quầy)
      const keptAtCounterIds = uniqueTargetIds.filter((id) => prevAtCounterSet.has(id) || existingPendingReturnSet.has(id));
      // Các máy hoàn toàn mới chưa từng đem ra quầy -> chỉ đưa nhóm này vào đợt yêu cầu mới
      const toBringOutIds = uniqueTargetIds.filter((id) => !prevAtCounterSet.has(id) && !existingPendingReturnSet.has(id));
      // Các máy đã đem ra quầy đợt trước nhưng nay khách không lấy nữa -> chờ Kho thu hồi lại
      const newlyRejectedIds = [...prevAtCounterSet].filter((id) => !uniqueTargetIds.includes(id));
      const nextPendingReturnIds = [
        ...new Set([
          ...[...existingPendingReturnSet].filter((id) => !uniqueTargetIds.includes(id)),
          ...newlyRejectedIds,
        ]),
      ];

      // Nếu khách đổi ý chọn lại Serial đang nằm sẵn ở quầy (từng bị từ chối ở bước trước), khôi phục trạng thái giữ chỗ tại quầy
      const reselectedFromCounterIds = uniqueTargetIds.filter((id) => existingPendingReturnSet.has(id));
      if (reselectedFromCounterIds.length > 0) {
        await SerialNumber.update(
          {
            status: 'reserved',
            location: 'showroom',
            note: `[GIỮ CHỖ TẠI QUẦY ĐỔI TRẢ] Phiếu #${returnItem.id}`,
          },
          { where: { id: reselectedFromCounterIds }, transaction: t }
        );
      }

      // Khóa tạm các Serial khách từ chối ở quầy sang 'returned_to_warehouse' cho đến khi Kho xác nhận cất lại vào kho
      if (newlyRejectedIds.length > 0) {
        await SerialNumber.update(
          {
            status: 'returned_to_warehouse',
            location: 'showroom',
            note: `[CHỜ KHO THU HỒI TỪ QUẦY ĐỔI TRẢ] Phiếu #${returnItem.id}`,
          },
          { where: { id: newlyRejectedIds }, transaction: t }
        );
      }

      const totalNewPrice = newSerials.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
      const creditAmount = Number(returnItem.soTienSauTruPhi || 0);
      returnItem.newSerialNumberId = uniqueTargetIds[0];
      returnItem.newSerialNumberIds = uniqueTargetIds;
      returnItem.confirmedAtCounterSerialIds = keptAtCounterIds;
      returnItem.pendingBringOutSerialIds = toBringOutIds;
      returnItem.pendingReturnSerialIds = nextPendingReturnIds;
      returnItem.soTienBuThemNeuCan = totalNewPrice - creditAmount;
      returnItem.saleRequestedWarehouseAt = new Date();

      const serialsStr = newSerials.map((s) => s.serialNumber).join(', ');
      let noteAppend = `[SALE]: Đã chốt ${newSerials.length} cỗ máy mới [${serialsStr}].`;

      if (toBringOutIds.length > 0 && (returnItem.warehouseNewConfirmedAt || returnItem.saleReceivedSerialAt || prevAtCounterSet.size > 0)) {
        const toBringNames = newSerials.filter((s) => toBringOutIds.includes(s.id)).map((s) => s.serialNumber).join(', ');
        const keptNames = newSerials.filter((s) => keptAtCounterIds.includes(s.id)).map((s) => s.serialNumber).join(', ');
        returnItem.warehouseNewConfirmedAt = null;
        returnItem.saleReceivedSerialAt = null;
        noteAppend += `\n[HỆ THỐNG]: Đợt mới chỉ yêu cầu Kho xuất thêm [${toBringNames}].${keptNames ? ` (Giữ nguyên tại quầy từ đợt trước: [${keptNames}])` : ''}`;
      }
      if (newlyRejectedIds.length > 0) {
        const rejectedSerialRows = await SerialNumber.findAll({
          where: { id: newlyRejectedIds },
          attributes: ['serialNumber'],
          transaction: t,
        });
        const rejStr = rejectedSerialRows.map((s) => s.serialNumber).join(', ');
        noteAppend += `\n[THU HỒI]: Khách không chọn [${rejStr}], yêu cầu Thủ kho xác nhận nhận lại vào kho.`;
      }

      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n${noteAppend}`.trim();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC B (Bước 2): THỦ KHO XÁC NHẬN ĐÃ ĐEM ĐÚNG SERIAL MỚI RA QUẦY
    if (step === 'warehouse_bring_new_serials' || (step === 'warehouse_confirm' && confirmNewSerial && !confirmOldSerial)) {
      if (returnItem.returnType === 'exchange' && !returnItem.saleRequestedWarehouseAt) {
        const error = new Error('Chưa thể xuất máy ra quầy vì nhân viên Sale chưa gửi yêu cầu chọn cỗ máy mới (Bước 1)');
        error.statusCode = 400;
        throw error;
      }
      const bringOutIds =
        Array.isArray(returnItem.pendingBringOutSerialIds) && returnItem.pendingBringOutSerialIds.length > 0
          ? returnItem.pendingBringOutSerialIds.map(Number)
          : Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0
          ? returnItem.newSerialNumberIds.map(Number)
          : returnItem.newSerialNumberId
          ? [Number(returnItem.newSerialNumberId)]
          : [];
      if (bringOutIds.length > 0) {
        await SerialNumber.update(
          {
            status: 'reserved',
            location: 'showroom',
            note: `[KHO ĐEM RA QUẦY ĐỔI TRẢ] Phiếu #${returnItem.id} - Thủ kho #${staffId}`,
          },
          {
            where: {
              id: bringOutIds,
              status: { [Op.in]: ['available', 'reserved'] },
            },
            transaction: t,
          }
        );
      }
      returnItem.warehouseStaffId = staffId;
      returnItem.warehouseNewConfirmedAt = new Date();
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THỦ KHO]: Đã đối chiếu đúng Serial mới từ kho và đem ra quầy bàn giao cho Sale.`.trim();
      await checkAndFinalizeOrder();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC C (Bước 3): SALE XÁC NHẬN ĐÃ NHẬN ĐÚNG SERIAL MỚI TỪ KHO
    if (step === 'sale_receive_new_serials' || step === 'sale_receive_serial') {
      if (returnItem.returnType === 'exchange' && !returnItem.warehouseNewConfirmedAt) {
        const error = new Error('Chưa thể xác nhận vì Thủ kho chưa bấm xác nhận đem cỗ máy mới ra quầy (Bước 2)');
        error.statusCode = 400;
        throw error;
      }
      returnItem.saleReceivedSerialAt = new Date();
      const targetAll = Array.isArray(returnItem.newSerialNumberIds) && returnItem.newSerialNumberIds.length > 0
        ? returnItem.newSerialNumberIds.map(Number)
        : (returnItem.newSerialNumberId ? [Number(returnItem.newSerialNumberId)] : []);
      const prevCounter = Array.isArray(returnItem.confirmedAtCounterSerialIds)
        ? returnItem.confirmedAtCounterSerialIds.map(Number)
        : [];
      const pendingBring = Array.isArray(returnItem.pendingBringOutSerialIds)
        ? returnItem.pendingBringOutSerialIds.map(Number)
        : targetAll;
      returnItem.confirmedAtCounterSerialIds = [...new Set([...prevCounter, ...pendingBring])].filter((id) =>
        targetAll.includes(id)
      );
      returnItem.pendingBringOutSerialIds = [];
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[SALE]: Đã kiểm tra đối chiếu nắp đáy và xác nhận nhận đúng Serial mới từ kho bàn giao.`.trim();
      await checkAndFinalizeOrder();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC D2: THỦ KHO XÁC NHẬN ĐÃ NHẬN LẠI SERIAL KHÁCH KHÔNG CHỌN (DO ĐỔI SANG MẪU KHÁC) VÀO KHO
    if (step === 'warehouse_receive_rejected_serials') {
      const pendingReturnIds = Array.isArray(returnItem.pendingReturnSerialIds)
        ? returnItem.pendingReturnSerialIds.map(Number).filter((id) => !isNaN(id) && id > 0)
        : [];
      if (pendingReturnIds.length === 0) {
        const error = new Error('Không có Serial nào đang chờ thu hồi về kho.');
        error.statusCode = 400;
        throw error;
      }

      const rejectedRows = await SerialNumber.findAll({
        where: { id: pendingReturnIds },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      for (const s of rejectedRows) {
        s.status = 'available';
        s.location = 'warehouse';
        s.note = `[KHO ĐÃ THU HỒI TỪ QUẦY ĐỔI TRẢ] Phiếu #${returnItem.id} - Thủ kho #${staffId}`;
        await s.save({ transaction: t });
      }

      const rejNames = rejectedRows.map((s) => s.serialNumber).join(', ');
      returnItem.warehouseStaffId = staffId;
      returnItem.pendingReturnSerialIds = [];
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THỦ KHO]: Đã đối chiếu và nhận lại Serial khách không chọn [${rejNames}] cất vào kho an toàn.`.trim();

      await checkAndFinalizeOrder();
      await returnItem.save({ transaction: t });
      return;
    }

    // THU NGÂN NHẮC KHO RA LẤY SERIAL THU HỒI (REFUND)
    if (step === 'cashier_call_warehouse_for_refund') {
      const serialStr = returnItem.oldSerial?.serialNumber || returnItem.oldSerialNumberId;
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THU NGÂN]: Đã phát thông báo gọi Thủ kho ra quầy tiếp nhận cỗ máy Serial [${serialStr}] vào kho.`.trim();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC D (Bước 4 ĐỔI HÀNG / Bước 2 HOÀN TIỀN): THỦ KHO XÁC NHẬN ĐÃ NHẬN SERIAL CŨ KHÁCH TRẢ VỀ KHO
    if (step === 'warehouse_receive_old_serial' || (step === 'warehouse_confirm' && confirmOldSerial)) {
      if (returnItem.returnType === 'exchange' && !returnItem.saleReceivedSerialAt) {
        const error = new Error('Chưa thể nhận máy cũ về kho vì nhân viên Sale chưa kiểm tra và xác nhận nhận đúng máy mới từ kho (Bước 3)');
        error.statusCode = 400;
        throw error;
      }
      if (returnItem.returnType === 'refund' && !returnItem.paymentSettledAt) {
        const error = new Error('Chưa thể nhận máy cũ vào kho vì Thu ngân chưa xác nhận hoàn tiền cho khách (Bước 1)');
        error.statusCode = 400;
        throw error;
      }
      returnItem.warehouseStaffId = staffId;
      await processOldSerial();
      const serialStr = returnItem.oldSerial?.serialNumber || returnItem.oldSerialNumberId;
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THỦ KHO]: Đã đối chiếu nắp đáy, nhận đúng Serial [${serialStr}] từ quầy thu ngân và đặt vào kho an toàn.`.trim();

      await checkAndFinalizeOrder();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC E (Bước 5 ĐỔI HÀNG / Bước 1 HOÀN TIỀN): THU NGÂN XÁC NHẬN THANH TOÁN (HỖ TRỢ TIỀN MẶT + CHUYỂN KHOẢN KẾT HỢP)
    if (step === 'cashier_settle_payment' || step === 'cashier_payment') {
      if (returnItem.returnType === 'exchange' && !returnItem.warehouseOldConfirmedAt) {
        const error = new Error('Chưa thể thanh toán xuất đơn đổi vì Thủ kho chưa xác nhận đã thu hồi cỗ máy cũ của khách về kho (Bước 4)');
        error.statusCode = 400;
        throw error;
      }
      if (
        returnItem.returnType === 'exchange' &&
        ((Array.isArray(returnItem.pendingBringOutSerialIds) && returnItem.pendingBringOutSerialIds.length > 0) ||
          !returnItem.saleReceivedSerialAt)
      ) {
        const error = new Error('Chưa thể thanh toán vì vẫn còn Serial mới chưa hoàn tất xuất kho & Sale xác nhận nhận máy (Bước 2 - Bước 3).');
        error.statusCode = 400;
        throw error;
      }
      if (
        returnItem.returnType === 'exchange' &&
        Array.isArray(returnItem.pendingReturnSerialIds) &&
        returnItem.pendingReturnSerialIds.length > 0
      ) {
        const error = new Error('Chưa thể thanh toán xuất đơn vì Thủ kho chưa xác nhận đã nhận lại Serial khách không chọn về kho.');
        error.statusCode = 400;
        throw error;
      }
      await processFinancials();
      const pmLabel = paymentMethod === 'split' ? `Kết hợp: ${Number(splitCashAmount).toLocaleString('vi-VN')}₫ tiền mặt + ${Number(splitBankAmount).toLocaleString('vi-VN')}₫ chuyển khoản` : paymentMethod;
      if (returnItem.returnType === 'refund') {
        const serialStr = returnItem.oldSerial?.serialNumber || returnItem.oldSerialNumberId;
        returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THU NGÂN]: Đã hoàn tiền cho khách thành công (${pmLabel}) và phát tín hiệu gọi Thủ kho ra quầy tiếp nhận Serial [${serialStr}].`.trim();
      } else {
        returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THU NGÂN]: Đã xác nhận thanh toán thành công (${pmLabel}).`.trim();
      }

      await checkAndFinalizeOrder();
      await returnItem.save({ transaction: t });
      return;
    }

    // BƯỚC F: THU NGÂN ĐỐI CHIẾU & TRAO MÁY CHO KHÁCH (NẾU CHƯA HOÀN TẤT)
    if (step === 'cashier_handover') {
      if (!returnItem.paymentSettledAt) {
        await processFinancials();
      }
      if (!returnItem.warehouseOldConfirmedAt) {
        await processOldSerial();
      }
      if (returnItem.returnType === 'exchange' && !returnItem.warehouseNewConfirmedAt) {
        returnItem.warehouseNewConfirmedAt = new Date();
      }

      await processNewSerialHandover();

      returnItem.cashierStaffId = staffId;
      returnItem.cashierHandoverAt = new Date();
      returnItem.warehouseConfirmedAt = returnItem.warehouseConfirmedAt || new Date();
      returnItem.status = 'completed';
      returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[THU NGÂN]: Đã đối chiếu đúng Serial và trao cỗ máy tận tay khách hàng.`.trim();

      if (returnItem.returnType === 'refund' && returnItem.order) {
        returnItem.order.orderStatus = 'returned';
        returnItem.order.paymentStatus = 'refunded';
        await returnItem.order.save({ transaction: t });
      }

      await returnItem.save({ transaction: t });
      return;
    }

    // COMPLETE ALL: Hoàn tất trọn gói (dành cho Admin/Manager)
    if (step === 'complete_all') {
      returnItem.saleRequestedWarehouseAt = returnItem.saleRequestedWarehouseAt || new Date();
      returnItem.warehouseNewConfirmedAt = returnItem.warehouseNewConfirmedAt || new Date();
      returnItem.saleReceivedSerialAt = returnItem.saleReceivedSerialAt || new Date();
      await processFinancials();
      await processOldSerial();
      if (returnItem.returnType === 'exchange') {
        returnItem.warehouseNewConfirmedAt = returnItem.warehouseNewConfirmedAt || new Date();
        await processNewSerialHandover();
      }
      returnItem.warehouseStaffId = returnItem.warehouseStaffId || staffId;
      returnItem.warehouseConfirmedAt = new Date();
      returnItem.cashierStaffId = returnItem.cashierStaffId || staffId;
      returnItem.cashierHandoverAt = new Date();
      returnItem.status = 'completed';

      // Cập nhật trạng thái Order nếu tất cả serials đã trả (đối với refund)
      if (returnItem.returnType === 'refund') {
        const orderSerials = await OrderItemSerial.findAll({
          include: [{ model: OrderItem, as: 'orderItem', where: { orderId: returnItem.orderId } }],
          transaction: t,
        });
        const allSerialIds = orderSerials.map((s) => s.serialNumberId);
        const completedReturns = await OrderReturn.findAll({
          where: { orderId: returnItem.orderId, status: 'completed' },
          attributes: ['oldSerialNumberId'],
          transaction: t,
        });
        const returnedSet = new Set(completedReturns.map((r) => r.oldSerialNumberId));
        returnedSet.add(returnItem.oldSerialNumberId);

        const allReturned = allSerialIds.length > 0 && allSerialIds.every((id) => returnedSet.has(id));
        if (allReturned && returnItem.order) {
          returnItem.order.orderStatus = 'returned';
          returnItem.order.paymentStatus = 'refunded';
          await returnItem.order.save({ transaction: t });
        }
      }

      await returnItem.save({ transaction: t });
    }
  });

  // Ghi nhật ký kiểm toán theo từng bước đổi trả
  try {
    const stepDescMap = {
      cashier_settle_payment: 'Thu ngân xác nhận chi tiền / thu tiền bù chênh lệch',
      cashier_call_warehouse_for_refund: 'Thu ngân chi tiền hoàn trả và gọi thủ kho ra quầy nhận máy',
      warehouse_receive_old_serial: 'Thủ kho xác nhận đã nhận cỗ máy cũ và cất vào kho an toàn',
      warehouse_receive_rejected_serials: 'Thủ kho xác nhận đã nhận lại Serial khách không chọn cất vào kho',
      warehouse_bring_new_serials: 'Thủ kho xuất cỗ máy mới ra quầy bàn giao cho Sale',
      sale_receive_new_serials: 'Sale kiểm tra nắp đáy và xác nhận nhận đúng Serial mới từ kho',
      cashier_handover: 'Thu ngân trao cỗ máy mới tận tay khách hàng',
      complete_all: 'Hoàn tất toàn bộ quy trình đổi trả / hoàn tiền',
    };
    const desc = stepDescMap[step] || `Xử lý bước [${step}] phiếu đổi trả`;
    await recordAuditLog({
      actorType: 'admin',
      actorId: staffId,
      action: 'update',
      tableName: 'order_returns',
      recordId: returnId,
      note: `Phiếu đổi trả #${returnId}: ${desc}`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log xử lý bước đổi trả:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'returns',
    action: `step_${step}`,
    entityId: returnId,
    summary: `Cập nhật bước đổi trả phiếu #${returnId}`,
    positions: ['sales', 'cashier', 'warehouse', 'technician'],
    actorAdminId: staffId || null,
  });
  emitAdminEvent({
    topic: 'inventory',
    action: 'return_synced',
    entityId: returnId,
    positions: ['warehouse', 'sales', 'cashier'],
    actorAdminId: staffId || null,
  });
  emitAdminEvent({
    topic: 'orders',
    action: 'return_synced',
    entityId: returnId,
    positions: ['sales', 'cashier'],
    actorAdminId: staffId || null,
  });

  return await getReturnDetail(returnId);
};

/**
 * Bước 3.5: Nhân Viên Sale Tạo Đơn Đổi Sản Phẩm Mới Tại Quầy POS (POS Counter Exchange)
 */
export const finalizePosExchange = async ({
  returnId,
  staffId,
  userPosition,
  newSerialNumberIds,
  paymentMethod = 'cash',
  splitCashAmount = 0,
  splitBankAmount = 0,
  shiftId = null,
  note = '',
  vnpayTxnRef = '',
}) => {
  await sequelize.transaction(async (t) => {
    const returnItem = await OrderReturn.findByPk(returnId, {
      include: [
        { model: Order, as: 'order' },
        {
          model: SerialNumber,
          as: 'oldSerial',
          include: [{ model: ProductVariant, as: 'variant', include: [{ model: Product, as: 'product' }] }],
        },
      ],
      transaction: t,
      lock: true,
    });

    if (!returnItem) {
      const error = new Error('Phiếu đổi trả không tồn tại');
      error.statusCode = 404;
      throw error;
    }

    if (returnItem.returnType !== 'exchange') {
      const error = new Error('Chỉ phiếu có loại yêu cầu Đổi hàng (exchange) mới thực hiện được trên quầy POS');
      error.statusCode = 400;
      throw error;
    }

    if (returnItem.status !== 'approved') {
      const error = new Error(`Phiếu đổi trả đang ở trạng thái "${returnItem.status}", chỉ phiếu đã được Quản lý duyệt ("approved") mới có thể tạo đơn đổi POS`);
      error.statusCode = 400;
      throw error;
    }

    // Bắt buộc trải qua đủ 4 bước bàn giao trước khi được phép lên đơn đổi hàng (Bước 5)
    if (!returnItem.saleRequestedWarehouseAt) {
      const error = new Error('Vui lòng thực hiện Bước 1: Nhân viên Sale phát lệnh yêu cầu Kho đem cỗ máy mới ra quầy');
      error.statusCode = 400;
      throw error;
    }
    if (!returnItem.warehouseNewConfirmedAt) {
      const error = new Error('Vui lòng chờ Bước 2: Nhân viên Kho bấm xác nhận đã chọn đúng serial và đem cỗ máy mới ra quầy');
      error.statusCode = 400;
      throw error;
    }
    if (!returnItem.saleReceivedSerialAt) {
      const error = new Error('Vui lòng thực hiện Bước 3: Nhân viên Sale kiểm tra thực tế và bấm xác nhận đã nhận đúng serial từ Kho');
      error.statusCode = 400;
      throw error;
    }
    if (!returnItem.warehouseOldConfirmedAt) {
      const error = new Error('Vui lòng hoàn thành Bước 4: Thủ kho phải xác nhận đã thu hồi cỗ máy cũ của khách về kho an toàn trước khi lên đơn đổi');
      error.statusCode = 400;
      throw error;
    }
    if (Array.isArray(returnItem.pendingBringOutSerialIds) && returnItem.pendingBringOutSerialIds.length > 0) {
      const error = new Error('Vẫn còn Serial mới chưa hoàn tất xuất kho & Sale xác nhận nhận máy (Bước 2 - Bước 3).');
      error.statusCode = 400;
      throw error;
    }
    if (Array.isArray(returnItem.pendingReturnSerialIds) && returnItem.pendingReturnSerialIds.length > 0) {
      const error = new Error('Thủ kho chưa xác nhận đã thu hồi Serial khách không chọn về lại kho.');
      error.statusCode = 400;
      throw error;
    }

    // Kiểm tra danh sách Serial mới do Sale chọn tại quầy
    let targetSerialIds = [];
    if (Array.isArray(newSerialNumberIds) && newSerialNumberIds.length > 0) {
      targetSerialIds = newSerialNumberIds.map(Number).filter((id) => !isNaN(id) && id > 0);
    }
    if (targetSerialIds.length === 0) {
      const error = new Error('Vui lòng chọn ít nhất 1 cỗ máy mới trên quầy POS để đổi cho khách');
      error.statusCode = 400;
      throw error;
    }

    if (targetSerialIds.includes(Number(returnItem.oldSerialNumberId))) {
      const error = new Error('Serial cỗ máy mới không được trùng với Serial mang trả');
      error.statusCode = 400;
      throw error;
    }

    const newSerials = await SerialNumber.findAll({
      where: { id: targetSerialIds },
      include: [
        {
          model: ProductVariant,
          as: 'variant',
          include: [{ model: Product, as: 'product' }],
        },
      ],
      transaction: t,
    });

    if (newSerials.length !== targetSerialIds.length) {
      const error = new Error('Một số Serial mới không tìm thấy trong hệ thống');
      error.statusCode = 400;
      throw error;
    }

    const allowedReservedIds = new Set([
      ...(Array.isArray(returnItem.confirmedAtCounterSerialIds) ? returnItem.confirmedAtCounterSerialIds.map(Number) : []),
      ...(Array.isArray(returnItem.newSerialNumberIds) ? returnItem.newSerialNumberIds.map(Number) : []),
      ...(returnItem.newSerialNumberId ? [Number(returnItem.newSerialNumberId)] : []),
    ]);

    for (const s of newSerials) {
      const isReservedForThisTicket = s.status === 'reserved' && allowedReservedIds.has(Number(s.id));
      if (s.status !== 'available' && !isReservedForThisTicket) {
        const error = new Error(`Serial ${s.serialNumber} không khả dụng hoặc đã xuất bán`);
        error.statusCode = 400;
        throw error;
      }
    }

    // 1. Tính toán tài chính POS
    const totalNewPrice = newSerials.reduce((sum, s) => sum + Number(s.variant?.price || 0), 0);
    const sauTruPhi = Number(returnItem.soTienSauTruPhi || 0);
    const buThemAmount = totalNewPrice - sauTruPhi;

    returnItem.newSerialNumberId = targetSerialIds[0];
    returnItem.newSerialNumberIds = targetSerialIds;
    returnItem.soTienBuThemNeuCan = buThemAmount;

    // 2. Hạch toán ca thu ngân (CashierShift) - Bắt buộc có ca mở & đã xác nhận quỹ két
    const openShift = await requireConfirmedOpenShift({
      shiftId,
      transaction: t,
      actionLabel: 'thực hiện đổi hàng POS',
    });
    const targetShiftId = openShift.id;

    const serialListStr = newSerials.map((s) => s.serialNumber).join(', ');
    if (buThemAmount > 0) {
      if (paymentMethod === 'split') {
        const cashPart = Number(splitCashAmount ?? 0);
        const bankPart = Number(splitBankAmount ?? 0);
        if (!Number.isFinite(cashPart) || !Number.isFinite(bankPart) || cashPart < 0 || bankPart < 0) {
          const error = new Error('Số tiền mặt và chuyển khoản chia tiền phải là số hợp lệ >= 0');
          error.statusCode = 400;
          throw error;
        }
        if (Math.abs(cashPart + bankPart - buThemAmount) > 100) {
          const error = new Error(
            `Tổng tiền mặt (${cashPart.toLocaleString('vi-VN')}₫) và chuyển khoản (${bankPart.toLocaleString('vi-VN')}₫) phải bằng số tiền khách bù (${buThemAmount.toLocaleString('vi-VN')}₫)`
          );
          error.statusCode = 400;
          throw error;
        }
        if (cashPart > 0) {
          await PaymentTransaction.create(
            {
              orderId: returnItem.orderId,
              orderReturnId: returnItem.id,
              shiftId: targetShiftId,
              processedByAdminId: staffId,
              transactionType: 'in',
              paymentMethod: 'cash',
              amount: cashPart,
              note: note?.trim() || `[POS Thanh toán kết hợp] Thu tiền mặt vào két ca khi đổi sang [${serialListStr}] (Phiếu #${returnItem.id})`,
              createdAt: new Date(),
            },
            { transaction: t }
          );
        }
        if (bankPart > 0) {
          const existingVnpayTx = vnpayTxnRef
            ? await PaymentTransaction.findOne({
                where: {
                  orderReturnId: returnItem.id,
                  paymentMethod: 'vnpay',
                  note: { [Op.like]: `%[REF:${vnpayTxnRef}]%` },
                },
                transaction: t,
              })
            : null;
          if (existingVnpayTx) {
            existingVnpayTx.shiftId = targetShiftId;
            existingVnpayTx.processedByAdminId = staffId;
            await existingVnpayTx.save({ transaction: t });
          } else {
            await PaymentTransaction.create(
              {
                orderId: returnItem.orderId,
                orderReturnId: returnItem.id,
                shiftId: targetShiftId,
                processedByAdminId: staffId,
                transactionType: 'in',
                paymentMethod: 'bank_transfer',
                amount: bankPart,
                note: note?.trim() || `[POS Thanh toán kết hợp] Khách chuyển khoản ngân hàng khi đổi sang [${serialListStr}] (Phiếu #${returnItem.id})`,
                createdAt: new Date(),
              },
              { transaction: t }
            );
          }
        }
        returnItem.splitCashAmount = cashPart;
        returnItem.splitBankAmount = bankPart;
        returnItem.paymentMethodUsed = 'split';
      } else {
        const existingVnpayTx = vnpayTxnRef
          ? await PaymentTransaction.findOne({
              where: {
                orderReturnId: returnItem.id,
                paymentMethod: 'vnpay',
                note: { [Op.like]: `%[REF:${vnpayTxnRef}]%` },
              },
              transaction: t,
            })
          : null;
        if (existingVnpayTx) {
          existingVnpayTx.shiftId = targetShiftId;
          existingVnpayTx.processedByAdminId = staffId;
          await existingVnpayTx.save({ transaction: t });
        } else {
          await PaymentTransaction.create(
            {
              orderId: returnItem.orderId,
              orderReturnId: returnItem.id,
              shiftId: targetShiftId,
              processedByAdminId: staffId,
              transactionType: 'in',
              paymentMethod,
              amount: buThemAmount,
              note: note?.trim() || `[POS Bù Tiền Đổi Hàng]: Khách bù tiền đổi sang ${newSerials.length} máy mới [${serialListStr}] (Phiếu #${returnItem.id})`,
              createdAt: new Date(),
            },
            { transaction: t }
          );
        }
        returnItem.paymentMethodUsed = paymentMethod;
      }
    } else if (buThemAmount < 0) {
      await PaymentTransaction.create(
        {
          orderId: returnItem.orderId,
          orderReturnId: returnItem.id,
          shiftId: targetShiftId,
          processedByAdminId: staffId,
          transactionType: 'out',
          paymentMethod: paymentMethod === 'split' ? 'cash' : paymentMethod,
          amount: Math.abs(buThemAmount),
          note: note?.trim() || `[POS Hoàn Tiền Chênh Lệch]: Shop hoàn trả tiền thừa đổi sang [${serialListStr}] (Phiếu #${returnItem.id})`,
          createdAt: new Date(),
        },
        { transaction: t }
      );
      returnItem.paymentMethodUsed = paymentMethod;
    }

    // 3. Tạo Đơn Hàng Mới tại quầy POS (Order)
    const exchangeOrderCode = `ORD-EXC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const finalOrderTotal = buThemAmount > 0 ? buThemAmount : 0;

    const exchangeOrder = await Order.create(
      {
        orderCode: exchangeOrderCode,
        banOnlineHoacOffline: 'offline',
        userId: returnItem.order?.userId || null,
        userAddressId: returnItem.order?.userAddressId || null,
        shippingAddressSnapshot: returnItem.order?.shippingAddressSnapshot || null,
        saleStaffId: staffId,
        shiftId: targetShiftId,
        tongTienBanDau: totalNewPrice,
        tongTienDonHang: finalOrderTotal,
        paymentMethod,
        paymentStatus: 'paid',
        orderStatus: 'completed',
        createdAt: new Date(),
      },
      { transaction: t }
    );

    returnItem.exchangeOrderId = exchangeOrder.id;

    // 4. Tạo OrderItem, OrderItemSerial, Warranty cho từng Serial mới
    for (const s of newSerials) {
      s.status = 'sold';
      s.location = 'customer';
      await s.save({ transaction: t });

      const itemPrice = Number(s.variant?.price || 0);
      const orderItem = await OrderItem.create(
        {
          orderId: exchangeOrder.id,
          variantId: s.variantId,
          giaSanPhamTaiLucDo: itemPrice,
          quantity: 1,
        },
        { transaction: t }
      );

      await OrderItemSerial.create(
        {
          orderItemId: orderItem.id,
          serialNumberId: s.id,
          serialNumberSnapshot: s.serialNumber,
          warehouseStaffId: staffId,
          handoverToSaleAt: new Date(),
          saleConfirmedReceived: true,
          saleConfirmedByAdminId: staffId,
          saleConfirmedAt: new Date(),
          itemStatus: 'normal',
        },
        { transaction: t }
      );

      // Cấp Thẻ bảo hành điện tử chính hãng gắn vào Đơn hàng mới
      const warrantyMonths = s.variant?.product?.warrantyMonths || 60;
      const startDate = new Date();
      const endDate = new Date(startDate.getTime() + warrantyMonths * 30 * 24 * 60 * 60 * 1000);
      const cardCode = `WRT-${s.serialNumber}-${Math.floor(1000 + Math.random() * 9000)}`;

      await Warranty.create(
        {
          serialNumberId: s.id,
          userId: returnItem.order?.userId || null,
          orderId: exchangeOrder.id,
          cardCode,
          startDate,
          ngayHetBaoHanh: endDate,
          status: 'active',
          activatedAt: new Date(),
        },
        { transaction: t }
      );
    }

    // 5. Thu hồi Serial cũ về kho & Hủy bảo hành cũ
    const oldSerial = returnItem.oldSerial;
    if (oldSerial) {
      oldSerial.status = 'returned_to_warehouse';
      oldSerial.itemCondition = 'pre_owned'; // Tự động cập nhật tình trạng sang Hàng Cũ (Đã qua sử dụng)
      oldSerial.location = 'warehouse';
      oldSerial.warehouseConfirmedById = staffId;
      oldSerial.warehouseConfirmedAt = new Date();
      oldSerial.note = `[THU HỒI ĐỔI HÀNG POS]: Nhập kho từ đơn #${returnItem.orderId} (Phiếu #${returnItem.id}). Tình trạng: Hàng cũ (Pre-owned). Khách đổi sang đơn #${exchangeOrder.orderCode}. Ghi chú: ${note?.trim() || returnItem.reason}`;
      await oldSerial.save({ transaction: t });
    }

    await Warranty.update(
      { status: 'void' },
      {
        where: {
          serialNumberId: returnItem.oldSerialNumberId,
          status: { [Op.in]: ['active', 'pending_activation'] },
        },
        transaction: t,
      }
    );

    await OrderItemSerial.update(
      { itemStatus: 'exchanged' },
      {
        where: { serialNumberId: returnItem.oldSerialNumberId },
        transaction: t,
      }
    );

    // 6. Cập nhật phiếu đổi trả & Cộng giá trị sản phẩm mới vào hạng thành viên (CRM)
    if (returnItem.order?.userId && totalNewPrice > 0) {
      await checkAndRankUpUser(returnItem.order.userId, totalNewPrice, t);
    }

    returnItem.saleRequestedWarehouseAt = returnItem.saleRequestedWarehouseAt || new Date();
    returnItem.warehouseNewConfirmedAt = new Date();
    returnItem.saleReceivedSerialAt = new Date();
    returnItem.pendingBringOutSerialIds = [];
    returnItem.pendingReturnSerialIds = [];
    returnItem.cashierStaffId = staffId;
    returnItem.paymentSettledAt = new Date();
    returnItem.warehouseOldConfirmedAt = new Date();
    returnItem.warehouseConfirmedAt = new Date();
    returnItem.cashierHandoverAt = new Date();
    returnItem.status = 'completed';
    const pmLog = paymentMethod === 'split' ? `Kết hợp: ${Number(splitCashAmount).toLocaleString('vi-VN')}₫ tiền mặt + ${Number(splitBankAmount).toLocaleString('vi-VN')}₫ chuyển khoản` : paymentMethod;
    returnItem.inspectionNote = `${returnItem.inspectionNote || ''}\n[SALE TẠO ĐƠN ĐỔI POS]: Đã lên đơn đổi hàng #${exchangeOrderCode} (${pmLog}), cấn trừ ${sauTruPhi.toLocaleString('vi-VN')} đ, thanh toán ${buThemAmount >= 0 ? '+' : ''}${buThemAmount.toLocaleString('vi-VN')} đ, đã bàn giao thẻ BH và cỗ máy mới tận tay khách hàng.`.trim();

    await returnItem.save({ transaction: t });
  });

  // Ghi nhật ký kiểm toán: Đổi hàng POS thành công
  try {
    await recordAuditLog({
      actorType: 'admin',
      actorId: staffId,
      action: 'update',
      tableName: 'order_returns',
      recordId: returnId,
      note: `Xuất đơn đổi POS thành công cho phiếu #${returnId}. Thu hồi Serial cũ và bàn giao cỗ máy mới cho khách.`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log đổi POS:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'returns',
    action: 'pos_exchange_completed',
    entityId: returnId,
    summary: `Hoàn tất đổi trả quầy POS phiếu #${returnId}`,
    positions: ['sales', 'cashier', 'warehouse', 'technician'],
    actorAdminId: staffId || null,
  });
  emitAdminEvent({
    topic: 'inventory',
    action: 'return_completed',
    entityId: returnId,
    positions: ['warehouse', 'sales', 'cashier'],
    actorAdminId: staffId || null,
  });
  emitAdminEvent({
    topic: 'orders',
    action: 'exchange_created',
    entityId: returnId,
    positions: ['sales', 'cashier', 'warehouse'],
    actorAdminId: staffId || null,
  });
  emitAdminEvent({
    topic: 'shifts',
    action: 'updated',
    positions: ['sales', 'cashier'],
    actorAdminId: staffId || null,
  });

  return await getReturnDetail(returnId);
};

import { Op } from 'sequelize';
import {
  sequelize,
  ServiceTicket,
  ServiceTicketItem,
  WatchService,
  SerialNumber,
  Warranty,
  User,
  Admin,
  CashierShift,
  PaymentTransaction,
  ProductVariant,
  Product,
} from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';
import { requireConfirmedOpenShift } from './shift.service.js';

/**
 * Sinh mã phiếu dịch vụ tự động theo định dạng DV-YYMM-XXXX (VD: DV-2611-0001)
 */
export const generateTicketCode = async () => {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `DV-${yy}${mm}-`;

  const lastTicket = await ServiceTicket.findOne({
    where: {
      ticketCode: {
        [Op.like]: `${prefix}%`,
      },
    },
    order: [['id', 'DESC']],
  });

  let nextNum = 1;
  if (lastTicket && lastTicket.ticketCode) {
    const parts = lastTicket.ticketCode.split('-');
    if (parts.length === 3) {
      const parsed = parseInt(parts[2], 10);
      if (!isNaN(parsed)) {
        nextNum = parsed + 1;
      }
    }
  }

  return `${prefix}${String(nextNum).padStart(4, '0')}`;
};

/**
 * Lập phiếu dịch vụ tiếp nhận mới (Hỗ trợ cả Serial có sẵn hoặc Đồng hồ ngoài, đa hạng mục)
 */
export const createServiceTicket = async (data, creatorAdminId = null) => {
  const {
    customerId,
    customerName,
    customerPhone,
    serialNumberId,
    isExternalWatch,
    externalBrand,
    externalModel,
    externalSerial,
    visualConditionDescription,
    visualConditionImages,
    assignedTechnicianId,
    appointmentDate,
    note,
    items = [],
  } = data;

  if (!customerName || !customerName.trim()) {
    const err = new Error('Vui lòng nhập tên khách hàng liên hệ');
    err.statusCode = 400;
    throw err;
  }

  if (!customerPhone || !customerPhone.trim()) {
    const err = new Error('Vui lòng nhập số điện thoại khách hàng');
    err.statusCode = 400;
    throw err;
  }

  const cleanPhone = normalizeVietnamPhone(customerPhone);
  if (!isValidVietnamPhone(cleanPhone)) {
    const err = new Error('Số điện thoại không đúng định dạng di động Việt Nam');
    err.statusCode = 400;
    throw err;
  }

  if (!items || items.length === 0) {
    const err = new Error('Vui lòng thêm ít nhất 1 hạng mục kỹ thuật hoặc bảo hành cho phiếu tiếp nhận');
    err.statusCode = 400;
    throw err;
  }

  // Kiểm tra thẻ bảo hành điện tử nếu có serialNumberId
  let warrantyId = null;
  let resolvedCustomerId = customerId || null;
  if (serialNumberId && !isExternalWatch) {
    const activeWarranty = await Warranty.findOne({
      where: {
        serialNumberId,
        status: { [Op.in]: ['active', 'pending_activation'] },
        ngayHetBaoHanh: {
          [Op.gte]: new Date(),
        },
      },
    });
    if (activeWarranty) {
      warrantyId = activeWarranty.id;
      if (!resolvedCustomerId && activeWarranty.userId) {
        resolvedCustomerId = activeWarranty.userId;
      }
    }
  }

  // Tự động tìm ID tài khoản khách hàng nếu có số điện thoại
  if (!resolvedCustomerId && cleanPhone) {
    const existingUser = await User.findOne({
      where: { phone: cleanPhone },
    });
    if (existingUser) {
      resolvedCustomerId = existingUser.id;
    }
  }

  // Tải danh mục dịch vụ để kiểm soát cờ isWarrantyEligible
  const allServices = await WatchService.findAll();
  const serviceMap = new Map(allServices.map((s) => [Number(s.id), s]));

  const ticketCode = await generateTicketCode();

  // Tính toán chi phí các hạng mục với quy tắc ràng buộc bảo hành nghiêm ngặt
  let totalCost = 0;
  let warrantyCoverageAmount = 0;
  let finalAmount = 0;

  const processedItems = items.map((item) => {
    const rawPrice = Number(item.price);
    const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;
    let isWarranty = item.itemType === 'warranty';

    // Ràng buộc 1: Nếu đồng hồ mua ngoài hoặc không có bảo hành hợp lệ => không thể chọn bảo hành
    if (isWarranty && (!warrantyId || isExternalWatch)) {
      isWarranty = false;
    }

    // Ràng buộc 2: Nếu dịch vụ không thuộc diện bảo hành (isWarrantyEligible = false / 0, ví dụ: Thay dây) => bắt buộc tính phí
    if (isWarranty && item.serviceId) {
      const svc = serviceMap.get(Number(item.serviceId));
      if (svc && !svc.isWarrantyEligible) {
        isWarranty = false;
      }
    }

    const warrantyCoverage = isWarranty ? price : 0;
    const itemFinal = Math.max(0, price - warrantyCoverage);

    totalCost += price;
    warrantyCoverageAmount += warrantyCoverage;
    finalAmount += itemFinal;

    return {
      serviceId: item.serviceId || null,
      serviceName: item.serviceName || 'Hạng mục kỹ thuật',
      itemType: isWarranty ? 'warranty' : 'paid_service',
      price,
      warrantyCoverage,
      finalAmount: itemFinal,
      technicianNote: item.technicianNote || null,
    };
  });

  let createdTicket = null;
  const transaction = await sequelize.transaction();
  try {
    const ticket = await ServiceTicket.create(
      {
        ticketCode,
        customerId: resolvedCustomerId,
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        serialNumberId: serialNumberId || null,
        warrantyId,
        isExternalWatch: Boolean(isExternalWatch),
        externalBrand: externalBrand || null,
        externalModel: externalModel || null,
        externalSerial: externalSerial || null,
        visualConditionDescription: visualConditionDescription || null,
        visualConditionImages: visualConditionImages || null,
        assignedTechnicianId: assignedTechnicianId || creatorAdminId || null,
        status: 'repairing',
        totalCost,
        warrantyCoverageAmount,
        finalAmount,
        paymentStatus: 'unpaid',
        appointmentDate: appointmentDate || null,
        note: note || null,
      },
      { transaction }
    );
    createdTicket = ticket;

    for (const item of processedItems) {
      await ServiceTicketItem.create(
        {
          ticketId: ticket.id,
          ...item,
        },
        { transaction }
      );
    }

    await transaction.commit();

    emitAdminEvent({
      topic: 'warranties',
      action: 'ticket_created',
      entityId: createdTicket.id,
      summary: `Phiếu dịch vụ mới #${createdTicket.ticketCode} (${createdTicket.customerName})`,
      positions: ['technician', 'sales'],
      actorAdminId: creatorAdminId || null,
    });

    // Ghi Audit Log kiểm toán hệ thống
    try {
      const creatorName = creatorAdminId ? `Kỹ thuật viên #${creatorAdminId}` : 'Kỹ thuật viên';
      await recordAuditLog({
        actorType: creatorAdminId ? 'admin' : 'system',
        actorId: creatorAdminId || null,
        action: 'insert',
        tableName: 'service_tickets',
        recordId: createdTicket.id,
        note: `Lập phiếu bảo hành/dịch vụ #${createdTicket.ticketCode} (Khách: ${createdTicket.customerName}). Cỗ máy tự động chuyển sang [Đang sửa chữa] bởi ${creatorName}.`,
      });
    } catch (auditErr) {
      console.warn('[Audit Log Warning] Lỗi ghi audit log tạo phiếu dịch vụ:', auditErr.message);
    }
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    throw error;
  }

  return await getServiceTicketById(createdTicket.id);
};

/**
 * Lấy chi tiết phiếu dịch vụ kỹ thuật theo ID
 */
export const getServiceTicketById = async (id, reqUser = null) => {
  const ticket = await ServiceTicket.findByPk(id, {
    include: [
      {
        model: ServiceTicketItem,
        as: 'items',
        include: [
          {
            model: WatchService,
            as: 'service',
            attributes: ['id', 'name', 'serviceType', 'basePrice'],
          },
        ],
      },
      {
        model: User,
        as: 'customer',
        attributes: ['id', 'name', 'phone', 'email'],
      },
      {
        model: Admin,
        as: 'technician',
        attributes: ['id', 'name', 'staffCode', 'position'],
      },
      {
        model: Admin,
        as: 'cashierAdmin',
        attributes: ['id', 'name', 'staffCode'],
      },
      {
        model: SerialNumber,
        as: 'serialNumber',
        attributes: ['id', 'serialNumber', 'itemCondition'],
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            attributes: ['id', 'sku', 'price'],
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['id', 'name', 'brandId'],
              },
            ],
          },
        ],
      },
      {
        model: Warranty,
        as: 'warranty',
        attributes: ['id', 'cardCode', 'userId', 'startDate', 'ngayHetBaoHanh', 'status'],
      },
      {
        model: CashierShift,
        as: 'shift',
        attributes: ['id', 'openedAt', 'closedAt', 'status'],
      },
    ],
  });

  if (!ticket) return null;

  // Kiểm soát quyền xem chi tiết đối với tài khoản khách hàng
  if (reqUser && (reqUser.role === 'customer' || reqUser.userType === 'user')) {
    const isOwnerById = ticket.customerId && Number(ticket.customerId) === Number(reqUser.id);
    const isOwnerByPhone = reqUser.phone && ticket.customerPhone === reqUser.phone;
    const isOwnerByWarranty = ticket.warranty?.userId && Number(ticket.warranty.userId) === Number(reqUser.id);

    let isOwnerBySerial = false;
    if (!isOwnerById && !isOwnerByPhone && !isOwnerByWarranty && ticket.serialNumberId) {
      const ownedWarranty = await Warranty.findOne({
        where: { userId: reqUser.id, serialNumberId: ticket.serialNumberId },
      });
      isOwnerBySerial = Boolean(ownedWarranty);
    }

    if (!isOwnerById && !isOwnerByPhone && !isOwnerByWarranty && !isOwnerBySerial) {
      const err = new Error('Bạn không có quyền xem chi tiết phiếu dịch vụ này');
      err.statusCode = 403;
      throw err;
    }
  }

  return ticket;
};

/**
 * Danh sách phiếu dịch vụ kèm lọc đa chiều
 */
export const getServiceTickets = async (query = {}, reqUser = null) => {
  const where = {};

  if (query.status && query.status !== 'all') {
    where.status = query.status;
  }

  if (query.paymentStatus && query.paymentStatus !== 'all') {
    where.paymentStatus = query.paymentStatus;
  }

  // Lọc theo dạng đơn: chỉ bảo hành (0đ) | chỉ tính phí | đơn hỗn hợp
  if (query.ticketType === 'warranty_only') {
    where.totalCost = { [Op.gt]: 0 };
    where.finalAmount = 0;
  } else if (query.ticketType === 'paid_only') {
    where.warrantyCoverageAmount = 0;
    where.finalAmount = { [Op.gt]: 0 };
  } else if (query.ticketType === 'mixed') {
    where.warrantyCoverageAmount = { [Op.gt]: 0 };
    where.finalAmount = { [Op.gt]: 0 };
  }

  const andConditions = [];

  // Tìm kiếm text
  if (query.search && query.search.trim()) {
    const q = query.search.trim();
    andConditions.push({
      [Op.or]: [
        { ticketCode: { [Op.like]: `%${q}%` } },
        { customerName: { [Op.like]: `%${q}%` } },
        { customerPhone: { [Op.like]: `%${q}%` } },
        { externalBrand: { [Op.like]: `%${q}%` } },
        { externalModel: { [Op.like]: `%${q}%` } },
        { externalSerial: { [Op.like]: `%${q}%` } },
      ],
    });
  }

  // Nếu là khách hàng xem đơn của mình: lấy tất cả phiếu gắn với ID, SĐT, hoặc Thẻ bảo hành/Serial của khách
  if (reqUser && (reqUser.role === 'customer' || reqUser.userType === 'user')) {
    const customerConds = [{ customerId: reqUser.id }];
    if (reqUser.phone) {
      customerConds.push({ customerPhone: reqUser.phone });
    }

    // Tra cứu danh sách thẻ bảo hành và số serial thuộc quyền sở hữu của khách hàng này
    const userWarranties = await Warranty.findAll({
      where: { userId: reqUser.id },
      attributes: ['id', 'serialNumberId'],
    });
    const wIds = userWarranties.map((w) => w.id).filter(Boolean);
    const sIds = userWarranties.map((w) => w.serialNumberId).filter(Boolean);

    if (wIds.length > 0) {
      customerConds.push({ warrantyId: { [Op.in]: wIds } });
    }
    if (sIds.length > 0) {
      customerConds.push({ serialNumberId: { [Op.in]: sIds } });
    }

    andConditions.push({ [Op.or]: customerConds });
  }

  if (andConditions.length > 0) {
    where[Op.and] = andConditions;
  }

  return await ServiceTicket.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: ServiceTicketItem,
        as: 'items',
      },
      {
        model: User,
        as: 'customer',
        attributes: ['id', 'name', 'phone'],
      },
      {
        model: Admin,
        as: 'technician',
        attributes: ['id', 'name', 'staffCode'],
      },
      {
        model: Admin,
        as: 'cashierAdmin',
        attributes: ['id', 'name', 'staffCode'],
      },
      {
        model: SerialNumber,
        as: 'serialNumber',
        attributes: ['id', 'serialNumber'],
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
          },
        ],
      },
      {
        model: Warranty,
        as: 'warranty',
        attributes: ['id', 'cardCode', 'ngayHetBaoHanh', 'status'],
      },
    ],
  });
};

/**
 * Cập nhật tiến độ kỹ thuật
 */
export const updateTicketStatus = async (id, { status, assignedTechnicianId, appointmentDate, note }, reqUser = null) => {
  const ticket = await ServiceTicket.findByPk(id);
  if (!ticket) {
    const err = new Error(`Không tìm thấy phiếu dịch vụ #${id}`);
    err.statusCode = 404;
    throw err;
  }

  const prevStatus = ticket.status;
  let targetStatus = status;

  // PHÂN QUYỀN RÕ RÀNG: Kỹ thuật viên sau khi sửa xong chỉ được chuyển sang 'ready_for_pickup' (bàn giao ra quầy thu ngân).
  // Thao tác 'completed' (đã bàn giao tận tay khách) bắt buộc do Thu ngân thực hiện khi thu tiền / giao máy.
  if (reqUser?.position === 'technician' && targetStatus === 'completed') {
    targetStatus = 'ready_for_pickup';
  }

  if (targetStatus) {
    ticket.status = targetStatus;
    if (targetStatus === 'completed' && !ticket.deliveredDate) {
      ticket.deliveredDate = new Date();
    }
  }
  if (assignedTechnicianId !== undefined) ticket.assignedTechnicianId = assignedTechnicianId;
  if (appointmentDate !== undefined) ticket.appointmentDate = appointmentDate;
  if (note !== undefined) ticket.note = note;

  await ticket.save();

  // Ghi Audit Log kiểm toán hệ thống
  try {
    const staffName = reqUser?.name || (reqUser?.id ? `Nhân viên #${reqUser.id}` : 'Kỹ thuật viên');
    let logNote = `Phiếu dịch vụ #${ticket.ticketCode}: Chuyển tiến trình từ [${prevStatus}] ➔ [${ticket.status}] bởi ${staffName}`;
    if (ticket.status === 'ready_for_pickup') {
      logNote = `[KỸ THUẬT]: Đã hoàn tất sửa chữa, kiểm định nắp đáy và bàn giao cỗ máy ra Quầy Thu Ngân chờ khách (Phiếu #${ticket.ticketCode}) bởi ${staffName}.`;
    }
    await recordAuditLog({
      actorType: reqUser?.userType === 'admin' || reqUser?.position ? 'admin' : 'system',
      actorId: reqUser?.id || null,
      action: 'update',
      tableName: 'service_tickets',
      recordId: ticket.id,
      note: logNote,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log dịch vụ:', auditErr.message);
  }

  emitAdminEvent({
    topic: 'warranties',
    action: 'ticket_status_updated',
    entityId: ticket.id,
    summary: `Phiếu #${ticket.ticketCode} chuyển sang [${ticket.status}]`,
    positions: ['technician', 'sales'],
    actorAdminId: reqUser?.id || null,
  });

  return await getServiceTicketById(id);
};

/**
 * Thanh toán & Bàn giao phiếu dịch vụ tại quầy thu ngân
 */
export const payServiceTicket = async (
  id,
  { paymentMethod, splitCashAmount = 0, splitBankAmount = 0, cashierAdminId, note, completeAndDeliver, vnpayTxnRef = '' },
  reqUser = null
) => {
  const ticket = await ServiceTicket.findByPk(id, {
    include: [{ model: ServiceTicketItem, as: 'items' }],
  });

  if (!ticket) {
    const err = new Error(`Không tìm thấy phiếu dịch vụ #${id}`);
    err.statusCode = 404;
    throw err;
  }

  if (ticket.paymentStatus === 'paid') {
    const err = new Error(`Phiếu dịch vụ #${ticket.ticketCode} đã được thanh toán trước đó`);
    err.statusCode = 400;
    throw err;
  }

  // RÀNG BUỘC NGHIÊM NGẶT: Chỉ được phép hoàn tất và bàn giao máy cho khách khi cỗ máy đã được Kỹ thuật viên sửa xong và bàn giao ra quầy thu ngân (ready_for_pickup)
  if (completeAndDeliver !== false && ticket.status !== 'ready_for_pickup') {
    const statusLabelMap = {
      received: 'Mới tiếp nhận (Chưa kiểm tra/sửa chữa)',
      repairing: 'Thợ đang sửa chữa trong phòng lab kỹ thuật',
      completed: 'Đã hoàn tất trước đó',
      cancelled: 'Phiếu đã bị hủy',
    };
    const currentStatusDesc = statusLabelMap[ticket.status] || ticket.status;
    const err = new Error(
      `Không thể bàn giao cỗ máy cho khách vì cỗ máy đang ở trạng thái "${currentStatusDesc}". Bắt buộc Kỹ thuật viên phải hoàn tất sửa chữa và bấm "Bàn giao ra quầy thu ngân" trước khi giao khách.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Kiểm tra ca trực thu ngân: bắt buộc phải có ca đang mở & đã xác nhận khớp quỹ nếu phát sinh thu tiền (> 0)
  let activeShift = null;
  if (Number(ticket.finalAmount) > 0) {
    activeShift = await requireConfirmedOpenShift({
      actionLabel: 'thu tiền phiếu dịch vụ/bảo hành',
    });
  } else {
    activeShift = await CashierShift.findOne({
      where: { status: 'open' },
      order: [['id', 'DESC']],
    });
  }

  if (Number(ticket.finalAmount) > 0 && !paymentMethod) {
    const err = new Error('Vui lòng chọn hình thức thanh toán (Tiền mặt, Chuyển khoản, Thẻ hoặc Kết hợp)');
    err.statusCode = 400;
    throw err;
  }

  const finalAmt = Number(ticket.finalAmount || 0);
  const isSplit = finalAmt > 0 && paymentMethod === 'split';
  let cashPart = 0;
  let bankPart = 0;
  if (isSplit) {
    cashPart = Number(splitCashAmount ?? 0);
    bankPart = Number(splitBankAmount ?? 0);
    if (!Number.isFinite(cashPart) || !Number.isFinite(bankPart) || cashPart < 0 || bankPart < 0) {
      const err = new Error('Số tiền mặt và chuyển khoản chia tiền phải là số hợp lệ >= 0.');
      err.statusCode = 400;
      throw err;
    }
    if (Math.abs(cashPart + bankPart - finalAmt) > 100) {
      const err = new Error(
        `Tổng tiền mặt (${cashPart.toLocaleString('vi-VN')}₫) + chuyển khoản (${bankPart.toLocaleString('vi-VN')}₫) phải bằng số tiền cần thu (${finalAmt.toLocaleString('vi-VN')}₫).`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  const normalizedTicketMethod = isSplit
    ? (cashPart >= bankPart ? 'cash' : 'bank')
    : paymentMethod === 'bank_transfer'
    ? 'bank'
    : paymentMethod;
  const normalizedTxMethod =
    paymentMethod === 'bank' || paymentMethod === 'bank_transfer'
      ? 'bank_transfer'
      : paymentMethod === 'card'
      ? 'card'
      : 'cash';

  ticket.paymentStatus = 'paid';
  ticket.paymentMethod = Number(ticket.finalAmount) > 0 ? normalizedTicketMethod : null;
  ticket.paidAt = new Date();
  ticket.cashierShiftId = activeShift ? activeShift.id : null;
  ticket.cashierAdminId = cashierAdminId || (activeShift ? activeShift.cashierId : null);

  // Chuyển trạng thái completed (đã bàn giao tận tay khách) và deliveredDate
  if (completeAndDeliver !== false) {
    ticket.status = 'completed';
    ticket.deliveredDate = new Date();
  }
  if (note) ticket.note = note;

  await ticket.save();

  // Ghi Audit Log kiểm toán hệ thống
  try {
    const staffName = reqUser?.name || (cashierAdminId ? `Thu ngân #${cashierAdminId}` : 'Thu ngân');
    const amountFmt = Number(ticket.finalAmount) > 0 ? `${Number(ticket.finalAmount).toLocaleString('vi-VN')}₫` : '0₫ (Bảo hành miễn phí)';
    await recordAuditLog({
      actorType: 'admin',
      actorId: cashierAdminId || reqUser?.id || null,
      action: 'update',
      tableName: 'service_tickets',
      recordId: ticket.id,
      note: `[THU NGÂN]: Đã quyết toán (${amountFmt}) và bàn giao cỗ máy tận tay khách hàng (Phiếu #${ticket.ticketCode}) bởi ${staffName}.`,
    });
  } catch (auditErr) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log thu tiền dịch vụ:', auditErr.message);
  }

  // Nếu có phát sinh tiền thực thu (> 0), ghi nhận bản ghi PaymentTransaction (hỗ trợ cả thanh toán kết hợp)
  if (finalAmt > 0) {
    if (isSplit) {
      if (cashPart > 0) {
        await PaymentTransaction.create({
          repairTicketId: ticket.id,
          shiftId: activeShift ? activeShift.id : null,
          processedByAdminId: cashierAdminId || (activeShift ? activeShift.cashierId : null),
          transactionType: 'in',
          paymentMethod: 'cash',
          amount: cashPart,
          note: `[Thanh toán kết hợp] Thu tiền mặt dịch vụ kỹ thuật #${ticket.ticketCode} (${ticket.customerName})`,
        });
      }
      if (bankPart > 0) {
        const existingVnpayTx = vnpayTxnRef
          ? await PaymentTransaction.findOne({
              where: {
                repairTicketId: ticket.id,
                paymentMethod: 'vnpay',
                note: { [Op.like]: `%[REF:${vnpayTxnRef}]%` },
              },
            })
          : null;
        if (existingVnpayTx) {
          if (activeShift && !existingVnpayTx.shiftId) {
            existingVnpayTx.shiftId = activeShift.id;
          }
          existingVnpayTx.processedByAdminId = cashierAdminId || existingVnpayTx.processedByAdminId;
          await existingVnpayTx.save();
        } else {
          await PaymentTransaction.create({
            repairTicketId: ticket.id,
            shiftId: activeShift ? activeShift.id : null,
            processedByAdminId: cashierAdminId || (activeShift ? activeShift.cashierId : null),
            transactionType: 'in',
            paymentMethod: 'bank_transfer',
            amount: bankPart,
            note: `[Thanh toán kết hợp] Thu chuyển khoản dịch vụ kỹ thuật #${ticket.ticketCode} (${ticket.customerName})`,
          });
        }
      }
    } else {
      const existingVnpayTx = vnpayTxnRef
        ? await PaymentTransaction.findOne({
            where: {
              repairTicketId: ticket.id,
              paymentMethod: 'vnpay',
              note: { [Op.like]: `%[REF:${vnpayTxnRef}]%` },
            },
          })
        : null;
      if (existingVnpayTx) {
        if (activeShift && !existingVnpayTx.shiftId) {
          existingVnpayTx.shiftId = activeShift.id;
        }
        existingVnpayTx.processedByAdminId = cashierAdminId || existingVnpayTx.processedByAdminId;
        await existingVnpayTx.save();
      } else {
        await PaymentTransaction.create({
          repairTicketId: ticket.id,
          shiftId: activeShift ? activeShift.id : null,
          processedByAdminId: cashierAdminId || (activeShift ? activeShift.cashierId : null),
          transactionType: 'in',
          paymentMethod: normalizedTxMethod,
          amount: ticket.finalAmount,
          note: `Thu tiền dịch vụ kỹ thuật #${ticket.ticketCode} (${ticket.customerName})`,
        });
      }
    }
  }

  emitAdminEvent({
    topic: 'warranties',
    action: 'ticket_paid',
    entityId: ticket.id,
    summary: `Đã thu tiền & hoàn tất phiếu #${ticket.ticketCode}`,
    positions: ['sales', 'technician'],
    actorAdminId: cashierAdminId || reqUser?.id || null,
  });
  emitAdminEvent({
    topic: 'shifts',
    action: 'updated',
    entityId: activeShift?.id || ticket.id,
    positions: ['sales'],
    actorAdminId: cashierAdminId || reqUser?.id || null,
  });

  return await getServiceTicketById(id);
};

export const trackTicketPublic = async (rawCode) => {
  if (!rawCode || !rawCode.trim()) return [];
  const q = rawCode.trim();
  if (q.length < 4) return [];

  // Tìm các SerialNumber trong hệ thống khớp chính xác với từ khóa
  const matchedSerials = await SerialNumber.findAll({
    where: { serialNumber: q },
    attributes: ['id'],
  });
  const matchedSerialIds = matchedSerials.map((s) => s.id);

  // Tìm các Warranty theo cardCode khớp chính xác
  const matchedWarranties = await Warranty.findAll({
    where: { cardCode: q },
    attributes: ['id'],
  });
  const matchedWarrantyIds = matchedWarranties.map((w) => w.id);

  const orConditions = [
    { ticketCode: q },
    { customerPhone: q },
    { externalSerial: q },
  ];

  if (matchedSerialIds.length > 0) {
    orConditions.push({ serialNumberId: { [Op.in]: matchedSerialIds } });
  }
  if (matchedWarrantyIds.length > 0) {
    orConditions.push({ warrantyId: { [Op.in]: matchedWarrantyIds } });
  }

  return await ServiceTicket.findAll({
    where: {
      [Op.or]: orConditions,
    },
    order: [['id', 'DESC']],
    include: [
      {
        model: ServiceTicketItem,
        as: 'items',
      },
      {
        model: Admin,
        as: 'technician',
        attributes: ['id', 'name', 'staffCode'],
      },
      {
        model: SerialNumber,
        as: 'serialNumber',
        attributes: ['id', 'serialNumber'],
        include: [
          {
            model: ProductVariant,
            as: 'variant',
            include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
          },
        ],
      },
    ],
  });
};

export default {
  generateTicketCode,
  createServiceTicket,
  getServiceTicketById,
  getServiceTickets,
  updateTicketStatus,
  payServiceTicket,
  trackTicketPublic,
};

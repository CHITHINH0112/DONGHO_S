import { Op } from 'sequelize';
import {
  sequelize,
  CashierShift,
  Admin,
  Order,
  PaymentTransaction,
  AuditLog,
} from '../models/index.js';

/**
 * Lấy danh sách toàn bộ nhân viên có thể phân ca thu ngân (chỉ sales kiêm thu ngân, hoặc manager/admin)
 */
export const getCashiersList = async () => {
  return await Admin.findAll({
    where: {
      isActive: true,
      [Op.or]: [
        { position: ['sales', 'manager'] },
        { role: 'admin' },
      ],
    },
    attributes: ['id', 'name', 'staffCode', 'position', 'role', 'phone', 'isActive'],
    order: [['position', 'DESC'], ['name', 'ASC']],
  });
};

/**
 * Mở ca đầu tiên trong ngày do Admin bàn giao tiền
 */
export const openFirstShift = async ({ cashierId, tienGiaoDauCa, note, adminId, shiftType, workDate }) => {
  // Kiểm tra nhân viên thu ngân
  const cashier = await Admin.findByPk(cashierId);
  if (!cashier || !cashier.isActive) {
    const error = new Error('Tài khoản nhân viên thu ngân không tồn tại hoặc đã bị khóa');
    error.statusCode = 404;
    throw error;
  }

  // Nghiệp vụ: Chỉ cho phép nhân viên có chuyên môn Sales/Thu ngân hoặc Quản lý nhận ca, tuyệt đối không cấp ca cho Kho hay Kỹ thuật
  if (cashier.position !== 'sales' && cashier.position !== 'manager' && cashier.role !== 'admin') {
    const error = new Error(
      `Nhân viên ${cashier.name} có chức vụ "${cashier.position}" (Kho/Kỹ thuật) không có thẩm quyền nhận ca thu ngân`
    );
    error.statusCode = 403;
    throw error;
  }

  // Kiểm tra xem nhân viên này hoặc hệ thống có ca nào đang mở chưa
  const existingOpenShift = await CashierShift.findOne({
    where: {
      [Op.or]: [
        { cashierId, status: 'open' },
        { status: 'open' },
      ],
    },
    include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
  });

  if (existingOpenShift) {
    const error = new Error(
      `Đang có ca làm việc #${existingOpenShift.id} của thu ngân "${existingOpenShift.cashier?.name}" chưa chốt. Vui lòng chốt ca trước khi mở ca mới.`
    );
    error.statusCode = 400;
    throw error;
  }

  let finalNote = note || '';
  const dateStr = workDate
    ? new Date(workDate).toLocaleDateString('vi-VN')
    : new Date().toLocaleDateString('vi-VN');
  const typeStr = shiftType || 'Ca 1 - Sáng (09:00 - 13:00)';
  if (!finalNote.includes(typeStr)) {
    finalNote = `[${typeStr} | Ngày ${dateStr}] ${finalNote || 'Admin bàn giao quỹ đầu ca'}`.trim();
  }

  const shift = await CashierShift.create({
    cashierId: Number(cashierId),
    openedByAdminId: Number(adminId),
    tienGiaoDauCa: Number(tienGiaoDauCa) || 0,
    openingCashStatus: 'pending', // Chờ thu ngân đếm tiền
    status: 'open',
    note: finalNote,
    openedAt: workDate ? new Date(workDate) : new Date(),
  });

  // Ghi nhật ký kiểm toán
  await AuditLog.create({
    adminId: Number(adminId),
    action: 'OPEN_FIRST_SHIFT',
    targetType: 'cashier_shifts',
    targetId: shift.id,
    details: `Admin ID #${adminId} bàn giao ${Number(tienGiaoDauCa).toLocaleString('vi-VN')}₫ cho thu ngân ID #${cashierId} (${cashier.name})`,
  }).catch(() => {});

  return await getShiftById(shift.id);
};

/**
 * Mở ca tiếp theo trong ngày (Kế thừa tiền chốt ca từ ca trước)
 */
export const openSubsequentShift = async ({ cashierId, note, shiftType, workDate }) => {
  const cashier = await Admin.findByPk(cashierId);
  if (!cashier || !cashier.isActive) {
    const error = new Error('Tài khoản nhân viên thu ngân không hợp lệ');
    error.statusCode = 404;
    throw error;
  }

  // Nghiệp vụ: Chỉ cho phép nhân viên có chuyên môn Sales/Thu ngân hoặc Quản lý nhận ca
  if (cashier.position !== 'sales' && cashier.position !== 'manager' && cashier.role !== 'admin') {
    const error = new Error(
      `Nhân viên ${cashier.name} có chức vụ "${cashier.position}" (Kho/Kỹ thuật) không có thẩm quyền nhận ca thu ngân`
    );
    error.statusCode = 403;
    throw error;
  }

  // Kiểm tra ca đang mở
  const existingOpenShift = await CashierShift.findOne({
    where: { status: 'open' },
    include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
  });

  if (existingOpenShift) {
    const error = new Error(
      `Ca #${existingOpenShift.id} của thu ngân "${existingOpenShift.cashier?.name}" vẫn đang mở. Cần chốt ca trước khi bàn giao ca tiếp theo.`
    );
    error.statusCode = 400;
    throw error;
  }

  // Tìm ca đóng gần nhất vừa chốt
  const previousShift = await CashierShift.findOne({
    where: { status: 'closed' },
    order: [['closedAt', 'DESC']],
    include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
  });

  if (!previousShift) {
    const error = new Error(
      'Chưa có ca làm việc nào trước đó được chốt trong hệ thống. Vui lòng liên hệ Quản lý (Admin) để mở ca đầu tiên trong ngày.'
    );
    error.statusCode = 400;
    throw error;
  }

  // Tiền giao đầu ca cho ca sau = Tiền mặt thực đếm khi chốt của ca trước
  const handoverAmount =
    previousShift.tienMatDemDuocKhiChotCa !== null && previousShift.tienMatDemDuocKhiChotCa !== undefined
      ? Number(previousShift.tienMatDemDuocKhiChotCa)
      : Number(previousShift.tienPhaiCoKhiChotCa || 0);

  // Nghiệp vụ: Ngày làm việc của ca sau bắt buộc kế thừa theo ngày của ca trước đó
  const inheritedWorkDate = previousShift.openedAt ? new Date(previousShift.openedAt) : new Date();
  const dateStr = inheritedWorkDate.toLocaleDateString('vi-VN');
  const typeStr = shiftType || 'Ca 2 - Trưa / Chiều (13:00 - 15:00)';

  let finalNote = note || '';
  if (!finalNote.includes(typeStr)) {
    finalNote = `[${typeStr} | Ngày ${dateStr}] ${finalNote || `Nhận bàn giao từ ca trước #${previousShift.id} của thu ngân ${previousShift.cashier?.name || ''}`}`.trim();
  }

  const shift = await CashierShift.create({
    cashierId: Number(cashierId),
    previousShiftId: previousShift.id,
    tienGiaoDauCa: handoverAmount,
    openingCashStatus: 'pending', // Chờ thu ngân ca sau đếm xác nhận
    status: 'open',
    note: finalNote,
    openedAt: new Date(),
  });

  await AuditLog.create({
    adminId: Number(cashierId),
    action: 'OPEN_SUBSEQUENT_SHIFT',
    targetType: 'cashier_shifts',
    targetId: shift.id,
    details: `Thu ngân ID #${cashierId} mở ca sau #${shift.id}, nhận bàn giao ${handoverAmount.toLocaleString('vi-VN')}₫ từ ca #${previousShift.id}`,
  }).catch(() => {});

  return await getShiftById(shift.id);
};

/**
 * Thu ngân kiểm đếm tiền két và xác nhận (Khớp hoặc Báo sai lệch)
 */
export const confirmOpeningCash = async ({ shiftId, cashierId, tienMatDemDuoc, note }) => {
  const shift = await CashierShift.findByPk(shiftId, {
    include: [{ model: Admin, as: 'cashier' }],
  });

  if (!shift) {
    const error = new Error('Ca làm việc không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // Nghiệp vụ bảo mật: Chỉ Thu ngân được phân công ca này hoặc Quản lý (Admin/Manager) mới có quyền kiểm đếm nhận ca
  const actingStaff = await Admin.findByPk(cashierId);
  const isManagerOrAdmin = actingStaff && (actingStaff.role === 'admin' || actingStaff.position === 'manager');
  if (Number(shift.cashierId) !== Number(cashierId) && !isManagerOrAdmin) {
    const error = new Error(
      `Truy cập bị từ chối: Ca làm việc #${shift.id} đã được chỉ định cho thu ngân "${shift.cashier?.name}". Bạn (${actingStaff?.name || 'Tài khoản hiện tại'}) không có thẩm quyền kiểm đếm nhận ca này.`
    );
    error.statusCode = 403;
    throw error;
  }

  if (shift.status !== 'open') {
    const error = new Error('Ca làm việc này đã đóng');
    error.statusCode = 400;
    throw error;
  }

  if (shift.openingCashStatus !== 'pending') {
    const error = new Error('Ca làm việc này đã được xác nhận tiền đầu ca');
    error.statusCode = 400;
    throw error;
  }

  const countedCash = Number(tienMatDemDuoc);
  const expectedCash = Number(shift.tienGiaoDauCa || 0);
  const delta = countedCash - expectedCash;

  shift.tienMatDemDuocKhiNhanCa = countedCash;
  shift.openingConfirmedById = Number(cashierId);
  shift.openingConfirmedAt = new Date();

  if (delta === 0) {
    // KHỚP 100%
    shift.openingCashStatus = 'confirmed';
    if (note) {
      shift.note = shift.note ? `${shift.note} | Ghi chú: ${note}` : note;
    }
    await shift.save();

    await AuditLog.create({
      adminId: Number(cashierId),
      action: 'CONFIRM_OPENING_CASH_MATCHED',
      targetType: 'cashier_shifts',
      targetId: shift.id,
      details: `Thu ngân ID #${cashierId} đã đếm khớp 100% số tiền ${expectedCash.toLocaleString('vi-VN')}₫ và kích hoạt ca bán hàng.`,
    }).catch(() => {});

    return {
      shift: await getShiftById(shift.id),
      isMatched: true,
      delta: 0,
      message: 'Xác nhận khớp quỹ tiền mặt 100%. Ca bán hàng đã được mở chính thức!',
    };
  } else {
    // KHÔNG KHỚP -> BÁO SAI LỆCH CHO ADMIN
    shift.openingCashStatus = 'discrepancy';
    const warningText = `[CẢNH BÁO LỆCH QUỸ ĐẦU CA lúc ${new Date().toLocaleTimeString('vi-VN')}]: Tiền giao: ${expectedCash.toLocaleString('vi-VN')}₫, Thực đếm: ${countedCash.toLocaleString('vi-VN')}₫ (Chênh lệch: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫). Giải trình thu ngân: "${note || 'Chưa cung cấp lý do'}"`;
    shift.note = shift.note ? `${shift.note}\n${warningText}` : warningText;
    await shift.save();

    await AuditLog.create({
      adminId: Number(cashierId),
      action: 'CONFIRM_OPENING_CASH_DISCREPANCY',
      targetType: 'cashier_shifts',
      targetId: shift.id,
      details: `[LỆCH QUỸ] Thu ngân ID #${cashierId} đếm ${countedCash.toLocaleString('vi-VN')}₫ so với tiền giao ${expectedCash.toLocaleString('vi-VN')}₫. Lệch: ${delta.toLocaleString('vi-VN')}₫.`,
    }).catch(() => {});

    return {
      shift: await getShiftById(shift.id),
      isMatched: false,
      delta,
      message: `Phát hiện chênh lệch ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫! Hệ thống đã ghi nhận cảnh báo và thông báo tới Quản trị viên (Admin).`,
    };
  }
};

/**
 * Admin xử lý và phê duyệt sai lệch quỹ đầu ca
 */
export const adminResolveDiscrepancy = async ({ shiftId, adminId, approvedAmount, resolutionNote }) => {
  const shift = await CashierShift.findByPk(shiftId);
  if (!shift) {
    const error = new Error('Ca làm việc không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  if (shift.openingCashStatus !== 'discrepancy') {
    const error = new Error('Ca làm việc này không ở trạng thái sai lệch quỹ');
    error.statusCode = 400;
    throw error;
  }

  const finalAmount = Number(approvedAmount);
  shift.tienGiaoDauCa = finalAmount;
  shift.openingCashStatus = 'confirmed';
  shift.openingConfirmedById = Number(adminId);
  shift.openingConfirmedAt = new Date();

  const auditNote = `\n[ADMIN ĐÃ XỬ LÝ lúc ${new Date().toLocaleTimeString('vi-VN')}]: Admin #${adminId} đã phê duyệt số tiền quỹ chính thức là ${finalAmount.toLocaleString('vi-VN')}₫. Hướng xử lý: ${resolutionNote || 'Đã kiểm tra và đồng ý mức thực đếm'}`;
  shift.note = shift.note ? `${shift.note}${auditNote}` : auditNote;
  await shift.save();

  await AuditLog.create({
    adminId: Number(adminId),
    action: 'RESOLVE_OPENING_CASH_DISCREPANCY',
    targetType: 'cashier_shifts',
    targetId: shift.id,
    details: `Admin #${adminId} phê duyệt quỹ ca #${shift.id} thành ${finalAmount.toLocaleString('vi-VN')}₫.`,
  }).catch(() => {});

  return await getShiftById(shift.id);
};

/**
 * Lấy chi tiết dòng tiền trong ca hiện tại (Cash Drawer & Dòng tiền hỗn hợp)
 */
export const getShiftFinancialSummary = async (shiftId) => {
  const shift = await getShiftById(shiftId);
  if (!shift) return null;

  // Lấy toàn bộ giao dịch thanh toán thuộc ca này
  const transactions = await PaymentTransaction.findAll({
    where: { shiftId },
    order: [['createdAt', 'DESC']],
  });

  let cashIn = 0;
  let cashOut = 0;
  let bankIn = 0;
  let cardIn = 0;
  let otherIn = 0;

  for (const t of transactions) {
    const amt = Number(t.amount) || 0;
    if (t.paymentMethod === 'cash') {
      if (t.transactionType === 'in') cashIn += amt;
      else cashOut += amt;
    } else if (t.paymentMethod === 'bank_transfer' || t.paymentMethod === 'vnpay') {
      if (t.transactionType === 'in') bankIn += amt;
    } else if (t.paymentMethod === 'card') {
      if (t.transactionType === 'in') cardIn += amt;
    } else {
      if (t.transactionType === 'in') otherIn += amt;
    }
  }

  const initialCash = Number(shift.tienGiaoDauCa || 0);
  const netCashChange = cashIn - cashOut;
  const expectedCashInDrawer = initialCash + netCashChange;

  // Đếm đơn hàng
  const ordersCount = await Order.count({ where: { shiftId } });

  return {
    shift,
    initialCash,
    cashIn,
    cashOut,
    netCashChange,
    expectedCashInDrawer,
    bankIn,
    cardIn,
    otherIn,
    totalRevenueInShift: cashIn + bankIn + cardIn + otherIn,
    ordersCount,
    transactions,
  };
};

/**
 * Chốt ca và đóng két thu ngân
 */
export const closeShift = async ({ shiftId, cashierId, tienMatDemDuocKhiChotCa, note }) => {
  const shift = await CashierShift.findByPk(shiftId, {
    include: [{ model: Admin, as: 'cashier' }],
  });
  if (!shift) {
    const error = new Error('Ca làm việc không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // Nghiệp vụ bảo mật: Chỉ Thu ngân phụ trách ca này hoặc Quản lý (Admin/Manager) mới có quyền chốt ca và niêm phong két
  const actingStaff = await Admin.findByPk(cashierId);
  const isManagerOrAdmin = actingStaff && (actingStaff.role === 'admin' || actingStaff.position === 'manager');
  if (Number(shift.cashierId) !== Number(cashierId) && !isManagerOrAdmin) {
    const error = new Error(
      `Truy cập bị từ chối: Ca làm việc #${shift.id} do thu ngân "${shift.cashier?.name}" phụ trách. Bạn (${actingStaff?.name || 'Tài khoản hiện tại'}) không có thẩm quyền chốt ca này.`
    );
    error.statusCode = 403;
    throw error;
  }

  if (shift.status === 'closed') {
    const error = new Error('Ca làm việc này đã được chốt trước đó');
    error.statusCode = 400;
    throw error;
  }

  // Lấy số tiền phải có theo tính toán của hệ thống
  const summary = await getShiftFinancialSummary(shiftId);
  const expectedCash = summary ? summary.expectedCashInDrawer : Number(shift.tienGiaoDauCa || 0);
  const countedCash = Number(tienMatDemDuocKhiChotCa) || 0;
  const delta = countedCash - expectedCash;

  shift.tienPhaiCoKhiChotCa = expectedCash;
  shift.tienMatDemDuocKhiChotCa = countedCash;
  shift.status = 'closed';
  shift.closedAt = new Date();

  const closeNote = `[CHỐT CA]: Tiền két tính toán: ${expectedCash.toLocaleString('vi-VN')}₫ | Tiền mặt thực đếm: ${countedCash.toLocaleString('vi-VN')}₫ (Lệch: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫). ${note ? `Ghi chú: ${note}` : ''}`;
  shift.note = shift.note ? `${shift.note}\n${closeNote}` : closeNote;

  await shift.save();

  await AuditLog.create({
    adminId: Number(cashierId),
    action: 'CLOSE_SHIFT',
    targetType: 'cashier_shifts',
    targetId: shift.id,
    details: `Thu ngân ID #${cashierId} chốt ca #${shift.id}. Thực đếm: ${countedCash.toLocaleString('vi-VN')}₫ so với phải có: ${expectedCash.toLocaleString('vi-VN')}₫`,
  }).catch(() => {});

  return {
    shift: await getShiftById(shift.id),
    closingSummary: {
      expectedCash,
      countedCash,
      delta,
      bankIn: summary.bankIn,
      cardIn: summary.cardIn,
      totalRevenue: summary.totalRevenueInShift,
    },
    message: 'Chốt ca làm việc và niêm phong két thành công!',
  };
};

/**
 * Lấy ca hiện tại đang hoạt động
 */
export const getCurrentActiveShift = async () => {
  const shift = await CashierShift.findOne({
    where: { status: 'open' },
    include: [
      { model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode', 'position'] },
      { model: Admin, as: 'opener', attributes: ['id', 'name', 'staffCode'] },
      { model: Admin, as: 'openingConfirmer', attributes: ['id', 'name', 'staffCode'] },
      {
        model: CashierShift,
        as: 'previousShift',
        include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
      },
    ],
    order: [['openedAt', 'DESC']],
  });

  if (!shift) return null;
  return await getShiftFinancialSummary(shift.id);
};

export const getShiftById = async (id) => {
  return await CashierShift.findByPk(id, {
    include: [
      { model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode', 'position', 'email'] },
      { model: Admin, as: 'opener', attributes: ['id', 'name', 'staffCode', 'email'] },
      { model: Admin, as: 'openingConfirmer', attributes: ['id', 'name', 'staffCode'] },
      {
        model: CashierShift,
        as: 'previousShift',
        include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
      },
    ],
  });
};

/**
 * Danh sách lịch sử ca
 */
export const getAllShifts = async (query = {}) => {
  const { page = 1, limit = 20, status, cashierId } = query;
  const where = {};

  if (status) where.status = status;
  if (cashierId) where.cashierId = cashierId;

  const offset = (Number(page) - 1) * Number(limit);

  const { count, rows } = await CashierShift.findAndCountAll({
    where,
    limit: Number(limit),
    offset: Number(offset),
    order: [['id', 'DESC']],
    include: [
      { model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode', 'position'] },
      { model: Admin, as: 'opener', attributes: ['id', 'name', 'staffCode'] },
      { model: Admin, as: 'openingConfirmer', attributes: ['id', 'name', 'staffCode'] },
      {
        model: CashierShift,
        as: 'previousShift',
        include: [{ model: Admin, as: 'cashier', attributes: ['id', 'name', 'staffCode'] }],
      },
    ],
  });

  return {
    shifts: rows,
    pagination: {
      totalItems: count,
      totalPages: Math.ceil(count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

export default {
  getCashiersList,
  openFirstShift,
  openSubsequentShift,
  confirmOpeningCash,
  adminResolveDiscrepancy,
  getShiftFinancialSummary,
  closeShift,
  getCurrentActiveShift,
  getShiftById,
  getAllShifts,
};


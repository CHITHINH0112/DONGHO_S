import { Op } from 'sequelize';
import {
  sequelize,
  CashierShift,
  Admin,
  User,
  Order,
  PaymentTransaction,
  ServiceTicket,
  AuditLog,
} from '../models/index.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';

/**
 * Helper: Tạo nhãn hiển thị tên ca và ngày làm việc thân thiện cho con người (tránh ID cộc lốc)
 */
export const getShiftDisplayName = (shift) => {
  if (!shift) return 'Ca làm việc';
  let caName = '';
  if (shift.note) {
    const m = shift.note.match(/Ca\s*\d+(\s*-\s*[^|\n\],]+)?/i);
    if (m) caName = m[0].trim();
  }
  if (!caName && shift.openedAt) {
    const hour = new Date(shift.openedAt).getHours();
    if (hour < 13) caName = 'Ca 1 - Sáng (09:00 - 13:00)';
    else if (hour < 15) caName = 'Ca 2 - Trưa / Chiều (13:00 - 15:00)';
    else caName = 'Ca 3 - Chiều / Tối (15:00 - 21:00)';
  }
  const isTakeover = shift.note && (shift.note.toLowerCase().includes('tiếp quản') || shift.note.toLowerCase().includes('lần 2'));
  const takeoverSuffix = isTakeover ? ' (Tiếp Quản)' : '';

  let dateStr = '';
  if (shift.note) {
    const dm = shift.note.match(/Ngày\s*\d{1,2}\/\d{1,2}\/\d{4}/i);
    if (dm) dateStr = dm[0].replace(/Ngày\s*/i, '').trim();
  }
  if (!dateStr && shift.openedAt) {
    dateStr = new Date(shift.openedAt).toLocaleDateString('vi-VN');
  }

  return `[${caName || 'Ca'}${takeoverSuffix} ngày ${dateStr}]`.trim();
};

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
  const adminObj = await Admin.findByPk(adminId, { attributes: ['id', 'name', 'staffCode', 'position'] });
  const adminName = adminObj ? `${adminObj.name} (${adminObj.staffCode || 'AD001'})` : 'Quản lý';
  const cashierName = cashier ? `${cashier.name} (${cashier.staffCode || 'NV'})` : 'Thu ngân';
  const shiftDisplay = getShiftDisplayName(shift);

  await recordAuditLog({
    actorType: 'admin',
    actorId: Number(adminId),
    action: 'insert',
    tableName: 'cashier_shifts',
    recordId: shift.id,
    note: `Quản lý ${adminName} bàn giao quỹ ${Number(tienGiaoDauCa).toLocaleString('vi-VN')}₫ cho Thu ngân ${cashierName} để mở ${shiftDisplay}`,
  });

  emitAdminEvent({
    topic: 'shifts',
    action: 'opened_first',
    entityId: shift.id,
    summary: `Bàn giao quỹ mở ${shiftDisplay} cho ${cashierName}`,
    positions: ['sales'],
    actorAdminId: Number(adminId),
  });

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

  const cashierObj = await Admin.findByPk(cashierId, { attributes: ['id', 'name', 'staffCode', 'position'] });
  const cashierName = cashierObj ? `${cashierObj.name} (${cashierObj.staffCode || 'NV'})` : 'Thu ngân';
  const prevCashierName = previousShift.cashier?.name ? `${previousShift.cashier.name} (${previousShift.cashier.staffCode || ''})`.trim() : 'ca trước';
  const shiftDisplay = getShiftDisplayName(shift);
  const prevShiftDisplay = getShiftDisplayName(previousShift);

  await recordAuditLog({
    actorType: 'admin',
    actorId: Number(cashierId),
    action: 'insert',
    tableName: 'cashier_shifts',
    recordId: shift.id,
    note: `Thu ngân ${cashierName} mở ${shiftDisplay}, nhận bàn giao quỹ ${handoverAmount.toLocaleString('vi-VN')}₫ từ ${prevShiftDisplay} của ${prevCashierName}`,
  });

  emitAdminEvent({
    topic: 'shifts',
    action: 'opened_subsequent',
    entityId: shift.id,
    summary: `Thu ngân ${cashierName} mở ${shiftDisplay} (nhận ${handoverAmount.toLocaleString('vi-VN')}₫)`,
    positions: ['sales'],
    actorAdminId: Number(cashierId),
  });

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
  if (!Number.isFinite(countedCash) || countedCash < 0) {
    const error = new Error('Số tiền mặt đếm được không hợp lệ');
    error.statusCode = 400;
    throw error;
  }
  const expectedCash = Number(shift.tienGiaoDauCa || 0);
  const delta = countedCash - expectedCash;

  shift.tienMatDemDuocKhiNhanCa = countedCash;
  shift.openingConfirmedById = Number(cashierId);
  shift.openingConfirmedAt = new Date();

  const cashierName = shift.cashier ? `${shift.cashier.name} (${shift.cashier.staffCode || 'NV'})` : 'Thu ngân';
  const shiftDisplay = getShiftDisplayName(shift);

  if (delta === 0) {
    // KHỚP 100%
    shift.openingCashStatus = 'confirmed';
    if (note) {
      shift.note = shift.note ? `${shift.note} | Ghi chú: ${note}` : note;
    }
    await shift.save();

    await recordAuditLog({
      actorType: 'admin',
      actorId: Number(cashierId),
      action: 'update',
      tableName: 'cashier_shifts',
      recordId: shift.id,
      note: `Thu ngân ${cashierName} đã đếm khớp 100% số tiền ${expectedCash.toLocaleString('vi-VN')}₫ và kích hoạt ${shiftDisplay}.`,
    });

    emitAdminEvent({
      topic: 'shifts',
      action: 'cash_confirmed',
      entityId: shift.id,
      summary: `${cashierName} đã xác nhận khớp quỹ ${shiftDisplay}`,
      positions: ['sales'],
      actorAdminId: Number(cashierId),
    });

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

    await recordAuditLog({
      actorType: 'admin',
      actorId: Number(cashierId),
      action: 'update',
      tableName: 'cashier_shifts',
      recordId: shift.id,
      note: `[LỆCH QUỸ] Thu ngân ${cashierName} đếm ${countedCash.toLocaleString('vi-VN')}₫ so với tiền giao ${expectedCash.toLocaleString('vi-VN')}₫ tại ${shiftDisplay}. Lệch: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫.`,
    });

    emitAdminEvent({
      topic: 'shifts',
      action: 'cash_discrepancy',
      entityId: shift.id,
      summary: `Cảnh báo lệch quỹ ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫ tại ${shiftDisplay}`,
      positions: ['sales'],
      actorAdminId: Number(cashierId),
    });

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
  // Lưu số tiền quỹ đầu ca thực tế được Admin phê duyệt vận hành cho ca này
  shift.tienQuyDauCaSauXuLy = finalAmount;
  // BẢO LƯU TIỀN GIAO BAN ĐẦU: Tuyệt đối không ghi đè shift.tienGiaoDauCa để giữ bằng chứng bàn giao từ ca trước/Admin!
  shift.openingCashStatus = 'confirmed';
  shift.openingConfirmedById = Number(adminId);
  shift.openingConfirmedAt = new Date();

  const adminObj = await Admin.findByPk(adminId, { attributes: ['id', 'name', 'staffCode', 'position'] });
  const adminName = adminObj ? `${adminObj.name} (${adminObj.staffCode || 'AD001'})` : 'Quản lý';
  const shiftDisplay = getShiftDisplayName(shift);

  const auditNote = `\n[ADMIN ĐÃ XỬ LÝ lúc ${new Date().toLocaleTimeString('vi-VN')}]: Quản lý ${adminName} đã phê duyệt số tiền quỹ chính thức cho ${shiftDisplay} là ${finalAmount.toLocaleString('vi-VN')}₫. Hướng xử lý: ${resolutionNote || 'Đã kiểm tra và đồng ý mức thực đếm'}`;
  shift.note = shift.note ? `${shift.note}${auditNote}` : auditNote;
  await shift.save();

  await recordAuditLog({
    actorType: 'admin',
    actorId: Number(adminId),
    action: 'update',
    tableName: 'cashier_shifts',
    recordId: shift.id,
    note: `Quản lý ${adminName} phê duyệt quỹ ${shiftDisplay} thành ${finalAmount.toLocaleString('vi-VN')}₫. Hướng xử lý: ${resolutionNote || 'Đồng ý mức thực đếm'}`,
  });

  emitAdminEvent({
    topic: 'shifts',
    action: 'discrepancy_resolved',
    entityId: shift.id,
    summary: `Quản lý đã phê duyệt lệch quỹ ${shiftDisplay}`,
    positions: ['sales'],
    actorAdminId: Number(adminId),
  });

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

  // Nghiệp vụ kế toán tài sản & chống thất thoát:
  // Tiền mặt BẮT BUỘC PHẢI CÓ trong két luôn luôn được tính toán dựa trên Quỹ bàn giao gốc (32.000.000đ).
  // Nếu lúc nhận ca đếm thiếu thì nhân viên/ca trực chịu trách nhiệm bồi hoàn/đền bù khi chốt ca.
  const initialCash = Number(shift.tienQuyDauCaSauXuLy ?? shift.tienGiaoDauCa ?? 0);
  const netCashChange = cashIn - cashOut;
  const expectedCashInDrawer = initialCash + netCashChange;

  // Lấy danh sách đơn hàng bán lẻ và phiếu dịch vụ kỹ thuật thuộc ca này
  const orders = await Order.findAll({
    where: { shiftId },
    attributes: [
      'id',
      'orderCode',
      'tongTienDonHang',
      'paymentMethod',
      'paymentStatus',
      'orderStatus',
      'banOnlineHoacOffline',
      'shippingAddressSnapshot',
      'createdAt',
    ],
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'phone'],
      },
    ],
    order: [['createdAt', 'DESC']],
  });
  const ordersCount = orders.length;
  const serviceTickets = await ServiceTicket.findAll({
    where: { cashierShiftId: shiftId, paymentStatus: 'paid' },
    attributes: ['id', 'ticketCode', 'customerName', 'finalAmount', 'paymentMethod', 'paidAt'],
  });
  const serviceTicketsCount = serviceTickets.length;
  let serviceRevenue = 0;
  for (const st of serviceTickets) {
    serviceRevenue += Number(st.finalAmount) || 0;
  }

  return {
    shift,
    initialCash,
    tienGiaoDauCa: Number(shift.tienGiaoDauCa || 0),
    tienQuyDauCaSauXuLy: shift.tienQuyDauCaSauXuLy !== null && shift.tienQuyDauCaSauXuLy !== undefined ? Number(shift.tienQuyDauCaSauXuLy) : null,
    hasDiscrepancyResolved: shift.tienQuyDauCaSauXuLy !== null && shift.tienQuyDauCaSauXuLy !== undefined && Number(shift.tienQuyDauCaSauXuLy) !== Number(shift.tienGiaoDauCa),
    cashIn,
    cashOut,
    netCashChange,
    expectedCashInDrawer,
    bankIn,
    cardIn,
    otherIn,
    totalRevenueInShift: cashIn + bankIn + cardIn + otherIn,
    ordersCount,
    orders,
    serviceTicketsCount,
    serviceRevenue,
    serviceTickets,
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
  // Lấy số tiền phải có theo tính toán của hệ thống (căn cứ trên Quỹ bàn giao 32tr + tiền thu)
  const summary = await getShiftFinancialSummary(shiftId);
  const expectedCash = summary ? summary.expectedCashInDrawer : Number(shift.tienQuyDauCaSauXuLy ?? shift.tienGiaoDauCa ?? 0);
  const countedCash = Number(tienMatDemDuocKhiChotCa);
  if (!Number.isFinite(countedCash) || countedCash < 0) {
    const error = new Error('Số tiền mặt đếm được khi chốt ca không hợp lệ');
    error.statusCode = 400;
    throw error;
  }
  const delta = countedCash - expectedCash;

  shift.tienPhaiCoKhiChotCa = expectedCash;
  shift.tienMatDemDuocKhiChotCa = countedCash;
  shift.status = 'closed';
  shift.closedAt = new Date();
  shift.closedByAdminId = Number(cashierId);

  const closeNote = `[CHỐT CA]: Tiền két tính toán: ${expectedCash.toLocaleString('vi-VN')}₫ | Tiền mặt thực đếm: ${countedCash.toLocaleString('vi-VN')}₫ (Lệch: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫). ${note ? `Ghi chú: ${note}` : ''}`;
  shift.note = shift.note ? `${shift.note}\n${closeNote}` : closeNote;

  await shift.save();

  const cashierObj = await Admin.findByPk(cashierId, { attributes: ['id', 'name', 'staffCode', 'position'] });
  const cashierName = cashierObj ? `${cashierObj.name} (${cashierObj.staffCode || 'NV'})` : 'Thu ngân';
  const shiftDisplay = getShiftDisplayName(shift);

  await recordAuditLog({
    actorType: 'admin',
    actorId: Number(cashierId),
    action: 'update',
    tableName: 'cashier_shifts',
    recordId: shift.id,
    note: `Thu ngân ${cashierName} chốt ${shiftDisplay}. Thực đếm: ${countedCash.toLocaleString('vi-VN')}₫ so với phải có: ${expectedCash.toLocaleString('vi-VN')}₫ (Lệch: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}₫)`,
  });

  emitAdminEvent({
    topic: 'shifts',
    action: 'closed',
    entityId: shift.id,
    summary: `${cashierName} đã chốt ${shiftDisplay} (Thực đếm: ${countedCash.toLocaleString('vi-VN')}₫)`,
    positions: ['sales'],
    actorAdminId: Number(cashierId),
  });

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
      { model: Admin, as: 'closer', attributes: ['id', 'name', 'staffCode'] },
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
      { model: Admin, as: 'closer', attributes: ['id', 'name', 'staffCode'] },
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

/**
 * Helper dùng chung: Kiểm tra bắt buộc phải có Ca Làm Việc đang mở ('open')
 * và đã xác nhận khớp quỹ đầu ca ('confirmed') trước khi lập đơn POS hoặc thu/chi két.
 */
export const requireConfirmedOpenShift = async ({
  shiftId = null,
  transaction = null,
  actionLabel = 'thực hiện giao dịch tại quầy',
} = {}) => {
  let openShift = null;
  const queryOpts = transaction ? { transaction } : {};

  if (shiftId) {
    openShift = await CashierShift.findOne({
      where: { id: Number(shiftId), status: 'open' },
      ...queryOpts,
    });
  }

  if (!openShift) {
    openShift = await CashierShift.findOne({
      where: { status: 'open' },
      order: [['id', 'DESC']],
      ...queryOpts,
    });
  }

  if (!openShift) {
    const error = new Error(
      `Không thể ${actionLabel} vì hiện tại không có Ca Làm Việc nào đang mở. Vui lòng mở ca trực và xác nhận quỹ két tại trang Ca Làm Việc trước.`
    );
    error.statusCode = 400;
    throw error;
  }

  if (openShift.openingCashStatus !== 'confirmed') {
    const reasonMsg =
      openShift.openingCashStatus === 'discrepancy'
        ? 'đang phát sinh lệch quỹ đầu ca và chưa được Quản lý phê duyệt'
        : 'chưa được Thu ngân xác nhận số tiền đếm được khi nhận ca';
    const error = new Error(
      `Không thể ${actionLabel} vì Ca trực #${openShift.id} ${reasonMsg}. Vui lòng hoàn tất xác nhận tiền quỹ két tại trang Ca Làm Việc trước.`
    );
    error.statusCode = 400;
    throw error;
  }

  return openShift;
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
  requireConfirmedOpenShift,
};


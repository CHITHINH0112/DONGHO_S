import { Op } from 'sequelize';
import {
  Admin,
  CashierShift,
  ApprovalRequest,
  AuditLog,
  Order,
  OrderReturn,
  ServiceTicket,
  SerialNumber,
  Shipment,
  ProductReview,
} from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';

// --- Quản lý nhân sự ---
export const getStaffList = async () => {
  return await Admin.findAll({
    order: [['id', 'ASC']],
  });
};

export const createStaff = async (data, actorUser = null) => {
  const allowedFields = ['name', 'email', 'staffCode', 'phone', 'position', 'isActive', 'password', 'passwordHash'];
  if (actorUser?.role === 'admin') {
    allowedFields.push('role');
  }
  const payload = {};
  for (const key of allowedFields) {
    if (data[key] !== undefined) payload[key] = data[key];
  }
  // Chỉ Admin tối cao mới có thể tạo tài khoản role 'admin'; Manager chỉ tạo được 'staff'
  if (actorUser?.role !== 'admin') {
    payload.role = 'staff';
  }

  if (payload.phone && payload.phone.trim()) {
    payload.phone = normalizeVietnamPhone(payload.phone);
    if (!isValidVietnamPhone(payload.phone)) {
      const error = new Error('Số điện thoại nhân viên không hợp lệ (yêu cầu 10 chữ số di động thật của Việt Nam)');
      error.statusCode = 400;
      throw error;
    }
  }

  if (payload.password && !payload.passwordHash) {
    payload.passwordHash = payload.password;
    delete payload.password;
  }
  return await Admin.create(payload);
};

export const updateStaff = async (id, data, actorUser = null) => {
  const staff = await Admin.findByPk(id);
  if (!staff) return null;
  const allowedFields = ['name', 'email', 'staffCode', 'phone', 'position', 'isActive', 'password', 'passwordHash'];
  if (actorUser?.role === 'admin') {
    allowedFields.push('role');
  }
  const payload = {};
  for (const key of allowedFields) {
    if (data[key] !== undefined) payload[key] = data[key];
  }
  if (payload.role === 'admin' && actorUser?.role !== 'admin') {
    const error = new Error('Chỉ Quản trị viên tối cao (admin) mới có quyền nâng cấp quyền admin');
    error.statusCode = 403;
    throw error;
  }

  if (payload.phone && payload.phone.trim()) {
    payload.phone = normalizeVietnamPhone(payload.phone);
    if (!isValidVietnamPhone(payload.phone)) {
      const error = new Error('Số điện thoại nhân viên không hợp lệ (yêu cầu 10 chữ số di động thật của Việt Nam)');
      error.statusCode = 400;
      throw error;
    }
  }

  if (payload.password) {
    payload.passwordHash = payload.password;
    delete payload.password;
  }
  await staff.update(payload);
  return staff;
};

// --- Quản lý ca trực thu ngân (Cashier Shifts) ---
export const openCashierShift = async ({
  cashierId,
  openedByAdminId,
  tienMatDemDuocKhiNhanCa,
  previousShiftId = null,
  note = null,
}) => {
  // Kiểm tra xem thu ngân có ca nào đang mở chưa
  const existingShift = await CashierShift.findOne({
    where: { cashierId, status: 'open' },
  });

  if (existingShift) {
    const error = new Error('Thu ngân này hiện đang có một ca làm việc chưa kết thúc');
    error.statusCode = 400;
    throw error;
  }

  const shift = await CashierShift.create({
    cashierId,
    openedByAdminId,
    tienMatDemDuocKhiNhanCa,
    previousShiftId,
    status: 'open',
    openingCashStatus: 'confirmed',
    note,
  });

  return shift;
};

export const closeCashierShift = async (shiftId, { tienPhaiCoKhiChotCa, note = null }) => {
  const shift = await CashierShift.findByPk(shiftId);
  if (!shift || shift.status === 'closed') {
    const error = new Error('Ca làm việc không tồn tại hoặc đã được kết thúc trước đó');
    error.statusCode = 400;
    throw error;
  }

  shift.closedAt = new Date();
  shift.tienPhaiCoKhiChotCa = tienPhaiCoKhiChotCa;
  shift.status = 'closed';
  if (note) shift.note = (shift.note ? shift.note + ' | ' : '') + note;

  await shift.save();
  return shift;
};

export const getCashierShifts = async (cashierId = null) => {
  const where = {};
  if (cashierId) where.cashierId = cashierId;

  return await CashierShift.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: Admin,
        as: 'cashier',
        attributes: ['id', 'staffCode', 'name'],
      },
      {
        model: Admin,
        as: 'opener',
        attributes: ['id', 'staffCode', 'name'],
      },
    ],
  });
};

// --- Quản lý phiếu phê duyệt (Approval Requests) ---
export const createApprovalRequest = async ({
  requestType,
  idBangLienQuan,
  nguoiYeuCau,
  reason,
}) => {
  const request = await ApprovalRequest.create({
    requestType,
    idBangLienQuan: String(idBangLienQuan || ''),
    nguoiYeuCau,
    reason,
    status: 'pending',
  });

  try {
    const requester = await Admin.findByPk(nguoiYeuCau, { attributes: ['id', 'name', 'staffCode'] });
    const requesterName = requester ? `${requester.name} (${requester.staffCode})` : `Nhân viên #${nguoiYeuCau}`;
    const typeLabelMap = {
      cancel_order: 'Hủy đơn hàng',
      excess_discount: 'Chiết khấu vượt hạn mức',
      refund_exchange: 'Đổi trả / Hoàn tiền',
      inventory_discrepancy: 'Lệch kho kiểm kê',
      import_serial: 'Nhập serial mới',
    };
    const reqTypeLabel = typeLabelMap[requestType] || requestType;

    await recordAuditLog({
      actorType: 'admin',
      actorId: nguoiYeuCau,
      action: 'insert',
      tableName: 'approval_requests',
      recordId: request.id,
      note: `${requesterName} đã gửi đề xuất phê duyệt: [${reqTypeLabel}] - Đối tượng: ${idBangLienQuan || 'N/A'}. Lý do: ${reason}`,
    });
  } catch (err) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log tạo phiếu:', err.message);
  }

  emitAdminEvent({
    topic: 'approvals',
    action: 'created',
    entityId: request.id,
    summary: `Đề xuất phê duyệt mới #${request.id} (${requestType})`,
    positions: ['sales', 'warehouse', 'technician'],
    actorAdminId: Number(nguoiYeuCau),
    meta: { requestType, status: request.status },
  });

  return request;
};

export const processApprovalRequest = async (requestId, { status, nguoiPheDuyet }) => {
  const request = await ApprovalRequest.findByPk(requestId, {
    include: [
      {
        model: Admin,
        as: 'requester',
        attributes: ['id', 'staffCode', 'name'],
      },
    ],
  });
  if (!request) return null;

  request.status = status;
  request.nguoiPheDuyet = nguoiPheDuyet;
  request.thoiDiemPheDuyet = new Date();

  await request.save();

  try {
    const approver = await Admin.findByPk(nguoiPheDuyet, { attributes: ['id', 'name', 'staffCode'] });
    const approverName = approver ? `${approver.name} (${approver.staffCode})` : `Admin #${nguoiPheDuyet}`;
    const actionLabel = status === 'approved' ? 'Phê duyệt' : 'Từ chối';
    const typeLabelMap = {
      cancel_order: 'Hủy đơn hàng',
      excess_discount: 'Chiết khấu vượt hạn mức',
      refund_exchange: 'Đổi trả / Hoàn tiền',
      inventory_discrepancy: 'Lệch kho kiểm kê',
      import_serial: 'Nhập serial mới',
    };
    const reqTypeLabel = typeLabelMap[request.requestType] || request.requestType;

    await recordAuditLog({
      actorType: 'admin',
      actorId: nguoiPheDuyet,
      action: 'update',
      tableName: 'approval_requests',
      recordId: requestId,
      note: `${approverName} đã ${actionLabel} phiếu #${request.id} [${reqTypeLabel}] (Người gửi: ${request.requester?.name || 'N/A'}). Lý do: ${request.reason || 'N/A'}`,
    });
  } catch (err) {
    console.warn('[Audit Log Warning] Lỗi ghi audit log xử lý phiếu:', err.message);
  }

  emitAdminEvent({
    topic: 'approvals',
    action: status === 'approved' ? 'approved' : 'rejected',
    entityId: request.id,
    summary: `Phiếu #${request.id} (${request.requestType}) đã được ${status === 'approved' ? 'phê duyệt' : 'từ chối'}`,
    positions: ['sales', 'warehouse', 'technician'],
    actorAdminId: Number(nguoiPheDuyet),
    meta: { requestType: request.requestType, status },
  });

  return request;
};

export const getApprovalRequests = async (status = null) => {
  const where = {};
  if (status) where.status = status;

  return await ApprovalRequest.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: Admin,
        as: 'requester',
        attributes: ['id', 'staffCode', 'name', 'position'],
      },
      {
        model: Admin,
        as: 'approver',
        attributes: ['id', 'staffCode', 'name', 'position'],
      },
    ],
  });
};

// --- Xem Audit Logs ---
export const getAuditLogs = async (limit = 50, category = null) => {
  const where = {};
  if (category && category !== 'all') {
    if (category === 'shifts' || category === 'cashier_shifts') {
      where.bangBiThaoTac = 'cashier_shifts';
    } else if (category === 'orders') {
      where.bangBiThaoTac = 'orders';
    } else if (category === 'returns' || category === 'order_returns') {
      where.bangBiThaoTac = 'order_returns';
    } else if (category === 'serials' || category === 'serial_numbers') {
      where.bangBiThaoTac = 'serial_numbers';
    } else if (category === 'system') {
      where.bangBiThaoTac = ['system_settings', 'admins', 'approval_requests', 'vouchers'];
    } else {
      where.bangBiThaoTac = category;
    }
  }

  const logs = await AuditLog.findAll({
    where,
    limit: Number(limit),
    order: [['id', 'DESC']],
    raw: true,
  });

  // Load danh sách Admin để lấy tên nhân sự
  const allAdmins = await Admin.findAll({
    attributes: ['id', 'name', 'staffCode', 'position'],
    raw: true,
  });
  const adminMap = new Map(allAdmins.map((a) => [a.id, a]));

  // Trích xuất các ID ca làm việc liên quan
  const extractedShiftIds = new Set();
  logs.forEach((l) => {
    const targetTable = l.bangBiThaoTac || l.Bang_Bi_Thao_Tac;
    const targetId = Number(l.idDongDuLieuBiThayDoi || l.Id_Dong_Du_Lieu_Bi_Thay_Doi);
    if (targetTable === 'cashier_shifts' && !isNaN(targetId) && targetId > 0) {
      extractedShiftIds.add(targetId);
    }
    if (l.note) {
      const matches = l.note.match(/ca\s*(?:sau\s*)?#(\d+)/gi);
      if (matches) {
        matches.forEach((m) => {
          const num = m.match(/\d+/);
          if (num) extractedShiftIds.add(Number(num[0]));
        });
      }
    }
  });

  let shiftMap = new Map();
  if (extractedShiftIds.size > 0) {
    const shifts = await CashierShift.findAll({
      where: { id: Array.from(extractedShiftIds) },
      raw: true,
    });
    shifts.forEach((s) => {
      shiftMap.set(s.id, s);
    });
  }

  // Helper định dạng tên ca + ngày rõ ràng
  const formatShiftTag = (shiftId) => {
    const s = shiftMap.get(Number(shiftId));
    if (!s) return 'Ca làm việc tiếp theo';
    const opened = s.openedAt || s.opened_at || s.createdAt || s.created_at;
    let caName = '';
    if (s.note) {
      const m = s.note.match(/Ca\s*\d+(\s*-\s*[^|\n\],]+)?/i);
      if (m) caName = m[0].trim();
    }
    if (!caName && opened) {
      const hour = new Date(opened).getHours();
      if (hour < 13) caName = 'Ca 1 - Sáng (09:00 - 13:00)';
      else if (hour < 15) caName = 'Ca 2 - Trưa / Chiều (13:00 - 15:00)';
      else caName = 'Ca 3 - Chiều / Tối (15:00 - 21:00)';
    }
    let dateStr = '';
    if (s.note) {
      const dm = s.note.match(/Ngày\s*\d{1,2}\/\d{1,2}\/\d{4}/i);
      if (dm) dateStr = dm[0].replace(/Ngày\s*/i, '').trim();
    }
    if (!dateStr && opened) {
      dateStr = new Date(opened).toLocaleDateString('vi-VN');
    }
    return `[${caName || 'Ca'} ngày ${dateStr || 'hôm nay'}]`;
  };

  return logs.map((log) => {
    const actorId = log.idDoiTuongThucHien || log.Id_Doi_Tuong_Thuc_Hien;
    const actorType = log.actorType || log.actor_type;
    const actor = actorType === 'admin' ? adminMap.get(actorId) : null;
    let note = log.note || '';
    const shiftId = Number(log.idDongDuLieuBiThayDoi || log.Id_Dong_Du_Lieu_Bi_Thay_Doi);

    // Chuẩn hóa và làm rõ nội dung note (xóa bỏ ID thô, thay bằng tên người & tên ca cụ thể)
    if (note) {
      // 1. Thay thế Admin ID #X hoặc Admin #X
      note = note.replace(/Admin\s*(?:ID\s*)?#(\d+)/gi, (match, aId) => {
        const a = adminMap.get(Number(aId));
        return a ? `Quản lý ${a.name} (${a.staffCode || 'AD001'})` : match;
      });

      // 2. Thay thế Thu ngân ID #X (Tên) hoặc Thu ngân ID #X
      note = note.replace(/thu\s*ngân\s*(?:ID\s*)?#(\d+)(?:\s*\([^)]*\))?/gi, (match, aId) => {
        const a = adminMap.get(Number(aId));
        return a ? `Thu ngân ${a.name} (${a.staffCode || 'NV'})` : match;
      });

      // 3. Thay thế ca sau #X hoặc ca #X
      note = note.replace(/(?:ca\s*(?:sau\s*)?)#(\d+)/gi, (match, sId) => {
        return formatShiftTag(sId);
      });

      // 4. Nếu note Lệch quỹ chưa có tên ca thì bổ sung tên ca
      if (note.includes('[LỆCH QUỸ]') && !note.includes('[Ca') && shiftId) {
        note = note.replace(/(đếm\s+[\d.,]+₫\s+so\s+với\s+tiền\s+giao\s+[\d.,]+₫)/i, `$1 tại ${formatShiftTag(shiftId)}`);
      }

      // 5. Nếu note bàn giao chưa có tên ca thì bổ sung tên ca
      if (note.includes('bàn giao') && !note.includes('[Ca') && shiftId) {
        note = `${note} để mở ${formatShiftTag(shiftId)}`;
      }
    }

    return {
      ...log,
      note,
      actorType,
      createdAt: log.createdAt || log.created_at,
      actorName: actor ? `${actor.name} (${actor.position || 'Nhân viên'})` : (actorType === 'system' ? 'Hệ thống tự động' : 'Người dùng'),
      actorStaffCode: actor ? actor.staffCode : null,
    };
  });
};

// --- Tổng hợp số lượng thông báo / công việc tồn đọng theo phân hệ ---
export const getBadgeCounts = async () => {
  try {
    const [
      ordersCount,
      returnsCount,
      approvalsCount,
      warrantiesCount,
      inventoryCount,
      shiftsCount,
      shipmentsCount,
      reviewsCount,
    ] = await Promise.all([
      // 1. Đơn hàng chờ xác nhận / xử lý / đóng gói
      Order.count({
        where: { orderStatus: ['pending', 'confirmed', 'packing'] },
      }).catch(() => 0),

      // 2. Đổi trả chưa hoàn tất
      OrderReturn.count({
        where: { status: ['pending_inspection', 'pending_admin_approval', 'approved'] },
      }).catch(() => 0),

      // 3. Phiếu chờ sếp duyệt
      ApprovalRequest.count({
        where: { status: 'pending' },
      }).catch(() => 0),

      // 4. Bảo hành / Sửa chữa đang xử lý hoặc chưa thu tiền
      ServiceTicket.count({
        where: {
          [Op.or]: [
            { status: ['received', 'repairing'] },
            { paymentStatus: 'unpaid', status: { [Op.ne]: 'cancelled' } },
          ],
        },
      }).catch(() => 0),

      // 5. Serial chờ đối soát / có sự cố kho
      SerialNumber.count({
        where: {
          status: ['pending_warehouse_check', 'defective', 'missing_on_import'],
        },
      }).catch(() => 0),

      // 6. Ca thu ngân lệch quỹ
      CashierShift.count({
        where: {
          openingCashStatus: 'discrepancy',
          status: 'open',
        },
      }).catch(() => 0),

      // 7. Vận đơn đang giao
      Shipment.count({
        where: {
          status: ['ready_to_pick', 'delivering'],
        },
      }).catch(() => 0),

      // 8. Đánh giá khách hàng chờ duyệt
      ProductReview.count({
        where: {
          status: 'pending',
        },
      }).catch(() => 0),
    ]);

    return {
      '/orders': ordersCount,
      '/returns': returnsCount,
      '/approvals': approvalsCount,
      '/warranties': warrantiesCount,
      '/inventory': inventoryCount,
      '/shifts': shiftsCount,
      '/shipments': shipmentsCount,
      '/reviews': reviewsCount,
    };
  } catch (error) {
    console.error('Lỗi tính toán badge counts:', error);
    return {};
  }
};

export default {
  getStaffList,
  createStaff,
  updateStaff,
  openCashierShift,
  closeCashierShift,
  getCashierShifts,
  createApprovalRequest,
  processApprovalRequest,
  getApprovalRequests,
  getAuditLogs,
  getBadgeCounts,
};

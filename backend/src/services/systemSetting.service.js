import { SystemSetting, Admin } from '../models/index.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';

export const getSystemSettings = async () => {
  let settings = await SystemSetting.findOne();
  if (!settings) {
    settings = await SystemSetting.create({
      storeName: 'BRU_WATCH Genève',
      storeEmail: 'concierge@bruwatch.geneve.com',
      storeHotline: '1900 8888 99',
      maxDiscountPercent: 1.50,
      maxDiscountAmount: 20000000.00,
      autoApproveReturn: false,
      min: 10.00,
      max: 30.00,
      storeAddress: 'Số 88 Đồng Khởi, Phường Bến Nghé, Quận 1, TP. HCM',
    });
  }
  emitAdminEvent({ topic: 'settings', action: 'updated', entityId: settings.id });

  return settings;
};

export const updateSystemSettings = async (data, adminId) => {
  let settings = await SystemSetting.findOne();
  if (!settings) {
    settings = await SystemSetting.create({});
  }

  const oldData = { ...settings.toJSON() };

  if (data.storeName !== undefined && data.storeName.trim()) {
    settings.storeName = data.storeName.trim();
  }
  if (data.storeEmail !== undefined && data.storeEmail.trim()) {
    settings.storeEmail = data.storeEmail.trim();
  }
  if (data.storeHotline !== undefined && data.storeHotline.trim()) {
    settings.storeHotline = data.storeHotline.trim();
  }
  if (data.maxDiscountPercent !== undefined && !isNaN(Number(data.maxDiscountPercent))) {
    settings.maxDiscountPercent = Number(data.maxDiscountPercent);
  }
  if (data.maxDiscountAmount !== undefined && !isNaN(Number(data.maxDiscountAmount))) {
    settings.maxDiscountAmount = Number(data.maxDiscountAmount);
  }
  if (data.autoApproveReturn !== undefined) {
    settings.autoApproveReturn = Boolean(data.autoApproveReturn);
  }
  if (data.min !== undefined && !isNaN(Number(data.min))) {
    const minVal = Number(data.min);
    if (minVal < 0 || minVal > 100) {
      const error = new Error('Giá trị min (%) phải nằm trong khoảng 0 đến 100');
      error.statusCode = 400;
      throw error;
    }
    settings.min = minVal;
  }
  if (data.max !== undefined && !isNaN(Number(data.max))) {
    const maxVal = Number(data.max);
    if (maxVal < 0 || maxVal > 100) {
      const error = new Error('Giá trị max (%) phải nằm trong khoảng 0 đến 100');
      error.statusCode = 400;
      throw error;
    }
    settings.max = maxVal;
  }
  if (Number(settings.min) > Number(settings.max)) {
    const error = new Error('Ngưỡng khấu trừ Min (%) không được lớn hơn Max (%)');
    error.statusCode = 400;
    throw error;
  }
  if (data.storeAddress !== undefined) {
    settings.storeAddress = data.storeAddress.trim();
  }
  if (data.storeDescription !== undefined) {
    settings.storeDescription = data.storeDescription.trim();
  }

  await settings.save();

  // Ghi nhật ký kiểm toán AuditLog
  try {
    const admin = await Admin.findByPk(adminId, { attributes: ['id', 'name', 'staffCode'] });
    const adminName = admin ? `${admin.name} (${admin.staffCode})` : `Admin #${adminId}`;
    await recordAuditLog({
      actorType: 'admin',
      actorId: adminId,
      action: 'update',
      tableName: 'system_settings',
      recordId: settings.id,
      oldValues: oldData,
      newValues: settings.toJSON(),
      note: `${adminName} đã cập nhật Cài đặt hệ thống: Tên [${settings.storeName}], Chiết khấu [${settings.maxDiscountPercent}%], Tự duyệt đổi trả [${settings.autoApproveReturn ? `BẬT (${settings.min}% - ${settings.max}%)` : 'TẮT'}]`,
    });
  } catch (err) {
    console.warn('[Audit Log Warning] Lỗi ghi log cập nhật cài đặt:', err.message);
  }

  emitAdminEvent({ topic: 'settings', action: 'updated', entityId: settings.id });

  return settings;
};

export default {
  getSystemSettings,
  updateSystemSettings,
};

import {
  WatchService,
  ServiceBooking,
  ServiceTicketItem,
  SerialNumber,
  User,
} from '../models/index.js';
import { isValidVietnamPhone, normalizeVietnamPhone } from '../utils/phoneValidator.js';
import { emitAdminEvent } from './realtime.service.js';

export const getAllServices = async (options = {}) => {
  const where = {};
  if (options.all !== 'true' && options.all !== true && options.onlyActive !== false) {
    where.isActive = true;
  }
  return await WatchService.findAll({
    where,
    order: [['basePrice', 'ASC']],
  });
};

export const createService = async (data) => {
  const srv = await WatchService.create(data);
  emitAdminEvent({ topic: 'services', action: 'created', entityId: srv.id });
  return srv;
};

export const updateService = async (id, data) => {
  const service = await WatchService.findByPk(id);
  if (!service) return null;
  await service.update(data);
  emitAdminEvent({ topic: 'services', action: 'updated', entityId: service.id });
  return service;
};

export const deleteService = async (id) => {
  const service = await WatchService.findByPk(id);
  if (!service) return null;

  const usedTickets = await ServiceTicketItem.count({ where: { serviceId: id } });
  const usedBookings = await ServiceBooking.count({ where: { serviceId: id } });
  if (usedTickets > 0 || usedBookings > 0) {
    const error = new Error(`Dịch vụ này đã được liên kết với phiếu sửa chữa hoặc lịch hẹn, không thể xóa vĩnh viễn. Vui lòng chuyển sang trạng thái ngưng hoạt động.`);
    error.statusCode = 400;
    throw error;
  }

  await service.destroy();
  emitAdminEvent({ topic: 'services', action: 'deleted', entityId: id });
  return true;
};

/**
 * Đặt lịch hẹn bảo dưỡng / salon mới
 */
export const createServiceBooking = async (data) => {
  const payload = { ...data };
  if (!payload.customerPhone || !payload.customerPhone.trim()) {
    const error = new Error('Vui lòng cung cấp số điện thoại liên hệ để salon xác nhận lịch hẹn.');
    error.statusCode = 400;
    throw error;
  }
  const cleanPhone = normalizeVietnamPhone(payload.customerPhone);
  if (!isValidVietnamPhone(cleanPhone)) {
    const error = new Error('Số điện thoại không hợp lệ (yêu cầu 10 chữ số di động thật của Việt Nam, ví dụ: 0918888888).');
    error.statusCode = 400;
    throw error;
  }
  payload.customerPhone = cleanPhone;

  const todayD = new Date();
  const todayLocal = `${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(2, '0')}-${String(todayD.getDate()).padStart(2, '0')}`;
  if (!payload.preferredDate || String(payload.preferredDate) < todayLocal) {
    const error = new Error('Ngày hẹn phải từ hôm nay trở đi.');
    error.statusCode = 400;
    throw error;
  }

  const created = await ServiceBooking.create(payload);
  emitAdminEvent({
    topic: 'warranties',
    action: 'booking_created',
    entityId: created.id,
    summary: `Lịch hẹn bảo dưỡng mới từ ${created.customerName}`,
    positions: ['technician', 'sales'],
  });
  return created;
};

/**
 * Lấy danh sách lịch hẹn bảo dưỡng
 * - Khách hàng (customer) chỉ xem các lịch hẹn của chính mình
 * - Admin/Staff xem toàn bộ danh sách để tiếp đón và xác nhận
 */
export const getServiceBookings = async (query = {}, reqUser = null) => {
  const where = {};
  if (query.status && query.status !== 'all') {
    where.status = query.status;
  }
  if (reqUser && reqUser.role === 'customer') {
    where.userId = reqUser.id;
  }

  return await ServiceBooking.findAll({
    where,
    order: [['id', 'DESC']],
    include: [
      {
        model: WatchService,
        as: 'service',
        attributes: ['id', 'name', 'serviceType', 'basePrice', 'estimatedDays', 'isWarrantyEligible'],
      },
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'phone', 'email'],
      },
      {
        model: SerialNumber,
        as: 'serialNumber',
        attributes: ['id', 'serialNumber'],
      },
    ],
  });
};

/**
 * Cập nhật trạng thái lịch hẹn (Xác nhận, Hoàn tất, Hủy)
 */
const ALLOWED_BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

export const updateServiceBookingStatus = async (id, { status, note }) => {
  if (status && !ALLOWED_BOOKING_STATUSES.includes(status)) {
    const error = new Error('Trạng thái lịch hẹn không hợp lệ.');
    error.statusCode = 400;
    throw error;
  }
  const booking = await ServiceBooking.findByPk(id);
  if (!booking) return null;

  if (status) booking.status = status;
  if (note !== undefined) booking.note = note;
  await booking.save();

  emitAdminEvent({
    topic: 'warranties',
    action: 'booking_updated',
    entityId: booking.id,
    positions: ['technician', 'sales'],
  });

  return booking;
};

export default {
  getAllServices,
  createService,
  updateService,
  deleteService,
  createServiceBooking,
  getServiceBookings,
  updateServiceBookingStatus,
};

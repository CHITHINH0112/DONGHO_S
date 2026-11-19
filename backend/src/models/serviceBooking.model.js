import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ServiceBooking = sequelize.define('ServiceBooking', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'user_id',
    comment: 'Khách hàng đặt lịch (nếu có tài khoản)',
  },
  customerName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    field: 'customer_name',
    comment: 'Họ tên người liên hệ đặt lịch',
  },
  customerPhone: {
    type: DataTypes.STRING(20),
    allowNull: false,
    field: 'customer_phone',
    comment: 'Số điện thoại nhận xác nhận lịch',
  },
  serviceId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'service_id',
    comment: 'Gói dịch vụ mong muốn (watch_services)',
  },
  watchInfo: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'watch_info',
    comment: 'Tên hoặc mô tả cỗ máy (VD: Rolex Submariner, Casio cơ...)',
  },
  serialNumberId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'serial_number_id',
    comment: 'Mã số serial máy nếu chọn từ kho đồng hồ đã mua',
  },
  preferredDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'preferred_date',
    comment: 'Ngày hẹn mong muốn',
  },
  timeSlot: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'time_slot',
    comment: 'Khung giờ hẹn (VD: 10:00 Sáng, 14:00 Chiều)',
  },
  locationType: {
    type: DataTypes.ENUM('salon', 'home'),
    allowNull: false,
    defaultValue: 'salon',
    field: 'location_type',
    comment: 'Tại Showroom hoặc Kỹ thuật viên phục vụ tận nhà',
  },
  salonBranch: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'salon_branch',
    comment: 'Chi nhánh Boutique mong muốn tiếp đón',
  },
  status: {
    type: DataTypes.ENUM('pending', 'confirmed', 'completed', 'cancelled'),
    allowNull: false,
    defaultValue: 'pending',
    comment: 'Trạng thái cuộc hẹn',
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Ghi chú thêm của khách hàng hoặc nhân viên',
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
  updatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'updated_at',
  },
}, {
  tableName: 'service_bookings',
  timestamps: false,
});

export default ServiceBooking;

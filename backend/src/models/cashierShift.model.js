import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const CashierShift = sequelize.define('CashierShift', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  cashierId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'cashier_id',
    comment: 'ID nhân viên thu ngân phụ trách ca',
  },
  openedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'opened_at',
  },
  closedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'closed_at',
  },
  closedByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'closed_by_admin_id',
    comment: 'ID nhân viên hoặc Admin thực tế bấm xác nhận chốt đóng ca',
  },
  tienGiaoDauCa: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    defaultValue: 0.00,
    field: 'tien_giao_dau_ca',
    comment: 'Số tiền quỹ giao đầu ca do Admin hoặc ca trước bàn giao',
  },
  tienPhaiCoKhiChotCa: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'Tien_Phai_Co_Khi_Chot_Ca',
    comment: 'Số tiền hệ thống tính toán phải có trong két lúc chốt ca',
  },
  tienMatDemDuocKhiChotCa: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'Tien_Mat_Dem_Duoc_Khi_Chot_Ca',
    comment: 'Tiền mặt thực tế nhân viên đếm được khi chốt ca',
  },
  status: {
    type: DataTypes.ENUM('open', 'closed'),
    allowNull: false,
    defaultValue: 'open',
  },
  openedByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'opened_by_admin_id',
    comment: 'ID Admin giao tiền quỹ đầu ca (đối với ca đầu tiên)',
  },
  openingCashStatus: {
    type: DataTypes.ENUM('pending', 'confirmed', 'discrepancy'),
    defaultValue: 'pending',
    field: 'opening_cash_status',
    comment: 'Trạng thái xác nhận tiền đầu ca: pending=chờ nhận, confirmed=khớp, discrepancy=sai lệch',
  },
  openingConfirmedById: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'opening_confirmed_by_id',
    comment: 'ID nhân viên thực tế bấm xác nhận đếm tiền nhận ca',
  },
  openingConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'opening_confirmed_at',
    comment: 'Thời điểm bấm xác nhận đếm tiền nhận ca',
  },
  tienMatDemDuocKhiNhanCa: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'Tien_Mat_Dem_Duoc_Khi_Nhan_Ca',
    comment: 'Tiền mặt thực tế nhân viên đếm được khi nhận ca',
  },
  tienQuyDauCaSauXuLy: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'tien_quy_dau_ca_sau_xu_ly',
    comment: 'Số tiền quỹ đầu ca thực tế được Admin phê duyệt vận hành khi có lệch quỹ',
  },
  previousShiftId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'previous_shift_id',
    comment: 'ID ca làm việc trước đó',
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Ghi chú lý do sai lệch tiền quỹ hoặc lưu ý trong ca',
  },
}, {
  tableName: 'cashier_shifts',
  timestamps: false,
});

export default CashierShift;

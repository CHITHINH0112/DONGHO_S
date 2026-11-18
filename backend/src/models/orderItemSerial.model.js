import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const OrderItemSerial = sequelize.define('OrderItemSerial', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  orderItemId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'order_item_id',
  },
  serialNumberId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'serial_number_id',
  },
  serialNumberSnapshot: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: '',
    field: 'serial_number_snapshot',
    comment: 'Lưu cứng chuỗi mã Seri vào đơn hàng',
  },
  warehouseStaffId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'warehouse_staff_id',
    comment: 'Nhân viên kho lấy đồng hồ bàn giao cho Sale',
  },
  handoverToSaleAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'handover_to_sale_at',
    comment: 'Thời điểm kho đưa đồng hồ cho Sale',
  },
  saleConfirmedReceived: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'sale_confirmed_received',
    comment: '1 = Thu ngân/Sale đã bấm nút xác nhận nhận đúng Seri từ kho',
  },
  saleConfirmedByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'sale_confirmed_by_admin_id',
    comment: 'ID Nhân viên Sale/Thu ngân bấm xác nhận nhận Seri',
  },
  saleConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'sale_confirmed_at',
    comment: 'Thời điểm Sale xác nhận đã nhận đúng Seri',
  },
  itemStatus: {
    type: DataTypes.ENUM('normal', 'returned', 'exchanged'),
    allowNull: false,
    defaultValue: 'normal',
    field: 'item_status',
  },
}, {
  tableName: 'order_item_serials',
  timestamps: false,
});

export default OrderItemSerial;

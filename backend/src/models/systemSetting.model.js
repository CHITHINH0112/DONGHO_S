import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const SystemSetting = sequelize.define('SystemSetting', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  storeName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'BRU_WATCH Genève',
    field: 'store_name',
  },
  storeEmail: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'concierge@bruwatch.geneve.com',
    field: 'store_email',
  },
  storeHotline: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: '1900 8888 99',
    field: 'store_hotline',
  },
  maxDiscountPercent: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 1.50,
    field: 'max_discount_percent',
  },
  maxDiscountAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 20000000.00,
    field: 'max_discount_amount',
  },
  autoApproveReturn: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'auto_approve_return',
  },
  min: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 10.00,
    field: 'min',
  },
  max: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 30.00,
    field: 'max',
  },
  storeAddress: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: 'Số 88 Đồng Khởi, Phường Bến Nghé, Quận 1, TP. HCM',
    field: 'store_address',
  },
  storeDescription: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: 'Cửa hàng bán lẻ và dịch vụ đồng hồ cao cấp.',
    field: 'store_description',
  },
}, {
  tableName: 'system_settings',
  timestamps: true,
  underscored: true,
});

export default SystemSetting;

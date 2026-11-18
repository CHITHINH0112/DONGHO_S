import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Voucher = sequelize.define('Voucher', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  code: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
  },
  discountType: {
    type: DataTypes.ENUM('percent', 'fixed'),
    allowNull: false,
    defaultValue: 'fixed',
    field: 'discount_type',
  },
  discountValue: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    field: 'discount_value',
  },
  minOrderValue: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'min_order_value',
  },
  maxDiscountAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'max_discount_amount',
  },
  startDate: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'start_date',
  },
  endDate: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'end_date',
  },
  usageLimit: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'usage_limit',
    comment: '0 = Không giới hạn lượt dùng, > 0 = Giới hạn tổng số lượt',
  },
  usedCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'used_count',
  },
  applicableChannel: {
    type: DataTypes.ENUM('online', 'offline', 'all'),
    allowNull: false,
    defaultValue: 'all',
    field: 'applicable_channel',
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    allowNull: false,
    defaultValue: 'active',
  },
  requiredTierId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 1,
    field: 'required_tier_id',
    comment: 'Hạng tối thiểu được phép dùng mã này',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'vouchers',
  timestamps: false,
});

export default Voucher;


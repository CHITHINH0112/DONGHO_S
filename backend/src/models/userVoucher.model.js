import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const UserVoucher = sequelize.define('UserVoucher', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'user_id',
  },
  voucherId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'voucher_id',
  },
  status: {
    type: DataTypes.ENUM('saved', 'used', 'expired'),
    allowNull: false,
    defaultValue: 'saved',
  },
  savedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'saved_at',
  },
  usedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'used_at',
  },
}, {
  tableName: 'user_vouchers',
  timestamps: false,
});

export default UserVoucher;


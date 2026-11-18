import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const OrderVoucher = sequelize.define('OrderVoucher', {
  orderId: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    field: 'order_id',
  },
  voucherId: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    field: 'voucher_id',
  },
  discountAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    field: 'discount_amount',
  },
}, {
  tableName: 'order_vouchers',
  timestamps: false,
});

export default OrderVoucher;


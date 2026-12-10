import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const PaymentTransaction = sequelize.define('PaymentTransaction', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  orderId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'order_id',
    comment: 'ID đơn hàng liên kết',
  },
  orderReturnId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'order_return_id',
    comment: 'ID phiếu đổi trả nếu hoàn tiền/thu bù',
  },
  repairTicketId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'repair_ticket_id',
    comment: 'ID phiếu sửa chữa nếu thu dịch vụ',
  },
  shiftId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'shift_id',
    comment: 'Thuộc ca thu ngân nào',
  },
  processedByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'processed_by_admin_id',
    comment: 'ID thu ngân / Admin thực hiện',
  },
  transactionType: {
    type: DataTypes.ENUM('in', 'out'),
    allowNull: false,
    defaultValue: 'in',
    field: 'transaction_type',
    comment: 'in: Thu tiền vào, out: Chi hoàn tiền ra',
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'card', 'credit_card', 'bank_transfer', 'vnpay', 'momo', 'cod'),
    allowNull: false,
    field: 'payment_method',
    comment: 'Hình thức thanh toán: cash, card, credit_card, bank_transfer, vnpay, momo, cod',
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    comment: 'Số tiền của giao dịch thành phần',
  },
  referenceCode: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'reference_code',
    comment: 'Mã giao dịch ngân hàng / mã chuẩn chi POS',
  },
  note: {
    type: DataTypes.STRING(255),
    allowNull: true,
    comment: 'Ghi chú giao dịch',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'payment_transactions',
  timestamps: false,
});

export default PaymentTransaction;


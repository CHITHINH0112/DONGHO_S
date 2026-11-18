import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const MemberTier = sequelize.define('MemberTier', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  name: {
    type: DataTypes.STRING(50),
    allowNull: false,
    comment: 'Tên hạng (VD: Mới, Bạc, Vàng, VIP, Diamond)',
  },
  minSpending: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'min_spending',
    comment: 'Mức chi tiêu tối thiểu để đạt hạng này',
  },
  discountPercent: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'discount_percent',
    comment: 'Mức giảm giá mặc định cho mọi đơn hàng (%)',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'member_tiers',
  timestamps: false,
});

export default MemberTier;


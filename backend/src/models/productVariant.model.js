import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ProductVariant = sequelize.define('ProductVariant', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  productId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'product_id',
  },
  parentVariantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'parent_variant_id',
    comment: 'Liên kết tới biến thể gốc nếu đây là biến thể hàng đổi trả (99%/98%/90%)',
  },
  sku: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
  },
  price: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  costPrice: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    field: 'cost_price',
  },
  status: {
    type: DataTypes.ENUM('active', 'hidden'),
    allowNull: false,
    defaultValue: 'active',
  },
  conditionGrade: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'condition_grade',
    comment: 'Phân hạng hàng đổi trả / cũ (VD: 99%, 98%, 90%)',
  },
  mauMatSo: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'Mau_Mat_So',
    comment: 'Màu mặt số (VD: Đen, Trắng...)',
  },
  mauDayDeo: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'Mau_Day_Deo',
    comment: 'Màu dây đeo',
  },
  mauNieng: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'Mau_Nieng',
    comment: 'Màu niềng/vỏ',
  },
}, {
  tableName: 'product_variants',
  timestamps: false,
});

export default ProductVariant;

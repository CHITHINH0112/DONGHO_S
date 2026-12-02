import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const ProductReview = sequelize.define('ProductReview', {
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
  variantId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'variant_id',
  },
  orderId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'order_id',
  },
  orderItemId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true,
    field: 'order_item_id',
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'user_id',
  },
  rating: {
    type: DataTypes.TINYINT,
    allowNull: false,
    validate: {
      min: 1,
      max: 5,
    },
  },
  title: {
    type: DataTypes.STRING(150),
    allowNull: true,
  },
  comment: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  images: {
    type: DataTypes.JSON,
    allowNull: true,
  },
  isVerifiedPurchase: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'is_verified_purchase',
  },
  status: {
    type: DataTypes.ENUM('approved', 'pending', 'hidden'),
    allowNull: false,
    defaultValue: 'pending',
  },
  adminReply: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'admin_reply',
  },
  adminRepliedBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'admin_replied_by',
  },
  adminRepliedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'admin_replied_at',
  },
  editedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'edited_at',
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
  tableName: 'product_reviews',
  timestamps: false,
});

export default ProductReview;

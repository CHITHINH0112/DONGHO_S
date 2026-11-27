import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Banner = sequelize.define('Banner', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
    comment: 'Tiêu đề banner (quản lý nội bộ & hiển thị)',
  },
  subtitle: {
    type: DataTypes.STRING(255),
    allowNull: true,
    comment: 'Phụ đề / Thông điệp cao cấp',
  },
  mediaType: {
    type: DataTypes.ENUM('image', 'video', 'both'),
    allowNull: false,
    defaultValue: 'image',
    field: 'media_type',
    comment: 'Loại media: image (chỉ ảnh), video (chỉ video), both (video kèm poster)',
  },
  imageUrl: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'image_url',
    comment: 'Đường dẫn hình ảnh banner hoặc poster video',
  },
  videoUrl: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'video_url',
    comment: 'Đường dẫn video clip MP4/WebM',
  },
  linkUrl: {
    type: DataTypes.STRING(500),
    allowNull: true,
    field: 'link_url',
    comment: 'Link liên kết khi click vào banner/nút hành động',
  },
  buttonText: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'button_text',
    comment: 'Chữ hiển thị trên nút kêu gọi hành động',
  },
  position: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'slider_home',
    comment: 'Vị trí hiển thị: slider_home, hero_cinema, popup...',
  },
  sortOrder: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'sort_order',
    comment: 'Thứ tự sắp xếp hiển thị',
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    allowNull: false,
    defaultValue: 'active',
    comment: 'Trạng thái: active=hiển thị, inactive=ẩn',
  },
  createdByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'created_by_admin_id',
    comment: 'Admin tạo/cập nhật banner',
  },
  startDate: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'start_date',
    comment: 'Thời gian bắt đầu hiển thị',
  },
  endDate: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'end_date',
    comment: 'Thời gian kết thúc hiển thị',
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'banners',
  timestamps: false,
});

export default Banner;

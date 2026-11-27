import { sequelize } from '../src/config/database.js';

async function migrateBanners() {
  console.log('--- Bắt đầu nâng cấp cấu trúc bảng banners cho Video & Media đa phương tiện ---');
  try {
    const [columns] = await sequelize.query('SHOW COLUMNS FROM `banners`');
    const columnNames = columns.map((c) => c.Field);

    // 1. media_type
    if (!columnNames.includes('media_type')) {
      console.log('Thêm cột media_type...');
      await sequelize.query(
        "ALTER TABLE `banners` ADD COLUMN `media_type` ENUM('image', 'video', 'both') NOT NULL DEFAULT 'image' COMMENT 'Loại phương tiện: image, video, both' AFTER `title`"
      );
    }

    // 2. video_url
    if (!columnNames.includes('video_url')) {
      console.log('Thêm cột video_url...');
      await sequelize.query(
        "ALTER TABLE `banners` ADD COLUMN `video_url` VARCHAR(500) NULL COMMENT 'Đường dẫn video clip MP4/WebM' AFTER `image_url`"
      );
    }

    // 3. subtitle
    if (!columnNames.includes('subtitle')) {
      console.log('Thêm cột subtitle...');
      await sequelize.query(
        "ALTER TABLE `banners` ADD COLUMN `subtitle` VARCHAR(255) NULL COMMENT 'Phụ đề / Thông điệp cao cấp' AFTER `title`"
      );
    }

    // 4. button_text
    if (!columnNames.includes('button_text')) {
      console.log('Thêm cột button_text...');
      await sequelize.query(
        "ALTER TABLE `banners` ADD COLUMN `button_text` VARCHAR(100) NULL COMMENT 'Chữ hiển thị trên nút kêu gọi hành động' AFTER `link_url`"
      );
    }

    // 5. Cho phép image_url NULL nếu dùng video thuần
    await sequelize.query(
      "ALTER TABLE `banners` MODIFY COLUMN `image_url` VARCHAR(500) NULL COMMENT 'Đường dẫn hình ảnh hoặc poster video'"
    );

    console.log('✅ Nâng cấp cấu trúc bảng banners hoàn tất thành công!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Lỗi khi nâng cấp bảng banners:', error);
    process.exit(1);
  }
}

migrateBanners();

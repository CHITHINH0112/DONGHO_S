import { sequelize } from '../src/config/database.js';

async function migrate() {
  try {
    console.log('--- Starting Service Tickets Migration ---');

    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS \`service_tickets\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`ticket_code\` VARCHAR(50) NOT NULL UNIQUE COMMENT 'Mã phiếu dịch vụ: DV-YYMM-XXXX',
        \`customer_id\` INT NULL COMMENT 'ID khách hàng nếu đã có tài khoản users',
        \`customer_name\` VARCHAR(100) NOT NULL COMMENT 'Tên khách hàng liên hệ',
        \`customer_phone\` VARCHAR(20) NOT NULL COMMENT 'Số điện thoại khách hàng',
        \`serial_number_id\` INT NULL COMMENT 'ID chiếc đồng hồ trong kho serial_numbers nếu mua tại shop',
        \`warranty_id\` INT NULL COMMENT 'ID thẻ bảo hành warranties nếu còn áp dụng',
        \`is_external_watch\` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 nếu là đồng hồ khách mang từ ngoài vào',
        \`external_brand\` VARCHAR(100) NULL COMMENT 'Hiệu đồng hồ ngoài (VD: Rolex, Omega, Seiko...)',
        \`external_model\` VARCHAR(150) NULL COMMENT 'Dòng máy/đời máy ngoài',
        \`external_serial\` VARCHAR(100) NULL COMMENT 'Số serial dập trên đáy/vỏ máy ngoài',
        \`visual_condition_description\` TEXT NULL COMMENT 'Mô tả vết trầy, xước, cấn móp lúc nhận',
        \`visual_condition_images\` JSON NULL COMMENT 'Mảng link ảnh chụp ngoại quan cỗ máy lúc nhận',
        \`assigned_technician_id\` INT NULL COMMENT 'Kỹ thuật viên phụ trách sửa chữa (bảng admins)',
        \`status\` ENUM(
          'received',
          'inspecting',
          'quote_pending',
          'in_progress',
          'qc_passed',
          'ready_for_pickup',
          'completed',
          'cancelled'
        ) NOT NULL DEFAULT 'received' COMMENT 'Tiến trình dịch vụ kỹ thuật',
        \`total_cost\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Tổng giá trị toàn bộ hạng mục trước miễn trừ',
        \`warranty_coverage_amount\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Tổng giá trị được hãng/shop bảo hành chi trả (0đ đối với khách)',
        \`final_amount\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Số tiền thực tế khách phải trả = total_cost - warranty_coverage_amount',
        \`payment_status\` ENUM('unpaid', 'paid') NOT NULL DEFAULT 'unpaid' COMMENT 'Trạng thái thu tiền',
        \`payment_method\` ENUM('cash', 'bank', 'card') NULL COMMENT 'Hình thức thanh toán thực tế',
        \`paid_at\` DATETIME NULL COMMENT 'Thời điểm thanh toán',
        \`cashier_shift_id\` INT NULL COMMENT 'Ca trực thu ngân ghi nhận khoản tiền thu này',
        \`cashier_admin_id\` INT NULL COMMENT 'Nhân viên thu ngân thực tế thu tiền',
        \`received_date\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Thời điểm tiếp nhận cỗ máy',
        \`appointment_date\` DATETIME NULL COMMENT 'Ngày hẹn trả máy cho khách',
        \`delivered_date\` DATETIME NULL COMMENT 'Ngày thực tế giao trả máy cho khách',
        \`note\` TEXT NULL COMMENT 'Ghi chú nội bộ hoặc dặn dò kỹ thuật',
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_customer_id (\`customer_id\`),
        INDEX idx_serial_number_id (\`serial_number_id\`),
        INDEX idx_status (\`status\`),
        INDEX idx_payment_status (\`payment_status\`),
        INDEX idx_cashier_shift_id (\`cashier_shift_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created table service_tickets');

    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS \`service_ticket_items\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`ticket_id\` INT NOT NULL COMMENT 'Thuộc phiếu dịch vụ nào',
        \`service_id\` INT NULL COMMENT 'Gói kỹ thuật từ bảng watch_services nếu có',
        \`service_name\` VARCHAR(255) NOT NULL COMMENT 'Tên công việc kỹ thuật hoặc phụ kiện thay thế',
        \`item_type\` ENUM('warranty', 'paid_service') NOT NULL DEFAULT 'paid_service' COMMENT 'Phân loại: warranty (0đ) hoặc paid_service (có phí)',
        \`price\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Đơn giá niêm yết',
        \`warranty_coverage\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Số tiền được miễn phí theo chế độ bảo hành',
        \`final_amount\` DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT 'Thành tiền = price - warranty_coverage',
        \`technician_note\` TEXT NULL COMMENT 'Ghi chú kỹ thuật cho hạng mục này',
        \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ticket_id (\`ticket_id\`),
        CONSTRAINT fk_ticket_items_ticket FOREIGN KEY (\`ticket_id\`) REFERENCES \`service_tickets\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ Created table service_ticket_items');

    console.log('--- Migration Completed Successfully ---');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

migrate();

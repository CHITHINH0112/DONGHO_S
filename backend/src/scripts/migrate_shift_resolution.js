import { sequelize } from '../config/database.js';

async function migrate() {
  try {
    console.log('[Migration] Bắt đầu kiểm tra và cập nhật cấu trúc bảng cashier_shifts...');

    // 1. Kiểm tra sự tồn tại của cột tien_quy_dau_ca_sau_xu_ly
    const [columns] = await sequelize.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME = 'cashier_shifts' 
        AND COLUMN_NAME = 'tien_quy_dau_ca_sau_xu_ly'
    `);

    if (columns.length === 0) {
      console.log('[Migration] Cột tien_quy_dau_ca_sau_xu_ly chưa tồn tại, đang thêm cột vào MySQL...');
      await sequelize.query(`
        ALTER TABLE \`cashier_shifts\` 
        ADD COLUMN \`tien_quy_dau_ca_sau_xu_ly\` DECIMAL(15, 2) NULL DEFAULT NULL 
        COMMENT 'Số tiền quỹ đầu ca thực tế được Admin phê duyệt vận hành khi có lệch quỹ'
        AFTER \`Tien_Mat_Dem_Duoc_Khi_Nhan_Ca\`;
      `);
      console.log('[Migration] Đã thêm thành công cột tien_quy_dau_ca_sau_xu_ly.');
    } else {
      console.log('[Migration] Cột tien_quy_dau_ca_sau_xu_ly đã tồn tại sẵn.');
    }

    // 2. Khôi phục dữ liệu Ca #30 và các ca tương tự nếu có
    // Kiểm tra Ca #30:
    const [shifts30] = await sequelize.query(`
      SELECT s.id, s.previous_shift_id, s.tien_giao_dau_ca, s.Tien_Mat_Dem_Duoc_Khi_Nhan_Ca, p.Tien_Mat_Dem_Duoc_Khi_Chot_Ca as prev_closing
      FROM cashier_shifts s
      LEFT JOIN cashier_shifts p ON s.previous_shift_id = p.id
      WHERE s.id = 30
    `);

    if (shifts30.length > 0) {
      const s = shifts30[0];
      console.log('[Migration] Dữ liệu Ca #30 hiện tại:', s);
      const prevClosing = Number(s.prev_closing || 32000000);
      const counted = Number(s.Tien_Mat_Dem_Duoc_Khi_Nhan_Ca || 100000);

      // Nếu tiền giao đầu ca của Ca 30 bị sửa thành 100k, khôi phục lại 32tr và set tien_quy_dau_ca_sau_xu_ly = 100k
      await sequelize.query(`
        UPDATE \`cashier_shifts\`
        SET \`tien_giao_dau_ca\` = :prevClosing,
            \`tien_quy_dau_ca_sau_xu_ly\` = :counted
        WHERE \`id\` = 30;
      `, {
        replacements: { prevClosing, counted }
      });
      console.log(`[Migration] Đã khôi phục Ca #30: tien_giao_dau_ca = ${prevClosing}, tien_quy_dau_ca_sau_xu_ly = ${counted}`);
    }

    // Kiểm tra lại toàn bộ ca xem có ca nào có note chứa "ADMIN ĐÃ XỬ LÝ" nhưng tien_quy_dau_ca_sau_xu_ly vẫn NULL
    const [resolvedShifts] = await sequelize.query(`
      SELECT id, previous_shift_id, tien_giao_dau_ca, Tien_Mat_Dem_Duoc_Khi_Nhan_Ca, note 
      FROM cashier_shifts 
      WHERE note LIKE '%ADMIN ĐÃ XỬ LÝ%' AND tien_quy_dau_ca_sau_xu_ly IS NULL
    `);

    for (const rs of resolvedShifts) {
      const countedAmt = Number(rs.Tien_Mat_Dem_Duoc_Khi_Nhan_Ca);
      if (countedAmt && rs.previous_shift_id) {
        const [prev] = await sequelize.query(`SELECT Tien_Mat_Dem_Duoc_Khi_Chot_Ca FROM cashier_shifts WHERE id = ${rs.previous_shift_id}`);
        if (prev.length > 0 && prev[0].Tien_Mat_Dem_Duoc_Khi_Chot_Ca) {
          const originalHandover = Number(prev[0].Tien_Mat_Dem_Duoc_Khi_Chot_Ca);
          await sequelize.query(`
            UPDATE cashier_shifts 
            SET tien_giao_dau_ca = ${originalHandover},
                tien_quy_dau_ca_sau_xu_ly = ${countedAmt}
            WHERE id = ${rs.id}
          `);
          console.log(`[Migration] Đã khôi phục ca #${rs.id}: tien_giao_dau_ca = ${originalHandover}, tien_quy_dau_ca_sau_xu_ly = ${countedAmt}`);
        }
      }
    }

    console.log('[Migration] Hoàn tất quá trình nâng cấp dữ liệu ca trực!');
    process.exit(0);
  } catch (error) {
    console.error('[Migration Error]', error);
    process.exit(1);
  }
}

migrate();

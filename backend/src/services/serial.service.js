import { Op } from 'sequelize';
import * as XLSX from 'xlsx';
import {
  sequelize,
  SerialNumber,
  ProductVariant,
  ProductVariantImage,
  Product,
  Admin,
  OrderItemSerial,
} from '../models/index.js';
import { emitAdminEvent, emitAfterCommit } from './realtime.service.js';

/**
 * Tạo file mẫu Excel nhập kho (Tự động điền danh sách SKU thực tế trong CSDL)
 */
export const generateSerialTemplateBuffer = async () => {
  const variants = await ProductVariant.findAll({
    include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
    order: [['id', 'ASC']],
  });

  const sampleData =
    variants.length > 0
      ? variants.map((v, idx) => ({
          'Mã SKU (*)': v.sku,
          'Số Serial (*)': `SN-${v.sku}-${1001 + idx}`,
          'Tình trạng (new/like_new/pre_owned)': 'new',
          'Vị trí (warehouse/showroom)': 'warehouse',
          'Ghi chú': `Lô nhập cho mẫu ${v.product?.name || 'Đồng hồ'}`,
        }))
      : [
          {
            'Mã SKU (*)': 'CAS-5-730',
            'Số Serial (*)': 'SN-CAS-2026-0001',
            'Tình trạng (new/like_new/pre_owned)': 'new',
            'Vị trí (warehouse/showroom)': 'warehouse',
            'Ghi chú': 'Lô hàng xuất xưởng tháng 11/2026',
          },
        ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  // Cài đặt độ rộng cột cho đẹp mắt
  worksheet['!cols'] = [
    { wch: 18 },
    { wch: 25 },
    { wch: 35 },
    { wch: 28 },
    { wch: 45 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachSerial');

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

/**
 * Xử lý file Excel do Admin tải lên -> Tạo Serial trạng thái 'pending_warehouse_check'
 */
export const importSerialsFromExcel = async (fileBuffer, adminId) => {
  const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel rỗng, không tìm thấy Sheet dữ liệu.');
  }

  const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName]);
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new Error('Không có dòng dữ liệu nào trong file Excel.');
  }

  // Chuẩn hóa tên cột linh hoạt
  const normalizedRows = rawRows.map((row, idx) => {
    const sku = (
      row['Mã SKU (*)'] ||
      row['Mã SKU'] ||
      row['SKU'] ||
      row['sku'] ||
      row['ma_sku'] ||
      ''
    ).toString().trim();

    const serialNumber = (
      row['Số Serial (*)'] ||
      row['Số Serial'] ||
      row['Serial Number'] ||
      row['Serial'] ||
      row['serial'] ||
      row['serial_number'] ||
      ''
    ).toString().trim();

    let condition = (
      row['Tình trạng (new/like_new/pre_owned)'] ||
      row['Tình trạng'] ||
      row['item_condition'] ||
      row['Condition'] ||
      'new'
    ).toString().trim().toLowerCase();
    if (!['new', 'like_new', 'pre_owned'].includes(condition)) {
      condition = 'new';
    }

    let location = (
      row['Vị trí (warehouse/showroom)'] ||
      row['Vị trí'] ||
      row['location'] ||
      row['Location'] ||
      'warehouse'
    ).toString().trim().toLowerCase();
    if (!['warehouse', 'showroom'].includes(location)) {
      location = 'warehouse';
    }

    const note = (
      row['Ghi chú'] ||
      row['note'] ||
      row['Note'] ||
      ''
    ).toString().trim();

    return {
      rowIndex: idx + 2, // Dòng trong Excel (bắt đầu từ dòng 2 do dòng 1 là header)
      sku,
      serialNumber,
      itemCondition: condition,
      location,
      note,
    };
  });

  // Lấy danh sách SKU phân biệt và truy vấn database
  const distinctSkus = Array.from(new Set(normalizedRows.map((r) => r.sku).filter(Boolean)));
  const variants = await ProductVariant.findAll({
    where: { sku: distinctSkus },
    include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
  });

  const variantMap = new Map();
  variants.forEach((v) => {
    variantMap.set(v.sku.toUpperCase(), v);
  });

  // Kiểm tra trùng lặp serial trong chính file Excel
  const serialCountMap = new Map();
  normalizedRows.forEach((r) => {
    if (r.serialNumber) {
      const key = r.serialNumber.toUpperCase();
      serialCountMap.set(key, (serialCountMap.get(key) || 0) + 1);
    }
  });

  // Kiểm tra serial đã tồn tại trong database
  const distinctSerials = Array.from(new Set(normalizedRows.map((r) => r.serialNumber).filter(Boolean)));
  const existingDbSerials = await SerialNumber.findAll({
    where: { serialNumber: distinctSerials },
    attributes: ['serialNumber'],
  });
  const existingDbSerialSet = new Set(existingDbSerials.map((s) => s.serialNumber.toUpperCase()));

  const successList = [];
  const errors = [];

  for (const item of normalizedRows) {
    if (!item.sku) {
      errors.push({ line: item.rowIndex, error: 'Thiếu mã SKU của sản phẩm' });
      continue;
    }
    if (!item.serialNumber) {
      errors.push({ line: item.rowIndex, error: `SKU ${item.sku}: Thiếu số Serial` });
      continue;
    }

    const variant = variantMap.get(item.sku.toUpperCase());
    if (!variant) {
      errors.push({ line: item.rowIndex, error: `Mã SKU '${item.sku}' không tồn tại trong hệ thống` });
      continue;
    }

    if (serialCountMap.get(item.serialNumber.toUpperCase()) > 1) {
      errors.push({ line: item.rowIndex, error: `Số Serial '${item.serialNumber}' bị trùng lặp nhiều lần trong file Excel` });
      continue;
    }

    if (existingDbSerialSet.has(item.serialNumber.toUpperCase())) {
      errors.push({ line: item.rowIndex, error: `Số Serial '${item.serialNumber}' đã tồn tại trong CSDL` });
      continue;
    }

    successList.push({
      variantId: variant.id,
      serialNumber: item.serialNumber,
      status: 'pending_warehouse_check', // Chờ kho kiểm tra thực tế
      itemCondition: item.itemCondition,
      location: item.location,
      importedByAdminId: adminId,
      adminApprovedAt: new Date(),
      note: item.note || `Nhập kho Excel ngày ${new Date().toLocaleDateString('vi-VN')}`,
    });
  }

  // Nếu có serial hợp lệ, insert hàng loạt vào DB
  let createdCount = 0;
  if (successList.length > 0) {
    await SerialNumber.bulkCreate(successList);
    createdCount = successList.length;
    emitAdminEvent({
      topic: 'inventory',
      action: 'excel_imported',
      summary: `Admin vừa nhập kho ${createdCount} số Serial mới chờ kiểm định`,
      positions: ['warehouse'],
      actorAdminId: adminId || null,
    });
  }

  return {
    totalRows: normalizedRows.length,
    successCount: createdCount,
    failedCount: errors.length,
    errors,
  };
};

/**
 * Lấy danh sách Serial Numbers (có filter & phân trang)
 */
export const getSerialNumbers = async (query = {}) => {
  const {
    status,
    itemCondition,
    variantId,
    productId,
    search,
    page = 1,
    limit = 50,
  } = query;

  const where = {};
  if (status && status !== 'all') {
    where.status = status;
  }
  if (itemCondition && itemCondition !== 'all') {
    where.itemCondition = itemCondition;
  }
  if (variantId) {
    where.variantId = variantId;
  }
  if (search) {
    where.serialNumber = { [Op.like]: `%${search.trim()}%` };
  }

  const variantWhere = {};
  if (productId) {
    variantWhere.productId = productId;
  }

  const [countResult, statusCounts, returnedPreOwnedCount] = await Promise.all([
    SerialNumber.findAndCountAll({
      where,
      include: [
        {
          model: ProductVariant,
          as: 'variant',
          where: Object.keys(variantWhere).length > 0 ? variantWhere : undefined,
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['id', 'name', 'slug', 'imageUrl', 'chatLieuDayDeo'],
            },
            {
              model: ProductVariant,
              as: 'parentVariant',
              attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo', 'mauNieng'],
            },
          ],
        },
        {
          model: Admin,
          as: 'importedBy',
          attributes: ['id', 'name', 'staffCode', 'email'],
        },
        {
          model: Admin,
          as: 'warehouseStaff',
          attributes: ['id', 'name', 'staffCode', 'email'],
        },
      ],
      order: [['id', 'DESC']],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    }),
    SerialNumber.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'total'],
      ],
      group: ['status'],
      raw: true,
    }),
    SerialNumber.count({
      where: {
        status: 'returned_to_warehouse',
        itemCondition: 'pre_owned',
      },
    }),
  ]);

  const { rows, count } = countResult;

  const stats = {
    pending: 0,
    available: 0,
    defective: 0,
    missing: 0,
    returned: 0,
    returnedPreOwned: Number(returnedPreOwnedCount) || 0,
    total: 0,
  };
  statusCounts.forEach((sc) => {
    const totalNum = Number(sc.total) || 0;
    stats.total += totalNum;
    if (sc.status === 'pending_warehouse_check') stats.pending += totalNum;
    if (sc.status === 'available') stats.available += totalNum;
    if (sc.status === 'defective') stats.defective += totalNum;
    if (sc.status === 'missing_on_import') stats.missing += totalNum;
    if (sc.status === 'returned_to_warehouse') stats.returned += totalNum;
  });

  return {
    serials: rows,
    stats,
    pagination: {
      totalItems: count,
      totalPages: Math.ceil(count / Number(limit)),
      currentPage: Number(page),
      limit: Number(limit),
    },
  };
};

/**
 * Lấy danh sách hàng chờ nhân viên kho kiểm tra (nhóm theo biến thể)
 */
export const getPendingWarehouseChecks = async () => {
  const pendingSerials = await SerialNumber.findAll({
    where: { status: 'pending_warehouse_check' },
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'slug', 'imageUrl'],
          },
        ],
      },
      {
        model: Admin,
        as: 'importedBy',
        attributes: ['id', 'name', 'staffCode'],
      },
    ],
    order: [['adminApprovedAt', 'DESC'], ['id', 'ASC']],
  });

  return pendingSerials;
};

/**
 * Nhân viên kho xác nhận kiểm tra tình trạng lô hàng -> Chuyển sang 'available'
 */
export const confirmWarehouseSerials = async (serialIds, warehouseStaffId) => {
  if (!Array.isArray(serialIds) || serialIds.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 số Serial để xác nhận nhập kho.');
  }

  const [updatedCount] = await SerialNumber.update(
    {
      status: 'available',
      warehouseConfirmedById: warehouseStaffId,
      warehouseConfirmedAt: new Date(),
    },
    {
      where: {
        id: serialIds,
        status: 'pending_warehouse_check',
      },
    }
  );

  if (updatedCount > 0) {
    emitAdminEvent({
      topic: 'inventory',
      action: 'warehouse_confirmed',
      summary: `Kho đã kiểm tra & mở bán ${updatedCount} Serial`,
      positions: ['sales', 'warehouse'],
      actorAdminId: warehouseStaffId || null,
    });
  }

  return {
    confirmedCount: updatedCount,
  };
};

/**
 * Nhân viên kho báo cáo phát hiện sai lệch lô hàng (thiếu hàng / hỏng hóc)
 */
export const reportSerialDiscrepancy = async (serialId, status, note, warehouseStaffId) => {
  if (!['missing_on_import', 'defective'].includes(status)) {
    throw new Error("Trạng thái sai lệch không hợp lệ (chỉ chấp nhận 'missing_on_import' hoặc 'defective').");
  }

  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) {
    throw new Error(`Không tìm thấy số Serial ID '${serialId}'.`);
  }
  if (['sold', 'reserved'].includes(serial.status)) {
    throw new Error(`Không thể báo sai lệch cho Serial '${serial.serialNumber}' đang ở trạng thái '${serial.status}'.`);
  }

  await serial.update({
    status,
    note: note ? `[Kho báo cáo] ${note}` : `[Kho báo cáo] Hàng phát hiện trạng thái: ${status}`,
    warehouseConfirmedById: warehouseStaffId,
    warehouseConfirmedAt: new Date(),
  });

  emitAdminEvent({
    topic: 'inventory',
    action: 'discrepancy_reported',
    entityId: serial.id,
    summary: `Kho báo cáo sai lệch Serial ${serial.serialNumber} (${status})`,
    positions: ['warehouse'],
    actorAdminId: warehouseStaffId || null,
  });

  return serial;
};

/**
 * Lấy danh sách số Serial sẵn có theo biến thể sản phẩm (Dành cho POS chọn máy)
 */
export const getAvailableSerialsByVariant = async (variantId) => {
  return await SerialNumber.findAll({
    where: {
      variantId,
      status: { [Op.in]: ['available', 'reserved'] },
    },
    order: [['location', 'DESC'], ['id', 'ASC']],
  });
};

/**
 * Thu ngân quầy POS gửi yêu cầu Kho đem đồng hồ ra quầy
 */
export const requestPosHandover = async ({ serialId, cashierId, cashierName }) => {
  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) throw new Error('Không tìm thấy số Serial.');
  if (serial.status !== 'available' && serial.status !== 'reserved') {
    throw new Error(`Serial ${serial.serialNumber} không ở trạng thái sẵn sàng (đang: ${serial.status})`);
  }

  serial.status = 'reserved';
  serial.location = 'warehouse'; // Đặt vị trí về warehouse để hiển thị trong hàng đợi xuất kho của Thủ kho
  serial.warehouseConfirmedById = null; // Reset xác nhận kho cũ
  serial.warehouseConfirmedAt = null; // Reset mốc thời gian kho cũ
  serial.note = `[YÊU CẦU QUẦY POS lúc ${new Date().toLocaleTimeString('vi-VN')}]: Thu ngân ${cashierName || '#' + cashierId} yêu cầu lấy ra quầy`;
  await serial.save();

  emitAdminEvent({
    topic: 'inventory',
    action: 'pos_handover_requested',
    entityId: serial.id,
    summary: `Thu ngân ${cashierName || '#' + cashierId} yêu cầu lấy Serial ${serial.serialNumber} ra quầy POS`,
    positions: ['warehouse', 'sales'],
    actorAdminId: cashierId || null,
  });

  return serial;
};

/**
 * Nhân viên Kho xác nhận đã lấy hộp đồng hồ và bàn giao ra quầy Showroom
 */
export const warehouseConfirmPosHandover = async ({ serialId, warehouseStaffId, warehouseStaffName }) => {
  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) throw new Error('Không tìm thấy số Serial.');
  if (!['available', 'reserved'].includes(serial.status)) {
    throw new Error(`Serial '${serial.serialNumber}' không ở trạng thái hợp lệ để bàn giao quầy (${serial.status}).`);
  }

  serial.location = 'showroom';
  serial.warehouseConfirmedById = warehouseStaffId;
  serial.warehouseConfirmedAt = new Date();
  serial.note = `[KHO ĐÃ GIAO RA QUẦY lúc ${new Date().toLocaleTimeString('vi-VN')}]: Nhân viên kho ${warehouseStaffName || '#' + warehouseStaffId} đã đưa máy ra quầy showroom`;
  await serial.save();

  emitAdminEvent({
    topic: 'inventory',
    action: 'pos_handover_delivered',
    entityId: serial.id,
    summary: `Kho đã đưa Serial ${serial.serialNumber} ra quầy Showroom`,
    positions: ['sales', 'warehouse'],
    actorAdminId: warehouseStaffId || null,
  });

  return serial;
};

/**
 * Thu ngân đối chiếu số Seri thực tế trên đồng hồ: Xác nhận đúng hoặc Báo sai
 */
export const saleConfirmPosSerial = async ({ serialId, cashierId, isMatched, rejectReason, cashierName }) => {
  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) throw new Error('Không tìm thấy số Serial.');

  if (!isMatched) {
    // Thu ngân báo sai -> Trả đồng hồ về kho để kho kiểm tra lại (không thả về available nếu đang giữ chỗ đơn hàng)
    const linkedOrderItem = await OrderItemSerial.findOne({ where: { serialNumberId: serial.id } });
    serial.location = 'warehouse';
    serial.status = linkedOrderItem ? 'reserved' : 'available';
    serial.warehouseConfirmedById = null;
    serial.warehouseConfirmedAt = null;
    serial.note = `[THU NGÂN BÁO SAI SERI lúc ${new Date().toLocaleTimeString('vi-VN')}]: Thu ngân ${cashierName || '#' + cashierId} báo sai mã máy. Lý do: "${rejectReason || 'Không đúng mã'}"`;
    await serial.save();

    emitAdminEvent({
      topic: 'inventory',
      action: 'pos_handover_rejected',
      entityId: serial.id,
      summary: `Thu ngân báo sai Serial ${serial.serialNumber}, đã hoàn về kho`,
      positions: ['warehouse', 'sales'],
      actorAdminId: cashierId || null,
    });

    return { serial, verified: false, message: 'Đã báo sai Seri và hoàn trạng thái máy về kho kiểm tra lại.' };
  } else {
    // Thu ngân xác nhận đúng 100%
    serial.note = `[THU NGÂN ĐÃ KIỂM ĐÚNG lúc ${new Date().toLocaleTimeString('vi-VN')}]: Thu ngân ${cashierName || '#' + cashierId} đã đối chiếu khớp 100% với nắp lưng máy`;
    await serial.save();

    emitAdminEvent({
      topic: 'inventory',
      action: 'pos_handover_verified',
      entityId: serial.id,
      positions: ['warehouse', 'sales'],
      actorAdminId: cashierId || null,
    });

    return { serial, verified: true, message: 'Thu ngân đã xác nhận đúng số Serial thành công!' };
  }
};

/**
 * Thu ngân xóa/trả đồng hồ đã đưa ra quầy POS về lại Kho (khách đổi ý / đổi sang seri khác)
 */
export const requestPosReturnToWarehouse = async ({ serialId, cashierId, cashierName, reason }) => {
  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) throw new Error('Không tìm thấy số Serial.');

  if (serial.status === 'sold') {
    throw new Error(`Serial '${serial.serialNumber}' đã bán hoàn tất, không thể trả về quầy.`);
  }

  const timeStr = new Date().toLocaleTimeString('vi-VN');
  const actorLabel = cashierName || `#${cashierId || 'POS'}`;

  // Trường hợp Kho chưa mang ra quầy (vẫn ở warehouse): chỉ hủy giữ chỗ
  if (serial.location === 'warehouse' && serial.status === 'reserved') {
    serial.status = 'available';
    serial.warehouseConfirmedById = null;
    serial.warehouseConfirmedAt = null;
    serial.note = `[THU NGÂN HỦY YÊU CẦU LẤY HÀNG lúc ${timeStr}]: ${actorLabel} đã bỏ chọn khỏi giỏ POS.`;
    await serial.save();

    emitAdminEvent({
      topic: 'inventory',
      action: 'pos_handover_cancelled',
      entityId: serial.id,
      summary: `Thu ngân hủy yêu cầu lấy Serial ${serial.serialNumber} (hàng chưa ra quầy)`,
      positions: ['warehouse', 'sales'],
      actorAdminId: cashierId || null,
    });

    return {
      serial,
      requiresWarehouseConfirm: false,
      message: `Đã hủy yêu cầu xuất kho cho Serial ${serial.serialNumber}.`,
    };
  }

  // Trường hợp đồng hồ đã ở showroom (Kho đã mang ra quầy): chuyển sang chờ Kho thu hồi
  if (serial.location === 'showroom') {
    serial.status = 'returned_to_warehouse';
    serial.note = `[CHỜ KHO THU HỒI TỪ QUẦY POS lúc ${timeStr}]: ${actorLabel} trả lại máy (${reason || 'Khách đổi mẫu khác tại quầy'})`;
    await serial.save();

    emitAdminEvent({
      topic: 'inventory',
      action: 'pos_return_requested',
      entityId: serial.id,
      summary: `Thu ngân trả Serial ${serial.serialNumber} từ quầy POS — chờ Kho nhận & cất kho`,
      positions: ['warehouse', 'sales'],
      actorAdminId: cashierId || null,
    });

    return {
      serial,
      requiresWarehouseConfirm: true,
      message: `Đã ghi nhận trả Serial ${serial.serialNumber}. Chờ Thủ kho xác nhận nhận lại máy vào kho!`,
    };
  }

  return {
    serial,
    requiresWarehouseConfirm: false,
    message: `Serial ${serial.serialNumber} đang ở trạng thái ${serial.status}.`,
  };
};

/**
 * Thủ kho xác nhận đã nhận lại đồng hồ từ Thu ngân và cất an toàn vào kho
 */
export const warehouseConfirmPosReturn = async ({ serialId, warehouseStaffId, warehouseStaffName }) => {
  const serial = await SerialNumber.findByPk(serialId);
  if (!serial) throw new Error('Không tìm thấy số Serial.');

  if (serial.status !== 'returned_to_warehouse') {
    throw new Error(`Serial '${serial.serialNumber}' không ở trạng thái chờ thu hồi từ quầy (${serial.status}).`);
  }

  const timeStr = new Date().toLocaleTimeString('vi-VN');
  const actorLabel = warehouseStaffName || `#${warehouseStaffId || 'KHO'}`;

  serial.status = 'available';
  serial.location = 'warehouse';
  serial.warehouseConfirmedById = warehouseStaffId || null;
  serial.warehouseConfirmedAt = new Date();
  serial.note = `[KHO ĐÃ THU HỒI VỀ KHO lúc ${timeStr}]: Thủ kho ${actorLabel} đã nhận lại máy từ quầy POS & cất kho an toàn`;
  await serial.save();

  emitAdminEvent({
    topic: 'inventory',
    action: 'pos_return_confirmed',
    entityId: serial.id,
    summary: `Kho đã nhận lại & cất Serial ${serial.serialNumber} vào kho an toàn`,
    positions: ['warehouse', 'sales'],
    actorAdminId: warehouseStaffId || null,
  });

  return serial;
};

/**
 * Lấy danh sách đồng hồ Thu ngân trả từ quầy POS đang chờ Thủ kho nhận & cất lại vào kho
 */
export const getPosPendingReturns = async () => {
  return await SerialNumber.findAll({
    where: {
      status: 'returned_to_warehouse',
      location: 'showroom',
    },
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug', 'imageUrl'] }],
      },
    ],
    order: [['id', 'DESC']],
  });
};

/**
 * Lấy danh sách yêu cầu xuất hàng quầy POS đang chờ Kho lấy ra
 */
export const getPosPendingHandovers = async () => {
  return await SerialNumber.findAll({
    where: {
      status: 'reserved',
      location: 'warehouse',
    },
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug', 'imageUrl'] }],
      },
    ],
    order: [['id', 'DESC']],
  });
};

/**
 * Lấy danh sách đồng hồ Kho đã đưa ra showroom đang chờ Thu ngân đối soát
 */
export const getPosShowroomPendingChecks = async () => {
  return await SerialNumber.findAll({
    where: {
      status: 'reserved',
      location: 'showroom',
    },
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug', 'imageUrl'] }],
      },
    ],
    order: [['id', 'DESC']],
  });
};

export const getSerialDiscrepancyAlerts = async () => {
  const alerts = await SerialNumber.findAll({
    where: {
      status: ['defective', 'missing_on_import'],
    },
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'slug', 'imageUrl'],
          },
        ],
      },
      {
        model: Admin,
        as: 'warehouseStaff',
        attributes: ['id', 'name', 'staffCode', 'email'],
      },
    ],
    order: [['warehouseConfirmedAt', 'DESC'], ['id', 'DESC']],
    limit: 20,
  });

  return alerts;
};

export const getSerialStatusById = async (serialId) => {
  const serial = await SerialNumber.findByPk(serialId, {
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug', 'imageUrl'] }],
      },
      {
        model: Admin,
        as: 'warehouseStaff',
        attributes: ['id', 'name', 'staffCode'],
      },
    ],
  });
  if (!serial) throw new Error('Không tìm thấy thông tin số Serial');
  return serial;
};

/**
 * Chuẩn hóa nhãn phân hạng hàng đổi trả (VD: '99' -> '99%', '98%' -> '98%')
 */
const normalizeResaleGrade = (rawGrade) => {
  const trimmed = String(rawGrade || '').trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập hoặc chọn phân hạng tình trạng hàng (VD: 99%, 98%, 90%).');
  }
  const normalizedGrade = /^\d+$/.test(trimmed) ? `${trimmed}%` : trimmed;
  const skuSuffix =
    normalizedGrade
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'D')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 16) || 'USED';

  return { normalizedGrade, skuSuffix };
};

/**
 * Lấy danh sách các biến thể hàng đổi trả (Hàng 99%, 98%, 90%...) đang có trong hệ thống
 */
export const getResalePreOwnedVariants = async () => {
  return await ProductVariant.findAll({
    where: {
      [Op.or]: [
        { parentVariantId: { [Op.ne]: null } },
        { conditionGrade: { [Op.ne]: null } },
      ],
    },
    include: [
      {
        model: Product,
        as: 'product',
        attributes: ['id', 'name', 'slug', 'imageUrl'],
      },
      {
        model: ProductVariant,
        as: 'parentVariant',
        attributes: ['id', 'sku', 'price', 'mauMatSo', 'mauDayDeo', 'mauNieng'],
      },
      {
        model: ProductVariantImage,
        as: 'images',
      },
      {
        model: SerialNumber,
        as: 'serialNumbers',
        attributes: ['id', 'serialNumber', 'status', 'itemCondition', 'location', 'note'],
        required: false,
      },
    ],
    order: [['id', 'DESC']],
  });
};

/**
 * Đưa đồng hồ đổi trả (returned_to_warehouse) vào mục hàng lướt (99%/98%/90%) để mở bán lại với giá riêng
 */
export const assignReturnedSerialsForResale = async ({
  serialIds,
  conditionGrade,
  resalePrice,
  itemCondition,
  adminId,
}) => {
  if (!Array.isArray(serialIds) || serialIds.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 số Serial đổi trả để thêm vào mục mở bán.');
  }

  const numericPrice = Number(resalePrice);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    throw new Error('Vui lòng nhập giá bán lại hợp lệ (lớn hơn 0).');
  }

  const { normalizedGrade, skuSuffix } = normalizeResaleGrade(conditionGrade);
  const validIds = serialIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
  if (validIds.length === 0) {
    throw new Error('Danh sách ID Serial không hợp lệ.');
  }

  return await sequelize.transaction(async (transaction) => {
    const serials = await SerialNumber.findAll({
      where: { id: validIds },
      include: [
        {
          model: ProductVariant,
          as: 'variant',
        },
      ],
      lock: transaction.LOCK.UPDATE,
      transaction,
    });

    if (serials.length !== validIds.length) {
      throw new Error('Một hoặc nhiều số Serial không tồn tại trong hệ thống.');
    }

    const nonReturned = serials.filter((s) => s.status !== 'returned_to_warehouse');
    if (nonReturned.length > 0) {
      throw new Error(
        `Serial ${nonReturned[0].serialNumber} không ở trạng thái Đã thu hồi về kho (returned_to_warehouse).`
      );
    }

    const baseVariantIds = new Set(
      serials.map((s) => Number(s.variant?.parentVariantId || s.variantId))
    );
    if (baseVariantIds.size !== 1) {
      throw new Error(
        'Vui lòng chọn các số Serial thuộc cùng 1 phiên bản gốc (cùng mã SKU gốc) trong mỗi lần thêm vào mục hàng cũ.'
      );
    }

    const baseVariantId = Array.from(baseVariantIds)[0];
    const baseVariant = await ProductVariant.findByPk(baseVariantId, {
      include: [{ model: ProductVariantImage, as: 'images' }],
      transaction,
    });
    if (!baseVariant) {
      throw new Error('Không tìm thấy biến thể gốc của sản phẩm.');
    }

    let resaleVariant = await ProductVariant.findOne({
      where: {
        parentVariantId: baseVariant.id,
        conditionGrade: normalizedGrade,
      },
      transaction,
    });

    if (resaleVariant) {
      await resaleVariant.update(
        {
          price: numericPrice,
          status: 'active',
        },
        { transaction }
      );
    } else {
      const baseSku = `${baseVariant.sku}-${skuSuffix}`;
      let candidateSku = baseSku;
      let counter = 1;
      while (await ProductVariant.findOne({ where: { sku: candidateSku }, attributes: ['id'], transaction })) {
        candidateSku = `${baseSku}-${counter}`;
        counter++;
      }

      resaleVariant = await ProductVariant.create(
        {
          productId: baseVariant.productId,
          parentVariantId: baseVariant.id,
          conditionGrade: normalizedGrade,
          sku: candidateSku,
          price: numericPrice,
          costPrice: baseVariant.costPrice,
          status: 'active',
          mauMatSo: baseVariant.mauMatSo,
          mauDayDeo: baseVariant.mauDayDeo,
          mauNieng: baseVariant.mauNieng,
        },
        { transaction }
      );

      if (Array.isArray(baseVariant.images) && baseVariant.images.length > 0) {
        const copiedImages = baseVariant.images.map((img, idx) => ({
          variantId: resaleVariant.id,
          imageUrl: img.imageUrl,
          isDefault: img.isDefault ?? idx === 0,
          sortOrder: img.sortOrder ?? idx,
        }));
        await ProductVariantImage.bulkCreate(copiedImages, { transaction });
      }
    }

    const finalCondition =
      itemCondition && ['like_new', 'pre_owned'].includes(itemCondition)
        ? itemCondition
        : skuSuffix === '99'
        ? 'like_new'
        : 'pre_owned';

    const now = new Date();
    const noteMessage = `[MỞ BÁN HÀNG ĐỔI TRẢ ${normalizedGrade}] Giá: ${numericPrice.toLocaleString('vi-VN')}đ (SKU: ${resaleVariant.sku})`;

    for (const s of serials) {
      await s.update(
        {
          variantId: resaleVariant.id,
          status: 'available',
          itemCondition: finalCondition,
          location: 'warehouse',
          warehouseConfirmedById: adminId || null,
          warehouseConfirmedAt: now,
          note: noteMessage,
        },
        { transaction }
      );
    }

    emitAfterCommit(transaction, {
      topic: 'inventory',
      action: 'resale_assigned',
      entityId: resaleVariant.id,
      summary: `Đưa ${serials.length} đồng hồ đổi trả vào mục Hàng ${normalizedGrade}`,
      positions: ['sales', 'warehouse'],
      actorAdminId: adminId || null,
    });
    emitAfterCommit(transaction, {
      topic: 'products',
      action: 'variant_updated',
      entityId: baseVariant.productId,
      positions: ['sales', 'warehouse'],
      actorAdminId: adminId || null,
    });

    return {
      resaleVariant,
      baseVariant,
      updatedCount: serials.length,
    };
  });
};

/**
 * Cập nhật giá (và tùy chọn phân hạng) cho biến thể hàng đổi trả / cũ
 */
export const updateResaleVariantPrice = async ({ variantId, price, conditionGrade }) => {
  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    throw new Error('Giá bán mới phải lớn hơn 0.');
  }

  const variant = await ProductVariant.findByPk(variantId);
  if (!variant) {
    throw new Error(`Không tìm thấy biến thể ID '${variantId}'.`);
  }

  if (!variant.parentVariantId && !variant.conditionGrade) {
    throw new Error('Biến thể này là phiên bản hàng mới nguyên bản, vui lòng chỉnh sửa tại mục Quản lý sản phẩm.');
  }

  const updates = { price: numericPrice };
  if (conditionGrade !== undefined && String(conditionGrade).trim() !== '') {
    const { normalizedGrade } = normalizeResaleGrade(conditionGrade);
    if (variant.parentVariantId) {
      const duplicate = await ProductVariant.findOne({
        where: {
          id: { [Op.ne]: variant.id },
          parentVariantId: variant.parentVariantId,
          conditionGrade: normalizedGrade,
        },
        attributes: ['id', 'sku'],
      });
      if (duplicate) {
        throw new Error(
          `Phân hạng Hàng ${normalizedGrade} cho phiên bản gốc này đã tồn tại (SKU: ${duplicate.sku}).`
        );
      }
    }
    updates.conditionGrade = normalizedGrade;
  }

  await variant.update(updates);

  emitAdminEvent({
    topic: 'inventory',
    action: 'resale_price_updated',
    entityId: variant.id,
    positions: ['sales', 'warehouse'],
  });
  emitAdminEvent({
    topic: 'products',
    action: 'variant_updated',
    entityId: variant.productId,
    positions: ['sales', 'warehouse'],
  });

  return variant;
};



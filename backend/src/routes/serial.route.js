import express from 'express';
import multer from 'multer';
import {
  downloadSerialTemplate,
  importSerialsFromExcel,
  getSerialNumbers,
  getPendingWarehouseChecks,
  confirmWarehouseSerials,
  reportSerialDiscrepancy,
  getSerialAlerts,
  getAvailableSerialsByVariant,
  requestPosHandover,
  warehouseConfirmPosHandover,
  saleConfirmPosSerial,
  getPosPendingHandovers,
  getPosShowroomPendingChecks,
  requestPosReturnToWarehouse,
  warehouseConfirmPosReturn,
  getPosPendingReturns,
  getSerialStatus,
  getResalePreOwnedVariants,
  assignReturnedSerialsForResale,
  updateResaleVariantPrice,
} from '../controllers/serial.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Cấu hình Multer lưu file trong RAM để đọc buffer
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // Tối đa 10MB
  fileFilter: (req, file, cb) => {
    const isExcel =
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.originalname.match(/\.(xlsx|xls|csv)$/i);

    if (isExcel) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận file Excel (.xlsx, .xls) hoặc file .csv'));
    }
  },
});

// Tải file mẫu Excel (Chỉ yêu cầu đăng nhập)
router.get(
  '/template',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  downloadSerialTemplate
);

// Admin tải file Excel chứa SKU và danh sách Seri (Chỉ Quản lý / Admin)
router.post(
  '/import-excel',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  upload.single('file'),
  importSerialsFromExcel
);

// Lấy danh sách số serial (Admin / Kho / Bán hàng xem)
router.get(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getSerialNumbers
);

// Lấy danh sách hàng đang chờ nhân viên kho kiểm tra
router.get(
  '/pending-check',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getPendingWarehouseChecks
);

// Nhân viên kho bấm xác nhận lô hàng đạt chuẩn -> chuyển sang available
router.put(
  '/warehouse-confirm',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'warehouse'),
  // authorizeRoles('staff'),
  // authorizePositions('manager', 'warehouse'),
  confirmWarehouseSerials
);

// Nhân viên kho báo cáo phát hiện sai lệch (thiếu hàng / máy lỗi)
router.put(
  '/report-discrepancy',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'warehouse'),
  reportSerialDiscrepancy
);

// Lấy danh sách cảnh báo sự cố kho (hàng lỗi / thiếu) cho Admin (Chuông thông báo)
router.get(
  '/alerts',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getSerialAlerts
);

// Lấy danh sách Serial sẵn có theo biến thể (cho POS chọn)
router.get(
  '/available-by-variant/:variantId',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getAvailableSerialsByVariant
);

// Thu ngân gửi yêu cầu kho đem Seri ra quầy POS
router.post(
  '/pos-request-handover',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales'),
  requestPosHandover
);

// Kho xác nhận đã lấy hộp đồng hồ đưa ra quầy POS
router.post(
  '/pos-warehouse-confirm',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'warehouse'),
  warehouseConfirmPosHandover
);

// Thu ngân đối soát Seri vật lý: Xác nhận đúng hoặc Báo sai
router.post(
  '/pos-sale-confirm',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales'),
  saleConfirmPosSerial
);

// Lấy danh sách yêu cầu xuất kho quầy POS đang chờ kho đem ra
router.get(
  '/pos-pending-handovers',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getPosPendingHandovers
);

// Lấy danh sách đồng hồ kho đã mang ra quầy đang chờ thu ngân đối soát
router.get(
  '/pos-showroom-pending-checks',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getPosShowroomPendingChecks
);

// Thu ngân trả lại đồng hồ không mua từ quầy POS về kho
router.post(
  '/pos-request-return',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales'),
  requestPosReturnToWarehouse
);

// Thủ kho xác nhận đã nhận lại đồng hồ từ quầy POS và cất vào kho
router.post(
  '/pos-warehouse-confirm-return',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'warehouse'),
  warehouseConfirmPosReturn
);

// Lấy danh sách đồng hồ đang chờ Thủ kho thu hồi từ quầy POS về kho
router.get(
  '/pos-pending-returns',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getPosPendingReturns
);

// Lấy chi tiết trạng thái bàn giao của 1 Serial
router.get(
  '/status/:serialId',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getSerialStatus
);

// Lấy danh sách các mục/biến thể hàng đổi trả (99%, 98%, 90%...)
router.get(
  '/resale-variants',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  getResalePreOwnedVariants
);

// Admin chọn serial đổi trả đưa vào mục hàng cũ (99% / 98% / 90%) & đặt giá mở bán
router.post(
  '/resale-assign',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  assignReturnedSerialsForResale
);

// Admin chỉnh giá cho biến thể hàng đổi trả
router.put(
  '/resale-variants/:variantId',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  updateResaleVariantPrice
);

export default router;


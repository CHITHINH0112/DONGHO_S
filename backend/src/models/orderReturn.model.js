import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const OrderReturn = sequelize.define('OrderReturn', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  orderId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'order_id',
  },
  exchangeOrderId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'exchange_order_id',
    comment: 'Đơn hàng mới được sinh ra khi đổi sang sản phẩm mới',
  },
  returnType: {
    type: DataTypes.ENUM('refund', 'exchange'),
    allowNull: false,
    defaultValue: 'exchange',
    field: 'return_type',
    comment: 'refund: Trả hàng hoàn tiền, exchange: Đổi hàng',
  },
  oldSerialNumberId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'old_serial_number_id',
    comment: 'Serial đồng hồ cũ khách mang trả',
  },
  newSerialNumberId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'new_serial_number_id',
    comment: 'Serial đồng hồ mới khách đổi sang (nếu là exchange - hỗ trợ tương thích)',
  },
  newSerialNumberIds: {
    type: DataTypes.JSON,
    allowNull: true,
    field: 'new_serial_number_ids',
    comment: 'Danh sách ID các Serial mới khách đổi sang [id1, id2, ...]',
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: false,
    comment: 'Lý do đổi trả từ khách hàng',
  },
  technicianId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'technician_id',
    comment: 'Kỹ thuật viên thẩm định máy cũ',
  },
  inspectionNote: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'inspection_note',
    comment: 'Ghi chú thẩm định kỹ thuật (tình trạng vỏ, kính, máy, phụ kiện)',
  },
  inspectedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'inspected_at',
  },
  phanTramKhauTru: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
    defaultValue: 20.00,
    field: 'Phan_Tram_Khau_Tru',
    comment: 'Phần trăm khấu trừ hao mòn máy cũ',
  },
  soTienKhauTruMayCu: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'So_Tien_Khau_Tru_May_Cu',
    comment: 'Số tiền khấu trừ máy cũ',
  },
  soTienSauTruPhi: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'So_Tien_Sau_Tru_Phi',
    comment: 'Giá trị còn lại của máy cũ sau khấu trừ',
  },
  soTienBuThemNeuCan: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'So_Tien_Bu_Them_Neu_Can',
    comment: 'Số tiền khách bù thêm (hoặc âm nếu shop hoàn tiền chênh lệch)',
  },
  approvedByAdminId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'approved_by_admin_id',
    comment: 'Quản lý phê duyệt phương án tài chính',
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'approved_at',
  },
  warehouseStaffId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'warehouse_staff_id',
    comment: 'Thủ kho xác nhận nhập/xuất Serial',
  },
  warehouseConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'warehouse_confirmed_at',
  },
  cashierStaffId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cashier_staff_id',
    comment: 'Thu ngân phụ trách hạch toán và bàn giao',
  },
  saleRequestedWarehouseAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'sale_requested_warehouse_at',
    comment: 'Thời điểm Sale bấm yêu cầu kho đem Serial mới ra quầy',
  },
  saleReceivedSerialAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'sale_received_serial_at',
    comment: 'Thời điểm Sale bấm xác nhận đã nhận đúng Serial mới từ kho',
  },
  splitCashAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'split_cash_amount',
    comment: 'Số tiền thanh toán bằng tiền mặt khi thanh toán kết hợp',
  },
  splitBankAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0.00,
    field: 'split_bank_amount',
    comment: 'Số tiền thanh toán bằng chuyển khoản khi thanh toán kết hợp',
  },
  paymentMethodUsed: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'payment_method_used',
    comment: 'Hình thức thanh toán đã sử dụng: cash, bank_transfer, card, vnpay, split',
  },
  paymentSettledAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'payment_settled_at',
    comment: 'Thời điểm thu ngân xác nhận thanh toán/hoàn tiền và gửi yêu cầu xuất kho',
  },
  warehouseNewConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'warehouse_new_confirmed_at',
    comment: 'Thời điểm thủ kho xác nhận xuất đúng Serial mới ra quầy',
  },
  warehouseOldConfirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'warehouse_old_confirmed_at',
    comment: 'Thời điểm thủ kho xác nhận đã nhận đúng Serial cũ vào kho',
  },
  cashierHandoverAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'cashier_handover_at',
    comment: 'Thời điểm thu ngân đối chiếu đúng Serial và bàn giao cho khách',
  },
  status: {
    type: DataTypes.ENUM('pending_inspection', 'pending_admin_approval', 'approved', 'completed', 'rejected'),
    allowNull: false,
    defaultValue: 'pending_inspection',
    comment: 'Vòng đời xử lý phiếu đổi trả',
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'order_returns',
  timestamps: false,
});

export default OrderReturn;

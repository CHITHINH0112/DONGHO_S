import { sequelize } from '../config/database.js';

// 1. Nhóm Quản trị & Người dùng
import Admin from './admin.model.js';
import User from './user.model.js';
import UserAddress from './userAddress.model.js';
import CashierShift from './cashierShift.model.js';
import ApprovalRequest from './approvalRequest.model.js';
import AuditLog from './auditLog.model.js';

// 2. Nhóm Sản phẩm, Biến thể & Kho
import Brand from './brand.model.js';
import Category from './category.model.js';
import Feature from './feature.model.js';
import Product from './product.model.js';
import ProductFeature from './productFeature.model.js';
import ProductVariant from './productVariant.model.js';
import ProductVariantImage from './productVariantImage.model.js';
import SerialNumber from './serialNumber.model.js';

// 3. Nhóm Giỏ hàng, Đơn hàng & Thanh toán
import Cart from './cart.model.js';
import CartItem from './cartItem.model.js';
import Order from './order.model.js';
import OrderItem from './orderItem.model.js';
import OrderItemSerial from './orderItemSerial.model.js';
import OrderReturn from './orderReturn.model.js';
import Shipment from './shipment.model.js';
import PaymentTransaction from './paymentTransaction.model.js';

// 4. Nhóm Bảo hành & Dịch vụ
import WatchService from './watchService.model.js';
import RepairTicket from './repairTicket.model.js';
import Warranty from './warranty.model.js';
import WarrantyClaim from './warrantyClaim.model.js';
import ServiceBooking from './serviceBooking.model.js';
import ServiceTicket from './serviceTicket.model.js';
import ServiceTicketItem from './serviceTicketItem.model.js';

// 5. Nhóm CRM, Khuyến Mãi & Hạng Thành Viên
import MemberTier from './memberTier.model.js';
import Voucher from './voucher.model.js';
import UserVoucher from './userVoucher.model.js';
import OrderVoucher from './orderVoucher.model.js';

// 6. CMS
import Banner from './banner.model.js';
import SystemSetting from './systemSetting.model.js';
import ProductReview from './productReview.model.js';

// ==========================================
// THIẾT LẬP CÁC QUAN HỆ (ASSOCIATIONS)
// ==========================================

// --- Approval Requests ---
ApprovalRequest.belongsTo(Admin, { as: 'requester', foreignKey: 'nguoiYeuCau' });
ApprovalRequest.belongsTo(Admin, { as: 'approver', foreignKey: 'nguoiPheDuyet' });

// --- Carts & Cart Items ---
User.hasOne(Cart, { foreignKey: 'user_id', as: 'cart', onDelete: 'CASCADE' });
Cart.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Cart.hasMany(CartItem, { foreignKey: 'cart_id', as: 'items', onDelete: 'CASCADE' });
CartItem.belongsTo(Cart, { foreignKey: 'cart_id', as: 'cart' });

CartItem.belongsTo(ProductVariant, { foreignKey: 'variant_id', as: 'variant', onDelete: 'CASCADE' });
ProductVariant.hasMany(CartItem, { foreignKey: 'variant_id', as: 'cartItems' });

// --- Cashier Shifts ---
CashierShift.belongsTo(Admin, { as: 'cashier', foreignKey: 'cashier_id' });
CashierShift.belongsTo(Admin, { as: 'opener', foreignKey: 'opened_by_admin_id' });
CashierShift.belongsTo(Admin, { as: 'openingConfirmer', foreignKey: 'opening_confirmed_by_id' });
CashierShift.belongsTo(Admin, { as: 'closer', foreignKey: 'closed_by_admin_id' });
CashierShift.belongsTo(CashierShift, { as: 'previousShift', foreignKey: 'previous_shift_id' });
CashierShift.hasMany(Order, { foreignKey: 'shift_id', as: 'orders' });
CashierShift.hasMany(PaymentTransaction, { foreignKey: 'shift_id', as: 'transactions' });

// --- Categories (Self-referencing parent-child) ---
Category.hasMany(Category, { as: 'children', foreignKey: 'parent_id', onDelete: 'SET NULL' });
Category.belongsTo(Category, { as: 'parent', foreignKey: 'parent_id' });

// --- Products, Brands, Categories ---
Brand.hasMany(Product, { foreignKey: 'brand_id', as: 'products', onDelete: 'SET NULL' });
Product.belongsTo(Brand, { foreignKey: 'brand_id', as: 'brand' });

Category.hasMany(Product, { foreignKey: 'category_id', as: 'products', onDelete: 'SET NULL' });
Product.belongsTo(Category, { foreignKey: 'category_id', as: 'category' });

// --- Product & Features (Many-to-Many) ---
Product.belongsToMany(Feature, { through: ProductFeature, foreignKey: 'product_id', otherKey: 'feature_id', as: 'features' });
Feature.belongsToMany(Product, { through: ProductFeature, foreignKey: 'feature_id', otherKey: 'product_id', as: 'products' });

// --- Product & Variants ---
Product.hasMany(ProductVariant, { foreignKey: 'product_id', as: 'variants', onDelete: 'CASCADE' });
ProductVariant.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
ProductVariant.hasMany(ProductVariant, { foreignKey: 'parent_variant_id', as: 'resaleVariants', onDelete: 'SET NULL' });
ProductVariant.belongsTo(ProductVariant, { foreignKey: 'parent_variant_id', as: 'parentVariant' });

// --- Product Variants & Images ---
ProductVariant.hasMany(ProductVariantImage, { foreignKey: 'variant_id', as: 'images', onDelete: 'CASCADE' });
ProductVariantImage.belongsTo(ProductVariant, { foreignKey: 'variant_id', as: 'variant' });

// --- Product Variants & Serial Numbers ---
ProductVariant.hasMany(SerialNumber, { foreignKey: 'variant_id', as: 'serialNumbers' });
SerialNumber.belongsTo(ProductVariant, { foreignKey: 'variant_id', as: 'variant' });
// --- Serial Numbers & Admins (Import & Warehouse Confirmation) ---
SerialNumber.belongsTo(Admin, { as: 'importedBy', foreignKey: 'imported_by_admin_id' });
SerialNumber.belongsTo(Admin, { as: 'warehouseStaff', foreignKey: 'warehouse_confirmed_by' });
Admin.hasMany(SerialNumber, { as: 'importedSerials', foreignKey: 'imported_by_admin_id' });
Admin.hasMany(SerialNumber, { as: 'confirmedSerials', foreignKey: 'warehouse_confirmed_by' });

// --- User & Addresses ---
User.hasMany(UserAddress, { foreignKey: 'user_id', as: 'addresses', onDelete: 'CASCADE' });
UserAddress.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// --- Member Tiers & Users ---
User.belongsTo(MemberTier, { foreignKey: 'tier_id', as: 'tier' });
MemberTier.hasMany(User, { foreignKey: 'tier_id', as: 'users' });

// --- Member Tiers & Vouchers ---
Voucher.belongsTo(MemberTier, { foreignKey: 'required_tier_id', as: 'requiredTier' });
MemberTier.hasMany(Voucher, { foreignKey: 'required_tier_id', as: 'vouchers' });

// --- Users & Vouchers (via user_vouchers) ---
User.hasMany(UserVoucher, { foreignKey: 'user_id', as: 'userVouchers' });
UserVoucher.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Voucher.hasMany(UserVoucher, { foreignKey: 'voucher_id', as: 'userVouchers' });
UserVoucher.belongsTo(Voucher, { foreignKey: 'voucher_id', as: 'voucher' });

User.belongsToMany(Voucher, { through: UserVoucher, foreignKey: 'user_id', otherKey: 'voucher_id', as: 'savedVouchers' });
Voucher.belongsToMany(User, { through: UserVoucher, foreignKey: 'voucher_id', otherKey: 'user_id', as: 'savedUsers' });

// --- Orders ---
User.hasMany(Order, { foreignKey: 'user_id', as: 'orders', onDelete: 'SET NULL' });
Order.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Order.belongsTo(UserAddress, { foreignKey: 'user_address_id', as: 'address', onDelete: 'SET NULL' });
Order.belongsTo(Admin, { as: 'saleStaff', foreignKey: 'sale_staff_id', onDelete: 'SET NULL' });
Order.belongsTo(CashierShift, { as: 'shift', foreignKey: 'shift_id', onDelete: 'SET NULL' });

// --- Orders & Payment Transactions (Thanh toán hỗn hợp / Split Payment) ---
Order.hasMany(PaymentTransaction, { foreignKey: 'order_id', as: 'paymentTransactions' });
PaymentTransaction.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
PaymentTransaction.belongsTo(CashierShift, { foreignKey: 'shift_id', as: 'shift' });
PaymentTransaction.belongsTo(Admin, { foreignKey: 'processed_by_admin_id', as: 'processor' });

// --- Order & Order Items ---
Order.hasMany(OrderItem, { foreignKey: 'order_id', as: 'items', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

OrderItem.belongsTo(ProductVariant, { foreignKey: 'variant_id', as: 'variant' });
ProductVariant.hasMany(OrderItem, { foreignKey: 'variant_id', as: 'orderItems' });

// --- Order Items & Serials (Many-to-Many qua order_item_serials) ---
OrderItem.belongsToMany(SerialNumber, { through: OrderItemSerial, foreignKey: 'order_item_id', otherKey: 'serial_number_id', as: 'serials' });
SerialNumber.belongsToMany(OrderItem, { through: OrderItemSerial, foreignKey: 'serial_number_id', otherKey: 'order_item_id', as: 'orderItems' });
OrderItemSerial.belongsTo(OrderItem, { foreignKey: 'order_item_id', as: 'orderItem' });
OrderItem.hasMany(OrderItemSerial, { foreignKey: 'order_item_id', as: 'itemSerials' });
OrderItemSerial.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber' });
SerialNumber.hasMany(OrderItemSerial, { foreignKey: 'serial_number_id', as: 'orderSerials' });
OrderItemSerial.belongsTo(Admin, { foreignKey: 'warehouse_staff_id', as: 'warehouseStaff' });
OrderItemSerial.belongsTo(Admin, { foreignKey: 'sale_confirmed_by_admin_id', as: 'saleStaff' });

// --- Orders & Vouchers (via order_vouchers) ---
Order.hasMany(OrderVoucher, { foreignKey: 'order_id', as: 'orderVouchers' });
OrderVoucher.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

Voucher.hasMany(OrderVoucher, { foreignKey: 'voucher_id', as: 'orderVouchers' });
OrderVoucher.belongsTo(Voucher, { foreignKey: 'voucher_id', as: 'voucher' });

Order.belongsToMany(Voucher, { through: OrderVoucher, foreignKey: 'order_id', otherKey: 'voucher_id', as: 'vouchers' });
Voucher.belongsToMany(Order, { through: OrderVoucher, foreignKey: 'voucher_id', otherKey: 'order_id', as: 'orders' });

// --- Order Returns ---
Order.hasMany(OrderReturn, { foreignKey: 'order_id', as: 'returns' });
OrderReturn.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
OrderReturn.belongsTo(Order, { foreignKey: 'exchange_order_id', as: 'exchangeOrder' });
Order.hasOne(OrderReturn, { foreignKey: 'exchange_order_id', as: 'sourceReturn' });
OrderReturn.belongsTo(SerialNumber, { as: 'oldSerial', foreignKey: 'old_serial_number_id' });
OrderReturn.belongsTo(SerialNumber, { as: 'newSerial', foreignKey: 'new_serial_number_id' });
OrderReturn.belongsTo(Admin, { as: 'technician', foreignKey: 'technician_id' });
OrderReturn.belongsTo(Admin, { as: 'approver', foreignKey: 'approved_by_admin_id' });
OrderReturn.belongsTo(Admin, { as: 'warehouseStaff', foreignKey: 'warehouse_staff_id' });
OrderReturn.belongsTo(Admin, { as: 'cashierStaff', foreignKey: 'cashier_staff_id' });
OrderReturn.hasMany(PaymentTransaction, { foreignKey: 'order_return_id', as: 'paymentTransactions' });
PaymentTransaction.belongsTo(OrderReturn, { foreignKey: 'order_return_id', as: 'orderReturn' });

// --- Shipments ---
Order.hasOne(Shipment, { foreignKey: 'order_id', as: 'shipment', onDelete: 'CASCADE' });
Shipment.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
Shipment.belongsTo(Admin, { foreignKey: 'warehouse_staff_id', as: 'warehouseStaff' });
Shipment.belongsTo(Admin, { foreignKey: 'approved_by_admin_id', as: 'approvedByAdmin' });

// --- Repair Tickets ---
RepairTicket.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber' });
RepairTicket.belongsTo(User, { foreignKey: 'customer_id', as: 'customer', onDelete: 'SET NULL' });
RepairTicket.belongsTo(Admin, { foreignKey: 'staff_id', as: 'staff', onDelete: 'SET NULL' });
RepairTicket.belongsTo(WatchService, { foreignKey: 'service_id', as: 'service' });

// --- Warranties ---
Warranty.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber' });
Warranty.belongsTo(User, { foreignKey: 'user_id', as: 'user', onDelete: 'SET NULL' });
Warranty.belongsTo(Order, { foreignKey: 'order_id', as: 'order', onDelete: 'SET NULL' });
Order.hasMany(Warranty, { foreignKey: 'order_id', as: 'warranties' });

// --- Warranty Claims ---
WarrantyClaim.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber' });
WarrantyClaim.belongsTo(Warranty, { foreignKey: 'warranty_id', as: 'warranty', onDelete: 'SET NULL' });
WarrantyClaim.belongsTo(User, { foreignKey: 'customer_id', as: 'customer', onDelete: 'SET NULL' });
WarrantyClaim.belongsTo(Admin, { foreignKey: 'staff_id', as: 'staff', onDelete: 'SET NULL' });
WarrantyClaim.belongsTo(WatchService, { foreignKey: 'service_id', as: 'service', onDelete: 'SET NULL' });
WatchService.hasMany(WarrantyClaim, { foreignKey: 'service_id', as: 'claims' });

// --- Service Bookings (Đặt lịch bảo dưỡng & VIP Salon) ---
ServiceBooking.belongsTo(User, { foreignKey: 'user_id', as: 'user', onDelete: 'SET NULL' });
User.hasMany(ServiceBooking, { foreignKey: 'user_id', as: 'serviceBookings' });
ServiceBooking.belongsTo(WatchService, { foreignKey: 'service_id', as: 'service', onDelete: 'SET NULL' });
WatchService.hasMany(ServiceBooking, { foreignKey: 'service_id', as: 'bookings' });
ServiceBooking.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber', onDelete: 'SET NULL' });

// --- Unified Workshop Service Tickets (Phiếu Dịch Vụ Tiếp Nhận Kỹ Thuật Tổng) ---
ServiceTicket.hasMany(ServiceTicketItem, { foreignKey: 'ticket_id', as: 'items', onDelete: 'CASCADE' });
ServiceTicketItem.belongsTo(ServiceTicket, { foreignKey: 'ticket_id', as: 'ticket' });
ServiceTicketItem.belongsTo(WatchService, { foreignKey: 'service_id', as: 'service', onDelete: 'SET NULL' });
WatchService.hasMany(ServiceTicketItem, { foreignKey: 'service_id', as: 'ticketItems' });

ServiceTicket.belongsTo(User, { foreignKey: 'customer_id', as: 'customer', onDelete: 'SET NULL' });
User.hasMany(ServiceTicket, { foreignKey: 'customer_id', as: 'serviceTickets' });

ServiceTicket.belongsTo(Admin, { foreignKey: 'assigned_technician_id', as: 'technician', onDelete: 'SET NULL' });
ServiceTicket.belongsTo(Admin, { foreignKey: 'cashier_admin_id', as: 'cashierAdmin', onDelete: 'SET NULL' });

ServiceTicket.belongsTo(SerialNumber, { foreignKey: 'serial_number_id', as: 'serialNumber', onDelete: 'SET NULL' });
SerialNumber.hasMany(ServiceTicket, { foreignKey: 'serial_number_id', as: 'serviceTickets' });

ServiceTicket.belongsTo(Warranty, { foreignKey: 'warranty_id', as: 'warranty', onDelete: 'SET NULL' });
Warranty.hasMany(ServiceTicket, { foreignKey: 'warranty_id', as: 'serviceTickets' });

ServiceTicket.belongsTo(CashierShift, { foreignKey: 'cashier_shift_id', as: 'shift', onDelete: 'SET NULL' });
CashierShift.hasMany(ServiceTicket, { foreignKey: 'cashier_shift_id', as: 'serviceTickets' });

ServiceTicket.hasMany(PaymentTransaction, { foreignKey: 'repair_ticket_id', as: 'paymentTransactions' });
PaymentTransaction.belongsTo(ServiceTicket, { foreignKey: 'repair_ticket_id', as: 'serviceTicket' });

// --- Banner Creator ---
Banner.belongsTo(Admin, { foreignKey: 'created_by_admin_id', as: 'creator', onDelete: 'SET NULL' });

// --- Product Reviews (Đánh giá sau khi mua) ---
ProductReview.belongsTo(Product, { foreignKey: 'product_id', as: 'product', onDelete: 'CASCADE' });
Product.hasMany(ProductReview, { foreignKey: 'product_id', as: 'reviews' });

ProductReview.belongsTo(ProductVariant, { foreignKey: 'variant_id', as: 'variant', onDelete: 'CASCADE' });
ProductVariant.hasMany(ProductReview, { foreignKey: 'variant_id', as: 'reviews' });

ProductReview.belongsTo(Order, { foreignKey: 'order_id', as: 'order', onDelete: 'CASCADE' });
Order.hasMany(ProductReview, { foreignKey: 'order_id', as: 'reviews' });

ProductReview.belongsTo(OrderItem, { foreignKey: 'order_item_id', as: 'orderItem', onDelete: 'CASCADE' });
OrderItem.hasOne(ProductReview, { foreignKey: 'order_item_id', as: 'review' });

ProductReview.belongsTo(User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
User.hasMany(ProductReview, { foreignKey: 'user_id', as: 'reviews' });

ProductReview.belongsTo(Admin, { foreignKey: 'admin_replied_by', as: 'replyAdmin', onDelete: 'SET NULL' });

// Khả năng tương thích ngược
export const Watch = Product;

export {
  sequelize,
  Admin,
  User,
  UserAddress,
  CashierShift,
  ApprovalRequest,
  AuditLog,
  Brand,
  Category,
  Feature,
  Product,
  ProductFeature,
  ProductVariant,
  ProductVariantImage,
  SerialNumber,
  Cart,
  CartItem,
  Order,
  OrderItem,
  OrderItemSerial,
  OrderReturn,
  Shipment,
  PaymentTransaction,
  WatchService,
  RepairTicket,
  Warranty,
  WarrantyClaim,
  ServiceBooking,
  ServiceTicket,
  ServiceTicketItem,
  MemberTier,
  Voucher,
  UserVoucher,
  OrderVoucher,
  Banner,
  SystemSetting,
  ProductReview,
};

export default {
  sequelize,
  Admin,
  User,
  UserAddress,
  CashierShift,
  ApprovalRequest,
  AuditLog,
  Brand,
  Category,
  Feature,
  Product,
  ProductFeature,
  ProductVariant,
  ProductVariantImage,
  SerialNumber,
  Cart,
  CartItem,
  Order,
  OrderItem,
  OrderItemSerial,
  OrderReturn,
  Shipment,
  PaymentTransaction,
  WatchService,
  RepairTicket,
  Warranty,
  WarrantyClaim,
  ServiceBooking,
  ServiceTicket,
  ServiceTicketItem,
  MemberTier,
  Voucher,
  UserVoucher,
  OrderVoucher,
  Banner,
  SystemSetting,
  ProductReview,
};

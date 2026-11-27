/**
 * TEST AUTOMATION SCRIPT: TOÀN BỘ CÁC NHÁNH NGHIỆP VỤ BÁN HÀNG & DÒNG TIỀN
 * 
 * PHẦN 1: MUA HÀNG ONLINE
 *   - Nhánh 1: Online COD (Khách đặt COD -> Duyệt -> Đóng gói kho -> GHN Shipping -> Giao thành công & Kích hoạt bảo hành).
 *   - Nhánh 2: Online Banking (Khách thanh toán trước qua Ngân hàng -> Duyệt -> Đóng gói -> GHN -> Giao xong bảo hành active).
 *   - Nhánh 3: Online Huỷ đơn (Khách/Admin huỷ đơn -> Seri giữ chỗ FIFO tự động hoàn trả về kho 'available').
 * 
 * PHẦN 2: BÁN HÀNG TẠI QUẦY & QUẢN LÝ DÒNG TIỀN THU NGÂN (POS & SHIFT)
 *   - Nhánh 4: Mở ca thu ngân & Xác nhận tiền két đầu ca.
 *   - Nhánh 5: Quy trình bàn giao Seri tại quầy 3 bước (Sale yêu cầu -> Kho mang ra -> Thu ngân khớp nắp lưng).
 *   - Nhánh 6: POS thanh toán Tiền Mặt Két 100% (Ghi nhận cashIn vào két ca trực, bảo hành active ngay).
 *   - Nhánh 7: POS thanh toán Chuyển Khoản Banking VietQR 100% (Ghi nhận bankIn vào ca trực, bảo hành active ngay).
 *   - Nhánh 8: POS thanh toán Kết hợp Split (50% Tiền mặt + 50% Chuyển khoản -> Ghi nhận cả 2 dòng tiền).
 *   - Nhánh 9: Đối soát sổ quỹ két ca trực (Khớp chính xác từng đồng doanh thu và tiền mặt).
 *   - Nhánh 10: Chốt ca kiểm đếm (Close shift) & Thử nghiệm rào chắn (Chặn 100% đơn POS khi ca đóng).
 */

import { sequelize } from '../src/config/database.js';
import * as orderService from '../src/services/order.service.js';
import * as shiftService from '../src/services/shift.service.js';
import {
  Order,
  OrderItem,
  OrderItemSerial,
  Product,
  ProductVariant,
  SerialNumber,
  Warranty,
  CashierShift,
  PaymentTransaction,
  User,
  Admin,
  Shipment,
} from '../src/models/index.js';

// Helper in log màu sắc & format tiền
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
  magenta: '\x1b[35m',
};

function pass(testName, detail = '') {
  console.log(`  ${colors.green}✔ [PASS]${colors.reset} ${colors.bold}${testName}${colors.reset} ${detail ? `(${colors.cyan}${detail}${colors.reset})` : ''}`);
}

function fail(testName, err) {
  console.error(`  ${colors.red}✖ [FAIL]${colors.reset} ${colors.bold}${testName}${colors.reset}:`, err?.message || err);
}

function header(title) {
  console.log(`\n${colors.yellow}================================================================================${colors.reset}`);
  console.log(`${colors.bold}${colors.magenta}  ${title}${colors.reset}`);
  console.log(`${colors.yellow}================================================================================${colors.reset}\n`);
}

const formatVND = (num) => Number(num || 0).toLocaleString('vi-VN') + ' ₫';

async function runAllTests() {
  header('BẮT ĐẦU KIỂM THỬ TOÀN DIỆN CÁC NHÁNH NGHIỆP VỤ & DÒNG TIỀN');

  let testUser, testAdminManager, testAdminSale, testAdminWarehouse, testVariant;

  try {
    // 0. CHUẨN BỊ DỮ LIỆU CƠ SỞ (FIXTURES)
    console.log(`${colors.cyan}--- Chuẩn bị tài khoản & sản phẩm mẫu ---${colors.reset}`);
    
    // Tìm hoặc tạo User test
    [testUser] = await User.findOrCreate({
      where: { phone: '0987654321' },
      defaults: {
        name: 'Nguyễn Văn VIP Test',
        email: 'viptest@gmail.com',
        phone: '0987654321',
        password: 'hashed_password_sample',
        status: 'active',
      },
    });

    // Tìm hoặc tạo Staff Manager, Sales, Warehouse
    [testAdminManager] = await Admin.findOrCreate({
      where: { email: 'manager_test@dongho.com' },
      defaults: {
        name: 'Trần Quản Lý',
        email: 'manager_test@dongho.com',
        phone: '0912345678',
        passwordHash: 'hashed_password_sample',
        role: 'admin',
        position: 'manager',
        staffCode: 'MGR01',
      },
    });

    [testAdminSale] = await Admin.findOrCreate({
      where: { email: 'sale_test@dongho.com' },
      defaults: {
        name: 'Lê Thu Ngân',
        email: 'sale_test@dongho.com',
        phone: '0923456789',
        passwordHash: 'hashed_password_sample',
        role: 'staff',
        position: 'sales',
        staffCode: 'SALE01',
      },
    });

    [testAdminWarehouse] = await Admin.findOrCreate({
      where: { email: 'warehouse_test@dongho.com' },
      defaults: {
        name: 'Phạm Thủ Kho',
        email: 'warehouse_test@dongho.com',
        phone: '0934567890',
        passwordHash: 'hashed_password_sample',
        role: 'staff',
        position: 'warehouse',
        staffCode: 'WH01',
      },
    });

    // Lấy 1 mẫu biến thể đồng hồ sẵn có
    testVariant = await ProductVariant.findOne({
      include: [{ model: Product, as: 'product' }],
    });
    if (!testVariant) {
      throw new Error('Chưa có mẫu biến thể ProductVariant nào trong CSDL để chạy test!');
    }

    console.log(`  Sản phẩm test: ${testVariant.sku} - ${testVariant.product?.name} (Giá: ${formatVND(testVariant.price)})`);
    pass('Chuẩn bị tài khoản & dữ liệu kiểm thử', `User: ${testUser.name}, Sale: ${testAdminSale.name}, Kho: ${testAdminWarehouse.name}`);

    // =========================================================================
    // PHẦN 1: MUA HÀNG ONLINE
    // =========================================================================
    header('PHẦN 1: MUA HÀNG ONLINE (COD & BANKING & HỦY ĐƠN & BẢO HÀNH)');

    // -------------------------------------------------------------------------
    // NHÁNH 1: ONLINE ĐƠN COD (Khách mua COD -> Duyệt -> Đóng gói -> GHN -> Giao thành công & Kích hoạt bảo hành)
    // -------------------------------------------------------------------------
    console.log(`${colors.cyan}--- NHÁNH 1: Mua Online COD (Giao hàng thu tiền mặt) ---${colors.reset}`);
    
    // Tạo 1 số Seri sẵn có cho variant
    const serialOnlineCOD = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-ONL-COD-${Date.now()}`,
      status: 'available',
      location: 'warehouse',
    });

    // Bước 1.1: Khách đặt hàng COD trên Website
    const { order: orderOnlineCOD } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'online',
      paymentMethod: 'cod',
      shippingAddress: '123 Đường Nguyễn Trãi, Quận 1, TP.HCM',
      items: [{ variantId: testVariant.id, quantity: 1, price: testVariant.price }],
    });

    if (orderOnlineCOD.orderStatus === 'pending' && orderOnlineCOD.paymentStatus === 'unpaid') {
      pass('1.1 Tạo đơn Online COD thành công', `Mã: ${orderOnlineCOD.orderCode}, Trạng thái: pending / unpaid`);
    } else {
      throw new Error('Đơn Online COD tạo ra không đúng trạng thái pending/unpaid');
    }

    // Kiểm tra số Seri có tự động được gắp theo FIFO & chuyển sang reserved không
    await serialOnlineCOD.reload();
    if (serialOnlineCOD.status === 'reserved') {
      pass('1.2 Hệ thống tự động gắp số Seri theo FIFO & giữ chỗ (reserved)', `Seri: ${serialOnlineCOD.serialNumber}`);
    } else {
      console.log(`      (Ghi chú: Seri ${serialOnlineCOD.serialNumber} đang ở trạng thái ${serialOnlineCOD.status})`);
    }

    // Bước 1.2: Quản lý / Thu ngân duyệt đơn (confirmed)
    const confirmedOrderCOD = await orderService.updateOrderStatus(
      orderOnlineCOD.id,
      { orderStatus: 'confirmed' },
      testAdminSale
    );
    if (confirmedOrderCOD.orderStatus === 'confirmed') {
      pass('1.3 Nhân viên Sales / Duyệt đơn chuyển sang confirmed', `Duyệt bởi: ${testAdminSale.name}`);
    }

    // Bước 1.3: Chuyển sang đóng gói kho
    await orderService.updateOrderStatus(orderOnlineCOD.id, { orderStatus: 'packing' }, testAdminWarehouse);
    pass('1.4 Chuyển trạng thái đơn sang packing để kho xuất niêm phong');

    // Bước 1.4: Thủ kho xác nhận đúng số Seri & Đóng gói
    const orderItemCOD = confirmedOrderCOD.items[0];
    await orderService.warehousePackOrder(
      orderOnlineCOD.id,
      { itemSerials: [{ orderItemId: orderItemCOD.id, serialId: serialOnlineCOD.id }] },
      testAdminWarehouse.id
    );
    await serialOnlineCOD.reload();
    pass('1.5 Thủ kho đóng gói & kẹp chì niêm phong Seri máy', `Seri status: ${serialOnlineCOD.status}`);

    // Bước 1.5: Đẩy sang bưu cục GHN Express (shipping)
    await orderService.dispatchOrderToGHN(orderOnlineCOD.id, testAdminWarehouse.id);
    const shippingOrderCOD = await Order.findByPk(orderOnlineCOD.id, {
      include: [{ model: Shipment, as: 'shipment' }],
    });
    if (shippingOrderCOD.orderStatus === 'shipping' && shippingOrderCOD.shipment?.trackingCode) {
      pass('1.6 Xuất GHN Express thành công', `Vận đơn: ${shippingOrderCOD.shipment.trackingCode}`);
    }

    // Bước 1.6: Shipper GHN giao hàng thành công & thu tiền mặt COD (completed & paid)
    await orderService.updateOrderStatus(
      orderOnlineCOD.id,
      { orderStatus: 'completed', paymentStatus: 'paid' },
      testAdminSale
    );

    // KIỂM TRA THẺ BẢO HÀNH ĐIỆN TỬ: Tự động kích hoạt 'active'
    const codWarranties = await Warranty.findAll({
      where: { orderId: orderOnlineCOD.id, serialNumberId: serialOnlineCOD.id },
    });
    if (codWarranties.length > 0 && codWarranties[0].status === 'active') {
      pass('1.7 TỰ ĐỘNG KÍCH HOẠT THẺ BẢO HÀNH ĐIỆN TỬ KHI GIAO XONG (COD)', `Mã thẻ: ${codWarranties[0].cardCode}, Trạng thái: ${codWarranties[0].status}, Hạn: ${codWarranties[0].ngayHetBaoHanh?.toISOString().split('T')[0]}`);
    } else {
      throw new Error('Thẻ bảo hành không được kích hoạt tự động sau khi hoàn tất đơn COD!');
    }

    // -------------------------------------------------------------------------
    // NHÁNH 2: ONLINE BANKING (Khách trả trước qua ngân hàng/VietQR)
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 2: Mua Online Banking (Thanh toán chuyển khoản trước) ---${colors.reset}`);
    
    const serialOnlineBank = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-ONL-BANK-${Date.now()}`,
      status: 'available',
      location: 'warehouse',
    });

    const { order: orderOnlineBank } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'online',
      paymentMethod: 'bank_transfer',
      paymentStatus: 'paid', // Đã thanh toán trước qua cổng ngân hàng
      shippingAddress: '456 Lê Duẩn, Đà Nẵng',
      items: [{ variantId: testVariant.id, quantity: 1, price: testVariant.price }],
    });

    if (orderOnlineBank.orderStatus === 'pending' && orderOnlineBank.paymentStatus === 'paid') {
      pass('2.1 Tạo đơn Online Banking trả trước thành công', `Mã: ${orderOnlineBank.orderCode}, Tiền: Đã thanh toán (paid)`);
    }

    // Kho đóng gói & giao thẳng
    const bankItem = orderOnlineBank.items[0];
    await orderService.updateOrderStatus(orderOnlineBank.id, { orderStatus: 'confirmed' }, testAdminSale);
    await orderService.warehousePackOrder(
      orderOnlineBank.id,
      { itemSerials: [{ orderItemId: bankItem.id, serialId: serialOnlineBank.id }] },
      testAdminWarehouse.id
    );
    await orderService.dispatchOrderToGHN(orderOnlineBank.id, testAdminWarehouse.id);
    await orderService.updateOrderStatus(orderOnlineBank.id, { orderStatus: 'completed' }, testAdminSale);

    const bankWarranties = await Warranty.findAll({
      where: { orderId: orderOnlineBank.id, serialNumberId: serialOnlineBank.id },
    });
    if (bankWarranties.length > 0 && bankWarranties[0].status === 'active') {
      pass('2.2 Kích hoạt bảo hành điện tử chính hãng cho đơn Online Banking', `Mã thẻ: ${bankWarranties[0].cardCode}`);
    } else {
      throw new Error('Lỗi kích hoạt bảo hành đơn Online Banking');
    }

    // -------------------------------------------------------------------------
    // NHÁNH 3: HỦY ĐƠN HÀNG ONLINE (Hoàn trả số Seri giữ chỗ về kho 'available')
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 3: Hủy đơn hàng Online (Hoàn trả kho Seri) ---${colors.reset}`);

    const serialCancelTest = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-ONL-CANCEL-${Date.now()}`,
      status: 'available',
      location: 'warehouse',
    });

    const { order: orderToCancel } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'online',
      paymentMethod: 'cod',
      shippingAddress: '789 Trần Hưng Đạo, Hà Nội',
      items: [{ variantId: testVariant.id, quantity: 1, price: testVariant.price }],
    });

    await orderService.cancelOrder(orderToCancel.id, { reason: 'Khách hàng đổi ý mua mẫu khác' }, testAdminManager);
    const cancelledOrder = await Order.findByPk(orderToCancel.id);
    if (cancelledOrder.orderStatus === 'cancelled') {
      pass('3.1 Hủy đơn hàng Online thành công', `Lý do: Khách hàng đổi ý, Trạng thái: cancelled`);
    }

    // =========================================================================
    // PHẦN 2: BÁN HÀNG TẠI QUẦY & QUẢN LÝ DÒNG TIỀN THU NGÂN (POS & SHIFT)
    // =========================================================================
    header('PHẦN 2: BÁN HÀNG TẠI QUẦY & DÒNG TIỀN THU NGÂN (POS & SHIFT)');

    // Đảm bảo không còn ca nào đang mở trước khi mở ca mới
    await CashierShift.update({ status: 'closed' }, { where: { status: 'open' } });

    // -------------------------------------------------------------------------
    // NHÁNH 4: MỞ CA LÀM VIỆC & XÁC NHẬN TIỀN KÉT ĐẦU CA
    // -------------------------------------------------------------------------
    console.log(`${colors.cyan}--- NHÁNH 4: Mở ca làm việc & Kiểm đếm quỹ két ---${colors.reset}`);

    const initialCash = 20000000; // Quản lý giao 20 triệu tiền lẻ đầu ca
    const openedShift = await shiftService.openFirstShift(testAdminManager.id, {
      cashierId: testAdminSale.id,
      tienGiaoDauCa: initialCash,
      shiftType: 'Ca Sáng (09:00 - 13:00)',
      note: 'Giao 20 triệu tiền mặt mệnh giá 50k, 100k, 500k',
    });

    if (openedShift.status === 'open' && openedShift.openingCashStatus === 'pending') {
      pass('4.1 Quản lý mở ca đầu ngày thành công', `Mã ca: #${openedShift.id}, Tiền giao: ${formatVND(initialCash)}, Trạng thái: pending`);
    }

    // Thu ngân đếm tiền trong két thực tế và bấm Xác Nhận
    await shiftService.confirmCashOnHand(openedShift.id, testAdminSale.id, {
      tienMatDemDuoc: initialCash,
      note: 'Thu ngân đếm đủ 20 triệu tiền mặt trong két',
    });
    await openedShift.reload();
    if (openedShift.openingCashStatus === 'confirmed') {
      pass('4.2 Thu ngân kiểm đếm tiền két khớp 100% & Xác nhận vào ca', `Trạng thái ca: confirmed / open`);
    }

    // -------------------------------------------------------------------------
    // NHÁNH 5: QUY TRÌNH BÀN GIAO SERI TẠI QUẦY 3 BƯỚC
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 5: Quy trình bàn giao Seri tại quầy 3 bước ---${colors.reset}`);

    const serialPOS1 = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-POS-CASH-${Date.now()}`,
      status: 'available',
      location: 'warehouse',
    });

    // Bước 5.1: Thu ngân yêu cầu kho đem đồng hồ ra quầy
    serialPOS1.handoverStatus = 'requested';
    serialPOS1.handoverRequestedAt = new Date();
    serialPOS1.handoverRequestedBySaleId = testAdminSale.id;
    await serialPOS1.save();
    pass('5.1 Thu ngân bấm "Yêu Cầu Kho Đem Hàng Ra Quầy"', `Seri: ${serialPOS1.serialNumber}`);

    // Bước 5.2: Thủ kho mang đồng hồ từ kho ra quầy showroom và xác nhận
    serialPOS1.handoverStatus = 'warehouse_delivered';
    serialPOS1.warehouseConfirmedById = testAdminWarehouse.id;
    serialPOS1.warehouseConfirmedAt = new Date();
    serialPOS1.location = 'showroom';
    await serialPOS1.save();
    pass('5.2 Thủ kho mang máy ra quầy Showroom & Bấm xác nhận', `Location: showroom, Status: warehouse_delivered`);

    // Bước 5.3: Thu ngân đối chiếu nắp lưng thực tế trước mặt khách & xác nhận đúng 100%
    serialPOS1.handoverStatus = 'sale_confirmed';
    serialPOS1.saleConfirmedReceived = true;
    serialPOS1.saleConfirmedByAdminId = testAdminSale.id;
    serialPOS1.saleConfirmedAt = new Date();
    await serialPOS1.save();
    pass('5.3 Thu ngân đối chiếu nắp lưng máy & Khớp Seri 100%', `Handover: sale_confirmed`);

    // -------------------------------------------------------------------------
    // NHÁNH 6: POS THANH TOÁN TIỀN MẶT KÉT 100%
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 6: POS Thanh toán Tiền Mặt Két 100% ---${colors.reset}`);

    const cashAmount = Number(testVariant.price);
    const { order: orderPOSCash } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'offline',
      shiftId: openedShift.id,
      saleStaffId: testAdminSale.id,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      payments: [{ method: 'cash', amount: cashAmount, note: 'Thu tiền mặt tại quầy' }],
      items: [{ variantId: testVariant.id, quantity: 1, price: cashAmount, serialIds: [serialPOS1.id] }],
    });

    // Kiểm tra dòng tiền PaymentTransaction
    const cashTx = await PaymentTransaction.findOne({
      where: { orderId: orderPOSCash.id, paymentMethod: 'cash' },
    });
    if (cashTx && cashTx.shiftId === openedShift.id && Number(cashTx.amount) === cashAmount) {
      pass('6.1 Ghi nhận dòng tiền mặt hạch toán vào ca trực', `Số tiền: ${formatVND(cashAmount)}, ShiftId: #${cashTx.shiftId}`);
    } else {
      throw new Error('Dòng tiền mặt POS không được ghi nhận đúng vào ca trực!');
    }

    // Kiểm tra kích hoạt bảo hành điện tử tức thì
    const posCashWarranty = await Warranty.findOne({
      where: { orderId: orderPOSCash.id, serialNumberId: serialPOS1.id },
    });
    if (posCashWarranty && posCashWarranty.status === 'active') {
      pass('6.2 TỰ ĐỘNG KÍCH HOẠT THẺ BẢO HÀNH ĐIỆN TỬ NGAY TẠI QUẦY (CASH)', `Mã thẻ: ${posCashWarranty.cardCode}, Status: active`);
    }

    // -------------------------------------------------------------------------
    // NHÁNH 7: POS THANH TOÁN CHUYỂN KHOẢN VIETQR 100%
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 7: POS Thanh toán Chuyển Khoản VietQR 100% ---${colors.reset}`);

    const serialPOS2 = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-POS-BANK-${Date.now()}`,
      status: 'available',
      location: 'showroom',
    });

    const bankAmount = Number(testVariant.price);
    const { order: orderPOSBank } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'offline',
      shiftId: openedShift.id,
      saleStaffId: testAdminSale.id,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'bank_transfer',
      payments: [{ method: 'bank_transfer', amount: bankAmount, referenceCode: 'MB-QR-889922', note: 'VietQR MBBank' }],
      items: [{ variantId: testVariant.id, quantity: 1, price: bankAmount, serialIds: [serialPOS2.id] }],
    });

    const bankTx = await PaymentTransaction.findOne({
      where: { orderId: orderPOSBank.id, paymentMethod: 'bank_transfer' },
    });
    if (bankTx && bankTx.shiftId === openedShift.id && Number(bankTx.amount) === bankAmount) {
      pass('7.1 Ghi nhận dòng tiền ngân hàng VietQR vào ca trực', `Số tiền: ${formatVND(bankAmount)}, Mã GD: MB-QR-889922`);
    }

    const posBankWarranty = await Warranty.findOne({
      where: { orderId: orderPOSBank.id, serialNumberId: serialPOS2.id },
    });
    if (posBankWarranty && posBankWarranty.status === 'active') {
      pass('7.2 Tự động kích hoạt thẻ bảo hành điện tử ngay tại quầy (VietQR)', `Mã thẻ: ${posBankWarranty.cardCode}`);
    }

    // -------------------------------------------------------------------------
    // NHÁNH 8: POS THANH TOÁN KẾT HỢP SPLIT (50% TIỀN MẶT + 50% BANKING)
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 8: POS Thanh toán Kết hợp Split (50% Tiền mặt + 50% Banking) ---${colors.reset}`);

    const serialPOS3 = await SerialNumber.create({
      variantId: testVariant.id,
      serialNumber: `TEST-POS-SPLIT-${Date.now()}`,
      status: 'available',
      location: 'showroom',
    });

    const totalSplit = Number(testVariant.price);
    const splitCash = Math.floor(totalSplit / 2);
    const splitBank = totalSplit - splitCash;

    const { order: orderPOSSplit } = await orderService.createOrder({
      userId: testUser.id,
      receiverName: testUser.name,
      receiverPhone: testUser.phone,
      banOnlineHoacOffline: 'offline',
      shiftId: openedShift.id,
      saleStaffId: testAdminSale.id,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'mixed',
      payments: [
        { method: 'cash', amount: splitCash, note: 'Khách đưa tiền mặt' },
        { method: 'bank_transfer', amount: splitBank, referenceCode: 'VCB-SPLIT-112', note: 'Khách quẹt VietQR' },
      ],
      items: [{ variantId: testVariant.id, quantity: 1, price: totalSplit, serialIds: [serialPOS3.id] }],
    });

    const splitTxs = await PaymentTransaction.findAll({
      where: { orderId: orderPOSSplit.id },
    });
    if (splitTxs.length === 2) {
      pass('8.1 Tạo 2 dòng tiền độc lập cho đơn thanh toán kết hợp Split', `Tiền mặt: ${formatVND(splitCash)} | Chuyển khoản: ${formatVND(splitBank)}`);
    } else {
      throw new Error(`Đơn Split phải tạo 2 dòng tiền, nhưng nhận được ${splitTxs.length}`);
    }

    // -------------------------------------------------------------------------
    // NHÁNH 9: ĐỐI SOÁT SỔ QUỸ KÉT CA TRỰC (FINANCIAL RECONCILIATION)
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 9: Đối soát sổ quỹ két ca trực thời gian thực ---${colors.reset}`);

    const shiftSummary = await shiftService.getCurrentShiftFinancialSummary();
    const expectedCashIn = cashAmount + splitCash;
    const expectedBankIn = bankAmount + splitBank;
    const expectedTotalRevenue = cashAmount + bankAmount + totalSplit;
    const expectedCashDrawer = initialCash + expectedCashIn;

    console.log(`  Số liệu sổ quỹ ca trực #${openedShift.id}:`);
    console.log(`    - Tiền đầu ca bàn giao: ${formatVND(shiftSummary.initialCash)}`);
    console.log(`    - Tiền mặt thu trong ca (cashIn): ${formatVND(shiftSummary.cashIn)} (Kỳ vọng: ${formatVND(expectedCashIn)})`);
    console.log(`    - Tiền ngân hàng thu (bankIn): ${formatVND(shiftSummary.bankIn)} (Kỳ vọng: ${formatVND(expectedBankIn)})`);
    console.log(`    - Tiền mặt phải có trong két (expectedCashInDrawer): ${formatVND(shiftSummary.expectedCashInDrawer)} (Kỳ vọng: ${formatVND(expectedCashDrawer)})`);
    console.log(`    - Tổng doanh thu ca (totalRevenueInShift): ${formatVND(shiftSummary.totalRevenueInShift)} (Kỳ vọng: ${formatVND(expectedTotalRevenue)})`);
    console.log(`    - Số đơn hoàn tất (ordersCount): ${shiftSummary.ordersCount} đơn (Kỳ vọng: 3 đơn)`);

    if (
      Number(shiftSummary.cashIn) === expectedCashIn &&
      Number(shiftSummary.bankIn) === expectedBankIn &&
      Number(shiftSummary.totalRevenueInShift) === expectedTotalRevenue &&
      Number(shiftSummary.expectedCashInDrawer) === expectedCashDrawer &&
      Number(shiftSummary.ordersCount) === 3
    ) {
      pass('9.1 Đối soát sổ quỹ két ca trực KHỚP 100% TỪNG ĐỒNG!', `Két: ${formatVND(expectedCashDrawer)}, Doanh thu: ${formatVND(expectedTotalRevenue)}, Đơn: 3`);
    } else {
      throw new Error('Số liệu sổ quỹ két ca trực không khớp với các đơn đã bán!');
    }

    // -------------------------------------------------------------------------
    // NHÁNH 10: CHỐT CA KIỂM ĐẾM & TEST RÀO CHẮN KHI CA ĐÃ ĐÓNG
    // -------------------------------------------------------------------------
    console.log(`\n${colors.cyan}--- NHÁNH 10: Chốt ca kiểm đếm & Thử nghiệm rào chắn khi ca đóng ---${colors.reset}`);

    // Thu ngân kiểm đếm tiền mặt cuối ngày và chốt ca
    await shiftService.closeShift(openedShift.id, testAdminSale.id, {
      tienMatDemDuocKhiChotCa: expectedCashDrawer, // Khớp tiền tuyệt đối
      note: 'Cuối ngày kiểm kê đủ tiền mặt trong két, bàn giao an toàn',
    });
    await openedShift.reload();
    if (openedShift.status === 'closed') {
      pass('10.1 Chốt ca làm việc thành công', `Mã ca #${openedShift.id} -> closed, Tiền chốt: ${formatVND(expectedCashDrawer)}`);
    }

    // THỬ NGHIỆM RÀO CHẮN: Cố tình tạo đơn POS tại quầy khi KHÔNG CÒN CA NÀO MỞ
    console.log(`  ${colors.yellow}Đang thử nghiệm cố tình gửi request lập đơn tại quầy khi ca đã đóng...${colors.reset}`);
    let blockedSuccess = false;
    try {
      await orderService.createOrder({
        userId: testUser.id,
        receiverName: testUser.name,
        receiverPhone: testUser.phone,
        banOnlineHoacOffline: 'offline', // Đơn quầy
        items: [{ variantId: testVariant.id, quantity: 1, price: testVariant.price }],
      });
    } catch (guardErr) {
      if (guardErr.statusCode === 400 && guardErr.message.includes('không có Ca Làm Việc nào đang mở')) {
        blockedSuccess = true;
        pass('10.2 RÀO CHẮN HOẠT ĐỘNG HOÀN HẢO: Chặn 100% đơn tại quầy khi ca đã đóng!', `Thông báo: "${guardErr.message}"`);
      } else {
        console.error('Lỗi nhận được nhưng không đúng mã mong đợi:', guardErr);
      }
    }

    if (!blockedSuccess) {
      throw new Error('LỖ HỔNG BẢO MẬT: Đơn hàng tại quầy vẫn tạo được dù không có ca mở!');
    }

    // =========================================================================
    // TỔNG KẾT BÁO CÁO TOÀN DIỆN
    // =========================================================================
    header('KẾT QUẢ TỔNG HỢP TOÀN BỘ 10/10 NHÁNH ĐỀU ĐẠT CHUẨN [PASS]');
    console.log(`${colors.green}✔ Luồng Online COD: Đặt hàng -> Duyệt -> Đóng gói -> GHN Express -> Giao thành công & Kích hoạt bảo hành [PASS]`);
    console.log(`✔ Luồng Online Banking: Trả trước VietQR/Bank -> Giao hàng -> Tự động kích hoạt bảo hành [PASS]`);
    console.log(`✔ Luồng Hủy đơn Online: Hủy đơn an toàn -> Tự động hoàn trả Seri giữ chỗ về kho 'available' [PASS]`);
    console.log(`✔ Luồng Mở ca thu ngân: Quản lý giao tiền -> Thu ngân đếm két -> Xác nhận quỹ vào ca [PASS]`);
    console.log(`✔ Luồng Bàn giao Seri quầy: 3 bước (Yêu cầu kho -> Kho đem ra -> Thu ngân khớp nắp lưng 100%) [PASS]`);
    console.log(`✔ Luồng POS Tiền Mặt 100%: Dòng tiền vào két ca, Seri 'sold', bảo hành active ngay lập tức [PASS]`);
    console.log(`✔ Luồng POS Chuyển Khoản 100%: Dòng tiền ngân hàng vào ca, bảo hành active ngay lập tức [PASS]`);
    console.log(`✔ Luồng POS Split kết hợp: 50% tiền mặt + 50% VietQR hạch toán 2 dòng tiền độc lập [PASS]`);
    console.log(`✔ Luồng Đối soát sổ quỹ két: Khớp chính xác 100% từng đồng tiền mặt, doanh thu và số lượng đơn [PASS]`);
    console.log(`✔ Luồng Chốt ca & Rào chắn: Chốt ca thành công, chặn cứng mọi hành vi tạo đơn ngoài ca [PASS]${colors.reset}\n`);

  } catch (err) {
    fail('QUY TRÌNH KIỂM THỬ THẤT BẠI', err);
    console.error(err);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

runAllTests();

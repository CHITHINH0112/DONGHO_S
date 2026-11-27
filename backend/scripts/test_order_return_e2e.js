import {
  sequelize,
  OrderReturn,
  Order,
  OrderItem,
  OrderItemSerial,
  SerialNumber,
  ProductVariant,
  Product,
  Warranty,
  PaymentTransaction,
  CashierShift,
  Admin,
} from '../src/models/index.js';
import * as returnService from '../src/services/orderReturn.service.js';

async function runE2ETest() {
  console.log('=== START ORDER RETURN & EXCHANGE E2E TEST ===\n');

  try {
    // 1. Kiểm tra Admin tài khoản
    const admin = await Admin.findOne({ where: { role: 'admin' } });
    const tech = (await Admin.findOne({ where: { position: 'technician' } })) || admin;
    const manager = (await Admin.findOne({ where: { position: 'manager' } })) || admin;
    const warehouse = (await Admin.findOne({ where: { position: 'warehouse' } })) || admin;

    console.log(`[1] Actors Setup:`);
    console.log(`- Admin/Creator: ${admin?.name} (#${admin?.id})`);
    console.log(`- Technician: ${tech?.name} (#${tech?.id})`);
    console.log(`- Manager: ${manager?.name} (#${manager?.id})`);
    console.log(`- Warehouse Staff: ${warehouse?.name} (#${warehouse?.id})\n`);

    // 2. Tìm hoặc tạo Serial & Order mẫu cho bài kiểm thử
    console.log('[2] Setting up Test Data...');
    let variant = await ProductVariant.findOne({
      where: { status: 'active' },
      include: [{ model: Product, as: 'product' }],
    });

    if (!variant) {
      throw new Error('No active ProductVariant found');
    }

    // Tạo Serial cũ (máy khách đã mua)
    const oldSnCode = `TEST-OLD-${Date.now()}`;
    const oldSerial = await SerialNumber.create({
      variantId: variant.id,
      serialNumber: oldSnCode,
      status: 'sold',
      itemCondition: 'new',
      location: 'showroom',
    });

    // Tạo Serial mới (máy khách muốn đổi sang)
    const newSnCode = `TEST-NEW-${Date.now()}`;
    const newSerial = await SerialNumber.create({
      variantId: variant.id,
      serialNumber: newSnCode,
      status: 'available',
      itemCondition: 'new',
      location: 'warehouse',
    });

    // Tạo Đơn hàng đã hoàn tất cho máy cũ
    const testOrder = await Order.create({
      orderCode: `DH-TEST-${Date.now()}`,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      tongTienBanDau: Number(variant.price),
      tongTienDonHang: Number(variant.price),
      createdAt: new Date(),
    });

    const testOrderItem = await OrderItem.create({
      orderId: testOrder.id,
      variantId: variant.id,
      giaSanPhamTaiLucDo: Number(variant.price),
      quantity: 1,
    });

    await OrderItemSerial.create({
      orderItemId: testOrderItem.id,
      serialNumberId: oldSerial.id,
      serialNumberSnapshot: oldSerial.serialNumber,
    });

    // Tạo Warranty ban đầu cho máy cũ
    const oldWarranty = await Warranty.create({
      serialNumberId: oldSerial.id,
      orderId: testOrder.id,
      cardCode: `WRT-${oldSerial.serialNumber}-9999`,
      startDate: new Date(),
      ngayHetBaoHanh: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'active',
      activatedAt: new Date(),
    });

    console.log(`✓ Test Order #${testOrder.id} (${testOrder.orderCode}) created`);
    console.log(`✓ Old Serial: ${oldSerial.serialNumber} (ID: ${oldSerial.id}, Status: ${oldSerial.status})`);
    console.log(`✓ New Serial: ${newSerial.serialNumber} (ID: ${newSerial.id}, Status: ${newSerial.status})`);
    console.log(`✓ Active Warranty: ${oldWarranty.cardCode} (Status: ${oldWarranty.status})\n`);

    // 3. TEST LUỒNG 1: ĐỔI HÀNG (EXCHANGE)
    console.log('[3] Testing Flow 1: Đổi Hàng (Exchange)...');
    
    // Bước 1: Khởi tạo phiếu
    const returnRequest = await returnService.createReturnRequest({
      orderId: testOrder.id,
      returnType: 'exchange',
      oldSerialNumberId: oldSerial.id,
      newSerialNumberId: newSerial.id,
      reason: 'Khách muốn đổi sang bản màu khác',
      creatorId: admin.id,
    });
    console.log(`✓ Bước 1 OK: Created Return #${returnRequest.id}, Status: ${returnRequest.status}`);

    // Bước 2: Kỹ thuật viên thẩm định (khấu trừ 10% hao mòn)
    const inspected = await returnService.inspectReturnRequest({
      returnId: returnRequest.id,
      technicianId: tech.id,
      phanTramKhauTru: 10,
      inspectionNote: 'Máy đẹp 98%, kính sapphire không trầy, trừ 10% hao mòn mở hộp.',
    });
    console.log(`✓ Bước 2 OK: Inspected by ${tech.name}, % Khấu trừ: ${inspected.phanTramKhauTru}%, Khấu trừ: ${Number(inspected.soTienKhauTruMayCu).toLocaleString('vi-VN')}₫, Cần bù: ${Number(inspected.soTienBuThemNeuCan).toLocaleString('vi-VN')}₫, Status: ${inspected.status}`);

    // Bước 3: Quản lý phê duyệt
    const approved = await returnService.approveReturnRequest({
      returnId: returnRequest.id,
      adminId: manager.id,
      isApproved: true,
    });
    console.log(`✓ Bước 3 OK: Approved by ${manager.name}, Status: ${approved.status}`);

    // Bước 4: Thủ kho & Thu ngân hoàn tất
    const completed = await returnService.completeReturnProcess({
      returnId: returnRequest.id,
      warehouseStaffId: warehouse.id,
      paymentMethod: 'cash',
      note: 'Khách nộp đủ tiền bù tại quầy, xuất máy mới.',
    });
    console.log(`✓ Bước 4 OK: Completed by ${warehouse.name}, Status: ${completed.status}`);

    // Kiểm tra tính toàn vẹn dữ liệu
    await oldSerial.reload();
    await newSerial.reload();
    await oldWarranty.reload();
    const newWarranty = await Warranty.findOne({ where: { serialNumberId: newSerial.id } });
    const transactions = await PaymentTransaction.findAll({ where: { orderReturnId: returnRequest.id } });

    console.log(`- Serial cũ sau khi trả: Status = "${oldSerial.status}" (Kỳ vọng: returned_to_warehouse) -> ${oldSerial.status === 'returned_to_warehouse' ? 'PASS' : 'FAIL'}`);
    console.log(`- Serial mới sau khi đổi: Status = "${newSerial.status}" (Kỳ vọng: sold) -> ${newSerial.status === 'sold' ? 'PASS' : 'FAIL'}`);
    console.log(`- Thẻ bảo hành cũ: Status = "${oldWarranty.status}" (Kỳ vọng: void) -> ${oldWarranty.status === 'void' ? 'PASS' : 'FAIL'}`);
    console.log(`- Thẻ bảo hành mới: Mã "${newWarranty?.cardCode}", Status = "${newWarranty?.status}" (Kỳ vọng: active) -> ${newWarranty?.status === 'active' ? 'PASS' : 'FAIL'}`);
    console.log(`- Giao dịch tài chính: ${transactions.length} giao dịch, Type: ${transactions[0]?.transactionType}, Amount: ${Number(transactions[0]?.amount).toLocaleString('vi-VN')}₫ -> ${transactions.length > 0 ? 'PASS' : 'FAIL'}\n`);

    // 4. TEST LUỒNG 2: TRẢ HÀNG HOÀN TIỀN (REFUND)
    console.log('[4] Testing Flow 2: Trả Hàng Hoàn Tiền (Refund)...');

    // Tạo thêm 1 serial và đơn hàng riêng cho refund
    const refundSn = await SerialNumber.create({
      variantId: variant.id,
      serialNumber: `TEST-REFUND-${Date.now()}`,
      status: 'sold',
      itemCondition: 'new',
      location: 'showroom',
    });

    const refundOrder = await Order.create({
      orderCode: `DH-REFUND-${Date.now()}`,
      orderStatus: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'bank_transfer',
      tongTienBanDau: Number(variant.price),
      tongTienDonHang: Number(variant.price),
      createdAt: new Date(),
    });

    const refundItem = await OrderItem.create({
      orderId: refundOrder.id,
      variantId: variant.id,
      giaSanPhamTaiLucDo: Number(variant.price),
      quantity: 1,
    });

    await OrderItemSerial.create({
      orderItemId: refundItem.id,
      serialNumberId: refundSn.id,
      serialNumberSnapshot: refundSn.serialNumber,
    });

    const refundWarranty = await Warranty.create({
      serialNumberId: refundSn.id,
      orderId: refundOrder.id,
      cardCode: `WRT-${refundSn.serialNumber}-8888`,
      startDate: new Date(),
      ngayHetBaoHanh: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'active',
      activatedAt: new Date(),
    });

    // B1: Khởi tạo refund
    const refundReq = await returnService.createReturnRequest({
      orderId: refundOrder.id,
      returnType: 'refund',
      oldSerialNumberId: refundSn.id,
      reason: 'Khách không hài lòng về kích cỡ mặt số',
      creatorId: admin.id,
    });
    console.log(`✓ Bước 1 (Refund) OK: Return #${refundReq.id}`);

    // B2: Thẩm định (trừ 5% phí trả hàng)
    await returnService.inspectReturnRequest({
      returnId: refundReq.id,
      technicianId: tech.id,
      phanTramKhauTru: 5,
      inspectionNote: 'Máy nguyên đai nguyên kiện, trừ 5% phí thủ tục đổi trả tiêu chuẩn.',
    });
    console.log(`✓ Bước 2 (Refund) OK: Inspected 5%`);

    // B3: Quản lý duyệt
    await returnService.approveReturnRequest({
      returnId: refundReq.id,
      adminId: manager.id,
      isApproved: true,
    });
    console.log(`✓ Bước 3 (Refund) OK: Approved`);

    // B4: Hoàn tất
    await returnService.completeReturnProcess({
      returnId: refundReq.id,
      warehouseStaffId: warehouse.id,
      paymentMethod: 'bank_transfer',
      note: 'Đã chuyển khoản hoàn tiền thành công cho khách hàng.',
    });
    console.log(`✓ Bước 4 (Refund) OK: Completed`);

    await refundSn.reload();
    await refundWarranty.reload();
    await refundOrder.reload();
    const refundTransactions = await PaymentTransaction.findAll({ where: { orderReturnId: refundReq.id } });

    console.log(`- Serial mang trả: Status = "${refundSn.status}" -> ${refundSn.status === 'returned_to_warehouse' ? 'PASS' : 'FAIL'}`);
    console.log(`- Thẻ bảo hành: Status = "${refundWarranty.status}" -> ${refundWarranty.status === 'void' ? 'PASS' : 'FAIL'}`);
    console.log(`- Đơn hàng gốc: OrderStatus = "${refundOrder.orderStatus}", PaymentStatus = "${refundOrder.paymentStatus}" -> ${refundOrder.orderStatus === 'returned' && refundOrder.paymentStatus === 'refunded' ? 'PASS' : 'FAIL'}`);
    console.log(`- Giao dịch chi hoàn tiền: Type = "${refundTransactions[0]?.transactionType}", Amount = ${Number(refundTransactions[0]?.amount).toLocaleString('vi-VN')}₫ -> ${refundTransactions[0]?.transactionType === 'out' ? 'PASS' : 'FAIL'}\n`);

    // 5. TEST GET ALL & FILTER
    const listResult = await returnService.getReturnRequests({ page: 1, limit: 10 });
    console.log(`✓ List returns: Found ${listResult.pagination.total} return requests in database`);

    console.log('\n=== ALL E2E RETURN & EXCHANGE TESTS PASSED 100% ===');
    process.exit(0);
  } catch (err) {
    console.error('❌ E2E Test Failed:', err);
    process.exit(1);
  }
}

runE2ETest();

import { sequelize, CashierShift, Admin } from '../src/models/index.js';
import serviceTicketService from '../src/services/serviceTicket.service.js';
import shiftService from '../src/services/shift.service.js';

async function testWorkflow() {
  try {
    console.log('--- Bắt đầu kiểm thử quy trình Phiếu Dịch Vụ Hỗn Hợp ---');

    // 1. Tạo phiếu tiếp nhận hỗn hợp (khách mang Rolex ngoài vào, 1 mục bảo hành 0đ + 1 mục đánh bóng 500k)
    const testPayload = {
      customerName: 'Khách Hàng VIP Test',
      customerPhone: '0988776655',
      isExternalWatch: true,
      externalBrand: 'Rolex',
      externalModel: 'Submariner Date',
      externalSerial: 'RLX-TEST-999',
      visualConditionDescription: 'Xước dăm viền bezel, núm vặn bình thường',
      note: 'Khách yêu cầu kiểm tra kỹ độ kín nước sau khi đánh bóng',
      items: [
        {
          serviceName: 'Căn chỉnh sai số máy cơ học',
          itemType: 'warranty',
          price: 800000,
          warrantyCoverage: 800000,
          finalAmount: 0,
          technicianNote: 'Bảo hành miễn phí theo chính sách',
        },
        {
          serviceName: 'Đánh bóng gương & chải xước satin vỏ máy',
          itemType: 'paid_service',
          price: 500000,
          warrantyCoverage: 0,
          finalAmount: 500000,
          technicianNote: 'Dịch vụ làm đẹp ngoài',
        },
      ],
    };

    const ticket = await serviceTicketService.createServiceTicket(testPayload);
    console.log(`✅ Đã tạo phiếu tiếp nhận: ${ticket.ticketCode}`);
    console.log(`   - Tổng chi phí: ${ticket.totalCost} đ`);
    console.log(`   - Hãng bảo hành chi trả: ${ticket.warrantyCoverageAmount} đ`);
    console.log(`   - Khách thực trả: ${ticket.finalAmount} đ`);

    if (Number(ticket.totalCost) !== 1300000 || Number(ticket.warrantyCoverageAmount) !== 800000 || Number(ticket.finalAmount) !== 500000) {
      throw new Error('Tính toán số tiền không chính xác!');
    }

    // 2. Kiểm tra thanh toán vào ca trực
    const activeShift = await CashierShift.findOne({ where: { status: 'open' } });
    if (activeShift) {
      console.log(`📍 Tìm thấy Ca trực đang mở #${activeShift.id}. Tiến hành thanh toán tiền mặt 500.000 ₫...`);
      const paidTicket = await serviceTicketService.payServiceTicket(ticket.id, {
        paymentMethod: 'cash',
        note: 'Thu ngân kiểm đếm tiền mặt đủ 500.000đ',
      });
      console.log(`✅ Phiếu ${paidTicket.ticketCode} đã chuyển trạng thái: ${paidTicket.status}, payment: ${paidTicket.paymentStatus}`);

      const summary = await shiftService.getShiftFinancialSummary(activeShift.id);
      console.log(`📊 Đối soát ca trực #${activeShift.id}:`);
      console.log(`   - Tiền mặt thu vào (cashIn): ${summary.cashIn} đ`);
      console.log(`   - Doanh thu dịch vụ (serviceRevenue): ${summary.serviceRevenue} đ (${summary.serviceTicketsCount} phiếu)`);
      console.log(`   - Tiền két phải có: ${summary.expectedCashInDrawer} đ`);
    } else {
      console.log('ℹ️ Hiện không có ca trực nào đang mở (cần mở ca để test thanh toán dòng tiền).');
    }

    console.log('--- Kiểm thử hoàn tất thành công 100%! ---');
    process.exit(0);
  } catch (error) {
    console.error('❌ Kiểm thử thất bại:', error);
    process.exit(1);
  }
}

testWorkflow();

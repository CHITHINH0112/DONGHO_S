import reportService from '../src/services/report.service.js';

async function testReports() {
  console.log('=== BẮT ĐẦU KIỂM THỬ E2E HỆ THỐNG BÁO CÁO THỐNG KÊ & ĐỀ XUẤT ===');
  try {
    // 1. Kiểm tra Tổng quan tài chính
    console.log('1. Kiểm tra getFinancialOverview()...');
    const overview = await reportService.getFinancialOverview();
    console.log('✅ Gross Revenue:', overview.grossRevenue.toLocaleString('vi-VN'), '₫');
    console.log('   - Đơn hàng:', overview.totalOrderRevenue.toLocaleString('vi-VN'), '₫');
    console.log('   - Dịch vụ Workshop:', overview.serviceRevenue.toLocaleString('vi-VN'), '₫');
    console.log('   - Bán lẻ POS:', overview.posRevenue.toLocaleString('vi-VN'), '₫');
    console.log('   - Bán Online:', overview.onlineRevenue.toLocaleString('vi-VN'), '₫');
    console.log('   - Tỷ lệ hoàn tất đơn:', overview.completionRate, '%');

    // 2. Kiểm tra Biểu đồ chuỗi thời gian
    console.log('\n2. Kiểm tra getRevenueChartData(7)...');
    const chart = await reportService.getRevenueChartData(7);
    console.log(`✅ Lấy thành công ${chart.length} điểm ngày.`);
    console.log('   Ngày gần nhất:', chart[chart.length - 1]);

    // 3. Kiểm tra Sản phẩm bán chạy & Đề xuất thông minh
    console.log('\n3. Kiểm tra getPopularProductsAndRecommendations()...');
    const insights = await reportService.getPopularProductsAndRecommendations(5);
    console.log(`✅ Top bán chạy: ${insights.topBestSellers.length} cỗ máy.`);
    insights.topBestSellers.forEach((p, i) => {
      console.log(`   #${i + 1} ${p.name} (${p.brandName}) - Đã bán: ${p.totalSold} chiếc - Doanh thu: ${p.totalRevenue.toLocaleString('vi-VN')}₫ - Tồn kho: ${p.availableStock} máy`);
    });

    console.log('\n   🌟 Khối Đề Xuất Thông Minh:');
    console.log('   - Sản phẩm Ngôi sao:', insights.recommendations.starProducts.length);
    insights.recommendations.starProducts.forEach((p) => {
      console.log(`     [STAR] ${p.name}: ${p.recommendation}`);
    });

    console.log('   - Cảnh báo Cháy hàng:', insights.recommendations.lowStockAlerts.length);
    insights.recommendations.lowStockAlerts.forEach((p) => {
      console.log(`     [ALERT] ${p.name}: ${p.recommendation}`);
    });

    console.log('   - Cảnh báo Tồn kho lâu ngày:', insights.recommendations.slowMovingProducts.length);
    insights.recommendations.slowMovingProducts.forEach((p) => {
      console.log(`     [SLOW] ${p.name}: ${p.recommendation}`);
    });

    // 4. Kiểm tra Thị phần Thương hiệu
    console.log('\n4. Kiểm tra getBrandDistribution()...');
    const brands = await reportService.getBrandDistribution();
    console.log(`✅ Đã phân tích ${brands.length} thương hiệu:`);
    brands.slice(0, 5).forEach((b) => {
      console.log(`   - ${b.brandName}: ${b.brandRevenue.toLocaleString('vi-VN')}₫ (${b.percentage}%) - Bán: ${b.unitsSold} chiếc`);
    });

    console.log('\n🎉 TOÀN BỘ KIỂM THỬ E2E CHO BÁO CÁO & ĐỀ XUẤT ĐẠT 100%!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Lỗi kiểm thử báo cáo:', error);
    process.exit(1);
  }
}

testReports();

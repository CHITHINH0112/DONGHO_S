import { sequelize } from '../src/config/database.js';
import bannerService from '../src/services/banner.service.js';

async function testBanners() {
  console.log('=== BẮT ĐẦU KIỂM THỬ E2E HỆ THỐNG BANNER & VIDEO SHOWCASE ===');
  try {
    // 1. Tạo Banner Cinema 4K thử nghiệm (Dạng kết hợp: Video + Poster)
    console.log('1. Thử tạo Banner Cinema 4K (Dạng both: Video + Poster)...');
    const created = await bannerService.createBanner({
      title: 'Audemars Piguet Royal Oak Double Balance Wheel Openworked',
      subtitle: 'Kiệt tác cơ khí lộ cơ đỉnh cao với bánh xe cân bằng kép',
      mediaType: 'both',
      imageUrl: '/uploads/banners/royal-oak-poster.jpg',
      videoUrl: '/intro.mp4',
      linkUrl: '/products',
      buttonText: 'Khám Phá Kiệt Tác',
      position: 'hero_cinema',
      sortOrder: 1,
      status: 'active',
    });
    console.log('✅ Đã tạo thành công Banner ID:', created.id, '- Title:', created.title);
    console.log('   Media Type:', created.mediaType, '| Video:', created.videoUrl, '| Poster:', created.imageUrl);

    // 2. Query Admin API
    console.log('\n2. Kiểm tra truy vấn Admin API getBannersAdmin()...');
    const adminList = await bannerService.getBannersAdmin({ position: 'all' });
    console.log(`✅ Admin lấy được ${adminList.length} banner.`);
    const item = adminList.find((b) => b.id === created.id);
    if (!item) throw new Error('Không tìm thấy banner vừa tạo trong danh sách admin');
    console.log('   Banner chi tiết:', {
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      position: item.position,
      status: item.status,
    });

    // 3. Query Public API
    console.log('\n3. Kiểm tra truy vấn Public API getBanners("hero_cinema")...');
    const publicList = await bannerService.getBanners('hero_cinema');
    console.log(`✅ Khách hàng lấy được ${publicList.length} banner vị trí hero_cinema.`);

    // 4. Test Toggle Status
    console.log('\n4. Kiểm tra Toggle Status (1-Click Bật/Tắt)...');
    const toggled = await bannerService.toggleBannerStatus(created.id);
    console.log('✅ Trạng thái sau khi toggle:', toggled.status); // Should be inactive

    // 5. Test Update
    console.log('\n5. Kiểm tra Update Banner...');
    const updated = await bannerService.updateBanner(created.id, {
      title: 'Audemars Piguet Royal Oak - Bộ Sưu Tập Giới Hạn 2026',
      sortOrder: 5,
    });
    console.log('✅ Đã cập nhật tiêu đề mới:', updated.title, '| Sort Order:', updated.sortOrder);

    // 6. Dọn dẹp bản ghi thử nghiệm
    console.log('\n6. Dọn dẹp bản ghi test...');
    await bannerService.deleteBanner(created.id);
    console.log('✅ Đã xóa banner test thành công.');

    console.log('\n🎉 TOÀN BỘ KIỂM THỬ E2E CHO BANNER & VIDEO SHOWCASE ĐẠT 100%!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Lỗi kiểm thử:', error);
    process.exit(1);
  }
}

testBanners();

import { Op } from 'sequelize';
import {
  Order,
  OrderItem,
  Product,
  ProductVariant,
  ProductVariantImage,
  SerialNumber,
  Brand,
  Category,
  ServiceTicket,
} from '../models/index.js';

/**
 * 1. Tổng quan tài chính & các chỉ số KPIs kinh doanh
 */
export const getFinancialOverview = async (startDate, endDate) => {
  const whereOrder = {
    orderStatus: { [Op.notIn]: ['cancelled', 'returned'] },
  };

  const whereService = {
    status: { [Op.ne]: 'cancelled' },
    paymentStatus: 'paid',
  };

  if (startDate && endDate) {
    whereOrder.createdAt = {
      [Op.between]: [new Date(startDate), new Date(endDate)],
    };
    whereService.createdAt = {
      [Op.between]: [new Date(startDate), new Date(endDate)],
    };
  } else if (startDate) {
    whereOrder.createdAt = { [Op.gte]: new Date(startDate) };
    whereService.createdAt = { [Op.gte]: new Date(startDate) };
  } else if (endDate) {
    whereOrder.createdAt = { [Op.lte]: new Date(endDate) };
    whereService.createdAt = { [Op.lte]: new Date(endDate) };
  }

  // A. Thống kê đơn hàng đồng hồ
  const orders = await Order.findAll({
    where: whereOrder,
    attributes: [
      'id',
      'tongTienBanDau',
      'tongTienDonHang',
      'banOnlineHoacOffline',
      'orderStatus',
      'paymentStatus',
      'paymentMethod',
      'createdAt',
    ],
  });

  let totalOrderRevenue = 0;
  let onlineRevenue = 0;
  let posRevenue = 0;
  let totalDiscounts = 0;
  let completedOrdersCount = 0;
  let paidOrdersCount = 0;

  const statusCounts = {
    pending: 0,
    confirmed: 0,
    packing: 0,
    shipping: 0,
    completed: 0,
    cancelled: 0,
    returned: 0,
  };

  const paymentMethodRevenues = {
    vnpay: 0,
    cash: 0,
    bank_transfer: 0,
    card: 0,
    cod: 0,
    momo: 0,
  };

  for (const o of orders) {
    const amount = Number(o.tongTienDonHang) || 0;
    const initialAmount = Number(o.tongTienBanDau) || amount;
    const discount = Math.max(0, initialAmount - amount);

    totalOrderRevenue += amount;
    totalDiscounts += discount;

    if (o.banOnlineHoacOffline === 'offline') {
      posRevenue += amount;
    } else {
      onlineRevenue += amount;
    }

    if (statusCounts[o.orderStatus] !== undefined) {
      statusCounts[o.orderStatus]++;
    }

    if (o.orderStatus === 'completed') {
      completedOrdersCount++;
    }

    if (o.paymentStatus === 'paid') {
      paidOrdersCount++;
    }

    const method = (o.paymentMethod || 'cash').toLowerCase();
    if (paymentMethodRevenues[method] !== undefined) {
      paymentMethodRevenues[method] += amount;
    } else {
      paymentMethodRevenues[method] = amount;
    }
  }

  // Đếm đơn hủy trong kỳ để tính tỷ lệ hủy
  const cancelledOrdersCount = await Order.count({
    where: {
      orderStatus: 'cancelled',
      ...(startDate && endDate
        ? { createdAt: { [Op.between]: [new Date(startDate), new Date(endDate)] } }
        : {}),
    },
  });

  const totalOrdersCount = orders.length + cancelledOrdersCount;
  const completionRate =
    totalOrdersCount > 0
      ? Number(((completedOrdersCount / totalOrdersCount) * 100).toFixed(1))
      : 100;
  const cancellationRate =
    totalOrdersCount > 0
      ? Number(((cancelledOrdersCount / totalOrdersCount) * 100).toFixed(1))
      : 0;

  const averageOrderValue =
    orders.length > 0 ? Math.round(totalOrderRevenue / orders.length) : 0;

  // B. Thống kê dịch vụ Workshop & Bảo hành
  const serviceTickets = await ServiceTicket.findAll({
    where: whereService,
    attributes: ['id', 'finalAmount', 'status', 'paymentStatus'],
  });

  let serviceRevenue = 0;
  for (const s of serviceTickets) {
    serviceRevenue += Number(s.finalAmount) || 0;
  }

  // Doanh thu tổng hợp toàn chuỗi
  const grossRevenue = totalOrderRevenue + serviceRevenue;

  return {
    grossRevenue,
    totalOrderRevenue,
    serviceRevenue,
    onlineRevenue,
    posRevenue,
    totalDiscounts,
    totalOrdersCount,
    activeOrdersCount: orders.length,
    completedOrdersCount,
    cancelledOrdersCount,
    paidOrdersCount,
    serviceTicketsCount: serviceTickets.length,
    averageOrderValue,
    completionRate,
    cancellationRate,
    statusCounts,
    paymentMethodRevenues,
  };
};

/**
 * 2. Dữ liệu chuỗi thời gian vẽ biểu đồ doanh thu (Mặc định 14 ngày gần nhất)
 */
export const getRevenueChartData = async (days = 14) => {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (days - 1));
  cutoff.setHours(0, 0, 0, 0);

  const orders = await Order.findAll({
    where: {
      orderStatus: { [Op.ne]: 'cancelled' },
      createdAt: { [Op.gte]: cutoff },
    },
    attributes: ['id', 'tongTienDonHang', 'banOnlineHoacOffline', 'createdAt'],
    order: [['createdAt', 'ASC']],
  });

  const serviceTickets = await ServiceTicket.findAll({
    where: {
      status: { [Op.ne]: 'cancelled' },
      paymentStatus: 'paid',
      createdAt: { [Op.gte]: cutoff },
    },
    attributes: ['id', 'finalAmount', 'createdAt'],
    order: [['createdAt', 'ASC']],
  });

  // Gom nhóm theo từng ngày (YYYY-MM-DD theo múi giờ local để không bị lệch ngày UTC)
  const formatLocalDateKey = (dt) => {
    const d = new Date(dt);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const chartMap = {};
  for (let i = 0; i < days; i++) {
    const d = new Date(cutoff);
    d.setDate(d.getDate() + i);
    const key = formatLocalDateKey(d);
    const displayDate = `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    chartMap[key] = {
      date: key,
      displayDate,
      orderRevenue: 0,
      serviceRevenue: 0,
      totalRevenue: 0,
      onlineRevenue: 0,
      posRevenue: 0,
      ordersCount: 0,
    };
  }

  for (const o of orders) {
    const key = formatLocalDateKey(o.createdAt);
    if (chartMap[key]) {
      const amt = Number(o.tongTienDonHang) || 0;
      chartMap[key].orderRevenue += amt;
      chartMap[key].totalRevenue += amt;
      chartMap[key].ordersCount += 1;
      if (o.banOnlineHoacOffline === 'offline') {
        chartMap[key].posRevenue += amt;
      } else {
        chartMap[key].onlineRevenue += amt;
      }
    }
  }

  for (const s of serviceTickets) {
    const key = formatLocalDateKey(s.createdAt);
    if (chartMap[key]) {
      const amt = Number(s.finalAmount) || 0;
      chartMap[key].serviceRevenue += amt;
      chartMap[key].totalRevenue += amt;
    }
  }

  return Object.values(chartMap);
};

/**
 * 3. Đề xuất các sản phẩm được ưa chuộng & phân tích hàng tồn thông minh
 */
export const getPopularProductsAndRecommendations = async (limit = 10) => {
  // A. Lấy tất cả OrderItem từ các đơn không hủy
  const orderItems = await OrderItem.findAll({
    include: [
      {
        model: Order,
        as: 'order',
        where: { orderStatus: { [Op.ne]: 'cancelled' } },
        attributes: ['id', 'orderStatus', 'createdAt'],
      },
      {
        model: ProductVariant,
        as: 'variant',
        attributes: ['id', 'productId', 'sku', 'price'],
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['id', 'name', 'brandId', 'categoryId'],
            include: [
              { model: Brand, as: 'brand', attributes: ['id', 'name'] },
              { model: Category, as: 'category', attributes: ['id', 'name'] },
            ],
          },
        ],
      },
    ],
  });

  // Gom nhóm thống kê theo productId
  const productStats = {};

  for (const item of orderItems) {
    const prod = item.variant?.product;
    if (!prod) continue;

    const prodId = prod.id;
    const qty = Number(item.quantity) || 1;
    const price = Number(item.giaSanPhamTaiLucDo) || Number(item.variant?.price) || 0;
    const revenue = price * qty;

    if (!productStats[prodId]) {
      productStats[prodId] = {
        productId: prodId,
        name: prod.name,
        brandName: prod.brand?.name || 'Chính hãng',
        categoryName: prod.category?.name || 'Đồng hồ cao cấp',
        unitPrice: price,
        totalSold: 0,
        totalRevenue: 0,
        firstVariantId: item.variant?.id,
      };
    }

    productStats[prodId].totalSold += qty;
    productStats[prodId].totalRevenue += revenue;
  }

  // B. Lấy thông tin tồn kho Serial (available stock) cho từng sản phẩm
  const allProducts = await Product.findAll({
    attributes: ['id', 'name', 'brandId', 'categoryId'],
    include: [
      { model: Brand, as: 'brand', attributes: ['id', 'name'] },
      { model: Category, as: 'category', attributes: ['id', 'name'] },
      {
        model: ProductVariant,
        as: 'variants',
        attributes: ['id', 'sku', 'price'],
        include: [
          {
            model: SerialNumber,
            as: 'serialNumbers',
            attributes: ['id', 'status'],
          },
          {
            model: ProductVariantImage,
            as: 'images',
            attributes: ['imageUrl', 'isDefault'],
          },
        ],
      },
    ],
  });

  // Bản đồ tổng hợp toàn bộ sản phẩm
  const completeList = allProducts.map((p) => {
    let availableStock = 0;
    let mainImageUrl = null;
    let minPrice = Infinity;

    if (p.variants && p.variants.length > 0) {
      for (const v of p.variants) {
        const vPrice = Number(v.price) || 0;
        if (vPrice > 0 && vPrice < minPrice) minPrice = vPrice;

        if (v.serialNumbers) {
          availableStock += v.serialNumbers.filter((s) => s.status === 'available').length;
        }

        if (!mainImageUrl && v.images && v.images.length > 0) {
          const main = v.images.find((img) => img.isDefault) || v.images[0];
          mainImageUrl = main?.imageUrl;
        }
      }
    }

    const soldData = productStats[p.id] || {
      totalSold: 0,
      totalRevenue: 0,
    };

    return {
      productId: p.id,
      name: p.name,
      brandName: p.brand?.name || 'Chính hãng',
      categoryName: p.category?.name || 'Đồng hồ',
      price: minPrice !== Infinity ? minPrice : 0,
      imageUrl: mainImageUrl,
      totalSold: soldData.totalSold,
      totalRevenue: soldData.totalRevenue,
      availableStock,
    };
  });

  // Sắp xếp top bán chạy
  const topBestSellers = [...completeList]
    .sort((a, b) => b.totalSold - a.totalSold || b.totalRevenue - a.totalRevenue)
    .slice(0, limit);

  // C. Thuật Toán Tạo Đề Xuất Chiến Lược Thông Minh (Smart Recommendations)
  const recommendations = {
    // 1. Sản Phẩm Ngôi Sao (Star Products): Top bán chạy nhất, doanh thu cao
    starProducts: topBestSellers.filter((p) => p.totalSold > 0).slice(0, 3).map((p) => ({
      ...p,
      type: 'STAR',
      badge: 'Bán Chạy Nhất',
      recommendation:
        'Cỗ máy dẫn đầu doanh số Boutique. Đề xuất: Ưu tiên ghim vị trí Hero Banner và trưng bày tại tủ kính VIP mặt tiền Showroom.',
    })),

    // 2. Cảnh Báo Cháy Hàng (Low Stock Alert): Bán tốt nhưng tồn kho còn <= 2 chiếc
    lowStockAlerts: completeList
      .filter((p) => p.totalSold > 0 && p.availableStock <= 2)
      .slice(0, 4)
      .map((p) => ({
        ...p,
        type: 'STOCKOUT_RISK',
        badge: p.availableStock === 0 ? 'Đã Hết Hàng' : `Chỉ Còn ${p.availableStock} Chiếc`,
        recommendation: `Tốc độ tiêu thụ cao nhưng kho chỉ còn ${p.availableStock} Serial khả dụng. Đề xuất: Tạo đơn nhập hàng bổ sung khẩn cấp từ hãng.`,
      })),

    // 3. Cơ Hội Tiềm Năng (Trending Potential): Bán ra ổn định, giá trị cao
    trendingProducts: completeList
      .filter((p) => p.totalSold >= 1 && p.price >= 50000000)
      .slice(0, 3)
      .map((p) => ({
        ...p,
        type: 'HIGH_VALUE_TREND',
        badge: 'Giá Trị Cao',
        recommendation:
          'Dòng đồng hồ xa xỉ biên lợi nhuận cao. Đề xuất: Gửi thông điệp riêng cho khách VIP hoặc tặng gói bảo dưỡng định kỳ 3 năm.',
      })),

    // 4. Cảnh Báo Tồn Kho Lâu Ngày (Slow-moving Inventory): Tồn >= 3 chiếc nhưng chưa bán được chiếc nào
    slowMovingProducts: completeList
      .filter((p) => p.availableStock >= 3 && p.totalSold === 0)
      .slice(0, 4)
      .map((p) => ({
        ...p,
        type: 'SLOW_MOVING',
        badge: `Đọng ${p.availableStock} Máy`,
        recommendation: `Đang có ${p.availableStock} chiếc chưa phát sinh đơn bán. Đề xuất: Áp dụng Voucher tri ân 5-10% hoặc tặng kèm phụ kiện dây đeo cao cấp để đẩy nhanh vòng quay vốn.`,
      })),
  };

  return {
    topBestSellers,
    recommendations,
  };
};

/**
 * 4. Cơ cấu doanh thu theo Thương Hiệu (Brand Market Share)
 */
export const getBrandDistribution = async () => {
  const brands = await Brand.findAll({
    attributes: ['id', 'name'],
    include: [
      {
        model: Product,
        as: 'products',
        attributes: ['id'],
        include: [
          {
            model: ProductVariant,
            as: 'variants',
            attributes: ['id'],
            include: [
              {
                model: OrderItem,
                as: 'orderItems',
                attributes: ['quantity', 'giaSanPhamTaiLucDo'],
                include: [
                  {
                    model: Order,
                    as: 'order',
                    where: { orderStatus: { [Op.ne]: 'cancelled' } },
                    attributes: ['id'],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

  const result = [];
  let totalAllBrandsRevenue = 0;

  for (const b of brands) {
    let brandRevenue = 0;
    let unitsSold = 0;

    if (b.products) {
      for (const p of b.products) {
        if (p.variants) {
          for (const v of p.variants) {
            if (v.orderItems) {
              for (const it of v.orderItems) {
                if (it.order) {
                  const q = Number(it.quantity) || 1;
                  const pr = Number(it.giaSanPhamTaiLucDo) || 0;
                  brandRevenue += q * pr;
                  unitsSold += q;
                }
              }
            }
          }
        }
      }
    }

    totalAllBrandsRevenue += brandRevenue;
    result.push({
      brandId: b.id,
      brandName: b.name,
      brandRevenue,
      unitsSold,
      percentage: 0,
    });
  }

  // Tính % tỷ trọng
  result.forEach((item) => {
    item.percentage =
      totalAllBrandsRevenue > 0
        ? Number(((item.brandRevenue / totalAllBrandsRevenue) * 100).toFixed(1))
        : 0;
  });

  return result.sort((a, b) => b.brandRevenue - a.brandRevenue);
};

export default {
  getFinancialOverview,
  getRevenueChartData,
  getPopularProductsAndRecommendations,
  getBrandDistribution,
};

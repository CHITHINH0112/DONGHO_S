import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import reportService from '../services/report.service.js';

/**
 * Lấy toàn bộ dữ liệu tổng hợp cho trang Executive Analytics Dashboard
 */
export const getFullDashboard = asyncHandler(async (req, res) => {
  const { startDate, endDate, days = 14 } = req.query;

  const [overview, chartData, productInsights, brandDistribution] = await Promise.all([
    reportService.getFinancialOverview(startDate, endDate),
    reportService.getRevenueChartData(Number(days) || 14),
    reportService.getPopularProductsAndRecommendations(10),
    reportService.getBrandDistribution(),
  ]);

  return successResponse(res, {
    message: 'Lấy dữ liệu báo cáo thống kê & đề xuất sản phẩm thành công',
    data: {
      overview,
      chartData,
      topBestSellers: productInsights.topBestSellers,
      recommendations: productInsights.recommendations,
      brandDistribution,
    },
  });
});

/**
 * Lấy riêng chỉ số tài chính tổng quan
 */
export const getFinancialOverview = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const overview = await reportService.getFinancialOverview(startDate, endDate);

  return successResponse(res, {
    message: 'Lấy dữ liệu tổng quan tài chính thành công',
    data: overview,
  });
});

/**
 * Lấy riêng dữ liệu biểu đồ doanh thu theo chuỗi ngày
 */
export const getRevenueChart = asyncHandler(async (req, res) => {
  const { days = 14 } = req.query;
  const chartData = await reportService.getRevenueChartData(Number(days) || 14);

  return successResponse(res, {
    message: 'Lấy dữ liệu biểu đồ doanh thu thành công',
    data: chartData,
  });
});

/**
 * Lấy riêng danh sách sản phẩm bán chạy & đề xuất thông minh
 */
export const getPopularProducts = asyncHandler(async (req, res) => {
  const { limit = 10 } = req.query;
  const insights = await reportService.getPopularProductsAndRecommendations(Number(limit) || 10);

  return successResponse(res, {
    message: 'Lấy danh sách sản phẩm được ưa chuộng & đề xuất thành công',
    data: insights,
  });
});

/**
 * Lấy riêng tỷ trọng doanh thu theo thương hiệu
 */
export const getBrandDistribution = asyncHandler(async (req, res) => {
  const distribution = await reportService.getBrandDistribution();

  return successResponse(res, {
    message: 'Lấy tỷ trọng thương hiệu thành công',
    data: distribution,
  });
});

export default {
  getFullDashboard,
  getFinancialOverview,
  getRevenueChart,
  getPopularProducts,
  getBrandDistribution,
};

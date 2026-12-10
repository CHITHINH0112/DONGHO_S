'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AdminShell from '@/components/layout/AdminShell';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChartPie,
  faCoins,
  faBoxesStacked,
  faWrench,
  faReceipt,
  faArrowTrendUp,
  faCrown,
  faAward,
  faTriangleExclamation,
  faLightbulb,
  faBoxArchive,
  faMoneyBillWave,
  faBuildingColumns,
  faRotateRight,
  faCalendarDays,
  faArrowUpRightFromSquare,
  faSpinner,
  faCircleCheck,
  faCircleExclamation,
  faClock,
  faStore,
  faGlobe,
  faTag,
  faPercent,
  faCreditCard,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';

interface OverviewData {
  grossRevenue: number;
  totalOrderRevenue: number;
  serviceRevenue: number;
  onlineRevenue: number;
  posRevenue: number;
  totalDiscounts: number;
  totalOrdersCount: number;
  activeOrdersCount: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  paidOrdersCount: number;
  serviceTicketsCount: number;
  averageOrderValue: number;
  completionRate: number;
  cancellationRate: number;
  statusCounts: Record<string, number>;
  paymentMethodRevenues: Record<string, number>;
}

interface ChartDayData {
  date: string;
  displayDate: string;
  orderRevenue: number;
  serviceRevenue: number;
  totalRevenue: number;
  onlineRevenue: number;
  posRevenue: number;
  ordersCount: number;
}

interface ProductInsight {
  productId: number;
  name: string;
  brandName: string;
  categoryName: string;
  price: number;
  imageUrl?: string | null;
  totalSold: number;
  totalRevenue: number;
  availableStock: number;
  type?: string;
  badge?: string;
  recommendation?: string;
}

interface RecommendationsMap {
  starProducts: ProductInsight[];
  lowStockAlerts: ProductInsight[];
  trendingProducts: ProductInsight[];
  slowMovingProducts: ProductInsight[];
}

interface BrandStat {
  brandId: number;
  brandName: string;
  brandRevenue: number;
  unitsSold: number;
  percentage: number;
}

export default function AdminAnalyticsDashboard() {
  const router = useRouter();
  const { admin, isLoading: authLoading } = useAdminAuth();

  const isAuthorized = useMemo(() => {
    if (!admin) return false;
    return admin.role === 'admin' || (admin.position || '').toLowerCase() === 'manager';
  }, [admin]);

  // Route Guard: Chỉ Quản trị viên tối cao & Manager được phép truy cập Báo Cáo & Thống Kê
  useEffect(() => {
    if (!authLoading && admin) {
      if (!isAuthorized) {
        const pos = (admin.position || '').toLowerCase();
        if (pos === 'warehouse') router.replace('/inventory');
        else if (pos === 'technician') router.replace('/warranties');
        else if (pos === 'sales') router.replace('/orders');
        else router.replace('/products');
      }
    }
  }, [admin, authLoading, isAuthorized, router]);

  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState<'today' | '7days' | '30days' | 'all'>('30days');
  const [chartDays, setChartDays] = useState<number>(14);

  // Data states
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [chartData, setChartData] = useState<ChartDayData[]>([]);
  const [topBestSellers, setTopBestSellers] = useState<ProductInsight[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationsMap | null>(null);
  const [brandDistribution, setBrandDistribution] = useState<BrandStat[]>([]);

  // Format tiền tệ VND
  const formatVND = (num: number = 0) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
  };

  // Tính ngày bắt đầu tương ứng với timeframe
  const getDateRange = (tf: string) => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date();

    if (tf === 'today') {
      start.setHours(0, 0, 0, 0);
      return { startDate: start.toISOString(), endDate: end.toISOString() };
    }
    if (tf === '7days') {
      start.setDate(start.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      return { startDate: start.toISOString(), endDate: end.toISOString() };
    }
    if (tf === '30days') {
      start.setDate(start.getDate() - 30);
      start.setHours(0, 0, 0, 0);
      return { startDate: start.toISOString(), endDate: end.toISOString() };
    }
    return { startDate: undefined, endDate: undefined };
  };

  // Fetch dữ liệu báo cáo tổng hợp
  const fetchReportData = async () => {
    if (!isAuthorized) return;
    try {
      setLoading(true);
      const { startDate, endDate } = getDateRange(timeframe);
      const res = await apiClient.get('/reports/dashboard', {
        params: {
          startDate,
          endDate,
          days: chartDays,
        },
      });

      if (res.data?.success) {
        const d = res.data.data;
        setOverview(d.overview);
        setChartData(d.chartData || []);
        setTopBestSellers(d.topBestSellers || []);
        setRecommendations(d.recommendations || null);
        setBrandDistribution(d.brandDistribution || []);
      }
    } catch (err: any) {
      console.error('Lỗi tải báo cáo:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      fetchReportData();
    }
  }, [timeframe, chartDays, isAuthorized]);

  useRealtimeSync(
    ['orders', 'inventory', 'warranties', 'services', 'returns', 'reviews', 'shifts'],
    () => {
      if (isAuthorized) fetchReportData();
    },
    { debounceMs: 600, enabled: Boolean(isAuthorized) }
  );

  // Max value cho biểu đồ cột
  const maxDayRevenue = useMemo(() => {
    if (!chartData || chartData.length === 0) return 1;
    const max = Math.max(...chartData.map((d) => d.totalRevenue));
    return max > 0 ? max : 1;
  }, [chartData]);

  // Hiển thị loading hoặc chặn truy cập nếu là nhân viên
  if (authLoading || (!isAuthorized && admin)) {
    return (
      <AdminShell title="Báo Cáo & Thống Kê">
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-3xl text-[#9a741e] dark:text-[#d4af37]" />
          <p className="text-xs font-mono text-slate-600 dark:text-stone-400">Đang bảo mật kiểm tra quyền hạn truy cập báo cáo...</p>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      title="Báo Cáo & Thống Kê Doanh Nghiệp"
      subtitle="Trung tâm phân tích doanh thu đa kênh, tỷ trọng thương hiệu & đề xuất cỗ máy được ưa chuộng"
    >
      <div className="space-y-6">
        {/* =========================================================================
            1. THANH ĐIỀU HƯỚNG MỐC THỜI GIAN & HÀNH ĐỘNG
        ========================================================================= */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#08120c] border border-slate-200 dark:border-white/[0.08] shadow-lg">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-600 dark:text-stone-400 text-xs font-semibold flex items-center gap-1.5 mr-1">
              <FontAwesomeIcon icon={faCalendarDays} className="text-[#9a741e] dark:text-[#d4af37]" />
              <span>Thời Gian Phân Tích:</span>
            </span>

            <button
              onClick={() => setTimeframe('today')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                timeframe === 'today'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md'
                  : 'bg-white/[0.04] text-stone-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              Hôm Nay
            </button>

            <button
              onClick={() => setTimeframe('7days')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                timeframe === '7days'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md'
                  : 'bg-white/[0.04] text-stone-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              7 Ngày Qua
            </button>

            <button
              onClick={() => setTimeframe('30days')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                timeframe === '30days'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md'
                  : 'bg-white/[0.04] text-stone-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              30 Ngày Qua
            </button>

            <button
              onClick={() => setTimeframe('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                timeframe === 'all'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md'
                  : 'bg-white/[0.04] text-stone-400 hover:text-white border border-white/[0.06]'
              }`}
            >
              Toàn Thời Gian
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchReportData}
              disabled={loading}
              className="px-3.5 py-1.5 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white text-xs flex items-center gap-2 transition-all cursor-pointer border border-slate-200 dark:border-white/[0.06]"
              title="Làm mới dữ liệu"
            >
              <FontAwesomeIcon icon={faRotateRight} className={loading ? 'animate-spin' : ''} />
              <span>Cập Nhật Số Liệu</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            2. THẺ KPIS TÀI CHÍNH CỐT LÕI (EXECUTIVE KPI METRICS)
        ========================================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Tổng Doanh Thu Toàn Hệ Thống */}
          <div className="luxury-card p-5 rounded-2xl bg-gradient-to-br from-[#0c1810] to-[#070e0a] border border-[#d4af37]/30 shadow-xl space-y-2 relative overflow-hidden group">
            <div className="flex items-center justify-between text-xs text-[#9a741e] dark:text-[#d4af37]">
              <span className="font-bold uppercase tracking-wider">Tổng Doanh Thu Toàn Chuỗi</span>
              <FontAwesomeIcon icon={faCoins} className="text-base" />
            </div>
            <div className="text-2xl lg:text-3xl font-extrabold font-mono text-slate-900 dark:text-white tracking-tight">
              {loading ? '...' : formatVND(overview?.grossRevenue)}
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400">
              <span>Đơn hàng: {formatVND(overview?.totalOrderRevenue)}</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                Dịch vụ: {formatVND(overview?.serviceRevenue)}
              </span>
            </div>
          </div>

          {/* Card 2: Doanh Thu Bán Lẻ Tại Quầy Showroom (POS) */}
          <div className="luxury-card p-5 rounded-2xl bg-[#08120c] border border-emerald-500/20 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
              <span className="font-bold uppercase tracking-wider">Doanh Thu Tại Quầy (POS)</span>
              <FontAwesomeIcon icon={faStore} className="text-base" />
            </div>
            <div className="text-2xl lg:text-3xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
              {loading ? '...' : formatVND(overview?.posRevenue)}
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400">
              <span>Tỷ trọng Showroom</span>
              <span className="text-slate-900 dark:text-white font-mono">
                {overview && overview.grossRevenue > 0
                  ? `${Math.round((overview.posRevenue / overview.grossRevenue) * 100)}%`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* Card 3: Doanh Thu Bán Online (E-Commerce) */}
          <div className="luxury-card p-5 rounded-2xl bg-[#08120c] border border-blue-500/20 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-xs text-blue-400">
              <span className="font-bold uppercase tracking-wider">Doanh Thu Kênh Online</span>
              <FontAwesomeIcon icon={faGlobe} className="text-base" />
            </div>
            <div className="text-2xl lg:text-3xl font-bold font-mono text-blue-400">
              {loading ? '...' : formatVND(overview?.onlineRevenue)}
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400">
              <span>Tỷ trọng Online</span>
              <span className="text-slate-900 dark:text-white font-mono">
                {overview && overview.grossRevenue > 0
                  ? `${Math.round((overview.onlineRevenue / overview.grossRevenue) * 100)}%`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* Card 4: Giá Trị Đơn Trung Bình & Tỷ Lệ Hoàn Tất */}
          <div className="luxury-card p-5 rounded-2xl bg-[#08120c] border border-purple-500/20 shadow-lg space-y-2">
            <div className="flex items-center justify-between text-xs text-purple-400">
              <span className="font-bold uppercase tracking-wider">AOV (Giá Trị Đơn TB)</span>
              <FontAwesomeIcon icon={faReceipt} className="text-base" />
            </div>
            <div className="text-2xl lg:text-3xl font-bold font-mono text-slate-900 dark:text-white">
              {loading ? '...' : formatVND(overview?.averageOrderValue)}
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400">
              <span>Tỷ lệ hoàn tất:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                {overview?.completionRate || 100}%
              </span>
            </div>
          </div>
        </div>

        {/* =========================================================================
            3. BIỂU ĐỒ XU HƯỚNG DOANH THU & PHƯƠNG THỨC THANH TOÁN
        ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cột Trái: Biểu Đồ Doanh Thu 14 Ngày Qua */}
          <div className="lg:col-span-2 luxury-card p-6 rounded-2xl bg-[#08100c] border border-slate-200 dark:border-white/[0.08] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <FontAwesomeIcon icon={faArrowTrendUp} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>Biến Thiên Doanh Thu Theo Từng Ngày</span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                  Thống kê doanh số bán đồng hồ & dịch vụ kỹ thuật {chartDays} ngày gần nhất
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setChartDays(7)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                    chartDays === 7 ? 'bg-white/20 text-white' : 'text-stone-400 hover:text-white'
                  }`}
                >
                  7N
                </button>
                <button
                  onClick={() => setChartDays(14)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                    chartDays === 14 ? 'bg-white/20 text-white' : 'text-stone-400 hover:text-white'
                  }`}
                >
                  14N
                </button>
                <button
                  onClick={() => setChartDays(30)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                    chartDays === 30 ? 'bg-white/20 text-white' : 'text-stone-400 hover:text-white'
                  }`}
                >
                  30N
                </button>
              </div>
            </div>

            {/* Khung Biểu Đồ Cột Trực Quan */}
            <div className="h-64 flex items-end justify-between gap-1 sm:gap-2 pt-6 px-1">
              {chartData.map((d) => {
                const heightPercent = Math.max(5, Math.round((d.totalRevenue / maxDayRevenue) * 100));

                return (
                  <div
                    key={d.date}
                    className="flex-1 flex flex-col items-center justify-end h-full group relative"
                  >
                    {/* Tooltip Hover */}
                    <div className="absolute -top-14 opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-30 px-2.5 py-1.5 rounded-lg bg-black/90 border border-slate-200 dark:border-white/[0.15] text-[10px] whitespace-nowrap shadow-2xl backdrop-blur-md">
                      <div className="font-bold text-slate-900 dark:text-white">{d.displayDate}</div>
                      <div className="text-[#9a741e] dark:text-[#d4af37] font-mono font-semibold">
                        {formatVND(d.totalRevenue)}
                      </div>
                      <div className="text-slate-600 dark:text-stone-400 text-[9px]">{d.ordersCount} đơn hàng</div>
                    </div>

                    {/* Cột Biểu Đồ */}
                    <div
                      style={{ height: `${heightPercent}%` }}
                      className={`w-full max-w-[28px] rounded-t-lg transition-all duration-500 ${
                        d.totalRevenue > 0
                          ? 'bg-gradient-to-t from-emerald-600 to-[#d4af37] group-hover:from-emerald-500 group-hover:to-[#e5c04b] shadow-[0_0_15px_rgba(212,175,55,0.25)]'
                          : 'bg-white/[0.05]'
                      }`}
                    />

                    {/* Nhãn Ngày */}
                    <span className="text-[10px] font-mono text-slate-500 dark:text-stone-500 mt-2 truncate max-w-[36px]">
                      {d.displayDate.split('/')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cột Phải: Cơ Cấu Phương Thức Thanh Toán */}
          <div className="luxury-card p-6 rounded-2xl bg-[#08100c] border border-slate-200 dark:border-white/[0.08] shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <FontAwesomeIcon icon={faCreditCard} className="text-[#9a741e] dark:text-[#d4af37]" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Phương Thức Thanh Toán
                </h3>
              </div>

              <div className="space-y-3 pt-4 text-xs">
                {/* 1. Chuyển khoản QR / VNPAY */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-slate-600 dark:text-stone-300">
                    <span className="flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faBuildingColumns} className="text-blue-400" />
                      <span>Chuyển Khoản & VNPAY</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {formatVND(
                        (overview?.paymentMethodRevenues?.vnpay || 0) +
                          (overview?.paymentMethodRevenues?.bank_transfer || 0)
                      )}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F3F0E9] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{
                        width: `${
                          overview && overview.totalOrderRevenue > 0
                            ? Math.round(
                                (((overview.paymentMethodRevenues?.vnpay || 0) +
                                  (overview.paymentMethodRevenues?.bank_transfer || 0)) /
                                  overview.totalOrderRevenue) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* 2. Tiền mặt tại quầy Showroom */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-slate-600 dark:text-stone-300">
                    <span className="flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faMoneyBillWave} className="text-emerald-700 dark:text-emerald-400" />
                      <span>Tiền Mặt Tại Két Quầy</span>
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatVND(overview?.paymentMethodRevenues?.cash || 0)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F3F0E9] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{
                        width: `${
                          overview && overview.totalOrderRevenue > 0
                            ? Math.round(
                                ((overview.paymentMethodRevenues?.cash || 0) /
                                  overview.totalOrderRevenue) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* 3. Thu hộ khi giao hàng (COD) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-slate-600 dark:text-stone-300">
                    <span className="flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faReceipt} className="text-amber-700 dark:text-amber-400" />
                      <span>Thu Hộ COD Khi Giao Hàng</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {formatVND(overview?.paymentMethodRevenues?.cod || 0)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F3F0E9] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{
                        width: `${
                          overview && overview.totalOrderRevenue > 0
                            ? Math.round(
                                ((overview.paymentMethodRevenues?.cod || 0) /
                                  overview.totalOrderRevenue) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-stone-400 space-y-1">
              <div className="flex justify-between">
                <span>Ưu đãi Voucher đã chi:</span>
                <span className="font-mono text-rose-700 dark:text-rose-400 font-semibold">
                  -{formatVND(overview?.totalDiscounts)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Tổng lượt ca thu ngân:</span>
                <span className="font-mono text-slate-900 dark:text-white">
                  {overview?.activeOrdersCount} lượt bán
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            4. ⭐ TRỌNG TÂM: ĐỀ XUẤT CÁC SẢN PHẨM ĐƯỢC ƯA CHUỘNG & CHIẾN LƯỢC KHO
        ========================================================================= */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <FontAwesomeIcon icon={faCrown} className="text-[#9a741e] dark:text-[#d4af37]" />
                <span>Đề Xuất Các Sản Phẩm Được Ưa Chuộng & Chiến Lược Hàng Tồn</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-stone-400 mt-0.5">
                Thuật toán thông minh phân tích tốc độ bán ra và số lượng Serial khả dụng để đưa ra khuyến nghị
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
              AI Merchandising Insights
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Box 1: Sản Phẩm Ngôi Sao */}
            <div className="luxury-card p-4 rounded-2xl bg-[#09150e] border border-emerald-500/30 shadow-lg space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <span className="flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faCrown} />
                  SẢN PHẨM NGÔI SAO
                </span>
                <span className="text-[10px] bg-emerald-500/20 px-2 py-0.5 rounded text-emerald-700 dark:text-emerald-300">
                  Best Velocity
                </span>
              </div>

              {recommendations?.starProducts && recommendations.starProducts.length > 0 ? (
                recommendations.starProducts.map((p) => (
                  <div key={p.productId} className="p-2.5 rounded-xl bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-stone-400 font-mono">
                      <span>Đã bán: <strong className="text-emerald-700 dark:text-emerald-400">{p.totalSold}</strong> chiếc</span>
                      <span>Kho: {p.availableStock}</span>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                      {p.recommendation}
                    </p>
                  </div>
                ))
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-stone-500 italic p-3 text-center">
                  Chưa có sản phẩm đạt tiêu chuẩn ngôi sao trong kỳ
                </div>
              )}
            </div>

            {/* Box 2: Cảnh Báo Cháy Hàng */}
            <div className="luxury-card p-4 rounded-2xl bg-[#150e09] border border-amber-500/30 shadow-lg space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-400">
                <span className="flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                  CẢNH BÁO CHÁY HÀNG
                </span>
                <span className="text-[10px] bg-amber-500/20 px-2 py-0.5 rounded text-amber-700 dark:text-amber-300">
                  Stockout Alert
                </span>
              </div>

              {recommendations?.lowStockAlerts && recommendations.lowStockAlerts.length > 0 ? (
                recommendations.lowStockAlerts.map((p) => (
                  <div key={p.productId} className="p-2.5 rounded-xl bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-stone-400 font-mono">
                      <span>Đã bán: {p.totalSold}</span>
                      <span className="text-amber-700 dark:text-amber-400 font-bold">Chỉ còn: {p.availableStock} máy</span>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                      {p.recommendation}
                    </p>
                  </div>
                ))
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-stone-500 italic p-3 text-center">
                  Kho hàng đang ổn định, không có cỗ máy nào sắp cháy hàng
                </div>
              )}
            </div>

            {/* Box 3: Cơ Hội Tiềm Năng */}
            <div className="luxury-card p-4 rounded-2xl bg-[#0f0c18] border border-purple-500/30 shadow-lg space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-purple-400">
                <span className="flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faLightbulb} />
                  TIỀM NĂNG TĂNG TRƯỞNG
                </span>
                <span className="text-[10px] bg-purple-500/20 px-2 py-0.5 rounded text-purple-300">
                  High Margin
                </span>
              </div>

              {recommendations?.trendingProducts && recommendations.trendingProducts.length > 0 ? (
                recommendations.trendingProducts.map((p) => (
                  <div key={p.productId} className="p-2.5 rounded-xl bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-stone-400 font-mono">
                      <span className="text-[#9a741e] dark:text-[#d4af37]">{formatVND(p.price)}</span>
                      <span>Đã bán: {p.totalSold}</span>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                      {p.recommendation}
                    </p>
                  </div>
                ))
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-stone-500 italic p-3 text-center">
                  Tiếp tục theo dõi các dòng máy cao cấp mới
                </div>
              )}
            </div>

            {/* Box 4: Cảnh Báo Tồn Kho Lâu Ngày */}
            <div className="luxury-card p-4 rounded-2xl bg-[#0a0f14] border border-blue-500/30 shadow-lg space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-blue-400">
                <span className="flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faBoxArchive} />
                  CẢNH BÁO TỒN KHO LÂU
                </span>
                <span className="text-[10px] bg-blue-500/20 px-2 py-0.5 rounded text-blue-300">
                  Slow-moving
                </span>
              </div>

              {recommendations?.slowMovingProducts && recommendations.slowMovingProducts.length > 0 ? (
                recommendations.slowMovingProducts.map((p) => (
                  <div key={p.productId} className="p-2.5 rounded-xl bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-stone-400 font-mono">
                      <span>Đọng kho: <strong className="text-blue-300">{p.availableStock}</strong> chiếc</span>
                      <span className="text-rose-700 dark:text-rose-400">0 đơn bán</span>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                      {p.recommendation}
                    </p>
                  </div>
                ))
              ) : (
                <div className="text-[11px] text-slate-500 dark:text-stone-500 italic p-3 text-center">
                  Không có sản phẩm nào bị đọng vốn lâu ngày
                </div>
              )}
            </div>
          </div>
        </div>

        {/* =========================================================================
            5. BẢNG XẾP HẠNG TOP SẢN PHẨM BÁN CHẠY & TỶ TRỌNG THƯƠNG HIỆU
        ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cột 1 & 2: Bảng Xếp Hạng Top 10 Bán Chạy Nhất */}
          <div className="lg:col-span-2 luxury-card rounded-2xl bg-[#08100c] border border-slate-200 dark:border-white/[0.08] shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <FontAwesomeIcon icon={faAward} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>Bảng Xếp Hạng Cỗ Máy Được Ưa Chuộng Nhất</span>
                </h3>
                <span className="text-[11px] text-slate-600 dark:text-stone-400">
                  Thống kê theo số lượng cỗ máy đã bán và doanh thu thực nhận
                </span>
              </div>
              <Link
                href="/products"
                className="text-[11px] text-[#9a741e] dark:text-[#d4af37] hover:underline flex items-center gap-1"
              >
                <span>Xem Kho Đồng Hồ</span>
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Hạng</th>
                    <th className="py-3 px-4">Tên Cỗ Máy</th>
                    <th className="py-3 px-4">Hãng & Phân Loại</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Giá Bán</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Đã Bán</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Tổng Doanh Thu</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Tồn Kho</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                  {topBestSellers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-stone-500 italic">
                        Chưa có dữ liệu giao dịch trong khoảng thời gian đã chọn
                      </td>
                    </tr>
                  ) : (
                    topBestSellers.map((item, idx) => (
                      <tr key={item.productId} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                        {/* Hạng */}
                        <td className="py-3 px-4 text-center">
                          {idx === 0 ? (
                            <span className="w-6 h-6 rounded-full bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] font-bold inline-flex items-center justify-center border border-[#d4af37]/40 text-xs">
                              1
                            </span>
                          ) : idx === 1 ? (
                            <span className="w-6 h-6 rounded-full bg-slate-300/20 text-slate-200 font-bold inline-flex items-center justify-center border border-slate-300/40 text-xs">
                              2
                            </span>
                          ) : idx === 2 ? (
                            <span className="w-6 h-6 rounded-full bg-amber-700/20 text-amber-500 font-bold inline-flex items-center justify-center border border-amber-700/40 text-xs">
                              3
                            </span>
                          ) : (
                            <span className="font-mono text-slate-500 dark:text-stone-500">{idx + 1}</span>
                          )}
                        </td>

                        {/* Tên */}
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2.5">
                            {item.imageUrl && (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-white/[0.08]"
                              />
                            )}
                            <span className="line-clamp-1">{item.name}</span>
                          </div>
                        </td>

                        {/* Hãng */}
                        <td className="py-3 px-4 text-slate-600 dark:text-stone-400">
                          <div>{item.brandName}</div>
                          <div className="text-[10px] text-slate-500 dark:text-stone-500">{item.categoryName}</div>
                        </td>

                        {/* Giá */}
                        <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-stone-300 whitespace-nowrap">
                          {formatVND(item.price)}
                        </td>

                        {/* Đã Bán */}
                        <td className="py-3 px-4 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {item.totalSold} chiếc
                        </td>

                        {/* Tổng Doanh Thu */}
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#9a741e] dark:text-[#d4af37] whitespace-nowrap">
                          {formatVND(item.totalRevenue)}
                        </td>

                        {/* Tồn Kho */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center whitespace-nowrap px-2.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                              item.availableStock > 2
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                : item.availableStock > 0
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {item.availableStock} máy
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cột 3: Tỷ Trọng Thị Phần Doanh Thu Theo Hãng */}
          <div className="luxury-card rounded-2xl bg-[#08100c] border border-slate-200 dark:border-white/[0.08] shadow-xl p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-white/[0.08] pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <FontAwesomeIcon icon={faTag} className="text-[#9a741e] dark:text-[#d4af37]" />
                <span>Thị Phần Doanh Thu Theo Hãng</span>
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                Đóng góp doanh số của từng thương hiệu vào tổng doanh thu
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              {brandDistribution.length === 0 ? (
                <div className="text-center text-slate-500 dark:text-stone-500 italic py-6">
                  Chưa có dữ liệu thương hiệu
                </div>
              ) : (
                brandDistribution.slice(0, 7).map((b) => (
                  <div key={b.brandId} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{b.brandName}</span>
                      <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-bold">
                        {formatVND(b.brandRevenue)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-stone-400">
                      <div className="flex-1 h-1.5 rounded-full bg-[#F3F0E9] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-[#d4af37] rounded-full"
                          style={{ width: `${Math.max(5, b.percentage)}%` }}
                        />
                      </div>
                      <span className="font-mono text-slate-600 dark:text-stone-300 w-10 text-right">
                        {b.percentage}%
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

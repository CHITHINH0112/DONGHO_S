'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import apiClient from '@/lib/axios';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCreditCard,
  faMagnifyingGlass,
  faArrowsRotate,
  faArrowUpRightFromSquare,
  faCircleCheck,
  faBan,
  faCalendarDays,
  faReceipt,
  faChevronLeft,
  faChevronRight,
  faMoneyBillWave,
} from '@fortawesome/free-solid-svg-icons';

interface VnpayTransactionItem {
  id: number;
  orderId: number | null;
  orderReturnId: number | null;
  shiftId: number | null;
  transactionType: 'in' | 'out';
  paymentMethod: string;
  amount: string | number;
  referenceCode: string | null;
  note: string | null;
  createdAt: string;
  order?: {
    id: number;
    orderCode: string;
    tongTienDonHang: string | number;
    paymentStatus: string;
    orderStatus: string;
    banOnlineHoacOffline: string;
    shippingAddressSnapshot?: {
      fullName?: string;
      phone?: string;
    } | null;
    user?: {
      id: number;
      name: string;
      phone: string;
      email: string;
    } | null;
  } | null;
  processor?: {
    id: number;
    name: string;
    staffCode: string;
  } | null;
}

interface SummaryData {
  totalInAmount: number;
  totalOutAmount: number;
  netAmount: number;
  totalCount: number;
  completedOrderAmount: number;
  cancelledOrderAmount: number;
}

export default function VnpayManagementPage() {
  const [transactions, setTransactions] = useState<VnpayTransactionItem[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    totalInAmount: 0,
    totalOutAmount: 0,
    netAmount: 0,
    totalCount: 0,
    completedOrderAmount: 0,
    cancelledOrderAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [channel, setChannel] = useState('all');
  const [orderStatus, setOrderStatus] = useState('all');
  const [amountRange, setAmountRange] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [todayStr, setTodayStr] = useState('');

  useEffect(() => {
    const d = new Date();
    setTodayStr(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    );
  }, []);

  const formatVND = (amount: number | string | null | undefined) => {
    return Number(amount || 0).toLocaleString('vi-VN') + ' ₫';
  };

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/payment/vnpay/transactions', {
        params: {
          search: search.trim() || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          channel: channel !== 'all' ? channel : undefined,
          orderStatus: orderStatus !== 'all' ? orderStatus : undefined,
          amountRange: amountRange !== 'all' ? amountRange : undefined,
          sortBy: sortBy !== 'newest' ? sortBy : undefined,
          page,
          limit: 12,
        },
      });
      if (res.data?.success) {
        setTransactions(res.data.data || []);
        const summaryData = res.data.meta?.summary || res.data.summary;
        const paginationData = res.data.meta?.pagination || res.data.pagination;
        setSummary(
          summaryData || {
            totalInAmount: 0,
            totalOutAmount: 0,
            netAmount: 0,
            totalCount: 0,
            completedOrderAmount: 0,
            cancelledOrderAmount: 0,
          }
        );
        setTotalPages(paginationData?.totalPages || 1);
      }
    } catch (err) {
      console.error('Lỗi tải giao dịch VNPay:', err);
    } finally {
      setLoading(false);
    }
  }, [search, fromDate, toDate, channel, orderStatus, amountRange, sortBy, page]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useRealtimeSync(['orders', 'shifts', 'returns'], () => {
    fetchTransactions();
  });

  const handleResetFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    setChannel('all');
    setOrderStatus('all');
    setAmountRange('all');
    setSortBy('newest');
    setPage(1);
  };

  return (
    <AdminShell
      title="Quản Lý & Đối Soát Thanh Toán VNPay"
      subtitle="Theo dõi toàn bộ mã giao dịch VNPay (vnp_TransactionNo), trạng thái đơn và đối soát với cổng MerchantV2"
    >
      <div className="space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="luxury-card p-5 rounded-xl border border-[#d4af37]/25 bg-white dark:bg-[#08100c]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-stone-400">
                Tổng Giao Dịch VNPay Thành Công
              </span>
              <span className="w-8 h-8 rounded-lg bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center text-xs">
                <FontAwesomeIcon icon={faMoneyBillWave} />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold font-mono text-[#9a741e] dark:text-[#d4af37]">
              {formatVND(summary.totalInAmount)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-stone-400">
              {summary.totalCount} giao dịch khớp bộ lọc
            </div>
          </div>

          <div className="luxury-card p-5 rounded-xl border border-emerald-500/25 bg-white dark:bg-[#08100c]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-stone-400">
                Đơn Hợp Lệ / Đã Hoàn Tất
              </span>
              <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs">
                <FontAwesomeIcon icon={faCircleCheck} />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {formatVND(summary.completedOrderAmount)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-stone-400">
              Đã xác thực chữ ký HMAC-SHA512
            </div>
          </div>

          <div className="luxury-card p-5 rounded-xl border border-rose-500/25 bg-white dark:bg-[#08100c]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-stone-400">
                GD Thuộc Đơn Đã Hủy Sau TT
              </span>
              <span className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center text-xs">
                <FontAwesomeIcon icon={faBan} />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold font-mono text-rose-600 dark:text-rose-400">
              {formatVND(summary.cancelledOrderAmount)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-stone-400">
              Khách đã trả VNPay trước khi hủy đơn
            </div>
          </div>

          <div className="luxury-card p-5 rounded-xl border border-sky-500/25 bg-white dark:bg-[#08100c] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-stone-400">
                Cổng VNPay MerchantV2 (Sandbox)
              </span>
              <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs">
                <FontAwesomeIcon icon={faCreditCard} />
              </span>
            </div>
            <a
              href="https://sandbox.vnpayment.vn/merchantv2/Transaction/PaymentSearch.htm"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition"
            >
              <span>Mở Cổng VNPay Đối Soát</span>
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[11px]" />
            </a>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="luxury-card p-4 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              Tìm theo Mã GD VNPay, Mã Đơn, Tên / SĐT Khách
            </label>
            <div className="relative">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="VD: 15766519 hoặc ORD-2026-4783..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              <FontAwesomeIcon icon={faCalendarDays} className="mr-1" />
              Từ ngày
            </label>
            <input
              type="date"
              value={fromDate}
              max={toDate && toDate < todayStr ? toDate : todayStr}
              onChange={(e) => {
                let val = e.target.value;
                if (val && val > todayStr) val = todayStr;
                if (val && toDate && val > toDate) setToDate(val);
                setFromDate(val);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              <FontAwesomeIcon icon={faCalendarDays} className="mr-1" />
              Đến ngày
            </label>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              max={todayStr}
              onChange={(e) => {
                let val = e.target.value;
                if (val && val > todayStr) val = todayStr;
                if (val && fromDate && val < fromDate) val = fromDate;
                setToDate(val);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37]"
            />
          </div>



          <div>
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              Trạng thái đơn
            </label>
            <select
              value={orderStatus}
              onChange={(e) => {
                setOrderStatus(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="completed">Hoàn tất</option>
              <option value="shipping">Đang giao</option>
              <option value="packing">Đang đóng gói</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="pending">Chờ xử lý</option>
              <option value="cancelled">Đơn đã hủy</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              Khoảng tiền
            </label>
            <select
              value={amountRange}
              onChange={(e) => {
                setAmountRange(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              <option value="all">Tất cả mức tiền</option>
              <option value="under-10m">Dưới 10 triệu</option>
              <option value="10m-30m">10 – 30 triệu</option>
              <option value="above-30m">Trên 30 triệu</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-stone-400 mb-1">
              Sắp xếp
            </label>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              <option value="newest">Mới nhất</option>
              <option value="amount-desc">Số tiền: Cao → Thấp</option>
              <option value="amount-asc">Số tiền: Thấp → Cao</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#F3F0E9] dark:bg-white/[0.05] text-slate-700 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] hover:border-[#d4af37]/40 transition cursor-pointer"
          >
            Xóa lọc
          </button>

          <button
            type="button"
            onClick={fetchTransactions}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 hover:bg-[#d4af37]/25 transition flex items-center gap-1.5 cursor-pointer"
          >
            <FontAwesomeIcon icon={faArrowsRotate} className={loading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>

        {/* Transactions Table */}
        <div className="luxury-card rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F4EC] dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/[0.08] text-[10px] uppercase tracking-wider text-slate-600 dark:text-stone-400">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mã GD VNPay</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mã Đơn Hàng</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Khách Hàng</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Kênh</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Số Tiền</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-center">Trạng Thái Đơn</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Thời Gian GD</th>
                  <th className="py-3.5 px-4">Ghi Chú Đối Soát</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/[0.05]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-stone-400">
                      <FontAwesomeIcon icon={faArrowsRotate} className="animate-spin text-lg text-[#d4af37] mb-2 block mx-auto" />
                      Đang tải dữ liệu giao dịch VNPay...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-stone-500 italic">
                      Không có giao dịch VNPay nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => {
                    const customerName =
                      tx.order?.user?.name || tx.order?.shippingAddressSnapshot?.fullName || 'Khách tại quầy';
                    const customerPhone =
                      tx.order?.user?.phone || tx.order?.shippingAddressSnapshot?.phone || '';
                    const isCancelled = tx.order?.orderStatus === 'cancelled';

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                          {tx.referenceCode || `TX-${tx.id}`}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono font-semibold text-slate-900 dark:text-white">
                          <span className="inline-flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faReceipt} className="text-[10px] text-slate-400" />
                            #{tx.order?.orderCode || tx.orderId || '—'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900 dark:text-stone-200">{customerName}</div>
                          {customerPhone && (
                            <div className="text-[10px] font-mono text-slate-500 dark:text-stone-400">
                              {customerPhone}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-stone-300">
                            {tx.order?.banOnlineHoacOffline === 'offline' ? 'POS Quầy' : 'Online'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                          {tx.transactionType === 'in' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-center">
                          {isCancelled ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                              Đơn đã hủy
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                              {tx.order?.orderStatus || 'paid'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-stone-400">
                          {new Date(tx.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3.5 px-4 text-[11px] text-slate-600 dark:text-stone-300 max-w-xs truncate">
                          {tx.note || '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-stone-400">
                Trang {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] disabled:opacity-40 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faChevronLeft} />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] disabled:opacity-40 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faChevronRight} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}

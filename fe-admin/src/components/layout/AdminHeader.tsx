'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useAdminRealtime, useRealtimeSync } from '@/context/AdminRealtimeContext';
import { useAdminTheme } from '@/context/AdminThemeContext';
import {
  faBars,
  faPlus,
  faBell,
  faRotate,
  faBuildingColumns,
  faClock,
  faBoxesStacked,
  faTriangleExclamation,
  faBan,
  faCircleCheck,
  faArrowRight,
  faBarcode,
  faTruckFast,
  faMoneyBillWave,
  faSun,
  faMoon,
  faCheckDouble,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';

// Dành cho Admin: Cảnh báo sự cố (Lỗi / Thiếu)
interface SerialAlert {
  id: number;
  serialNumber: string;
  status: 'defective' | 'missing_on_import' | string;
  note: string | null;
  warehouseConfirmedById: number | null;
  warehouseConfirmedAt: string | null;
  variant?: {
    id: number;
    sku: string;
    product?: {
      id: number;
      name: string;
      slug: string;
      imageUrl?: string;
    };
  };
  warehouseStaff?: {
    id: number;
    name: string;
    staffCode: string;
    email: string;
  };
}

// Dành cho Nhân viên kho: Lô hàng mới chờ kiểm tra
interface PendingSerialCheck {
  id: number;
  serialNumber: string;
  status: string;
  itemCondition?: string;
  location?: string;
  note: string | null;
  adminApprovedAt: string | null;
  variant?: {
    id: number;
    sku: string;
    product?: {
      id: number;
      name: string;
      slug: string;
      imageUrl?: string;
    };
  };
  importedBy?: {
    id: number;
    name: string;
    staffCode?: string;
  };
}

interface AdminHeaderProps {
  onToggleSidebar: () => void;
  isSidebarOpen?: boolean;
  title?: string;
  subtitle?: string;
}

export default function AdminHeader({
  onToggleSidebar,
  isSidebarOpen = true,
  title = 'Bảng Điều Khiển Tổng Quan',
  subtitle = 'Trung tâm vận hành & quản trị chuỗi đồng hồ xa xỉ',
}: AdminHeaderProps) {
  const { admin } = useAdminAuth();
  const { theme, toggleTheme } = useAdminTheme();
  const isAdmin = admin?.role === 'admin' || admin?.position === 'manager';
  const isWarehouse = admin?.position === 'warehouse';
  const isSales = admin?.position === 'sales';
  const isTechnician = admin?.position === 'technician';
  const { status: realtimeStatus } = useAdminRealtime();
  const [currentTime, setCurrentTime] = useState<string>('');

  // Thông báo theo vai trò
  const [alerts, setAlerts] = useState<SerialAlert[]>([]);
  const [pendingChecks, setPendingChecks] = useState<PendingSerialCheck[]>([]);
  const [shiftDiscrepancy, setShiftDiscrepancy] = useState<any>(null);
  const [posPendingHandovers, setPosPendingHandovers] = useState<any[]>([]);
  const [posPendingReturns, setPosPendingReturns] = useState<any[]>([]);
  const [posShowroomChecks, setPosShowroomChecks] = useState<any[]>([]);
  const [unpaidServiceTickets, setUnpaidServiceTickets] = useState<any[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);
  const [loadingNotif, setLoadingNotif] = useState<boolean>(false);
  const [readNotifKeys, setReadNotifKeys] = useState<string[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);

  const readStorageKey = admin?.id
    ? `bru_admin_read_notifs_${admin.id}`
    : admin?.position
    ? `bru_admin_read_notifs_${admin.position}`
    : null;

  useEffect(() => {
    if (!readStorageKey || typeof window === 'undefined') {
      setReadNotifKeys([]);
      return;
    }
    try {
      const saved = localStorage.getItem(readStorageKey);
      setReadNotifKeys(saved ? JSON.parse(saved) : []);
    } catch {
      setReadNotifKeys([]);
    }
  }, [readStorageKey]);

  // Đồng hồ hệ thống thời gian thực
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Tải danh sách thông báo tương ứng với vai trò
  const fetchNotifications = async () => {
    if (!admin) return;
    try {
      setLoadingNotif(true);

      if (isWarehouse) {
        // Phía Kho: Lấy danh sách serial đang chờ kiểm tra thực tế, yêu cầu xuất quầy & thu hồi quầy POS
        const [pendingRes, posRes, posReturnRes] = await Promise.all([
          apiClient.get('/serials/pending-check').catch(() => ({ data: { data: [] } })),
          apiClient.get('/serials/pos-pending-handovers').catch(() => ({ data: { data: [] } })),
          apiClient.get('/serials/pos-pending-returns').catch(() => ({ data: { data: [] } })),
        ]);
        if (pendingRes.data?.success) setPendingChecks(pendingRes.data.data || []);
        if (posRes.data?.success) setPosPendingHandovers(posRes.data.data || []);
        if (posReturnRes.data?.success) setPosPendingReturns(posReturnRes.data.data || []);
      } else if (isAdmin) {
        // Phía Admin: Lấy danh sách sự cố kho & kiểm tra ca đang lệch tiền
        const [alertsRes, currentShiftRes] = await Promise.all([
          apiClient.get('/serials/alerts').catch(() => ({ data: { data: [] } })),
          apiClient.get('/shifts/current').catch(() => ({ data: { data: null } })),
        ]);
        if (alertsRes.data?.success) setAlerts(alertsRes.data.data || []);
        const shiftData = currentShiftRes.data?.data?.shift;
        if (shiftData && shiftData.openingCashStatus === 'discrepancy') {
          setShiftDiscrepancy(shiftData);
        } else {
          setShiftDiscrepancy(null);
        }
      } else if (isSales) {
        // Phía Thu ngân / Sales: Lấy danh sách đồng hồ kho đã mang ra quầy đang chờ đối soát
        const res = await apiClient.get('/serials/pos-showroom-pending-checks').catch(() => ({ data: { data: [] } }));
        if (res.data?.success) setPosShowroomChecks(res.data.data || []);
      }

      // Phía Thu ngân / Admin: Tải danh sách phiếu dịch vụ kỹ thuật thợ chuyển sang chờ thu tiền
      if (isAdmin || isSales) {
        try {
          const ticketsRes = await apiClient.get('/service-tickets?paymentStatus=unpaid').catch(() => ({ data: { data: [] } }));
          const unpaid = (ticketsRes.data?.data || []).filter((t: any) => Number(t.finalAmount) > 0 && t.status !== 'cancelled');
          setUnpaidServiceTickets(unpaid);
        } catch {
          setUnpaidServiceTickets([]);
        }
      }
    } catch {
      // Bỏ qua lỗi gián đoạn mạng
    } finally {
      setLoadingNotif(false);
    }
  };

  useEffect(() => {
    if (admin) {
      fetchNotifications();
      // Fallback polling mỗi 120 giây (cơ chế chính đã dùng SSE Realtime)
      const interval = setInterval(fetchNotifications, 120000);
      return () => clearInterval(interval);
    }
  }, [admin, isWarehouse, isAdmin, isSales]);

  // Đồng bộ ngay thông báo khi có sự kiện liên quan tới Kho / Quầy POS / Ca / Bảo hành
  useRealtimeSync(['inventory', 'orders', 'returns', 'shifts', 'warranties', 'services'], () => {
    if (admin) fetchNotifications();
  }, { debounceMs: 350, enabled: Boolean(admin) });

  // Đóng popover thông báo khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  };

  const notifCount = isWarehouse
    ? pendingChecks.length + posPendingHandovers.length + posPendingReturns.length
    : isAdmin
    ? alerts.length + (shiftDiscrepancy ? 1 : 0) + unpaidServiceTickets.length
    : isSales
    ? posShowroomChecks.length + unpaidServiceTickets.length
    : 0;

  const currentNotifKeys = useMemo(() => {
    if (isWarehouse) {
      return [
        ...pendingChecks.map((p) => `wh-check-${p.id}`),
        ...posPendingHandovers.map((h) => `wh-pos-${h.id}`),
        ...posPendingReturns.map((r) => `wh-ret-${r.id}`),
      ];
    }
    if (isAdmin) {
      return [
        ...alerts.map((a) => `adm-alert-${a.id}`),
        ...(shiftDiscrepancy ? [`adm-shift-${shiftDiscrepancy.id}`] : []),
        ...unpaidServiceTickets.map((t) => `adm-ticket-${t.id}`),
      ];
    }
    if (isSales) {
      return [
        ...posShowroomChecks.map((c) => `sale-pos-${c.id}`),
        ...unpaidServiceTickets.map((t) => `sale-ticket-${t.id}`),
      ];
    }
    return [];
  }, [isWarehouse, isAdmin, isSales, pendingChecks, posPendingHandovers, posPendingReturns, alerts, shiftDiscrepancy, unpaidServiceTickets, posShowroomChecks]);

  const unreadNotifCount = useMemo(
    () => currentNotifKeys.filter((k) => !readNotifKeys.includes(k)).length,
    [currentNotifKeys, readNotifKeys]
  );

  const handleMarkAllAsRead = () => {
    if (currentNotifKeys.length === 0) return;
    const merged = Array.from(new Set([...readNotifKeys, ...currentNotifKeys]));
    setReadNotifKeys(merged);
    if (readStorageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  return (
    <header className="sticky top-0 z-30 min-h-[5rem] h-auto py-3 bg-white/90 dark:bg-[#070e0a]/85 backdrop-blur-md border-b border-slate-200 dark:border-[#d4af37]/15 px-4 lg:px-8 flex items-center justify-between gap-4 transition-colors duration-300">
      {/* Left: Mobile hamburger + Page Title */}
      <div className="flex items-center gap-3.5 min-w-0 flex-1 mr-2">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-lg text-slate-600 dark:text-stone-300 hover:text-[#9a741e] dark:hover:text-[#d4af37] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-transparent hover:border-[#b38f28]/35 dark:hover:border-[#d4af37]/35 transition-all shrink-0 cursor-pointer"
          title={isSidebarOpen ? 'Ẩn thanh phân hệ (Thu gọn)' : 'Hiện thanh phân hệ (Mở rộng)'}
        >
          <FontAwesomeIcon icon={faBars} className="text-base text-[#9a741e] dark:text-[#d4af37]" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="text-sm lg:text-base font-semibold text-slate-900 dark:text-stone-100 tracking-wide truncate" title={title}>
            {title}
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-stone-400 hidden sm:block font-light truncate max-w-2xl" title={subtitle}>
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right Controls: Quick Action + Time + Theme + Notifications */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Realtime Stream Status Indicator */}
        <div
          title={
            realtimeStatus === 'connected'
              ? 'Đã kết nối đồng bộ Realtime giữa các bộ phận'
              : realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting'
              ? 'Đang kết nối lại kênh Realtime...'
              : 'Mất kết nối Realtime'
          }
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F3F0E9] dark:bg-[#0c1611]/70 border border-slate-200 dark:border-white/[0.06] text-[10px] font-mono"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              realtimeStatus === 'connected'
                ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                : realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting'
                ? 'bg-amber-500 dark:bg-amber-400 animate-pulse'
                : 'bg-rose-500 dark:bg-rose-400'
            }`}
          />
          <span
            className={
              realtimeStatus === 'connected'
                ? 'text-emerald-700 dark:text-emerald-300'
                : realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting'
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-rose-700 dark:text-rose-300'
            }
          >
            {realtimeStatus === 'connected' ? 'LIVE' : realtimeStatus === 'disconnected' ? 'OFFLINE' : 'SYNC...'}
          </span>
        </div>

        {/* Live Clock & Boutique Location */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-[#0c1611]/70 border border-slate-200 dark:border-white/[0.06] text-xs text-slate-700 dark:text-stone-300">
          <FontAwesomeIcon icon={faBuildingColumns} className="text-[#9a741e] dark:text-[#d4af37] text-[11px]" />
          <span>Showroom Sài Gòn</span>
          <span className="text-slate-400 dark:text-stone-400">•</span>
          <FontAwesomeIcon icon={faClock} className="text-[#006039] dark:text-emerald-400 text-[11px]" />
          <span className="font-mono text-slate-900 dark:text-stone-200 font-medium">
            {currentTime || '15:30:00'}
          </span>
        </div>

        {/* Light / Dark Mode Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối'}
          aria-label={theme === 'dark' ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối'}
          className="p-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#e8e3d8] dark:hover:bg-white/[0.1] border border-slate-200 dark:border-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] transition-colors cursor-pointer"
        >
          <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} className="text-sm w-4 h-4" />
        </button>

        {/* Quick Refresh */}
        <button
          onClick={fetchNotifications}
          title="Làm mới thông báo & dữ liệu"
          className="p-2 rounded-lg text-slate-600 dark:text-stone-300 hover:text-[#9a741e] dark:hover:text-[#d4af37] hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <FontAwesomeIcon
            icon={faRotate}
            className={`text-sm ${loadingNotif ? 'animate-spin text-[#d4af37]' : ''}`}
          />
        </button>

        {/* Notifications: Tách biệt hoàn toàn theo vai trò */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setIsNotifOpen((prev) => !prev)}
            title={
              unreadNotifCount > 0
                ? `${unreadNotifCount} thông báo chưa đọc`
                : notifCount > 0
                ? `Đã đọc tất cả (${notifCount} thông báo)`
                : 'Không có thông báo mới'
            }
            className={`relative p-2 rounded-lg transition-all cursor-pointer ${
              unreadNotifCount > 0
                ? isWarehouse
                  ? 'text-amber-300 bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                  : isSales
                  ? 'text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 hover:bg-emerald-500/25 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                  : 'text-rose-400 bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 shadow-[0_0_15px_rgba(244,63,94,0.3)]'
                : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
            }`}
          >
            <FontAwesomeIcon
              icon={faBell}
              className={`text-sm ${
                unreadNotifCount > 0
                  ? isWarehouse
                    ? 'text-amber-300'
                    : isSales
                    ? 'text-emerald-300'
                    : 'text-rose-400'
                  : ''
              }`}
            />
            {unreadNotifCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full text-[9px] font-bold shadow-md ${
                  isWarehouse
                    ? 'bg-amber-500 text-stone-900'
                    : isSales
                    ? 'bg-emerald-500 text-stone-900'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </button>

          {/* Dropdown Popover */}
          {isNotifOpen && (
            <div
              className={`absolute right-0 mt-3 w-80 sm:w-96 bg-white dark:bg-[#0c1611] rounded-xl shadow-2xl dark:shadow-[0_20px_45px_rgba(0,0,0,0.85)] z-50 overflow-hidden backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-200 border ${
                isWarehouse
                  ? 'border-amber-500/35'
                  : isSales
                  ? 'border-emerald-500/35'
                  : 'border-rose-500/30'
              }`}
            >
              {/* Header */}
              <div
                className={`p-3.5 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between ${
                  isWarehouse
                    ? 'bg-amber-50 dark:bg-gradient-to-r dark:from-amber-950/40 dark:via-[#0c1611] dark:to-[#070e0a]'
                    : isSales
                    ? 'bg-emerald-50 dark:bg-gradient-to-r dark:from-emerald-950/40 dark:via-[#0c1611] dark:to-[#070e0a]'
                    : 'bg-rose-50 dark:bg-gradient-to-r dark:from-rose-950/40 dark:via-[#0c1611] dark:to-[#070e0a]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs border ${
                      isWarehouse
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                        : isSales
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                    }`}
                  >
                    <FontAwesomeIcon
                      icon={
                        isWarehouse
                          ? faBoxesStacked
                          : isSales
                          ? faBarcode
                          : faTriangleExclamation
                      }
                    />
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-stone-100 tracking-wide uppercase">
                      {isWarehouse
                        ? 'Nhiệm Vụ Kho & Xuất Quầy POS'
                        : isSales
                        ? 'Nhiệm Vụ Thu Ngân Quầy POS'
                        : 'Trung Tâm Cảnh Báo Quản Trị'}
                    </h3>
                    <p className="text-[10px] text-slate-600 dark:text-stone-300">
                      {isWarehouse
                        ? 'Lô hàng chờ kiểm & yêu cầu đem ra quầy'
                        : isSales
                        ? 'Đồng hồ kho đã giao ra quầy chờ đối soát'
                        : 'Cảnh báo lệch quỹ ca & sự cố hàng lỗi'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      title="Đánh dấu tất cả thông báo hiện tại là đã đọc"
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-white/80 dark:bg-white/[0.08] hover:bg-[#d4af37]/20 text-slate-700 dark:text-stone-200 hover:text-[#9a741e] dark:hover:text-[#d4af37] border border-slate-300/70 dark:border-white/[0.12] flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <FontAwesomeIcon icon={faCheckDouble} className="text-[9px]" />
                      <span>Đã đọc hết</span>
                    </button>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      unreadNotifCount === 0
                        ? 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-600 dark:text-stone-400 border-slate-300/70 dark:border-white/[0.1]'
                        : isWarehouse
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40'
                        : isSales
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40'
                    }`}
                  >
                    {unreadNotifCount > 0 ? `${unreadNotifCount} chưa đọc` : `${notifCount} đã đọc`}
                  </span>
                  <button
                    onClick={fetchNotifications}
                    title="Cập nhật danh sách"
                    className="p-1.5 rounded text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors"
                  >
                    <FontAwesomeIcon
                      icon={faRotate}
                      className={`text-xs ${
                        loadingNotif
                          ? `animate-spin ${
                              isWarehouse
                                ? 'text-amber-700 dark:text-amber-400'
                                : isSales
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`
                          : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Danh sách thông báo */}
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.05]">
                {/* 1. GIAO DIỆN CHUÔNG KHO */}
                {isWarehouse && (
                  <div>
                    {/* Thu hồi máy khách không mua từ quầy POS về kho */}
                    {posPendingReturns.length > 0 && (
                      <div className="p-2.5 bg-rose-950/25 border-b border-rose-500/20">
                        <div className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 mb-1.5 flex items-center gap-1">
                          <FontAwesomeIcon icon={faBoxesStacked} />
                          <span>Thu Hồi Máy Từ Quầy POS Về Kho ({posPendingReturns.length}):</span>
                        </div>
                        {posPendingReturns.map((s) => (
                          <div key={s.id} className="p-2 mb-1.5 rounded-lg bg-white dark:bg-black/50 border border-rose-500/30 text-xs flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate text-[11px]">{s.variant?.product?.name}</p>
                              <p className="text-[10px] font-mono text-rose-700 dark:text-rose-300">Seri: {s.serialNumber}</p>
                            </div>
                            <button
                              onClick={async () => {
                                try {
                                  await apiClient.post('/serials/pos-warehouse-confirm-return', { serialId: s.id });
                                  alert(`✓ Đã nhận lại Serial ${s.serialNumber} và cất kho an toàn!`);
                                  fetchNotifications();
                                } catch (e: any) {
                                  alert(e.response?.data?.message || 'Lỗi xác nhận thu hồi');
                                }
                              }}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded text-[10px] shrink-0 cursor-pointer transition-colors"
                            >
                              Đã Cất Kho
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Yêu cầu xuất hàng ra showroom */}
                    {posPendingHandovers.length > 0 && (
                      <div className="p-2.5 bg-amber-950/25 border-b border-amber-500/20">
                        <div className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 mb-1.5 flex items-center gap-1">
                          <FontAwesomeIcon icon={faTruckFast} />
                          <span>Yêu Cầu Xuất Hàng Ra Quầy POS ({posPendingHandovers.length}):</span>
                        </div>
                        {posPendingHandovers.map((s) => (
                          <div key={s.id} className="p-2 mb-1.5 rounded-lg bg-white dark:bg-black/50 border border-amber-500/30 text-xs flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate text-[11px]">{s.variant?.product?.name}</p>
                              <p className="text-[10px] font-mono text-amber-700 dark:text-amber-300">Seri: {s.serialNumber}</p>
                            </div>
                            <button
                              onClick={async () => {
                                try {
                                  await apiClient.post('/serials/pos-warehouse-confirm', { serialId: s.id });
                                  alert(`✓ Đã xác nhận bàn giao số Seri ${s.serialNumber} ra quầy showroom!`);
                                  fetchNotifications();
                                } catch (err: any) {
                                  alert(err.response?.data?.message || 'Lỗi bàn giao');
                                }
                              }}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-black font-bold text-[10px] rounded shrink-0 transition-all cursor-pointer"
                            >
                              Đã Đưa Ra
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Lô hàng mới nhập chờ kiểm tra */}
                    {pendingChecks.length === 0 && posPendingHandovers.length === 0 ? (
                      <div className="p-6 text-center">
                        <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-base mb-2">
                          <FontAwesomeIcon icon={faCircleCheck} />
                        </div>
                        <p className="text-xs font-medium text-slate-900 dark:text-stone-200">Kho Hàng Đã Đối Soát 100%</p>
                        <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1">Hiện không có yêu cầu nào đang chờ xử lý.</p>
                      </div>
                    ) : (
                      pendingChecks.map((item) => (
                        <div key={item.id} className="p-3 hover:bg-slate-100 dark:hover:bg-white/[0.03] transition-colors flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <FontAwesomeIcon icon={faClock} className="text-[9px]" />
                              Chờ Kiểm Định Vật Lý
                            </span>
                            <span className="font-mono text-[10px] text-slate-600 dark:text-stone-400">{formatDateTime(item.adminApprovedAt)}</span>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-slate-900 dark:text-stone-100 line-clamp-1">{item.variant?.product?.name || 'Sản phẩm đồng hồ'}</p>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-600 dark:text-stone-300">
                              <FontAwesomeIcon icon={faBarcode} className="text-slate-600 dark:text-stone-400 text-[10px]" />
                              <span>Mã Serial:</span>
                              <span className="font-mono font-medium text-amber-700 dark:text-amber-200 bg-[#F3F0E9] dark:bg-white/[0.06] px-1.5 py-0.2 rounded border border-slate-200 dark:border-white/10">{item.serialNumber}</span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 2. GIAO DIỆN CHUÔNG THU NGÂN (SALES) */}
                {isSales && (
                  <div>
                    {/* Phiếu dịch vụ kỹ thuật thợ vừa chuyển sang chờ thu tiền */}
                    {unpaidServiceTickets.length > 0 && (
                      <div className="p-2.5 bg-[#d4af37]/10 border-b border-[#b38f28]/25 dark:border-[#d4af37]/20">
                        <div className="text-[10px] uppercase font-bold text-[#9a741e] dark:text-[#d4af37] mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <FontAwesomeIcon icon={faMoneyBillWave} />
                            <span>Phiếu Sửa Chữa Chờ Thu Tiền ({unpaidServiceTickets.length}):</span>
                          </span>
                          <Link
                            href="/warranties?tab=tickets&paymentStatus=unpaid"
                            onClick={() => setIsNotifOpen(false)}
                            className="text-[10px] text-[#9a741e] dark:text-[#d4af37] underline hover:text-slate-900 dark:hover:text-white"
                          >
                            Xem tất cả →
                          </Link>
                        </div>
                        {unpaidServiceTickets.slice(0, 3).map((t) => (
                          <div key={t.id} className="p-2 mb-1.5 rounded-lg bg-white dark:bg-black/60 border border-[#d4af37]/25 text-xs flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate text-[11px]">#{t.ticketCode} - {t.customerName}</p>
                              <p className="text-[10px] font-mono text-[#9a741e] dark:text-[#d4af37]">Cần thu: {Number(t.finalAmount).toLocaleString('vi-VN')} ₫</p>
                            </div>
                            <Link
                              href="/warranties?tab=tickets&paymentStatus=unpaid"
                              onClick={() => setIsNotifOpen(false)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] rounded shrink-0 transition-all cursor-pointer"
                            >
                              Thu Tiền
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}

                    {posShowroomChecks.length === 0 && unpaidServiceTickets.length === 0 ? (
                      <div className="p-6 text-center">
                        <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-base mb-2">
                          <FontAwesomeIcon icon={faCircleCheck} />
                        </div>
                        <p className="text-xs font-medium text-slate-900 dark:text-stone-200">Quầy Bán Hàng Ổn Định</p>
                        <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1">Không có đồng hồ xuất quầy hay phiếu dịch vụ cần thu tiền.</p>
                      </div>
                    ) : (
                      posShowroomChecks.map((item) => (
                        <div key={item.id} className="p-3 hover:bg-slate-100 dark:hover:bg-white/[0.03] transition-colors flex flex-col gap-1.5 bg-emerald-950/20 border-b border-emerald-500/20">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
                              Kho Đã Mang Ra Quầy
                            </span>
                            <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">Showroom</span>
                          </div>
                          <div>
                            <p className="text-xs font-medium text-slate-900 dark:text-stone-100 line-clamp-1">{item.variant?.product?.name}</p>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-600 dark:text-stone-300">
                              <FontAwesomeIcon icon={faBarcode} className="text-slate-600 dark:text-stone-400 text-[10px]" />
                              <span>Mã Serial:</span>
                              <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] bg-[#F3F0E9] dark:bg-white/[0.06] px-1.5 py-0.2 rounded border border-slate-200 dark:border-white/10">{item.serialNumber}</span>
                            </div>
                            <p className="text-[10px] text-slate-600 dark:text-stone-400 italic mt-1">Vui lòng đối chiếu mã nắp máy trước khi thanh toán.</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 3. GIAO DIỆN CHUÔNG KỸ THUẬT VIÊN */}
                {isTechnician && (
                  <div className="p-6 text-center">
                    <div className="w-10 h-10 mx-auto rounded-full bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 text-base mb-2">
                      <FontAwesomeIcon icon={faCircleCheck} />
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-stone-200">Phòng Lab Kỹ Thuật & Bảo Hành</p>
                    <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1">
                      Theo dõi phiếu tiếp nhận sửa chữa và kiểm định tại mục Bảo Hành & Kỹ Thuật.
                    </p>
                  </div>
                )}

                {/* 4. GIAO DIỆN CHUÔNG ADMIN / QUẢN LÝ */}
                {!isWarehouse && !isSales && !isTechnician && (
                  <div>
                    {/* Phiếu dịch vụ kỹ thuật thợ vừa chuyển sang chờ thu tiền */}
                    {unpaidServiceTickets.length > 0 && (
                      <div className="p-2.5 bg-[#d4af37]/10 border-b border-[#b38f28]/25 dark:border-[#d4af37]/20">
                        <div className="text-[10px] uppercase font-bold text-[#9a741e] dark:text-[#d4af37] mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <FontAwesomeIcon icon={faMoneyBillWave} />
                            <span>Phiếu Sửa Chữa Chờ Thu Tiền ({unpaidServiceTickets.length}):</span>
                          </span>
                          <Link
                            href="/warranties?tab=tickets&paymentStatus=unpaid"
                            onClick={() => setIsNotifOpen(false)}
                            className="text-[10px] text-[#9a741e] dark:text-[#d4af37] underline hover:text-slate-900 dark:hover:text-white"
                          >
                            Xem tất cả →
                          </Link>
                        </div>
                        {unpaidServiceTickets.slice(0, 3).map((t) => (
                          <div key={t.id} className="p-2 mb-1.5 rounded-lg bg-white dark:bg-black/60 border border-[#d4af37]/25 text-xs flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate text-[11px]">#{t.ticketCode} - {t.customerName}</p>
                              <p className="text-[10px] font-mono text-[#9a741e] dark:text-[#d4af37]">Cần thu: {Number(t.finalAmount).toLocaleString('vi-VN')} ₫</p>
                            </div>
                            <Link
                              href="/warranties?tab=tickets&paymentStatus=unpaid"
                              onClick={() => setIsNotifOpen(false)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] rounded shrink-0 transition-all cursor-pointer"
                            >
                              Thu Tiền
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Cảnh báo khẩn lệch tiền ca thu ngân */}
                    {shiftDiscrepancy && (
                      <Link
                        href="/shifts"
                        onClick={() => setIsNotifOpen(false)}
                        className="p-3 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60 border-b border-red-500/40 flex flex-col gap-1 transition-colors block"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-red-700 dark:text-red-300">
                          <span className="flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faTriangleExclamation} className="text-red-600 dark:text-red-400" />
                            CẢNH BÁO CA #{shiftDiscrepancy.id} LỆCH TIỀN
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/40 text-[10px]">Cần Duyệt</span>
                        </div>
                        <p className="text-[11px] text-slate-900 dark:text-stone-200 mt-0.5">
                          Thu ngân <strong>{shiftDiscrepancy.cashier?.name}</strong> báo số tiền đếm két không khớp tiền bàn giao ban đầu.
                        </p>
                        <span className="text-[10px] text-red-700 dark:text-red-400 font-semibold underline mt-1">Mở trang Ca Thu Ngân để xử lý & phê duyệt quỹ →</span>
                      </Link>
                    )}

                    {/* Cảnh báo sự cố kho (hàng lỗi / thiếu) */}
                    {alerts.length === 0 && !shiftDiscrepancy && unpaidServiceTickets.length === 0 ? (
                      <div className="p-6 text-center">
                        <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-base mb-2">
                          <FontAwesomeIcon icon={faCircleCheck} />
                        </div>
                        <p className="text-xs font-medium text-slate-900 dark:text-stone-200">Hệ Thống Đang Vận Hành Ổn Định</p>
                        <p className="text-[11px] text-slate-600 dark:text-stone-300 mt-1">Không có ca lệch tiền hay báo cáo sự cố hàng lỗi.</p>
                      </div>
                    ) : (
                      alerts.map((alert) => {
                        const isDefective = alert.status === 'defective';
                        return (
                          <div key={alert.id} className="p-3 hover:bg-slate-100 dark:hover:bg-white/[0.03] transition-colors flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                isDefective ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              }`}>
                                <FontAwesomeIcon icon={isDefective ? faTriangleExclamation : faBan} className="text-[9px]" />
                                {isDefective ? 'Hàng Lỗi Kỹ Thuật' : 'Thiếu Khi Nhập Hàng'}
                              </span>
                              <span className="font-mono text-[10px] text-slate-600 dark:text-stone-300">{formatDateTime(alert.warehouseConfirmedAt)}</span>
                            </div>
                            <div>
                              <p className="text-xs font-medium text-slate-900 dark:text-stone-100 line-clamp-1">{alert.variant?.product?.name || 'Sản phẩm đồng hồ'}</p>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-600 dark:text-stone-300">
                                <span>Mã Serial:</span>
                                <span className="font-mono font-medium text-amber-700 dark:text-amber-200 bg-[#F3F0E9] dark:bg-white/[0.06] px-1.5 py-0.2 rounded border border-slate-200 dark:border-white/10">{alert.serialNumber}</span>
                              </div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-stone-300">
                              <p className="italic leading-relaxed text-rose-700 dark:text-rose-200/90">"{alert.note || 'Không có ghi chú thêm từ nhân viên kho'}"</p>
                              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-600 dark:text-stone-400">
                                <span>Nhân viên: <strong className="text-slate-600 dark:text-stone-300 font-normal">{alert.warehouseStaff?.name || alert.warehouseStaff?.staffCode || 'Kho'}</strong></span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Footer link */}
              <div className="p-2.5 bg-[#F3F0E9] dark:bg-[#070e0a] border-t border-slate-200 dark:border-white/[0.08] text-center">
                <Link
                  href={isWarehouse ? '/inventory' : isSales ? '/orders' : isTechnician ? '/warranties?tab=tickets' : shiftDiscrepancy ? '/shifts' : '/inventory'}
                  onClick={() => setIsNotifOpen(false)}
                  className={`inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-lg text-xs font-medium transition-all border ${
                    isWarehouse
                      ? 'text-amber-300 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30'
                      : isSales
                      ? 'text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30'
                      : isTechnician
                      ? 'text-sky-300 hover:text-sky-200 bg-sky-500/10 hover:bg-sky-500/20 border-sky-500/30'
                      : 'text-amber-300 hover:text-amber-200 bg-[#d4af37]/10 hover:bg-[#d4af37]/20 border-[#d4af37]/30'
                  }`}
                >
                  <span>
                    {isWarehouse
                      ? 'Mở Bảng Kiểm Kho & Xác Nhận'
                      : isSales
                      ? 'Mở Quầy Bán Hàng & Đơn Hàng (POS)'
                      : isTechnician
                      ? 'Mở Bảng Phiếu Kỹ Thuật & Bảo Hành'
                      : shiftDiscrepancy
                      ? 'Mở Quản Lý Ca Thu Ngân & Xử Lý Quỹ'
                      : 'Mở Bảng Quản Trị'}
                  </span>
                  <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Action Button based on position */}
        {admin?.role === 'admin' || admin?.position === 'manager' || admin?.position === 'sales' ? (
          <Link
            href="/products"
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#00844e] to-[#006039] hover:from-[#009b5c] hover:to-[#007345] text-white text-xs font-medium tracking-wide shadow-[0_4px_15px_rgba(0,132,78,0.25)] border border-emerald-400/30 transition-all cursor-pointer"
          >
            <FontAwesomeIcon icon={faPlus} className="text-xs" />
            <span className="hidden sm:inline">Kho Đồng Hồ & Mẫu</span>
          </Link>
        ) : admin?.position === 'warehouse' ? (
          <Link
            href="/inventory"
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white text-xs font-medium tracking-wide shadow-[0_4px_15px_rgba(16,185,129,0.25)] border border-emerald-400/30 transition-all"
          >
            <FontAwesomeIcon icon={faBoxesStacked} className="text-xs" />
            <span className="hidden sm:inline">Kiểm Kho & Serial</span>
          </Link>
        ) : (
          <Link
            href="/warranties?tab=tickets"
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 text-white text-xs font-medium tracking-wide shadow-[0_4px_15px_rgba(2,132,199,0.25)] border border-sky-400/30 transition-all"
          >
            <FontAwesomeIcon icon={faPlus} className="text-xs" />
            <span className="hidden sm:inline">Tiếp Nhận Sửa Chữa</span>
          </Link>
        )}
      </div>
    </header>
  );
}

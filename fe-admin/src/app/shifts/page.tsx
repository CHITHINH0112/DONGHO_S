'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCashRegister,
  faMoneyBillWave,
  faBuildingColumns,
  faCreditCard,
  faCircleCheck,
  faTriangleExclamation,
  faClock,
  faHistory,
  faUserTie,
  faPlus,
  faArrowRight,
  faXmark,
  faCoins,
  faReceipt,
  faLock,
  faCheck,
  faArrowsRotate,
  faShieldHalved,
  faCalculator,
  faCalendarDay,
  faSun,
  faMoon,
  faCartShopping,
  faMagnifyingGlass,
  faFilter,
  faEye,
  faArrowUp,
  faArrowDown,
  faSpinner,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';

interface CashierShiftData {
  id: number;
  cashierId: number;
  openedAt: string;
  closedAt: string | null;
  tienGiaoDauCa: number;
  tienPhaiCoKhiChotCa: number | null;
  tienMatDemDuocKhiChotCa: number | null;
  status: 'open' | 'closed';
  openedByAdminId: number | null;
  openingCashStatus: 'pending' | 'confirmed' | 'discrepancy';
  tienMatDemDuocKhiNhanCa: number | null;
  tienQuyDauCaSauXuLy?: number | null;
  openingConfirmedById?: number | null;
  openingConfirmedAt?: string | null;
  closedByAdminId?: number | null;
  previousShiftId: number | null;
  note: string | null;
  cashier?: { id: number; name: string; staffCode: string; position: string };
  opener?: { id: number; name: string; staffCode: string };
  openingConfirmer?: { id: number; name: string; staffCode: string };
  closer?: { id: number; name: string; staffCode: string };
  previousShift?: { id: number; cashier?: { name: string; staffCode: string } };
}

interface FinancialSummary {
  shift: CashierShiftData;
  initialCash: number;
  tienGiaoDauCa?: number;
  tienQuyDauCaSauXuLy?: number | null;
  hasDiscrepancyResolved?: boolean;
  cashIn: number;
  cashOut: number;
  netCashChange: number;
  expectedCashInDrawer: number;
  bankIn: number;
  cardIn: number;
  otherIn: number;
  totalRevenueInShift: number;
  ordersCount: number;
  orders?: any[];
  serviceTicketsCount?: number;
  serviceRevenue?: number;
  serviceTickets?: any[];
  transactions: any[];
}

interface StaffMember {
  id: number;
  name: string;
  staffCode: string;
  position: string;
  role: string;
  isActive: boolean;
}

export default function ShiftsPage() {
  const { admin } = useAdminAuth();
  const isManager = admin?.role === 'admin' || admin?.position === 'manager';

  const [activeShiftSummary, setActiveShiftSummary] = useState<FinancialSummary | null>(null);
  const [shiftHistory, setShiftHistory] = useState<CashierShiftData[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal 1: Admin Open First Shift Modal
  const [isOpenFirstShiftModal, setIsOpenFirstShiftModal] = useState(false);
  const [firstShiftCashierId, setFirstShiftCashierId] = useState<string>('');
  const [firstShiftAmount, setFirstShiftAmount] = useState<string>('30000000');
  const [firstShiftDate, setFirstShiftDate] = useState<string>('');
  const [firstShiftType, setFirstShiftType] = useState<string>('Ca 1 - Sáng (09:00 - 13:00)');
  const [firstShiftNote, setFirstShiftNote] = useState<string>('');
  const [firstShiftSubmitting, setFirstShiftSubmitting] = useState(false);
  const [todayDateStr, setTodayDateStr] = useState<string>('');
  const [tomorrowDateStr, setTomorrowDateStr] = useState<string>('');

  // Modal 2: Subsequent Shift Modal
  const [isOpenSubsequentModal, setIsOpenSubsequentModal] = useState(false);
  const [subsequentDate, setSubsequentDate] = useState<string>('');
  const [subsequentType, setSubsequentType] = useState<string>('Ca 2 - Trưa / Chiều (13:00 - 15:00)');
  const [subsequentNote, setSubsequentNote] = useState<string>('');
  const [subsequentSubmitting, setSubsequentSubmitting] = useState(false);

  // Modal 3: Cashier Count & Confirm Modal
  const [isOpenCountModal, setIsOpenCountModal] = useState(false);
  const [countedAmount, setCountedAmount] = useState<string>('');
  const [countNote, setCountNote] = useState<string>('');
  const [countSubmitting, setCountSubmitting] = useState(false);

  // Modal 4: Admin Resolve Discrepancy Modal
  const [isOpenResolveModal, setIsOpenResolveModal] = useState(false);
  const [resolvedAmount, setResolvedAmount] = useState<string>('');
  const [resolveNote, setResolveNote] = useState<string>('');
  const [resolveSubmitting, setResolveSubmitting] = useState(false);

  // Modal 5: Close Shift Modal
  const [isOpenCloseModal, setIsOpenCloseModal] = useState(false);
  const [closeCountedCash, setCloseCountedCash] = useState<string>('');
  const [closeNote, setCloseNote] = useState<string>('');
  const [closeSubmitting, setCloseSubmitting] = useState(false);

  // Detail Modal
  const [selectedShiftDetail, setSelectedShiftDetail] = useState<FinancialSummary | null>(null);
  const [loadingShiftDetail, setLoadingShiftDetail] = useState(false);

  const handleOpenShiftDetail = async (shiftId: number) => {
    setLoadingShiftDetail(true);
    try {
      const res = await apiClient.get(`/shifts/${shiftId}`);
      if (res.data?.success && res.data?.data) {
        setSelectedShiftDetail(res.data.data);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Không thể tải chi tiết dòng tiền của ca này');
    } finally {
      setLoadingShiftDetail(false);
    }
  };

  // Filter States for Shift History
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterShiftType, setFilterShiftType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const formatVND = (amount: number | string | null | undefined) => {
    if (amount === null || amount === undefined) return '0 ₫';
    return Number(amount).toLocaleString('vi-VN') + ' ₫';
  };

  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  const getShiftDisplayName = (shift?: CashierShiftData | { id?: number; note?: string | null; openedAt?: string } | null) => {
    if (!shift) return 'Ca Làm Việc';

    let caName = '';
    let isTakeover = false;
    if (shift.note) {
      const lowerNote = shift.note.toLowerCase();
      if (lowerNote.includes('tiếp quản') || lowerNote.includes('lần 2')) {
        isTakeover = true;
      }
      const match = shift.note.match(/Ca\s*\d+/i);
      if (match) {
        caName = match[0];
      }
    }

    if (!caName && shift.openedAt) {
      const hour = new Date(shift.openedAt).getHours();
      if (hour < 13) caName = 'Ca 1';
      else if (hour < 15) caName = 'Ca 2';
      else caName = 'Ca 3';
    }

    let dateStr = '';
    if (shift.openedAt) {
      dateStr = new Date(shift.openedAt).toLocaleDateString('vi-VN');
    }

    const takeoverSuffix = isTakeover ? ' (Lần 2 - Tiếp Quản)' : '';
    return `${caName || 'Ca'}${takeoverSuffix} ngày ${dateStr}`.trim();
  };

  // Helper: Kiểm tra xem ca dự định mở có phải là ca tiếp quản giữa chừng (do sale trước về sớm) hay không
  const checkIsTakeoverShift = (targetDate: string, targetType: string) => {
    if (!shiftHistory || shiftHistory.length === 0) return null;
    const dateFormatted = formatDateDisplay(targetDate);
    const caMatch = targetType.match(/Ca\s*\d+/i);
    const targetCaNum = caMatch ? caMatch[0].toLowerCase() : '';
    if (!targetCaNum) return null;

    return shiftHistory.find((s) => {
      const sDate = s.openedAt ? new Date(s.openedAt).toLocaleDateString('vi-VN') : '';
      const sName = getShiftDisplayName(s).toLowerCase();
      const isSameDate = sDate === dateFormatted || (targetDate && s.openedAt && s.openedAt.startsWith(targetDate));
      const isSameCa = sName.includes(targetCaNum) || (s.note && s.note.toLowerCase().includes(targetCaNum));
      return isSameDate && isSameCa;
    });
  };

  // Lọc danh sách lịch sử ca làm việc
  const filteredShifts = useMemo(() => {
    return shiftHistory.filter((s) => {
      // 1. Text Search (Tên nhân viên, mã nhân viên, người đóng ca, ghi chú, mã ca)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const shiftName = getShiftDisplayName(s).toLowerCase();
        const idMatch = `#${s.id}`.includes(q) || s.id.toString().includes(q);
        const cashierNameMatch = s.cashier?.name?.toLowerCase().includes(q);
        const cashierCodeMatch = s.cashier?.staffCode?.toLowerCase().includes(q);
        const closerNameMatch = s.closer?.name?.toLowerCase().includes(q);
        const closerCodeMatch = s.closer?.staffCode?.toLowerCase().includes(q);
        const noteMatch = s.note?.toLowerCase().includes(q);

        if (!idMatch && !shiftName.includes(q) && !cashierNameMatch && !cashierCodeMatch && !closerNameMatch && !closerCodeMatch && !noteMatch) {
          return false;
        }
      }

      // 2. Lọc theo ngày (theo múi giờ local)
      if (filterDate) {
        const d = s.openedAt ? new Date(s.openedAt) : null;
        const sDate = d
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          : '';
        if (sDate !== filterDate) return false;
      }

      // 3. Lọc theo loại ca
      if (filterShiftType !== 'all') {
        const sName = getShiftDisplayName(s).toLowerCase();
        const sNote = (s.note || '').toLowerCase();
        if (filterShiftType === 'ca1' && !sName.includes('ca 1')) return false;
        if (filterShiftType === 'ca2' && !sName.includes('ca 2')) return false;
        if (filterShiftType === 'ca3' && !sName.includes('ca 3')) return false;
        if (filterShiftType === 'takeover' && !sNote.includes('tiếp quản') && !sNote.includes('lần 2')) return false;
      }

      // 4. Lọc theo trạng thái ca
      if (filterStatus !== 'all') {
        if (filterStatus === 'open' && s.status !== 'open') return false;
        if (filterStatus === 'closed' && s.status !== 'closed') return false;
        if (filterStatus === 'discrepancy') {
          const isLeth =
            s.openingCashStatus === 'discrepancy' ||
            (s.tienQuyDauCaSauXuLy !== null &&
              s.tienQuyDauCaSauXuLy !== undefined &&
              Number(s.tienQuyDauCaSauXuLy) !== Number(s.tienGiaoDauCa));
          if (!isLeth) return false;
        }
        if (filterStatus === 'closing_discrepancy') {
          const hasClosingDelta =
            s.status === 'closed' &&
            s.tienPhaiCoKhiChotCa !== null &&
            s.tienPhaiCoKhiChotCa !== undefined &&
            s.tienMatDemDuocKhiChotCa !== null &&
            s.tienMatDemDuocKhiChotCa !== undefined &&
            Math.round(Number(s.tienMatDemDuocKhiChotCa)) !== Math.round(Number(s.tienPhaiCoKhiChotCa));
          if (!hasClosingDelta) return false;
        }
      }

      return true;
    });
  }, [shiftHistory, searchQuery, filterDate, filterShiftType, filterStatus]);

  const closingDiscrepancyCount = useMemo(
    () =>
      shiftHistory.filter(
        (s) =>
          s.status === 'closed' &&
          s.tienPhaiCoKhiChotCa !== null &&
          s.tienPhaiCoKhiChotCa !== undefined &&
          s.tienMatDemDuocKhiChotCa !== null &&
          s.tienMatDemDuocKhiChotCa !== undefined &&
          Math.round(Number(s.tienMatDemDuocKhiChotCa)) !== Math.round(Number(s.tienPhaiCoKhiChotCa))
      ).length,
    [shiftHistory]
  );

  const loadData = async () => {
    setRefreshing(true);
    try {
      const [currentRes, historyRes, cashiersRes] = await Promise.all([
        apiClient.get('/shifts/current').catch(() => ({ data: { data: null } })),
        apiClient.get('/shifts/history').catch(() => ({ data: { data: [] } })),
        apiClient.get('/shifts/cashiers').catch(() =>
          apiClient.get('/admin/staff').catch(() =>
            apiClient.get('/staff').catch(() => ({ data: { data: [] } }))
          )
        ),
      ]);

      setActiveShiftSummary(currentRes.data?.data || null);
      if (historyRes.data?.data) {
        setShiftHistory(historyRes.data.data);
        // Ca kế thừa: Tự động khóa ngày làm việc khớp với ngày mở ca gần nhất (local)
        if (historyRes.data.data.length > 0 && historyRes.data.data[0]?.openedAt) {
          const d = new Date(historyRes.data.data[0].openedAt);
          const inheritedDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          setSubsequentDate(inheritedDate);
        }
      }

      // Xử lý danh sách nhân sự thu ngân: Chỉ lọc nhân viên Sales (kiêm Thu ngân) hoặc Quản lý, loại bỏ Kho và Kỹ thuật
      const rawStaff = cashiersRes.data?.data || [];
      let activeStaff: StaffMember[] = Array.isArray(rawStaff)
        ? rawStaff.filter(
          (s: StaffMember) =>
            s.isActive !== false &&
            (s.position === 'sales' || s.position === 'manager' || s.role === 'admin')
        )
        : [];

      // Dự phòng an toàn nếu database chưa có nhân viên nào
      if (activeStaff.length === 0) {
        activeStaff = [
          {
            id: Number(admin?.id) || 1,
            name: admin?.name || 'Admin Watch Shop',
            staffCode: admin?.staffCode || 'AD001',
            position: admin?.position || 'manager',
            role: admin?.role || 'admin',
            isActive: true,
          },
          {
            id: 14,
            name: 'Nguyễn Thị Sale',
            staffCode: 'SALE1',
            position: 'sales',
            role: 'staff',
            isActive: true,
          },
        ];
      }

      setStaffList(activeStaff);
      setFirstShiftCashierId((prev) => (prev ? prev : String(activeStaff[0].id)));
    } catch (err: any) {
      console.error('Lỗi tải dữ liệu ca thu ngân:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date();
    const today = fmt(now);
    const tomorrow = fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    setTodayDateStr(today);
    setTomorrowDateStr(tomorrow);
    setFirstShiftDate(today);
    setSubsequentDate(today);

    // Gợi ý ca phù hợp theo giờ hoạt động:
    // Ca 1: 09:00 - 13:00 | Ca 2: 13:00 - 15:00 | Ca 3: 15:00 - 21:00
    const hour = now.getHours();
    if (hour >= 15) {
      setFirstShiftType('Ca 3 - Chiều / Tối (15:00 - 21:00)');
      setSubsequentType('Ca 3 - Chiều / Tối (15:00 - 21:00)');
    } else if (hour >= 13) {
      setFirstShiftType('Ca 2 - Trưa / Chiều (13:00 - 15:00)');
      setSubsequentType('Ca 2 - Trưa / Chiều (13:00 - 15:00)');
    } else {
      setFirstShiftType('Ca 1 - Sáng (09:00 - 13:00)');
      setSubsequentType('Ca 2 - Trưa / Chiều (13:00 - 15:00)');
    }
    loadData();
  }, []);

  useRealtimeSync(['shifts', 'orders', 'returns', 'warranties'], () => {
    loadData();
  });

  // Handler 1: Admin Open First Shift
  const handleOpenFirstShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstShiftCashierId) {
      alert('Vui lòng chọn nhân viên thu ngân phụ trách ca.');
      return;
    }
    setFirstShiftSubmitting(true);
    try {
      const selectedCashier = staffList.find((s) => String(s.id) === String(firstShiftCashierId));
      const dateFormatted = formatDateDisplay(firstShiftDate);
      const prefix = `[${firstShiftType}${dateFormatted ? ` | Ngày ${dateFormatted}` : ''}]`;
      const finalNote = firstShiftNote
        ? `${prefix} ${firstShiftNote}`
        : `${prefix} Admin bàn giao quỹ ${formatVND(firstShiftAmount)} cho thu ngân ${selectedCashier?.name || 'phụ trách'}`;

      await apiClient.post('/shifts/first-shift', {
        cashierId: Number(firstShiftCashierId),
        tienGiaoDauCa: Number(firstShiftAmount),
        shiftType: firstShiftType,
        workDate: firstShiftDate,
        note: finalNote,
      });
      setIsOpenFirstShiftModal(false);
      setFirstShiftNote('');
      await loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể mở ca đầu tiên');
    } finally {
      setFirstShiftSubmitting(false);
    }
  };

  // Handler 2: Open Subsequent Shift (Auto-Handover from previous shift, auto-binds to logged in sale)
  const handleOpenSubsequentShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubsequentSubmitting(true);
    try {
      const dateFormatted = formatDateDisplay(subsequentDate);
      const takeoverShift = checkIsTakeoverShift(subsequentDate, subsequentType);
      const isTakeover = Boolean(takeoverShift);
      const takeoverLabel = isTakeover ? ' (Lần 2 - Tiếp Quản Giữa Ca)' : '';
      const prefix = `[${subsequentType}${takeoverLabel}${dateFormatted ? ` | Ngày ${dateFormatted}` : ''}]`;
      const finalNote = subsequentNote
        ? `${prefix} ${subsequentNote}`
        : isTakeover
        ? `${prefix} Thu ngân ${admin?.name || ''} tiếp quản ca giữa chừng từ ${takeoverShift?.cashier?.name || 'ca trước'}. Kế thừa số dư bàn giao.`
        : `${prefix} Thu ngân ${admin?.name || ''} nhận bàn giao quỹ từ ca trước`;

      await apiClient.post('/shifts/subsequent-shift', {
        shiftType: subsequentType,
        workDate: subsequentDate,
        note: finalNote,
      });
      setIsOpenSubsequentModal(false);
      setSubsequentNote('');
      await loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể nhận ca tiếp theo');
    } finally {
      setSubsequentSubmitting(false);
    }
  };

  // Handler 3: Cashier Count & Confirm
  const handleConfirmCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShiftSummary) return;
    setCountSubmitting(true);
    try {
      const res = await apiClient.post(`/shifts/${activeShiftSummary.shift.id}/confirm-cash`, {
        tienMatDemDuoc: Number(countedAmount),
        note: countNote,
      });
      alert(res.data?.message || 'Đã gửi xác nhận tiền két');
      setIsOpenCountModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi xác nhận tiền');
    } finally {
      setCountSubmitting(false);
    }
  };

  // Handler 4: Admin Resolve Discrepancy
  const handleResolveDiscrepancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShiftSummary) return;
    setResolveSubmitting(true);
    try {
      await apiClient.put(`/shifts/${activeShiftSummary.shift.id}/resolve-discrepancy`, {
        approvedAmount: Number(resolvedAmount),
        resolutionNote: resolveNote,
      });
      alert('Đã xử lý và phê duyệt điều chỉnh số tiền quỹ đầu ca thành công!');
      setIsOpenResolveModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi phê duyệt sai lệch');
    } finally {
      setResolveSubmitting(false);
    }
  };

  // Handler 5: Close Shift
  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShiftSummary) return;
    setCloseSubmitting(true);
    try {
      const res = await apiClient.post(`/shifts/${activeShiftSummary.shift.id}/close`, {
        tienMatDemDuocKhiChotCa: Number(closeCountedCash),
        note: closeNote,
      });
      alert(res.data?.message || 'Chốt ca làm việc thành công');
      setIsOpenCloseModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể chốt ca');
    } finally {
      setCloseSubmitting(false);
    }
  };

  const currentShift = activeShiftSummary?.shift;
  const isAssignedCashier = Number(currentShift?.cashierId) === Number(admin?.id);
  const canActOnShift = isAssignedCashier || isManager;

  // Calculate live delta when cashier is counting opening cash
  const expectedOpeningCash = currentShift ? Number(currentShift.tienGiaoDauCa || 0) : 0;
  const countedOpeningCash = Number(countedAmount) || 0;
  const openingDelta = countedOpeningCash - expectedOpeningCash;

  // Calculate live delta when cashier is closing shift
  const expectedClosingCash = activeShiftSummary ? activeShiftSummary.expectedCashInDrawer : 0;
  const countedClosingCash = Number(closeCountedCash) || 0;
  const closingDelta = countedClosingCash - expectedClosingCash;

  return (
    <AdminShell
      title="Quản Lý Ca Thu Ngân & Dòng Tiền Két Sắt"
      subtitle="Giám sát bàn giao quỹ đầu ca, đối soát tiền mặt & phân tách thanh toán hỗn hợp (Tiền mặt + Chuyển khoản)"
    >
      <div className="space-y-6">
        {/* =========================================================================
            1. TOP ACTIONS & STATUS BAR
        ========================================================================= */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] shadow-lg">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#d4af37]/25 to-emerald-500/25 p-[1.5px] shrink-0">
              <div className="w-full h-full rounded-xl bg-[#F3F0E9] dark:bg-[#070e0a] flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
                <FontAwesomeIcon icon={faCashRegister} className="text-base" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Trung Tâm Kiểm Soát Ca & Dòng Tiền
                </h2>
                {currentShift ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    {getShiftDisplayName(currentShift)} Đang Mở (#{currentShift.id})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-stone-500/15 text-slate-600 dark:text-stone-400 border border-stone-500/30 whitespace-nowrap">
                    <FontAwesomeIcon icon={faLock} className="text-[9px]" />
                    Két Đang Khóa
                  </span>
                )}
              </div>

            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
            <button
              onClick={loadData}
              disabled={refreshing}
              className="px-3.5 py-2 bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] rounded-xl text-xs text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-2 transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faArrowsRotate} className={refreshing ? 'animate-spin text-[#9a741e] dark:text-[#d4af37]' : ''} />
              <span>Cập Nhật Dữ Liệu</span>
            </button>

            {!currentShift && (
              <>
                {isManager && (
                  <button
                    onClick={() => {
                      setFirstShiftAmount('30000000');
                      setIsOpenFirstShiftModal(true);
                    }}
                    className="px-4 py-2 bg-gradient-to-r from-[#d4af37] to-[#c29f2f] hover:from-[#c29f2f] hover:to-[#b08e28] text-black text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-[#d4af37]/15 transition-all cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faPlus} />
                    <span>Mở Ca Đầu Ngày</span>
                  </button>
                )}

                <button
                  onClick={() => setIsOpenSubsequentModal(true)}
                  className="px-4 py-2 bg-gradient-to-r from-[#00844e] to-[#006039] hover:from-[#009b5c] hover:to-[#007345] text-slate-900 dark:text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-950/40 border border-emerald-400/30 transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faClock} />
                  <span>Nhận Ca Kế Thừa</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* =========================================================================
            2. TOP EXECUTIVE FINANCIAL KPI STRIP (4 THẺ TÀI CHÍNH ĐỘC LẬP)
        ========================================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Tiền mặt trong két */}
          <div className="luxury-card rounded-2xl p-4 border border-[#d4af37]/25 bg-gradient-to-br from-[#0c1611] via-[#08100c] to-black relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase tracking-wider text-[11px] font-medium text-slate-600 dark:text-stone-300">
                Tiền Mặt Phải Có Trong Két
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#d4af37]/10 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center border border-[#d4af37]/25">
                <FontAwesomeIcon icon={faMoneyBillWave} />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-[#9a741e] dark:text-[#d4af37] mt-2 tracking-tight">
              {activeShiftSummary
                ? formatVND(activeShiftSummary.expectedCashInDrawer)
                : formatVND(shiftHistory[0]?.tienMatDemDuocKhiChotCa || 0)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-stone-400 mt-1.5 flex items-center gap-1 truncate">
              {activeShiftSummary ? (
                <>
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono">+{formatVND(activeShiftSummary.cashIn)}</span>
                  <span>tiền mặt thu trong ca</span>
                </>
              ) : (
                <span className="text-slate-500 dark:text-stone-500 italic">Số dư két chốt từ ca gần nhất</span>
              )}
            </div>
          </div>

          {/* Card 2: Chuyển khoản ngân hàng */}
          <div className="luxury-card rounded-2xl p-4 border border-sky-500/25 bg-gradient-to-br from-[#061218] via-[#08100c] to-black relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase tracking-wider text-[11px] font-medium text-sky-700 dark:text-sky-300">
                Chuyển Khoản Ngân Hàng
              </span>
              <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center border border-sky-500/25">
                <FontAwesomeIcon icon={faBuildingColumns} />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-sky-700 dark:text-sky-300 mt-2 tracking-tight">
              {activeShiftSummary ? formatVND(activeShiftSummary.bankIn) : '0 ₫'}
            </div>
            <div className="text-[11px] text-sky-400/80 mt-1.5 truncate">
              Vào thẳng tài khoản ngân hàng (Không nằm trong két)
            </div>
          </div>

          {/* Card 3: Tổng doanh thu trong ca */}
          <div className="luxury-card rounded-2xl p-4 border border-emerald-500/25 bg-gradient-to-br from-[#06160d] via-[#08100c] to-black relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase tracking-wider text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Tổng Doanh Thu Ca Trực
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/25">
                <FontAwesomeIcon icon={faReceipt} />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-2 tracking-tight">
              {activeShiftSummary ? formatVND(activeShiftSummary.totalRevenueInShift) : '0 ₫'}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-stone-400 mt-1.5 truncate">
              {activeShiftSummary
                ? `${activeShiftSummary.ordersCount} giao dịch mua hàng đã hoàn tất`
                : 'Chưa có đơn hàng trong ca hiện tại'}
            </div>
          </div>

          {/* Card 4: Thông tin ca & Nhân sự */}
          <div className="luxury-card rounded-2xl p-4 border border-slate-200 dark:border-white/[0.08] bg-gradient-to-br from-[#0c1611] via-[#08100c] to-black relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase tracking-wider text-[11px] font-medium text-slate-600 dark:text-stone-300">
                Nhân Sự Trực Ca
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] text-slate-600 dark:text-stone-300 flex items-center justify-center border border-slate-200 dark:border-white/[0.08]">
                <FontAwesomeIcon icon={faUserTie} />
              </div>
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-2 truncate">
              {currentShift ? currentShift.cashier?.name : 'Két Đang Khóa'}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-stone-400 mt-1.5 truncate">
              {currentShift ? (
                <span className="text-[#9a741e] dark:text-[#d4af37] font-mono font-medium">
                  {currentShift.note?.split(']')[0]?.replace('[', '') || `Ca #${currentShift.id}`}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-stone-500 italic">Chờ mở ca làm việc mới</span>
              )}
            </div>
          </div>
        </div>

        {/* =========================================================================
            3. CẢNH BÁO KHẨN: SAI LỆCH TIỀN ĐẦU CA (DISCREPANCY BANNER)
        ========================================================================= */}
        {currentShift && currentShift.openingCashStatus === 'discrepancy' && (
          <div className="p-5 rounded-2xl border-2 border-red-500/60 bg-red-950/20 shadow-xl space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <FontAwesomeIcon icon={faTriangleExclamation} className="text-red-400 text-xl mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide">
                    ⚠️ CẢNH BÁO SAI LỆCH TIỀN QUỸ ĐẦU {getShiftDisplayName(currentShift).toUpperCase()} (#{currentShift.id})
                  </h4>
                  <p className="text-xs text-red-200/90 leading-relaxed max-w-3xl">
                    Thu ngân <span className="font-semibold text-slate-900 dark:text-white">{currentShift.cashier?.name}</span> báo
                    số tiền đếm trong két không khớp với số tiền bàn giao ban đầu.
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono pt-1 text-slate-600 dark:text-stone-300">
                    <span>
                      Tiền bàn giao: <strong className="text-slate-900 dark:text-white">{formatVND(currentShift.tienGiaoDauCa)}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Thực đếm trong két:{' '}
                      <strong className="text-amber-700 dark:text-amber-400">{formatVND(currentShift.tienMatDemDuocKhiNhanCa)}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Chênh lệch:{' '}
                      <strong className="text-red-400">
                        {formatVND(
                          Number(currentShift.tienMatDemDuocKhiNhanCa) - Number(currentShift.tienGiaoDauCa)
                        )}
                      </strong>
                    </span>
                  </div>
                  {currentShift.note && (
                    <div className="p-2.5 rounded bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-stone-300 italic mt-2">
                      {currentShift.note}
                    </div>
                  )}
                </div>
              </div>

              {isManager && (
                <button
                  onClick={() => {
                    setResolvedAmount(String(currentShift.tienMatDemDuocKhiNhanCa || currentShift.tienGiaoDauCa));
                    setIsOpenResolveModal(true);
                  }}
                  className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white font-semibold text-xs rounded-lg transition-all shrink-0 shadow-lg cursor-pointer"
                >
                  Xử Lý & Phê Duyệt Quỹ
                </button>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            4. LIVE SHIFT COCKPIT & FINANCIAL OVERVIEW
        ========================================================================= */}
        {activeShiftSummary ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Cột Trái: Hồ Sơ Ca & Thao Tác Trực Ca (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              <div className="luxury-card p-6 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-5 shadow-lg">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      {getShiftDisplayName(currentShift)}
                    </h3>
                  </div>

                  {currentShift?.openingCashStatus === 'pending' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 whitespace-nowrap">
                      Chờ đếm tiền nhận ca
                    </span>
                  )}
                  {currentShift?.openingCashStatus === 'confirmed' && (
                    currentShift?.tienQuyDauCaSauXuLy !== null &&
                    currentShift?.tienQuyDauCaSauXuLy !== undefined &&
                    Number(currentShift?.tienQuyDauCaSauXuLy) !== Number(currentShift?.tienGiaoDauCa) ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/35 whitespace-nowrap flex items-center gap-1.5 shadow-sm">
                        <FontAwesomeIcon icon={faShieldHalved} className="text-[9px]" />
                        Đã xử lý lệch quỹ & Đang chạy
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                        Đã khớp quỹ & Đang chạy
                      </span>
                    )
                  )}
                  {currentShift?.openingCashStatus === 'discrepancy' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/10 text-red-400 border border-red-500/30 whitespace-nowrap">
                      Lệch quỹ đầu ca
                    </span>
                  )}
                </div>

                {/* Profile Thu Ngân Trực Ca */}
                <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#d4af37]/30 to-[#00844e]/40 p-[1.5px] shrink-0">
                    <div className="w-full h-full rounded-xl bg-[#F3F0E9] dark:bg-[#070e0a] flex items-center justify-center font-bold text-xs text-[#9a741e] dark:text-[#d4af37]">
                      {currentShift?.cashier?.name ? currentShift.cashier.name.substring(0, 2).toUpperCase() : 'TN'}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 block font-light">Thu ngân phụ trách:</span>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide truncate">
                      {currentShift?.cashier?.name}
                    </h4>
                    <span className="text-[10px] font-mono text-[#9a741e] dark:text-[#d4af37]">
                      Mã NV: #{currentShift?.cashier?.staffCode}
                    </span>
                  </div>
                </div>

                {/* Thông tin bàn giao ca */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between items-center text-slate-600 dark:text-stone-300">
                    <span className="text-slate-600 dark:text-stone-400">Người bàn giao:</span>
                    <span className="text-[#9a741e] dark:text-[#d4af37] font-medium">
                      {currentShift?.openedByAdminId
                        ? `Admin ${currentShift?.opener?.name || '#' + currentShift?.openedByAdminId}`
                        : currentShift?.previousShiftId
                          ? `Kế thừa từ ${getShiftDisplayName(currentShift?.previousShift)} (#${currentShift?.previousShiftId})`
                          : 'Hệ thống'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-slate-600 dark:text-stone-300">
                    <span className="text-slate-600 dark:text-stone-400">Thời điểm mở ca:</span>
                    <span className="font-mono text-slate-900 dark:text-stone-200">
                      {currentShift?.openedAt ? new Date(currentShift.openedAt).toLocaleString('vi-VN') : ''}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-slate-600 dark:text-stone-300">
                    <span className="text-slate-600 dark:text-stone-400">Xác nhận nhận két:</span>
                    {currentShift?.openingConfirmer ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {currentShift.openingConfirmer.name} (#{currentShift.openingConfirmer.staffCode})
                      </span>
                    ) : currentShift?.openingCashStatus === 'confirmed' && currentShift?.cashier ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {currentShift.cashier.name} (#{currentShift.cashier.staffCode})
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 font-medium italic">
                        {currentShift?.openingCashStatus === 'discrepancy' ? 'Đang báo lệch quỹ' : 'Chưa xác nhận (Chờ đếm)'}
                      </span>
                    )}
                  </div>

                  {currentShift?.note && (
                    <div className="p-3 rounded-xl bg-[#d4af37]/[0.05] border border-[#b38f28]/25 dark:border-[#d4af37]/20 text-[11px] space-y-1">
                      <div className="text-[#9a741e] dark:text-[#d4af37] font-semibold flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faCalendarDay} />
                        <span>Phân Ca & Ghi Chú:</span>
                      </div>
                      <div className="text-slate-900 dark:text-white font-mono leading-relaxed">
                        {currentShift.note}
                      </div>
                    </div>
                  )}

                  {/* Cảnh báo hồ sơ lệch quỹ đã được Admin xử lý */}
                  {currentShift?.tienQuyDauCaSauXuLy !== null &&
                    currentShift?.tienQuyDauCaSauXuLy !== undefined &&
                    Number(currentShift?.tienQuyDauCaSauXuLy) !== Number(currentShift?.tienGiaoDauCa) && (
                      <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-950/30 via-red-950/20 to-black/60 border border-amber-500/30 text-xs space-y-1.5 shadow-md">
                        <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-400 text-[11px]">
                          <FontAwesomeIcon icon={faShieldHalved} />
                          <span>Ca Đang Chạy Diện Đặc Biệt (Admin Đã Phê Duyệt Mở Ca Sau Lệch Quỹ)</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-stone-300 leading-relaxed font-light">
                          Hệ thống ghi nhận quỹ bàn giao gốc là <strong className="text-slate-900 dark:text-white font-mono">{formatVND(currentShift.tienGiaoDauCa)}</strong>, thu ngân thực đếm chỉ có <strong className="text-amber-700 dark:text-amber-300 font-mono">{formatVND(currentShift.tienMatDemDuocKhiNhanCa)}</strong> (Thất thoát / Chênh lệch: <strong className="text-red-400 font-mono">{formatVND(Number(currentShift.tienMatDemDuocKhiNhanCa) - Number(currentShift.tienGiaoDauCa))}</strong>).
                          Admin đã duyệt mở ca bán hàng với quỹ thực có <strong className="text-emerald-700 dark:text-emerald-400 font-mono">{formatVND(currentShift.tienQuyDauCaSauXuLy)}</strong>. Vụ việc lệch quỹ đang được lưu hồ sơ đối soát để điều tra riêng.
                        </p>
                      </div>
                    )}

                  {/* Quỹ tiền bàn giao & thực đếm & quỹ duyệt */}
                  {currentShift?.tienQuyDauCaSauXuLy !== null &&
                  currentShift?.tienQuyDauCaSauXuLy !== undefined &&
                  Number(currentShift?.tienQuyDauCaSauXuLy) !== Number(currentShift?.tienGiaoDauCa) ? (
                    <div className="grid grid-cols-3 gap-2.5 pt-2">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-0.5">
                        <span className="text-slate-600 dark:text-stone-400 text-[10px] block font-light">Quỹ Giao Gốc:</span>
                        <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] text-xs sm:text-sm block">
                          {formatVND(currentShift?.tienGiaoDauCa)}
                        </span>
                        <span className="text-[9px] text-slate-500 dark:text-stone-500 block truncate font-sans">Từ {getShiftDisplayName(currentShift?.previousShift)}</span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-red-500/20 space-y-0.5">
                        <span className="text-slate-600 dark:text-stone-400 text-[10px] block font-light">Thực Đếm Nhận:</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-xs sm:text-sm block">
                          {formatVND(currentShift?.tienMatDemDuocKhiNhanCa)}
                        </span>
                        <span className="text-[9px] text-red-400 font-mono block truncate">
                          Lệch: {formatVND(Number(currentShift?.tienMatDemDuocKhiNhanCa) - Number(currentShift?.tienGiaoDauCa))}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-0.5">
                        <span className="text-emerald-700 dark:text-emerald-400 text-[10px] block font-medium">Quỹ Duyệt Bán:</span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm block">
                          {formatVND(currentShift?.tienQuyDauCaSauXuLy)}
                        </span>
                        <span className="text-[9px] text-emerald-400/80 block truncate font-sans">Cơ sở tính két POS</span>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06]">
                        <span className="text-slate-600 dark:text-stone-400 text-[10px] block">Quỹ Bàn Giao:</span>
                        <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] text-sm block mt-1">
                          {formatVND(currentShift?.tienGiaoDauCa)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06]">
                        <span className="text-slate-600 dark:text-stone-400 text-[10px] block">Thực Đếm Nhận Ca:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-sm block mt-1">
                          {currentShift?.tienMatDemDuocKhiNhanCa !== null
                            ? formatVND(currentShift?.tienMatDemDuocKhiNhanCa)
                            : 'Chờ đếm...'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Cashier Action Buttons */}
                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-2">
                  {canActOnShift ? (
                    <>
                      {currentShift?.openingCashStatus === 'pending' && (
                        <button
                          onClick={() => {
                            setCountedAmount(String(currentShift?.tienGiaoDauCa || ''));
                            setIsOpenCountModal(true);
                          }}
                          className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                        >
                          <FontAwesomeIcon icon={faCalculator} />
                          <span>Thu Ngân Đếm Tiền & Nhận Ca</span>
                        </button>
                      )}

                      {currentShift?.openingCashStatus === 'confirmed' && (
                        <div className="space-y-2">
                          <Link
                            href="/orders"
                            className="w-full py-2.5 bg-gradient-to-r from-[#00844e] to-[#006039] hover:from-[#009b5c] hover:to-[#007345] text-slate-900 dark:text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 border border-emerald-400/30 transition-all cursor-pointer"
                          >
                            <FontAwesomeIcon icon={faCartShopping} />
                            <span>Đến Quầy Bán Hàng & Tạo Đơn (POS)</span>
                          </Link>
                          <button
                            onClick={() => {
                              setCloseCountedCash(String(activeShiftSummary.expectedCashInDrawer));
                              setIsOpenCloseModal(true);
                            }}
                            className="w-full py-2.5 bg-gradient-to-r from-[#d4af37] to-[#c29f2f] hover:from-[#c29f2f] hover:to-[#b08e28] text-black font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/15 transition-all cursor-pointer"
                          >
                            <FontAwesomeIcon icon={faLock} />
                            <span>Chốt Ca & Niêm Phong Két Sắt</span>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                        <FontAwesomeIcon icon={faShieldHalved} />
                        <span>Quyền Kiểm Soát Ca Trực</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-stone-300 leading-relaxed">
                        Ca này được chỉ định cho thu ngân{' '}
                        <strong className="text-slate-900 dark:text-white">{currentShift?.cashier?.name}</strong>{' '}
                        <span className="font-mono text-slate-600 dark:text-stone-400">({currentShift?.cashier?.staffCode})</span>.
                        Bạn đang đăng nhập bằng tài khoản{' '}
                        <strong className="text-amber-700 dark:text-amber-400">{admin?.name}</strong>. Chỉ thu ngân phụ trách ca hoặc Quản lý (Admin) mới có quyền kiểm đếm nhận ca hoặc chốt ca.
                      </p>
                      {currentShift?.openingCashStatus === 'confirmed' && (
                        <Link
                          href="/orders"
                          className="mt-2 w-full py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-900 dark:text-stone-200 font-medium text-xs rounded-lg border border-slate-200 dark:border-white/[0.1] flex items-center justify-center gap-2 transition-all block text-center"
                        >
                          <FontAwesomeIcon icon={faCartShopping} />
                          <span>Đến Quầy Bán Hàng & Tạo Đơn (POS)</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Cột Phải: Bóc Tách Dòng Tiền & Đối Soát 2 Chiều (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              <div className="luxury-card p-6 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-5 shadow-lg">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.08]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-stone-200 flex items-center gap-2">
                    <FontAwesomeIcon icon={faCoins} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span>Bóc Tách Dòng Tiền Thực Tế & Đối Soát Két</span>
                  </h4>
                  <span className="text-xs font-mono font-semibold text-[#9a741e] dark:text-[#d4af37] bg-[#d4af37]/10 px-2.5 py-0.5 rounded-full border border-[#d4af37]/25">
                    {activeShiftSummary.ordersCount} đơn hoàn tất
                  </span>
                </div>

                {/* 2 Khối trọng tâm: Tiền mặt vs Ngân hàng */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Tiền mặt trong két */}
                  <div className="p-4 rounded-xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 to-black/40 space-y-1.5 shadow-md">
                    <span className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold block flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faMoneyBillWave} />
                      Tiền Mặt Phải Có Trong Két
                    </span>
                    <div className="text-2xl font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                      {formatVND(activeShiftSummary.expectedCashInDrawer)}
                    </div>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 block pt-1 border-t border-emerald-500/20 font-mono">
                      = Quỹ Bàn Giao ({formatVND(activeShiftSummary.initialCash)}) + Thu ({formatVND(activeShiftSummary.cashIn)})
                    </span>
                    {currentShift?.tienQuyDauCaSauXuLy !== null &&
                      currentShift?.tienQuyDauCaSauXuLy !== undefined &&
                      Number(currentShift?.tienQuyDauCaSauXuLy) !== Number(currentShift?.tienGiaoDauCa) && (
                        <div className="pt-1.5 mt-1 border-t border-amber-500/20 text-[10px] text-amber-300/90 font-sans flex items-start gap-1.5">
                          <FontAwesomeIcon icon={faShieldHalved} className="text-amber-700 dark:text-amber-400 text-[9px] mt-0.5 shrink-0" />
                          <span>
                            Thực đếm nhận ca: <strong className="text-slate-900 dark:text-white font-mono">{formatVND(currentShift.tienMatDemDuocKhiNhanCa)}</strong> (Thiếu hụt <strong className="text-red-400 font-mono">{formatVND(Number(currentShift.tienMatDemDuocKhiNhanCa) - Number(currentShift.tienGiaoDauCa))}</strong>). Thu ngân chịu trách nhiệm bồi hoàn / giải trình khi chốt ca.
                          </span>
                        </div>
                    )}
                  </div>

                  {/* Tiền ngân hàng */}
                  <div className="p-4 rounded-xl border border-sky-500/40 bg-gradient-to-b from-sky-950/20 to-black/40 space-y-1.5 shadow-md">
                    <span className="text-[11px] uppercase tracking-wider text-sky-400 font-bold block flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faBuildingColumns} />
                      Chuyển Khoản Ngân Hàng / QR
                    </span>
                    <div className="text-2xl font-mono font-bold text-sky-700 dark:text-sky-300">
                      {formatVND(activeShiftSummary.bankIn)}
                    </div>
                    <span className="text-[10px] text-sky-400/80 block pt-1 border-t border-sky-500/20">
                      Đã vào thẳng STK ngân hàng (Không nằm trong két)
                    </span>
                  </div>
                </div>

                {/* Thanh công thức đối soát két trực quan */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 dark:text-stone-400 text-[11px]">Quỹ Bàn Giao:</span>
                    <span className="font-mono text-slate-900 dark:text-stone-200 font-semibold">{formatVND(activeShiftSummary.initialCash)}</span>
                  </div>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold text-sm">+</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 dark:text-stone-400 text-[11px]">Tiền Mặt Thu:</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">+{formatVND(activeShiftSummary.cashIn)}</span>
                  </div>
                  <span className="text-slate-500 dark:text-stone-500 font-bold text-sm">=</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#9a741e] dark:text-[#d4af37] text-[11px] font-semibold">Tiền Két Phải Có:</span>
                    <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-bold text-sm">{formatVND(activeShiftSummary.expectedCashInDrawer)}</span>
                  </div>
                </div>

                {/* 3 Thẻ chỉ số chi tiết */}
                <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1">
                    <span className="text-slate-600 dark:text-stone-400 text-[10px] block">Tiền Mặt Thu Vào:</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm block">
                      +{formatVND(activeShiftSummary.cashIn)}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1">
                    <span className="text-slate-600 dark:text-stone-400 text-[10px] block">Quẹt Thẻ / Khác:</span>
                    <span className="font-mono font-bold text-purple-700 dark:text-purple-300 text-sm block">
                      +{formatVND(activeShiftSummary.cardIn + activeShiftSummary.otherIn)}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1">
                    <span className="text-slate-600 dark:text-stone-400 text-[10px] block">Tổng Doanh Thu Ca:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-sm block">
                      {formatVND(activeShiftSummary.totalRevenueInShift)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Khi chưa có ca nào mở: Empty State sang trọng & Action Cards */
          <div className="luxury-card p-10 rounded-2xl border border-slate-200 dark:border-white/[0.08] text-center space-y-5 bg-white dark:bg-[#08100c] shadow-xl">
            <div className="w-16 h-16 rounded-2xl bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center mx-auto text-[#9a741e] dark:text-[#d4af37] shadow-[0_0_20px_rgba(212,175,55,0.15)]">
              <FontAwesomeIcon icon={faLock} className="text-2xl" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-wide">Hiện Chưa Có Ca Làm Việc Nào Đang Mở</h3>
              <p className="text-xs text-slate-600 dark:text-stone-400 leading-relaxed font-light">
                Két sắt boutique đang được niêm phong an toàn. Quản lý có thể mở ca đầu tiên trong ngày hoặc thu ngân nhận ca tiếp theo để kế thừa số dư từ ca trước.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isManager && (
                <button
                  onClick={() => {
                    setFirstShiftAmount('30000000');
                    setIsOpenFirstShiftModal(true);
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-[#d4af37] to-[#c29f2f] hover:from-[#c29f2f] hover:to-[#b08e28] text-black text-xs font-bold rounded-xl flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faPlus} />
                  <span>Mở Ca Đầu Ngày (Admin Bàn Giao Quỹ)</span>
                </button>
              )}
              <button
                onClick={() => setIsOpenSubsequentModal(true)}
                className="px-5 py-2.5 bg-gradient-to-r from-[#00844e] to-[#006039] hover:from-[#009b5c] hover:to-[#007345] text-slate-900 dark:text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-950/40 border border-emerald-400/30 transition-all cursor-pointer"
              >
                <FontAwesomeIcon icon={faClock} />
                <span>Nhận Ca Sau (Kế Thừa Ca Trước)</span>
              </button>
            </div>

            {shiftHistory.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-white/[0.06] text-xs text-slate-600 dark:text-stone-400 max-w-lg mx-auto flex items-center justify-center gap-2">
                <FontAwesomeIcon icon={faHistory} className="text-[#9a741e] dark:text-[#d4af37]" />
                <span>Ca gần nhất:</span>
                <strong className="text-slate-900 dark:text-white">{getShiftDisplayName(shiftHistory[0])} (#{shiftHistory[0].id})</strong>
                <span>• Thu ngân:</span>
                <strong className="text-slate-900 dark:text-stone-200">{shiftHistory[0].cashier?.name}</strong>
                <span>• Số dư két chốt:</span>
                <strong className="text-[#9a741e] dark:text-[#d4af37] font-mono">
                  {formatVND(shiftHistory[0].tienMatDemDuocKhiChotCa || 0)}
                </strong>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            5. BẢNG NHẬT KÝ ĐỐI SOÁT CÁC CA (SHIFT AUDIT HISTORY)
        ========================================================================= */}
        <div className="luxury-card rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#08100c] shadow-lg">
          <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
              <FontAwesomeIcon icon={faHistory} className="text-[#9a741e] dark:text-[#d4af37]" />
              <span>Nhật Ký Lịch Sử Ca Làm Việc & Đối Soát Két Tiền</span>
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setFilterStatus((prev) =>
                    prev === 'closing_discrepancy' ? 'all' : 'closing_discrepancy'
                  )
                }
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterStatus === 'closing_discrepancy'
                    ? 'bg-rose-500 text-white border-rose-400 shadow-md'
                    : closingDiscrepancyCount > 0
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
                    : 'bg-[#F3F0E9] dark:bg-white/[0.04] text-slate-600 dark:text-stone-400 border-slate-200 dark:border-white/[0.08] hover:border-rose-400/50'
                }`}
                title="Lọc nhanh các ca đã chốt nhưng tiền thực đếm lệch với tiền két phải có"
              >
                <FontAwesomeIcon icon={faTriangleExclamation} className="text-[11px]" />
                <span>Ca Chốt Lệch Tiền</span>
                <span className="font-mono font-bold px-1.5 py-0.2 rounded bg-black/15 dark:bg-black/30">
                  {closingDiscrepancyCount}
                </span>
              </button>

              <span className="text-xs font-mono font-medium text-slate-600 dark:text-stone-400 bg-[#F3F0E9] dark:bg-white/[0.04] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.06]">
                {filteredShifts.length === shiftHistory.length
                  ? `${shiftHistory.length} ca gần nhất`
                  : `${filteredShifts.length} / ${shiftHistory.length} ca phù hợp`}
              </span>
            </div>
          </div>

          {/* Thanh công cụ tìm kiếm & Bộ lọc đa năng (Multi-filter Toolbar) */}
          <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/40 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {/* 1. Ô tìm kiếm thông minh */}
              <div className="relative">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
                />
                <input
                  type="text"
                  placeholder="Tìm thu ngân, người đóng, mã ca..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37] text-xs font-sans"
                />
              </div>

              {/* 2. Lọc theo ngày làm việc */}
              <div>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37] text-xs font-mono"
                />
              </div>

              {/* 3. Lọc theo phân ca / Chặng tiếp quản */}
              <div>
                <select
                  value={filterShiftType}
                  onChange={(e) => setFilterShiftType(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37] text-xs font-sans"
                >
                  <option value="all">Tất cả phân ca</option>
                  <option value="ca1">Ca 1 - Sáng</option>
                  <option value="ca2">Ca 2 - Trưa / Chiều</option>
                  <option value="ca3">Ca 3 - Chiều / Tối</option>
                  <option value="takeover">Chỉ ca Lần 2 (Tiếp Quản)</option>
                </select>
              </div>

              {/* 4. Lọc theo trạng thái ca */}
              <div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37] text-xs font-sans"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="open">Đang trực ca</option>
                  <option value="closed">Đã chốt ca</option>
                  <option value="closing_discrepancy">Chốt ca lệch tiền két</option>
                  <option value="discrepancy">Có xử lý sai lệch đầu ca</option>
                </select>
              </div>
            </div>

            {/* Thông tin đếm & nút xóa bộ lọc */}
            {(searchQuery || filterDate || filterShiftType !== 'all' || filterStatus !== 'all') && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/[0.04] text-[11px]">
                <div className="text-slate-600 dark:text-stone-400">
                  Kết quả lọc: <strong className="text-[#9a741e] dark:text-[#d4af37]">{filteredShifts.length}</strong> ca (trên tổng số {shiftHistory.length} ca)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterDate('');
                    setFilterShiftType('all');
                    setFilterStatus('all');
                  }}
                  className="text-[#9a741e] dark:text-[#d4af37] hover:underline flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FontAwesomeIcon icon={faArrowsRotate} className="text-[10px]" />
                  <span>Xóa bộ lọc & Xem tất cả</span>
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mã Ca & Ngày</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Thu Ngân Phụ Trách</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Khung Giờ Trực</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Phân Ca & Ghi Chú</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Quỹ Ban Đầu</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-center">Đếm Nhận Ca</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Tiền Chốt Két</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-center">Chi Tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-10 text-slate-600 dark:text-stone-400 whitespace-nowrap">
                      <FontAwesomeIcon icon={faArrowsRotate} className="animate-spin text-lg text-[#9a741e] dark:text-[#d4af37] mb-2 block mx-auto" />
                      Đang tải nhật ký ca...
                    </td>
                  </tr>
                ) : filteredShifts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-10 text-slate-500 dark:text-stone-500 whitespace-nowrap">
                      {shiftHistory.length === 0
                        ? 'Chưa có ca làm việc nào được ghi nhận trong hệ thống'
                        : 'Không tìm thấy ca làm việc nào phù hợp với bộ lọc tìm kiếm'}
                    </td>
                  </tr>
                ) : (
                  filteredShifts.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-bold text-sm text-[#9a741e] dark:text-[#d4af37]">
                          {getShiftDisplayName(s)}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono mt-0.5">
                          Mã ca: #{s.id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-900 dark:text-white">
                        <div className="font-semibold text-slate-900 dark:text-stone-200">{s.cashier?.name}</div>
                        <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">#{s.cashier?.staffCode}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 dark:text-stone-300 text-[11px] font-mono">
                        <div>{new Date(s.openedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div>
                        {s.closedAt ? (
                          <>
                            <div className="text-[10px] text-slate-500 dark:text-stone-500">
                              → {new Date(s.closedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            {s.closer && (
                              <div className="text-[10px] text-amber-400/90 font-sans mt-0.5 flex items-center gap-1">
                                <span>Đóng: {s.closer.name}</span>
                                <span className="text-slate-500 dark:text-stone-500 font-mono">({s.closer.staffCode})</span>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400">Đang trực ca</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 dark:text-stone-300 text-[11px]" title={s.note || ''}>
                        <div className="flex flex-col items-start gap-1 max-w-xs">
                          {(s.note?.toLowerCase().includes('tiếp quản') || s.note?.toLowerCase().includes('lần 2')) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 whitespace-nowrap">
                              <FontAwesomeIcon icon={faShieldHalved} className="text-[9px]" />
                              Lần 2 - Tiếp Quản
                            </span>
                          )}
                          {s.note ? (
                            <span className="font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-950/30 px-2 py-0.5 rounded-md border border-emerald-500/20 truncate w-full inline-block">
                              {s.note}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-stone-500 italic">Không có ghi chú</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-right text-slate-900 dark:text-stone-200">
                        <div>{formatVND(s.tienGiaoDauCa)}</div>
                        {s.tienQuyDauCaSauXuLy !== null && s.tienQuyDauCaSauXuLy !== undefined && Number(s.tienQuyDauCaSauXuLy) !== Number(s.tienGiaoDauCa) && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-400 font-sans mt-0.5">
                            Duyệt bán: {formatVND(s.tienQuyDauCaSauXuLy)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-center">
                        {s.openingCashStatus === 'confirmed' ? (
                          <div className="space-y-0.5">
                            {s.tienQuyDauCaSauXuLy !== null && s.tienQuyDauCaSauXuLy !== undefined && Number(s.tienQuyDauCaSauXuLy) !== Number(s.tienGiaoDauCa) ? (
                              <span className="text-amber-700 dark:text-amber-400 font-mono font-medium inline-flex items-center gap-1 whitespace-nowrap bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/25 text-[10px]">
                                <FontAwesomeIcon icon={faShieldHalved} className="text-[9px]" />
                                Đã xử lý lệch
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400 font-mono font-medium inline-flex items-center gap-1.5 whitespace-nowrap bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 text-[10px]">
                                <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
                                Khớp 100%
                              </span>
                            )}
                            {(s.openingConfirmer || s.cashier) && (
                              <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                                Duyệt: {(s.openingConfirmer || s.cashier)?.name}
                              </div>
                            )}
                          </div>
                        ) : s.openingCashStatus === 'discrepancy' ? (
                          <div className="space-y-0.5">
                            <span className="text-rose-700 dark:text-rose-400 font-mono font-medium inline-flex items-center gap-1.5 whitespace-nowrap bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 text-[10px]">
                              <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />
                              Lệch tiền
                            </span>
                            {(s.openingConfirmer || s.cashier) && (
                              <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                                Báo: {(s.openingConfirmer || s.cashier)?.name}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 text-[10px] whitespace-nowrap">
                            Chờ đếm
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-right">
                        {s.tienMatDemDuocKhiChotCa !== null ? (
                          <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold">{formatVND(s.tienMatDemDuocKhiChotCa)}</span>
                        ) : (
                          <span className="text-slate-500 dark:text-stone-500 italic text-[11px]">Đang hoạt động</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-center">
                        {s.status === 'open' ? (
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/35">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5 shrink-0 animate-pulse" />
                            Đang mở
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-stone-500/15 text-slate-600 dark:text-stone-400 border border-stone-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-stone-500 mr-1.5 shrink-0" />
                            Đã chốt ca
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenShiftDetail(s.id)}
                          disabled={loadingShiftDetail}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 hover:bg-[#d4af37]/25 transition cursor-pointer disabled:opacity-50"
                        >
                          <FontAwesomeIcon icon={loadingShiftDetail ? faSpinner : faEye} className={loadingShiftDetail ? 'animate-spin' : ''} />
                          <span>Xem</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* =========================================================================
            MODAL 1: ADMIN MỞ CA ĐẦU NGÀY (SET TIỀN BÀN GIAO)
        ========================================================================= */}
        {isOpenFirstShiftModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-lg p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                    <FontAwesomeIcon icon={faCashRegister} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Mở Ca Đầu Tiên Trong Ngày (Admin)
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Bàn giao tiền quỹ ban đầu và ghi nhận ngày ca vào hệ thống
                  </span>
                </div>
                <button
                  onClick={() => setIsOpenFirstShiftModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleOpenFirstShift} className="space-y-4 text-xs">
                {/* 1. Ngày & Ca Trực */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-600 dark:text-stone-300 font-medium flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faCalendarDay} className="text-[#9a741e] dark:text-[#d4af37]" />
                        Ngày Làm Việc:
                      </label>

                      {/* Phím tắt chọn Hôm nay / Ngày mai */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setFirstShiftDate(todayDateStr);
                            const h = new Date().getHours();
                            if (h >= 15) setFirstShiftType('Ca 3 - Chiều / Tối (15:00 - 21:00)');
                            else if (h >= 13) setFirstShiftType('Ca 2 - Trưa / Chiều (13:00 - 15:00)');
                            else setFirstShiftType('Ca 1 - Sáng (09:00 - 13:00)');
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${firstShiftDate === todayDateStr
                            ? 'bg-[#d4af37] text-black border-[#d4af37] font-semibold'
                            : 'bg-white/[0.05] text-stone-400 border-white/[0.1] hover:text-white'
                            }`}
                        >
                          Hôm Nay
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFirstShiftDate(tomorrowDateStr);
                            setFirstShiftType('Ca 1 - Sáng (09:00 - 13:00)');
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${firstShiftDate === tomorrowDateStr
                            ? 'bg-[#d4af37] text-black border-[#d4af37] font-semibold'
                            : 'bg-white/[0.05] text-stone-400 border-white/[0.1] hover:text-white'
                            }`}
                        >
                          Ngày Mai
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      required
                      value={firstShiftDate}
                      onChange={(e) => setFirstShiftDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faClock} className="text-[#9a741e] dark:text-[#d4af37]" />
                      Phân Ca Trực:
                    </label>
                    <select
                      value={firstShiftType}
                      onChange={(e) => setFirstShiftType(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="Ca 1 - Sáng (09:00 - 13:00)">Ca 1 - Sáng (09:00 - 13:00)</option>
                      <option value="Ca 2 - Trưa / Chiều (13:00 - 15:00)">Ca 2 - Trưa / Chiều (13:00 - 15:00)</option>
                      <option value="Ca 3 - Chiều / Tối (15:00 - 21:00)">Ca 3 - Chiều / Tối (15:00 - 21:00)</option>
                    </select>
                  </div>
                </div>

                {/* 2. Chọn Thu Ngân */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faUserTie} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Chọn Thu Ngân Phụ Trách Ca (Chỉ Sales & Quản lý):
                  </label>
                  <select
                    required
                    value={firstShiftCashierId}
                    onChange={(e) => setFirstShiftCashierId(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.staffCode}) - {s.position === 'sales' ? 'Thu Ngân / Bán Hàng' : s.position === 'manager' ? 'Quản Lý Boutique' : s.position || s.role}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-stone-400 mt-1">
                    <span>
                      Nhân viên đã chọn: <strong className="text-slate-900 dark:text-white">
                        {staffList.find((s) => String(s.id) === String(firstShiftCashierId))?.name || 'Chưa chọn'}
                      </strong>
                    </span>
                    <span className="text-[#9a741e] dark:text-[#d4af37]">{staffList.length} nhân sự đủ thẩm quyền</span>
                  </div>
                </div>

                {/* 3. Tiền Quỹ */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faCoins} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Số Tiền Quỹ Bàn Giao Đầu Ca (₫):
                  </label>
                  <input
                    type="number"
                    required
                    value={firstShiftAmount}
                    onChange={(e) => setFirstShiftAmount(e.target.value)}
                    placeholder="VD: 30000000"
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono text-sm focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 block">
                    Bằng chữ: <strong className="text-[#9a741e] dark:text-[#d4af37]">{formatVND(firstShiftAmount)}</strong>
                  </span>
                </div>

                {/* 4. Ghi Chú */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">
                    Ghi Chú Ban Đầu (Tự động đính kèm Ngày & Phân Ca):
                  </label>
                  <textarea
                    rows={2}
                    value={firstShiftNote}
                    onChange={(e) => setFirstShiftNote(e.target.value)}
                    placeholder={`[${firstShiftType}${firstShiftDate ? ` | Ngày ${formatDateDisplay(firstShiftDate)}` : ''}] Nhập thêm lưu ý số tiền lẻ, tình trạng két...`}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-slate-600 dark:text-stone-400 mt-1 block">
                    ⚡ Hệ thống sẽ tự động lưu rõ vết: <span className="text-slate-900 dark:text-white font-mono font-medium">[{firstShiftType}{firstShiftDate ? ` | Ngày ${formatDateDisplay(firstShiftDate)}` : ''}]</span>
                  </span>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpenFirstShiftModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={firstShiftSubmitting || !firstShiftCashierId}
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg disabled:opacity-50 transition-all flex items-center gap-2"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {firstShiftSubmitting ? 'Đang mở...' : 'Bàn Giao Tiền & Khởi Tạo Ca'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: THU NGÂN MỞ CA SAU (KẾ THỪA CA TRƯỚC)
        ========================================================================= */}
        {isOpenSubsequentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-lg p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                    <FontAwesomeIcon icon={faClock} className="text-emerald-700 dark:text-emerald-400" />
                    Nhận Ca Làm Việc Tiếp Theo (Kế Thừa Ca Trước)
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Tự động nhận bàn giao tiền chốt từ ca trước mà không cần Admin can thiệp
                  </span>
                </div>
                <button
                  onClick={() => setIsOpenSubsequentModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleOpenSubsequentShift} className="space-y-4 text-xs">
                {/* 1. Ngày & Phân Ca Tiếp Theo (Ngày bị khóa chặt theo ca trước) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-600 dark:text-stone-300 font-medium flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faLock} className="text-amber-700 dark:text-amber-400" />
                        Ngày Làm Việc:
                      </label>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                        Khóa theo ca trước
                      </span>
                    </div>
                    <input
                      type="date"
                      readOnly
                      disabled
                      value={subsequentDate}
                      className="w-full px-3 py-2 bg-stone-900/80 border border-stone-700/60 rounded-lg text-slate-600 dark:text-stone-300 font-mono cursor-not-allowed opacity-90 select-none"
                    />
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 mt-1 block">
                      Ngày bắt buộc kế thừa từ ca trước ({formatDateDisplay(subsequentDate)})
                    </span>
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faClock} className="text-emerald-700 dark:text-emerald-400" />
                      Chọn Ca Tiếp Theo:
                    </label>
                    <select
                      value={subsequentType}
                      onChange={(e) => setSubsequentType(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="Ca 1 - Sáng (08:30 - 13:00)">Ca 1 - Sáng (08:30 - 13:00)</option>
                      <option value="Ca 2 - Trưa / Chiều (13:00 - 15:00)">Ca 2 - Trưa / Chiều (13:00 - 15:00)</option>
                      <option value="Ca 3 - Chiều / Tối (15:00 - 21:00)">Ca 3 - Chiều / Tối (15:00 - 21:00)</option>
                    </select>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 mt-1 block">
                      Hệ thống tự động phát hiện tiếp quản nếu phân ca này đã mở trước đó
                    </span>
                  </div>
                </div>

                {/* Cảnh báo tiếp quản ca nếu phát hiện ca cùng ngày và cùng phân ca đã tồn tại */}
                {(() => {
                  const takeoverShift = checkIsTakeoverShift(subsequentDate, subsequentType);
                  if (!takeoverShift) return null;
                  return (
                    <div className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/40 text-purple-200 text-xs space-y-1">
                      <div className="flex items-center gap-2 font-bold text-purple-700 dark:text-purple-300">
                        <FontAwesomeIcon icon={faShieldHalved} />
                        <span>Phát hiện tiếp quản ca giữa chừng (Lần 2 - Đổi người)</span>
                      </div>
                      <div className="text-[11px] text-purple-200/90 leading-relaxed">
                        Hôm nay ngày <strong>{formatDateDisplay(subsequentDate)}</strong> đã từng có ca{' '}
                        <strong>{getShiftDisplayName(takeoverShift)}</strong> do thu ngân{' '}
                        <strong>{takeoverShift.cashier?.name} (#{takeoverShift.cashier?.staffCode})</strong> trực.
                        Hệ thống sẽ tự động gắn nhãn <strong>[Lần 2 - Tiếp Quản Giữa Ca]</strong> để phân tách doanh thu và trách nhiệm độc lập giữa 2 chặng.
                      </div>
                    </div>
                  );
                })()}

                {/* 2. Thu Ngân Nhận Ca: Tự động ghi nhận nhân viên đang đăng nhập */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-emerald-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                      <FontAwesomeIcon icon={faUserTie} />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-stone-400 block">
                        Thu Ngân Đang Đăng Nhập Nhận Ca:
                      </span>
                      <span className="text-slate-900 dark:text-white font-semibold text-xs flex items-center gap-1.5 mt-0.5">
                        {admin?.name || 'Nhân Viên Thu Ngân'}
                        <span className="text-emerald-700 dark:text-emerald-400 font-mono font-normal">
                          ({admin?.staffCode || 'STAFF'})
                        </span>
                        <span className="text-slate-600 dark:text-stone-400 font-light text-[11px]">
                          - {admin?.position || admin?.role}
                        </span>
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                    Tự Động Ghi Nhận
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#006039]/15 border border-emerald-500/30 text-slate-900 dark:text-stone-200 leading-relaxed space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">Cơ chế bàn giao tự động:</div>
                  <div>
                    Hệ thống sẽ <strong>tự động kế thừa số tiền thực đếm khi chốt két của ca trước</strong> làm số tiền
                    bàn giao đầu ca cho bạn. Sau khi mở ca, bạn chỉ cần đếm lại tiền két để bấm xác nhận.
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">Ghi Chú Khi Nhận Ca:</label>
                  <textarea
                    rows={2}
                    value={subsequentNote}
                    onChange={(e) => setSubsequentNote(e.target.value)}
                    placeholder={`[${subsequentType}${subsequentDate ? ` | Ngày ${formatDateDisplay(subsequentDate)}` : ''}] Ghi chú bàn giao ca...`}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpenSubsequentModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={subsequentSubmitting}
                    className="px-5 py-2 bg-[#00844e] hover:bg-[#009b5c] text-white font-semibold rounded-lg disabled:opacity-50 transition-all flex items-center gap-2"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {subsequentSubmitting ? 'Đang khởi tạo...' : 'Xác Nhận Mở Ca Tiếp Theo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 3: THU NGÂN ĐẾM TIỀN & XÁC NHẬN (KHỚP HOẶC BÁO LỆCH)
        ========================================================================= */}
        {isOpenCountModal && currentShift && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faCalculator} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Kiểm Đếm Tiền Quỹ Đầu {getShiftDisplayName(currentShift)} (#{currentShift.id})
                </h3>
                <button
                  onClick={() => setIsOpenCountModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleConfirmCash} className="space-y-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] flex items-center justify-between">
                  <span className="text-slate-600 dark:text-stone-400">Số tiền hệ thống bàn giao:</span>
                  <span className="text-sm font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                    {formatVND(currentShift.tienGiaoDauCa)}
                  </span>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Số Tiền Thực Tế Bạn Đếm Được Trong Két (₫):
                  </label>
                  <input
                    type="number"
                    required
                    value={countedAmount}
                    onChange={(e) => setCountedAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono text-sm focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Live Match / Discrepancy Indicator */}
                {countedAmount !== '' && (
                  <div
                    className={`p-3 rounded-xl border text-xs ${openingDelta === 0
                      ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/20 border-red-500/40 text-red-300'
                      }`}
                  >
                    {openingDelta === 0 ? (
                      <div className="flex items-center gap-2 font-medium">
                        <FontAwesomeIcon icon={faCircleCheck} className="text-emerald-700 dark:text-emerald-400 text-sm" />
                        <span>Số tiền đếm được KHỚP 100% với số tiền bàn giao!</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-semibold">
                          <FontAwesomeIcon icon={faTriangleExclamation} className="text-red-400 text-sm" />
                          <span>
                            PHÁT HIỆN LỆCH TIỀN: {openingDelta > 0 ? '+' : ''}
                            {formatVND(openingDelta)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-stone-300">
                          {openingDelta < 0
                            ? `Két đang thiếu ${formatVND(Math.abs(openingDelta))} so với tiền bàn giao.`
                            : `Két đang thừa ${formatVND(openingDelta)} so với tiền bàn giao.`}
                          Vui lòng nhập lý do giải trình bên dưới để báo cho Admin.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Ghi Chú / Giải Trình (Bắt buộc nếu bị lệch):
                  </label>
                  <textarea
                    rows={2}
                    required={openingDelta !== 0}
                    value={countNote}
                    onChange={(e) => setCountNote(e.target.value)}
                    placeholder={
                      openingDelta === 0
                        ? 'Ghi chú kiểm két (nếu có)...'
                        : 'Giải trình lý do chênh lệch tiền gửi Admin...'
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpenCountModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={countSubmitting || countedAmount === ''}
                    className={`px-5 py-2 font-semibold rounded-lg transition-all ${openingDelta === 0
                      ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                      : 'bg-red-500 hover:bg-red-600 text-white'
                      }`}
                  >
                    {countSubmitting
                      ? 'Đang gửi...'
                      : openingDelta === 0
                        ? 'Xác Nhận Khớp 100% & Bắt Đầu Bán'
                        : 'Báo Cáo Sai Lệch Cho Admin'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 4: ADMIN XỬ LÝ & PHÊ DUYỆT SAI LỆCH QUỸ
        ========================================================================= */}
        {isOpenResolveModal && currentShift && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faShieldHalved} className="text-red-400" />
                  Xử Lý Sai Lệch Quỹ Đầu {getShiftDisplayName(currentShift)} (#{currentShift.id})
                </h3>
                <button
                  onClick={() => setIsOpenResolveModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleResolveDiscrepancy} className="space-y-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1 text-slate-600 dark:text-stone-300">
                  <div className="flex justify-between">
                    <span>Tiền giao ban đầu:</span>
                    <span className="font-mono text-slate-900 dark:text-white">{formatVND(currentShift.tienGiaoDauCa)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Thu ngân thực đếm:</span>
                    <span className="font-mono text-amber-700 dark:text-amber-400 font-semibold">
                      {formatVND(currentShift.tienMatDemDuocKhiNhanCa)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Số Tiền Quỹ Chính Thức Được Admin Phê Duyệt (₫):
                  </label>
                  <input
                    type="number"
                    required
                    value={resolvedAmount}
                    onChange={(e) => setResolvedAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 block">
                    Được duyệt: <strong className="text-emerald-700 dark:text-emerald-400">{formatVND(resolvedAmount)}</strong>
                  </span>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Phương Án & Ghi Chú Của Admin:</label>
                  <textarea
                    rows={2}
                    required
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    placeholder="VD: Đã kiểm tra lại két cùng thu ngân, bù thêm tiền thiếu hoặc đồng ý mức thực đếm..."
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpenResolveModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={resolveSubmitting}
                    className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-lg disabled:opacity-50"
                  >
                    {resolveSubmitting ? 'Đang duyệt...' : 'Phê Duyệt & Cho Phép Mở Ca'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 5: THU NGÂN CHỐT CA & ĐÓNG KÉT
        ========================================================================= */}
        {isOpenCloseModal && activeShiftSummary && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faLock} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Chốt {getShiftDisplayName(activeShiftSummary.shift)} (#{activeShiftSummary.shift.id})
                </h3>
                <button
                  onClick={() => setIsOpenCloseModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleCloseShift} className="space-y-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-slate-600 dark:text-stone-300">
                  <div className="flex justify-between pb-1.5 border-b border-slate-200 dark:border-white/[0.04]">
                    <span>Người chốt đóng ca:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {admin?.name} <span className="font-mono text-emerald-700 dark:text-emerald-400">({admin?.staffCode})</span>
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tiền mặt phải có trong két:</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                      {formatVND(activeShiftSummary.expectedCashInDrawer)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Doanh số chuyển khoản:</span>
                    <span className="font-mono text-sky-400 font-semibold">
                      {formatVND(activeShiftSummary.bankIn)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Tiền Mặt Thực Tế Bạn Đếm Được Trong Két Lúc Chốt (₫):
                  </label>
                  <input
                    type="number"
                    required
                    value={closeCountedCash}
                    onChange={(e) => setCloseCountedCash(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono text-sm focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {closeCountedCash !== '' && (
                  <div
                    className={`p-2.5 rounded-lg border text-xs ${closingDelta === 0
                      ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-950/20 border-amber-500/40 text-amber-300'
                      }`}
                  >
                    {closingDelta === 0 ? (
                      <span>Khớp 100% với số tiền két phải có.</span>
                    ) : (
                      <span>
                        Chênh lệch chốt ca: {closingDelta > 0 ? '+' : ''}
                        {formatVND(closingDelta)}
                      </span>
                    )}
                  </div>
                )}

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Ghi Chú Bàn Giao Cuối Ca:</label>
                  <textarea
                    rows={2}
                    value={closeNote}
                    onChange={(e) => setCloseNote(e.target.value)}
                    placeholder="Ghi chú số tiền mặt lẻ, dặn dò cho ca tiếp theo..."
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsOpenCloseModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={closeSubmitting || closeCountedCash === ''}
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg disabled:opacity-50"
                  >
                    {closeSubmitting ? 'Đang chốt...' : 'Xác Nhận Chốt Ca & Đóng Két'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL CHI TIẾT DÒNG TIỀN & ĐƠN HÀNG CỦA CA
        ========================================================================= */}
        {selectedShiftDetail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 rounded-2xl border border-[#d4af37]/30 bg-white dark:bg-[#0d1219] space-y-5 shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <FontAwesomeIcon icon={faCashRegister} className="text-[#d4af37]" />
                    <span>Chi Tiết Dòng Tiền & Đơn Hàng — {getShiftDisplayName(selectedShiftDetail.shift)} (#{selectedShiftDetail.shift.id})</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-stone-400 mt-1">
                    Thu ngân: <strong className="text-slate-900 dark:text-white">{selectedShiftDetail.shift.cashier?.name}</strong> •
                    Mở: {new Date(selectedShiftDetail.shift.openedAt).toLocaleString('vi-VN')}
                    {selectedShiftDetail.shift.closedAt ? ` • Chốt: ${new Date(selectedShiftDetail.shift.closedAt).toLocaleString('vi-VN')}` : ' • Đang mở'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedShiftDetail(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/[0.06] cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {/* Tổng quan thu chi két */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                  <div className="text-[11px] text-slate-500 dark:text-stone-400">Quỹ đầu ca</div>
                  <div className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                    {formatVND(selectedShiftDetail.initialCash)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Tiền mặt thu vào</div>
                  <div className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                    + {formatVND(selectedShiftDetail.cashIn)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                  <div className="text-[11px] text-rose-700 dark:text-rose-300">Tiền mặt chi ra</div>
                  <div className="font-mono font-bold text-sm text-rose-700 dark:text-rose-400 mt-0.5">
                    - {formatVND(selectedShiftDetail.cashOut)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25">
                  <div className="text-[11px] text-sky-700 dark:text-sky-300">CK / VNPay / Thẻ</div>
                  <div className="font-mono font-bold text-sm text-sky-700 dark:text-sky-400 mt-0.5">
                    {formatVND((selectedShiftDetail.bankIn || 0) + (selectedShiftDetail.cardIn || 0) + (selectedShiftDetail.otherIn || 0))}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#d4af37]/10 border border-[#d4af37]/30">
                  <div className="text-[11px] text-[#9a741e] dark:text-[#d4af37]">Két phải có / Thực đếm</div>
                  <div className="font-mono font-bold text-sm text-[#9a741e] dark:text-[#d4af37] mt-0.5">
                    {formatVND(selectedShiftDetail.expectedCashInDrawer)}
                  </div>
                  {selectedShiftDetail.shift.status === 'closed' &&
                    selectedShiftDetail.shift.tienMatDemDuocKhiChotCa !== null &&
                    selectedShiftDetail.shift.tienMatDemDuocKhiChotCa !== undefined && (() => {
                      const expected = Number(selectedShiftDetail.expectedCashInDrawer || 0);
                      const counted = Number(selectedShiftDetail.shift.tienMatDemDuocKhiChotCa || 0);
                      const diff = counted - expected;
                      return (
                        <div className="mt-1 text-[10px] font-mono">
                          <span className="text-slate-600 dark:text-stone-300">Thực đếm: {formatVND(counted)}</span>
                          <span className={`block font-semibold ${diff === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {diff === 0 ? '✓ Khớp 100%' : `Lệch: ${diff > 0 ? '+' : ''}${formatVND(diff)}`}
                          </span>
                        </div>
                      );
                    })()}
                </div>
              </div>

              {/* Bảng dòng tiền ra vào chi tiết */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-stone-300">
                  Dòng Tiền Ra / Vào Chi Tiết ({selectedShiftDetail.transactions?.length || 0} giao dịch)
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] uppercase text-slate-500 dark:text-stone-400">
                      <tr>
                        <th className="py-2.5 px-3">Thời Gian</th>
                        <th className="py-2.5 px-3">Loại</th>
                        <th className="py-2.5 px-3">Phương Thức</th>
                        <th className="py-2.5 px-3 text-right">Số Tiền</th>
                        <th className="py-2.5 px-3">Nội Dung / Ghi Chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/[0.05]">
                      {!selectedShiftDetail.transactions || selectedShiftDetail.transactions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-stone-500 italic">
                            Chưa có giao dịch dòng tiền nào trong ca này.
                          </td>
                        </tr>
                      ) : (
                        selectedShiftDetail.transactions.map((tx: any) => (
                          <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-stone-400 whitespace-nowrap">
                              {new Date(tx.createdAt).toLocaleTimeString('vi-VN')}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {tx.transactionType === 'in' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
                                  <FontAwesomeIcon icon={faArrowDown} className="text-[9px]" /> Thu vào
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-400 text-[10px] font-semibold">
                                  <FontAwesomeIcon icon={faArrowUp} className="text-[9px]" /> Chi ra
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-stone-300 whitespace-nowrap">
                              {tx.paymentMethod === 'cash' ? 'Tiền mặt' : tx.paymentMethod === 'bank_transfer' ? 'Chuyển khoản' : tx.paymentMethod === 'vnpay' ? 'VNPay' : tx.paymentMethod}
                            </td>
                            <td className={`py-2.5 px-3 font-mono font-semibold text-right whitespace-nowrap ${tx.transactionType === 'in' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {tx.transactionType === 'in' ? '+' : '-'}{formatVND(tx.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-stone-300">
                              {tx.note || (tx.orderId ? `Đơn hàng #${tx.orderId}` : '—')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Danh sách đơn hàng & phiếu dịch vụ trong ca */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-stone-300">
                  Đơn Hàng & Phiếu Dịch Vụ Trong Ca ({(selectedShiftDetail.orders?.length || 0) + (selectedShiftDetail.serviceTickets?.length || 0)})
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-white/[0.03] text-[10px] uppercase text-slate-500 dark:text-stone-400">
                      <tr>
                        <th className="py-2.5 px-3">Mã Đơn / Phiếu</th>
                        <th className="py-2.5 px-3">Khách Hàng</th>
                        <th className="py-2.5 px-3">Loại</th>
                        <th className="py-2.5 px-3">Thanh Toán</th>
                        <th className="py-2.5 px-3 text-right">Tổng Tiền</th>
                        <th className="py-2.5 px-3">Thời Gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/[0.05]">
                      {(!selectedShiftDetail.orders || selectedShiftDetail.orders.length === 0) &&
                      (!selectedShiftDetail.serviceTickets || selectedShiftDetail.serviceTickets.length === 0) ? (
                        <tr>
                          <td colSpan={6} className="py-5 text-center text-slate-500 dark:text-stone-500 italic">
                            Không có đơn hàng hoặc phiếu dịch vụ nào phát sinh trong ca này.
                          </td>
                        </tr>
                      ) : (
                        <>
                          {(selectedShiftDetail.orders || []).map((ord: any) => {
                            const pmMap: Record<string, string> = {
                              cash: 'Tiền mặt',
                              bank_transfer: 'Chuyển khoản',
                              vnpay: 'VNPay',
                              card: 'Thẻ',
                              split: 'Hỗn hợp (TM + CK)',
                              mixed: 'Hỗn hợp (TM + CK)',
                              cod: 'COD',
                            };
                            const customerName =
                              ord.user?.name || ord.shippingAddressSnapshot?.fullName || 'Khách lẻ tại quầy';
                            return (
                              <tr key={`ord-${ord.id}`} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="py-2 px-3 font-mono font-semibold text-[#9a741e] dark:text-[#d4af37] whitespace-nowrap">
                                  #{ord.orderCode}
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-700 dark:text-stone-200">
                                  {customerName}
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-stone-300 whitespace-nowrap">
                                  {String(ord.orderCode || '').startsWith('ORD-EXC-') ? 'Đơn đổi hàng POS' : ord.banOnlineHoacOffline === 'offline' ? 'Đơn tại quầy POS' : 'Đơn Online'}
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-stone-300 whitespace-nowrap">
                                  {pmMap[ord.paymentMethod] || ord.paymentMethod}
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-right text-slate-900 dark:text-white whitespace-nowrap">
                                  {formatVND(ord.tongTienDonHang)}
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-stone-400 whitespace-nowrap">
                                  {new Date(ord.createdAt).toLocaleTimeString('vi-VN')}
                                </td>
                              </tr>
                            );
                          })}
                          {(selectedShiftDetail.serviceTickets || []).map((st: any) => {
                            const pmMap: Record<string, string> = {
                              cash: 'Tiền mặt',
                              bank: 'Chuyển khoản',
                              bank_transfer: 'Chuyển khoản',
                              card: 'Thẻ',
                            };
                            return (
                              <tr key={`st-${st.id}`} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="py-2 px-3 font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                                  #{st.ticketCode}
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-700 dark:text-stone-200">
                                  {st.customerName || 'Khách dịch vụ'}
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-600 dark:text-stone-300 whitespace-nowrap">
                                  Phiếu dịch vụ
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-stone-300 whitespace-nowrap">
                                  {pmMap[st.paymentMethod] || st.paymentMethod}
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-right text-slate-900 dark:text-white whitespace-nowrap">
                                  {formatVND(st.finalAmount)}
                                </td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-stone-400 whitespace-nowrap">
                                  {st.paidAt ? new Date(st.paidAt).toLocaleTimeString('vi-VN') : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faTicket,
  faPlus,
  faCrown,
  faCashRegister,
  faSearch,
  faFilter,
  faPen,
  faTrash,
  faCheck,
  faXmark,
  faWandMagicSparkles,
  faClock,
  faCoins,
  faUsers,
  faStore,
  faGlobe,
  faShieldHalved,
  faArrowTrendUp,
  faCalculator,
  faReceipt,
  faMoneyBillWave,
  faBuildingColumns,
  faCalendarDays,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { normalizeVietnamPhone } from '@/utils/phoneValidator';

interface MemberTier {
  id: number;
  name: string;
  minSpending: number | string;
  discountPercent: number | string;
  created_at?: string;
}

interface Voucher {
  id: number;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number | string;
  minOrderValue: number | string;
  maxDiscountAmount: number | string | null;
  startDate: string;
  endDate: string;
  usageLimit: number;
  usedCount: number;
  applicableChannel: 'online' | 'offline' | 'all';
  status: 'active' | 'inactive';
  requiredTierId: number | null;
  requiredTier?: MemberTier;
}

interface POSSuggestionResult {
  customer: {
    id: number | null;
    name: string;
    phone: string;
    tier: MemberTier;
    totalSpending: number;
  };
  bestVoucher: any | null;
  eligibleVouchers: any[];
  otherVouchers: any[];
}

export default function VouchersManagementPage() {
  const { admin } = useAdminAuth();
  const canManageAdminCatalog = admin?.role === 'admin' || admin?.position === 'manager';
  const [activeTab, setActiveTab] = useState<'vouchers' | 'tiers' | 'pos'>('vouchers');

  // Vouchers state
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [tiers, setTiers] = useState<MemberTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterChannel, setFilterChannel] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Modal Voucher Form State
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [editingVoucherId, setEditingVoucherId] = useState<number | null>(null);
  const [formVoucher, setFormVoucher] = useState({
    code: '',
    discountType: 'fixed',
    discountValue: '',
    minOrderValue: '0',
    maxDiscountAmount: '',
    startDate: '',
    endDate: '',
    usageLimit: '0',
    applicableChannel: 'all',
    requiredTierId: '1',
    status: 'active',
  });
  const [voucherSubmitting, setVoucherSubmitting] = useState(false);
  const [voucherError, setVoucherError] = useState('');

  // Modal Tier Form State
  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<MemberTier | null>(null);
  const [tierSubmitting, setTierSubmitting] = useState(false);

  // POS State
  const [posPhone, setPosPhone] = useState('');
  const [posSubtotal, setPosSubtotal] = useState<string>('50000000');
  const [posLoading, setPosLoading] = useState(false);
  const [posResult, setPosResult] = useState<POSSuggestionResult | null>(null);
  const [posAppliedVoucher, setPosAppliedVoucher] = useState<any | null>(null);

  // POS Checkout & Split Payment Modal State
  const [isPosCheckoutOpen, setIsPosCheckoutOpen] = useState(false);
  const [posPayMethod, setPosPayMethod] = useState<'mixed' | 'cash' | 'bank_transfer'>('mixed');
  const [posCashAmount, setPosCashAmount] = useState<string>('0');
  const [posBankAmount, setPosBankAmount] = useState<string>('0');
  const [posRefCode, setPosRefCode] = useState<string>('VQR-POS-999');
  const [posCheckoutSubmitting, setPosCheckoutSubmitting] = useState(false);

  // Load initial data
  const fetchData = async () => {
    setLoading(true);
    try {
      const [vouchersRes, tiersRes] = await Promise.all([
        apiClient.get('/vouchers/admin'),
        apiClient.get('/member-tiers'),
      ]);

      if (vouchersRes.data?.data?.vouchers) {
        setVouchers(vouchersRes.data.data.vouchers);
      }
      if (tiersRes.data?.data) {
        setTiers(tiersRes.data.data);
      }
    } catch (err: any) {
      console.error('Lỗi tải dữ liệu voucher & tiers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useRealtimeSync(['vouchers'], () => {
    fetchData();
  }, { debounceMs: 350 });

  // Format currency
  const formatVND = (amount: number | string | null | undefined) => {
    if (!amount) return '0 ₫';
    return Number(amount).toLocaleString('vi-VN') + ' ₫';
  };

  // Format Date for Input (YYYY-MM-DDTHH:mm) - Dùng múi giờ địa phương chuẩn
  const formatDateForInput = (dateStr: string | Date) => {
    if (!dateStr) return '';
    try {
      const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
      if (isNaN(d.getTime())) return '';
      const pad = (n: number) => String(n).padStart(2, '0');
      const year = d.getFullYear();
      const month = pad(d.getMonth() + 1);
      const day = pad(d.getDate());
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch {
      return '';
    }
  };

  // Format Date for Vietnamese Display
  const formatVietnameseDateTime = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const pad = (n: number) => String(n).padStart(2, '0');
      const dayName = days[d.getDay()];
      const day = pad(d.getDate());
      const month = pad(d.getMonth() + 1);
      const year = d.getFullYear();
      const hours = pad(d.getHours());
      const minutes = pad(d.getMinutes());
      return `${hours}:${minutes} • ${dayName}, ${day}/${month}/${year}`;
    } catch {
      return '';
    }
  };

  // Quick preset cho Thời Gian Bắt Đầu
  const applyQuickStartDate = (type: 'now' | 'today_start' | 'tomorrow_morning') => {
    const d = new Date();
    if (type === 'now') {
      // Giữ nguyên giờ phút hiện tại
    } else if (type === 'today_start') {
      d.setHours(0, 0, 0, 0);
    } else if (type === 'tomorrow_morning') {
      d.setDate(d.getDate() + 1);
      d.setHours(8, 0, 0, 0);
    }
    const newStartStr = formatDateForInput(d);

    let newEndStr = formVoucher.endDate;
    if (formVoucher.endDate) {
      const endD = new Date(formVoucher.endDate);
      if (endD.getTime() <= d.getTime()) {
        const autoEnd = new Date(d);
        autoEnd.setDate(autoEnd.getDate() + 30);
        autoEnd.setHours(23, 59, 0, 0);
        newEndStr = formatDateForInput(autoEnd);
      }
    }

    setFormVoucher((prev) => ({
      ...prev,
      startDate: newStartStr,
      endDate: newEndStr,
    }));
  };

  // Quick preset cho Thời Gian Kết Thúc
  const applyQuickEndDate = (daysOrType: number | 'end_year') => {
    const baseDate = formVoucher.startDate ? new Date(formVoucher.startDate) : new Date();
    const d = new Date(baseDate);
    if (typeof daysOrType === 'number') {
      d.setDate(d.getDate() + daysOrType);
      d.setHours(23, 59, 0, 0);
    } else if (daysOrType === 'end_year') {
      d.setMonth(11, 31);
      d.setHours(23, 59, 0, 0);
    }
    setFormVoucher((prev) => ({
      ...prev,
      endDate: formatDateForInput(d),
    }));
  };

  // Filter vouchers
  const filteredVouchers = vouchers.filter((v) => {
    const matchSearch = v.code.toLowerCase().includes(searchTerm.toLowerCase());
    const matchChannel = filterChannel === 'all' || v.applicableChannel === filterChannel;
    const matchStatus = filterStatus === 'all' || v.status === filterStatus;
    return matchSearch && matchChannel && matchStatus;
  });

  // Open Create Voucher Modal
  const openCreateModal = () => {
    const today = new Date();
    const nextMonth = new Date();
    nextMonth.setMonth(today.getMonth() + 1);

    setEditingVoucherId(null);
    setFormVoucher({
      code: '',
      discountType: 'fixed',
      discountValue: '',
      minOrderValue: '0',
      maxDiscountAmount: '',
      startDate: formatDateForInput(today.toISOString()),
      endDate: formatDateForInput(nextMonth.toISOString()),
      usageLimit: '0',
      applicableChannel: 'all',
      requiredTierId: tiers.length > 0 ? String(tiers[0].id) : '1',
      status: 'active',
    });
    setVoucherError('');
    setIsVoucherModalOpen(true);
  };

  // Open Edit Voucher Modal
  const openEditModal = (v: Voucher) => {
    setEditingVoucherId(v.id);
    setFormVoucher({
      code: v.code,
      discountType: v.discountType,
      discountValue: String(v.discountValue),
      minOrderValue: String(v.minOrderValue),
      maxDiscountAmount: v.maxDiscountAmount ? String(v.maxDiscountAmount) : '',
      startDate: formatDateForInput(v.startDate),
      endDate: formatDateForInput(v.endDate),
      usageLimit: String(v.usageLimit),
      applicableChannel: v.applicableChannel,
      requiredTierId: String(v.requiredTierId || '1'),
      status: v.status,
    });
    setVoucherError('');
    setIsVoucherModalOpen(true);
  };

  // Handle Save Voucher
  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherSubmitting(true);
    setVoucherError('');

    try {
      // 1. Validate Mức giảm
      const discountNum = Number(formVoucher.discountValue);
      if (isNaN(discountNum) || discountNum <= 0) {
        setVoucherError('Mức giảm giá phải là số dương lớn hơn 0');
        setVoucherSubmitting(false);
        return;
      }

      if (formVoucher.discountType === 'percent' && (discountNum < 1 || discountNum > 100)) {
        setVoucherError('Mức giảm giá theo phần trăm phải nằm trong khoảng từ 1% đến 100%');
        setVoucherSubmitting(false);
        return;
      }

      // 2. Validate Đơn tối thiểu
      const minOrderNum = Number(formVoucher.minOrderValue) || 0;
      if (minOrderNum < 0) {
        setVoucherError('Đơn hàng tối thiểu không được là số âm');
        setVoucherSubmitting(false);
        return;
      }

      // 3. Validate Giảm tối đa
      const maxDiscountNum = formVoucher.maxDiscountAmount ? Number(formVoucher.maxDiscountAmount) : null;
      if (maxDiscountNum !== null && maxDiscountNum < 0) {
        setVoucherError('Giảm tối đa không được là số âm');
        setVoucherSubmitting(false);
        return;
      }

      // 4. Validate Tổng lượt dùng
      const usageLimitNum = Number(formVoucher.usageLimit) || 0;
      if (usageLimitNum < 0) {
        setVoucherError('Tổng lượt dùng không được là số âm');
        setVoucherSubmitting(false);
        return;
      }

      // 5. Validate Thời gian bắt đầu và kết thúc
      if (!formVoucher.startDate || !formVoucher.endDate) {
        setVoucherError('Vui lòng chọn thời gian bắt đầu và thời gian kết thúc');
        setVoucherSubmitting(false);
        return;
      }

      const startTimestamp = new Date(formVoucher.startDate).getTime();
      const endTimestamp = new Date(formVoucher.endDate).getTime();
      if (isNaN(startTimestamp) || isNaN(endTimestamp)) {
        setVoucherError('Thời gian bắt đầu hoặc kết thúc không hợp lệ');
        setVoucherSubmitting(false);
        return;
      }

      if (startTimestamp >= endTimestamp) {
        setVoucherError('Thời gian kết thúc phải diễn ra sau thời gian bắt đầu');
        setVoucherSubmitting(false);
        return;
      }

      const payload = {
        code: formVoucher.code.trim().toUpperCase(),
        discountType: formVoucher.discountType,
        discountValue: discountNum,
        minOrderValue: minOrderNum,
        maxDiscountAmount: maxDiscountNum,
        startDate: new Date(formVoucher.startDate).toISOString(),
        endDate: new Date(formVoucher.endDate).toISOString(),
        usageLimit: usageLimitNum,
        applicableChannel: formVoucher.applicableChannel,
        requiredTierId: Number(formVoucher.requiredTierId),
        status: formVoucher.status,
      };

      if (editingVoucherId) {
        await apiClient.put(`/vouchers/admin/${editingVoucherId}`, payload);
      } else {
        await apiClient.post('/vouchers/admin', payload);
      }

      setIsVoucherModalOpen(false);
      await fetchData();
    } catch (err: any) {
      setVoucherError(err.response?.data?.message || err.message || 'Có lỗi xảy ra khi lưu chiến dịch');
    } finally {
      setVoucherSubmitting(false);
    }
  };

  // Handle Delete Voucher
  const handleDeleteVoucher = async (id: number, code: string) => {
    if (!window.confirm(`Bạn có chắc muốn xóa mã giảm giá "${code}" không?`)) return;

    try {
      await apiClient.delete(`/vouchers/admin/${id}`);
      await fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể xóa mã giảm giá');
    }
  };

  // Open Create Tier Modal
  const openCreateTierModal = () => {
    setEditingTier({ id: 0, name: '', minSpending: '0', discountPercent: '0' });
    setIsTierModalOpen(true);
  };

  // Open Edit Tier Modal
  const openEditTierModal = (tier: MemberTier) => {
    setEditingTier({ ...tier });
    setIsTierModalOpen(true);
  };

  // Handle Save Tier (Create or Update)
  const handleSaveTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;
    setTierSubmitting(true);

    try {
      const payload = {
        name: editingTier.name.trim(),
        minSpending: Number(editingTier.minSpending),
        discountPercent: Number(editingTier.discountPercent),
      };
      if (editingTier.id > 0) {
        await apiClient.put(`/member-tiers/${editingTier.id}`, payload);
      } else {
        await apiClient.post('/member-tiers', payload);
      }

      setIsTierModalOpen(false);
      await fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể lưu hạng thành viên');
    } finally {
      setTierSubmitting(false);
    }
  };

  // Handle Delete Tier
  const handleDeleteTier = async (tier: MemberTier) => {
    if (!window.confirm(`Xác nhận xóa hạng "${tier.name}"?`)) return;
    try {
      await apiClient.delete(`/member-tiers/${tier.id}`);
      await fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể xóa hạng thành viên này');
    }
  };

  // POS Auto-Suggest Scan
  const handlePOSScan = async () => {
    setPosLoading(true);
    setPosAppliedVoucher(null);
    try {
      const cleanPhone = normalizeVietnamPhone(posPhone.trim());
      const res = await apiClient.post('/vouchers/pos/suggest', {
        phone: cleanPhone,
        subtotal: Number(posSubtotal) || 0,
      });

      if (res.data?.data) {
        setPosResult(res.data.data);
        if (res.data.data.bestVoucher) {
          setPosAppliedVoucher(res.data.data.bestVoucher);
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi quét gợi ý mã giảm giá');
    } finally {
      setPosLoading(false);
    }
  };

  // Open POS Checkout Modal
  const handleOpenPosCheckout = () => {
    const finalAmount = Math.max(0, Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0));
    // Default split: if finalAmount >= 12M, split 10M cash and remaining banking
    if (finalAmount >= 12000000) {
      setPosCashAmount('10000000');
      setPosBankAmount(String(finalAmount - 10000000));
    } else {
      setPosCashAmount(String(finalAmount));
      setPosBankAmount('0');
    }
    setPosPayMethod('mixed');
    setIsPosCheckoutOpen(true);
  };

  // Confirm POS Checkout
  const handleConfirmPosCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmount = Math.max(0, Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0));
    const cash = Number(posCashAmount) || 0;
    const bank = Number(posBankAmount) || 0;

    let payments = [];
    if (posPayMethod === 'cash') {
      payments.push({ method: 'cash', amount: finalAmount, note: '100% Tiền mặt tại quầy' });
    } else if (posPayMethod === 'bank_transfer') {
      payments.push({
        method: 'bank_transfer',
        amount: finalAmount,
        referenceCode: posRefCode,
        note: '100% Chuyển khoản ngân hàng',
      });
    } else {
      if (!Number.isFinite(cash) || !Number.isFinite(bank) || cash < 0 || bank < 0) {
        alert('Số tiền mặt và chuyển khoản không được âm hoặc không hợp lệ.');
        return;
      }
      if (cash + bank !== finalAmount) {
        alert(
          `Số tiền phân bổ (Tiền mặt: ${formatVND(cash)} + Banking: ${formatVND(
            bank
          )} = ${formatVND(cash + bank)}) phải bằng đúng Thực thu tại quầy (${formatVND(finalAmount)})`
        );
        return;
      }
      payments.push({ method: 'cash', amount: cash, note: 'Tiền mặt nạp két ca' });
      payments.push({
        method: 'bank_transfer',
        amount: bank,
        referenceCode: posRefCode,
        note: 'Chuyển khoản ngân hàng',
      });
    }

    setPosCheckoutSubmitting(true);
    try {
      const voucherSummary = posAppliedVoucher?.code
        ? `Mã Voucher khuyến nghị: ${posAppliedVoucher.code} (Giảm ${formatVND(posAppliedVoucher.discountAmount)})`
        : 'Chưa chọn Voucher áp dụng';
      alert(
        `Chức năng tạo đơn & trừ Serial chỉ thực hiện tại Quầy POS (Trang Đơn Hàng /orders).\n` +
          `- Khách hàng đã tra cứu: ${posResult?.customer?.name || 'Khách lẻ'} (${posPhone || 'N/A'})\n` +
          `- ${voucherSummary}\n` +
          `Vui lòng sang mục "Quản Lý Đơn Hàng & POS" để quét số Serial đồng hồ và hoàn tất thanh toán (${formatVND(finalAmount)}).`
      );
      setIsPosCheckoutOpen(false);
    } finally {
      setPosCheckoutSubmitting(false);
    }
  };

  return (
    <AdminShell
      title="Khuyến Mãi, Hạng Thành Viên & POS"
      subtitle="Quản trị chiến dịch Voucher đa kênh, hạn mức thăng hạng CRM và động cơ gợi ý mã tại quầy"
    >
      <div className="space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2.5 border-b border-slate-200 dark:border-white/[0.08] pb-3">
          <button
            onClick={() => setActiveTab('vouchers')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'vouchers'
                ? 'bg-[#d4af37] text-black shadow-md shadow-amber-500/20'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
            }`}
          >
            <FontAwesomeIcon icon={faTicket} />
            Chiến Dịch Voucher ({vouchers.length})
          </button>

          <button
            onClick={() => setActiveTab('tiers')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'tiers'
                ? 'bg-[#d4af37] text-black shadow-md shadow-amber-500/20'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
            }`}
          >
            <FontAwesomeIcon icon={faCrown} />
            Hạng Thành Viên & Chiết Khấu ({tiers.length})
          </button>

          <button
            onClick={() => setActiveTab('pos')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'pos'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
            }`}
          >
            <FontAwesomeIcon icon={faCashRegister} />
            Bán Hàng Tại Quầy (POS Auto-Suggest)
          </button>
        </div>

        {/* =========================================================================
            TAB 1: CHIẾN DỊCH VOUCHER
        ========================================================================= */}
        {activeTab === 'vouchers' && (
          <div className="space-y-6">
            {/* Top Stats Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="luxury-card p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
                <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 mb-2">
                  <span className="text-xs">Tổng Chiến Dịch</span>
                  <FontAwesomeIcon icon={faTicket} className="text-[#9a741e] dark:text-[#d4af37]" />
                </div>
                <div className="text-2xl font-light text-slate-900 dark:text-white font-mono">{vouchers.length}</div>
              </div>

              <div className="luxury-card p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
                <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 mb-2">
                  <span className="text-xs">Đang Kích Hoạt</span>
                  <FontAwesomeIcon icon={faWandMagicSparkles} className="text-emerald-700 dark:text-emerald-400" />
                </div>
                <div className="text-2xl font-light text-emerald-700 dark:text-emerald-400 font-mono">
                  {vouchers.filter((v) => v.status === 'active').length}
                </div>
              </div>

              <div className="luxury-card p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
                <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 mb-2">
                  <span className="text-xs">Lượt Sử Dụng Tích Lũy</span>
                  <FontAwesomeIcon icon={faReceipt} className="text-[#9a741e] dark:text-[#d4af37]" />
                </div>
                <div className="text-2xl font-light text-[#9a741e] dark:text-[#d4af37] font-mono">
                  {vouchers.reduce((acc, v) => acc + (v.usedCount || 0), 0)}
                </div>
              </div>

              <div className="luxury-card p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
                <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 mb-2">
                  <span className="text-xs">Kênh Offline Tại Quầy</span>
                  <FontAwesomeIcon icon={faStore} className="text-sky-400" />
                </div>
                <div className="text-2xl font-light text-sky-400 font-mono">
                  {vouchers.filter((v) => v.applicableChannel !== 'online').length}
                </div>
              </div>
            </div>

            {/* Filter and Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                {/* Search */}
                <div className="relative min-w-[200px]">
                  <FontAwesomeIcon
                    icon={faSearch}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-stone-500 text-xs"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm theo mã voucher..."
                    className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]/50"
                  />
                </div>

                {/* Filter Channel */}
                <select
                  value={filterChannel}
                  onChange={(e) => setFilterChannel(e.target.value)}
                  className="px-3 py-1.5 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-slate-600 dark:text-stone-300 focus:outline-none focus:border-[#d4af37]/50"
                >
                  <option value="all">Tất cả kênh</option>
                  <option value="online">Chỉ Online</option>
                  <option value="offline">Chỉ Offline (Tại Quầy)</option>
                </select>

                {/* Filter Status */}
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-1.5 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-slate-600 dark:text-stone-300 focus:outline-none focus:border-[#d4af37]/50"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="active">Đang kích hoạt</option>
                  <option value="inactive">Đang tạm dừng</option>
                </select>
              </div>

              {/* Action Button */}
              {canManageAdminCatalog && (
                <button
                  onClick={openCreateModal}
                  className="w-full sm:w-auto px-4 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#d4af37]/10"
                >
                  <FontAwesomeIcon icon={faPlus} />
                  Tạo Chiến Dịch Voucher
                </button>
              )}
            </div>

            {/* Vouchers Table */}
            <div className="luxury-card rounded-xl border border-slate-200 dark:border-white/[0.06] overflow-hidden bg-slate-50 dark:bg-black/40">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F3F0E9] dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Mã Voucher</th>
                      <th className="py-3 px-4">Mức Giảm</th>
                      <th className="py-3 px-4">Kênh Áp Dụng</th>
                      <th className="py-3 px-4">Đơn Tối Thiểu</th>
                      <th className="py-3 px-4">Hạng Yêu Cầu</th>
                      <th className="py-3 px-4">Lượt Dùng</th>
                      <th className="py-3 px-4">Hiệu Lực</th>
                      <th className="py-3 px-4">Trạng Thái</th>
                      <th className="py-3 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="text-center py-8 text-slate-500 dark:text-stone-500">
                          Đang tải danh sách chiến dịch...
                        </td>
                      </tr>
                    ) : filteredVouchers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-8 text-slate-500 dark:text-stone-500">
                          Chưa có mã giảm giá nào phù hợp với bộ lọc
                        </td>
                      </tr>
                    ) : (
                      filteredVouchers.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-[#9a741e] dark:text-[#d4af37]">
                            {v.code}
                          </td>
                          <td className="py-3 px-4 text-slate-900 dark:text-white">
                            {v.discountType === 'percent' ? (
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {Number(v.discountValue)}%
                                {v.maxDiscountAmount && (
                                  <span className="text-[10px] text-slate-600 dark:text-stone-400 block font-normal">
                                    Tối đa: {formatVND(v.maxDiscountAmount)}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatVND(v.discountValue)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {v.applicableChannel === 'online' && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-sky-400">
                                <FontAwesomeIcon icon={faGlobe} className="text-[10px]" /> Online
                              </span>
                            )}
                            {v.applicableChannel === 'offline' && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                                <FontAwesomeIcon icon={faStore} className="text-[10px]" /> Quầy POS
                              </span>
                            )}
                            {v.applicableChannel === 'all' && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-stone-300">
                                Đa Kênh (All)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-stone-300 font-mono">
                            {formatVND(v.minOrderValue)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-stone-300">
                              <FontAwesomeIcon icon={faCrown} className="text-[#9a741e] dark:text-[#d4af37] text-[10px]" />
                              {v.requiredTier?.name || 'Tất cả'}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-stone-300">
                            <span className="text-slate-900 dark:text-white font-medium">{v.usedCount}</span> /{' '}
                            {v.usageLimit > 0 ? v.usageLimit : '∞'}
                          </td>
                          <td className="py-3 px-4 text-[11px]">
                            <div className="space-y-0.5 font-mono text-[11px]">
                              <div className="text-slate-600 dark:text-stone-300 flex items-center gap-1.5">
                                <span className="text-slate-500 dark:text-stone-500 text-[10px] uppercase font-sans">Từ:</span>
                                <span>{new Date(v.startDate).toLocaleDateString('vi-VN')}</span>
                              </div>
                              <div className="text-slate-600 dark:text-stone-300 flex items-center gap-1.5">
                                <span className="text-slate-500 dark:text-stone-500 text-[10px] uppercase font-sans">Đến:</span>
                                <span className="text-slate-900 dark:text-white font-medium">{new Date(v.endDate).toLocaleDateString('vi-VN')}</span>
                              </div>
                            </div>
                            <div className="mt-1">
                              {(() => {
                                const now = new Date().getTime();
                                const start = new Date(v.startDate).getTime();
                                const end = new Date(v.endDate).getTime();
                                if (now < start) {
                                  return (
                                    <span className="inline-block text-[10px] text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                      Sắp diễn ra
                                    </span>
                                  );
                                }
                                if (now > end) {
                                  return (
                                    <span className="inline-block text-[10px] text-slate-600 dark:text-stone-400 bg-stone-500/10 px-1.5 py-0.5 rounded border border-stone-500/20">
                                      Đã hết hạn
                                    </span>
                                  );
                                }
                                const remainingDays = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
                                return (
                                  <span className="inline-block text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                    Còn {remainingDays} ngày
                                  </span>
                                );
                              })()}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {v.status === 'active' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                Đang chạy
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-500/10 text-slate-600 dark:text-stone-400 border border-stone-500/30">
                                Tạm dừng
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canManageAdminCatalog ? (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => openEditModal(v)}
                                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                                  title="Chỉnh sửa"
                                >
                                  <FontAwesomeIcon icon={faPen} className="text-xs" />
                                </button>
                                <button
                                  onClick={() => handleDeleteVoucher(v.id, v.code)}
                                  className="p-1.5 rounded hover:bg-red-500/10 text-slate-600 dark:text-stone-400 hover:text-red-400 transition-colors"
                                  title="Xóa"
                                >
                                  <FontAwesomeIcon icon={faTrash} className="text-xs" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-500 dark:text-stone-500">Chỉ xem</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: HẠNG THÀNH VIÊN & CHIẾT KHẤU (MEMBER TIERS)
        ========================================================================= */}
        {activeTab === 'tiers' && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl border border-[#b38f28]/25 dark:border-[#d4af37]/20 bg-[#d4af37]/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <FontAwesomeIcon icon={faCrown} className="text-[#9a741e] dark:text-[#d4af37] text-lg mt-0.5" />
                <div className="text-xs text-slate-600 dark:text-stone-300 leading-relaxed">
                  <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold block mb-1">
                    Quy Tắc Thăng Hạng CRM & Tự Động Giảm Giá Theo Hạng:
                  </span>
                  Khi đơn hoàn tất (<span className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono">completed</span>), hệ thống tự cộng chi tiêu và nâng bậc. Khi Admin thay đổi mốc tiền hoặc % giảm, hạng của toàn bộ khách hàng sẽ tự động đồng bộ lại và áp dụng trực tiếp vào mỗi đơn Online/POS.
                </div>
              </div>
              {canManageAdminCatalog && (
                <button
                  onClick={openCreateTierModal}
                  className="px-4 py-2 rounded-lg bg-[#d4af37] hover:bg-[#c29f2f] text-black text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <FontAwesomeIcon icon={faPlus} className="text-[11px]" />
                  <span>Thêm Bậc Member</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {tiers.map((tier) => (
                <div
                  key={tier.id}
                  className="luxury-card rounded-xl border border-slate-200 dark:border-white/[0.08] p-5 flex flex-col justify-between relative overflow-hidden bg-white dark:bg-gradient-to-b dark:from-black/60 dark:to-black/30 hover:border-[#d4af37]/40 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-mono tracking-wider text-[#9a741e] dark:text-[#d4af37]">
                        Mã Hạng #{tier.id}
                      </span>
                      <FontAwesomeIcon icon={faCrown} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
                    </div>

                    <h4 className="text-lg font-light text-slate-900 dark:text-white tracking-wide">{tier.name}</h4>

                    <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-2 text-xs">
                      <div>
                        <span className="text-slate-600 dark:text-stone-400 text-[11px] block">Mức chi tiêu tối thiểu:</span>
                        <span className="text-slate-900 dark:text-white font-mono font-medium text-sm">
                          {formatVND(tier.minSpending)}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-600 dark:text-stone-400 text-[11px] block">Chiết khấu mặc định đơn hàng:</span>
                        <span className="text-[#9a741e] dark:text-[#d4af37] font-mono font-semibold text-base">
                          {Number(tier.discountPercent)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {canManageAdminCatalog && (
                    <div className="mt-6 flex items-center gap-2">
                      <button
                        onClick={() => openEditTierModal(tier)}
                        className="flex-1 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-slate-900 dark:text-stone-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FontAwesomeIcon icon={faPen} className="text-[10px]" />
                        Sửa Mốc & %
                      </button>
                      <button
                        onClick={() => handleDeleteTier(tier)}
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-lg text-xs text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                        title="Xóa bậc member"
                      >
                        <FontAwesomeIcon icon={faTrash} className="text-[11px]" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 3: BÁN HÀNG TẠI QUẦY (OFFLINE POS AUTO-SUGGEST)
        ========================================================================= */}
        {activeTab === 'pos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Input & Scan */}
            <div className="lg:col-span-5 space-y-5">
              <div className="luxury-card p-6 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/40 space-y-4">
                <div className="flex items-center gap-2 text-[#9a741e] dark:text-[#d4af37] font-semibold text-sm">
                  <FontAwesomeIcon icon={faCashRegister} />
                  <span>Tra Cứu Khách Hàng & Quét Ưu Đãi Tại Quầy</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-slate-600 dark:text-stone-300 block mb-1">
                      Số Điện Thoại Khách Hàng:
                    </label>
                    <input
                      type="text"
                      value={posPhone}
                      onChange={(e) => setPosPhone(e.target.value)}
                      placeholder="VD: 0988123456"
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-600 dark:text-stone-300 block mb-1">
                      Tổng Tiền Tạm Tính Tại Quầy (₫):
                    </label>
                    <input
                      type="number"
                      value={posSubtotal}
                      onChange={(e) => setPosSubtotal(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-xs text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                    <span className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 block">
                      Tương đương: <span className="text-[#9a741e] dark:text-[#d4af37]">{formatVND(posSubtotal)}</span>
                    </span>
                  </div>

                  <button
                    onClick={handlePOSScan}
                    disabled={posLoading}
                    className="w-full py-2.5 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold text-xs rounded-lg flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#d4af37]/10 disabled:opacity-50"
                  >
                    <FontAwesomeIcon icon={faWandMagicSparkles} />
                    {posLoading ? 'Đang phân tích...' : 'Tự Động Quét Mã Tốt Nhất (Auto-Suggest)'}
                  </button>
                </div>
              </div>

              {/* Customer Profile Card */}
              {posResult && (
                <div className="luxury-card p-5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/40 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-stone-400">
                    <span>Hồ Sơ Khách Hàng</span>
                    <span className="font-mono text-[#9a741e] dark:text-[#d4af37]">ID: {posResult.customer.id || 'Vãng lai'}</span>
                  </div>

                  <div className="text-base text-slate-900 dark:text-white font-medium flex items-center gap-2">
                    {posResult.customer.name}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                      <FontAwesomeIcon icon={faCrown} className="mr-1 text-[9px]" />
                      {posResult.customer.tier.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-white/[0.06] text-xs">
                    <div>
                      <span className="text-slate-600 dark:text-stone-400 text-[11px] block">Chi tiêu tích lũy:</span>
                      <span className="text-slate-900 dark:text-white font-mono font-medium">
                        {formatVND(posResult.customer.totalSpending)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-stone-400 text-[11px] block">Chiết khấu hạng:</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">
                        {Number(posResult.customer.tier.discountPercent)}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Suggestion & Results */}
            <div className="lg:col-span-7 space-y-5">
              {posResult ? (
                <>
                  {/* Highlight Best Voucher */}
                  {posResult.bestVoucher ? (
                    <div className="luxury-card p-6 rounded-xl border-2 border-[#d4af37] bg-[#d4af37]/[0.04] relative overflow-hidden">
                      <div className="flex items-center justify-between mb-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#d4af37] text-black text-[10px] font-bold tracking-wider uppercase">
                          Khuyên Dùng Tốt Nhất Cho Khách
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold text-sm">
                          Tiết kiệm: -{formatVND(posResult.bestVoucher.discountAmount)}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-xl font-mono font-bold text-slate-900 dark:text-white tracking-wide">
                            {posResult.bestVoucher.code}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-stone-300 mt-1">
                            {posResult.bestVoucher.discountType === 'percent'
                              ? `Giảm ${posResult.bestVoucher.discountValue}% trên tổng đơn hàng`
                              : `Giảm trực tiếp ${formatVND(posResult.bestVoucher.discountValue)}`}
                          </div>
                        </div>

                        <button
                          onClick={() => setPosAppliedVoucher(posResult.bestVoucher)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            posAppliedVoucher?.id === posResult.bestVoucher.id
                              ? 'bg-emerald-500 text-white'
                              : 'bg-[#d4af37] hover:bg-[#c29f2f] text-black'
                          }`}
                        >
                          <FontAwesomeIcon icon={faCheck} />
                          {posAppliedVoucher?.id === posResult.bestVoucher.id ? 'Đang Áp Dụng' : 'Chọn Áp Dụng'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="luxury-card p-5 rounded-xl border border-slate-200 dark:border-white/[0.08] text-center text-xs text-slate-600 dark:text-stone-400">
                      Không có mã voucher offline nào đủ điều kiện cho đơn hàng này.
                    </div>
                  )}

                  {/* Summary Box */}
                  <div className="luxury-card p-5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/50 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-stone-300">
                      <span>Tổng tiền tạm tính ban đầu:</span>
                      <span className="font-mono text-slate-900 dark:text-white">{formatVND(posSubtotal)}</span>
                    </div>
                    {posAppliedVoucher && (
                      <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
                        <span>Giảm giá từ Voucher ({posAppliedVoucher.code}):</span>
                        <span className="font-mono font-semibold">
                          -{formatVND(posAppliedVoucher.discountAmount)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-900 dark:text-white">Thực thu tại quầy:</span>
                      <span className="font-mono font-bold text-lg text-[#9a741e] dark:text-[#d4af37]">
                        {formatVND(
                          Math.max(
                            0,
                            Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0)
                          )
                        )}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                      <button
                        onClick={handleOpenPosCheckout}
                        className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
                      >
                        <FontAwesomeIcon icon={faCashRegister} />
                        Tiến Hành Thanh Toán & Chốt Đơn Quầy (Hỗ Trợ Split Payment)
                      </button>
                    </div>
                  </div>

                  {/* Other eligible / ineligible vouchers */}
                  <div className="space-y-3">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-stone-400">
                      Tất Cả Voucher Quầy Khả Dụng ({posResult.eligibleVouchers.length})
                    </h5>

                    <div className="space-y-2">
                      {posResult.eligibleVouchers.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-3 rounded-lg border border-slate-200 dark:border-white/[0.06] bg-black/30 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold text-[#9a741e] dark:text-[#d4af37] mr-2">{ev.code}</span>
                            <span className="text-slate-600 dark:text-stone-300">
                              Giảm {ev.discountType === 'percent' ? `${ev.discountValue}%` : formatVND(ev.discountValue)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-emerald-700 dark:text-emerald-400 font-mono">
                              -{formatVND(ev.discountAmount)}
                            </span>
                            <button
                              onClick={() => setPosAppliedVoucher(ev)}
                              className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                                posAppliedVoucher?.id === ev.id
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-white/[0.05] hover:bg-white/[0.1] text-stone-300'
                              }`}
                            >
                              {posAppliedVoucher?.id === ev.id ? 'Đang chọn' : 'Chọn'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {posResult.otherVouchers.length > 0 && (
                      <div className="space-y-2 pt-3">
                        <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-stone-500">
                          Chưa Đủ Điều Kiện ({posResult.otherVouchers.length})
                        </h5>
                        {posResult.otherVouchers.map((ov) => (
                          <div
                            key={ov.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-white/[0.03] bg-black/20 flex items-center justify-between text-xs opacity-60"
                          >
                            <span className="font-mono text-slate-600 dark:text-stone-400">{ov.code}</span>
                            <span className="text-amber-700 dark:text-amber-400 text-[11px]">{ov.ineligibleReason}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="luxury-card p-12 rounded-xl border border-slate-200 dark:border-white/[0.06] text-center space-y-3 bg-black/20">
                  <FontAwesomeIcon icon={faWandMagicSparkles} className="text-[#9a741e] dark:text-[#d4af37] text-3xl opacity-50" />
                  <h4 className="text-sm font-medium text-slate-900 dark:text-white">Chưa Có Dữ Liệu Quét</h4>
                  <p className="text-xs text-slate-600 dark:text-stone-400 max-w-sm mx-auto">
                    Vui lòng nhập số điện thoại khách hàng và tổng tiền đơn tạm tính ở cột bên trái,
                    sau đó bấm "Tự Động Quét Mã Tốt Nhất".
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL TẠO / SỬA CHIẾN DỊCH VOUCHER
        ========================================================================= */}
        {isVoucherModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faTicket} className="text-[#9a741e] dark:text-[#d4af37]" />
                  {editingVoucherId ? 'Cập Nhật Chiến Dịch Voucher' : 'Tạo Chiến Dịch Voucher Mới'}
                </h3>
                <button
                  onClick={() => setIsVoucherModalOpen(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {voucherError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
                  {voucherError}
                </div>
              )}

              <form onSubmit={handleSaveVoucher} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Mã Code (Tự in hoa):</label>
                    <input
                      type="text"
                      required
                      value={formVoucher.code}
                      onChange={(e) => setFormVoucher({ ...formVoucher, code: e.target.value.toUpperCase() })}
                      placeholder="VD: ROLEXVIP5M"
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Loại Giảm Giá:</label>
                    <select
                      value={formVoucher.discountType}
                      onChange={(e) => setFormVoucher({ ...formVoucher, discountType: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="fixed">Cố định theo số tiền (₫)</option>
                      <option value="percent">Theo phần trăm (%)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">
                      Mức Giảm ({formVoucher.discountType === 'percent' ? '%' : '₫'}):
                    </label>
                    <input
                      type="number"
                      required
                      min={formVoucher.discountType === 'percent' ? 1 : 1000}
                      max={formVoucher.discountType === 'percent' ? 100 : undefined}
                      value={formVoucher.discountValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || Number(val) >= 0) {
                          setFormVoucher({ ...formVoucher, discountValue: val });
                        }
                      }}
                      placeholder={formVoucher.discountType === 'percent' ? 'VD: 10 (%)' : 'VD: 500000 (₫)'}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Giảm Tối Đa (Nếu %):</label>
                    <input
                      type="number"
                      min="0"
                      disabled={formVoucher.discountType !== 'percent'}
                      value={formVoucher.maxDiscountAmount}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || Number(val) >= 0) {
                          setFormVoucher({ ...formVoucher, maxDiscountAmount: val });
                        }
                      }}
                      placeholder="0 = Không giới hạn"
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37] disabled:opacity-40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Đơn Hàng Tối Thiểu (₫):</label>
                    <input
                      type="number"
                      min="0"
                      value={formVoucher.minOrderValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || Number(val) >= 0) {
                          setFormVoucher({ ...formVoucher, minOrderValue: val });
                        }
                      }}
                      placeholder="0"
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Hạng Thành Viên Tối Thiểu:</label>
                    <select
                      value={formVoucher.requiredTierId}
                      onChange={(e) => setFormVoucher({ ...formVoucher, requiredTierId: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      {tiers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} (Từ {formatVND(t.minSpending)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Kênh Áp Dụng:</label>
                    <select
                      value={formVoucher.applicableChannel}
                      onChange={(e) => setFormVoucher({ ...formVoucher, applicableChannel: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="all">Đa kênh (Online & Quầy POS)</option>
                      <option value="online">Chỉ Online Website</option>
                      <option value="offline">Chỉ Offline Tại Quầy</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Tổng Lượt Dùng (0 = Không giới hạn):</label>
                    <input
                      type="number"
                      min="0"
                      value={formVoucher.usageLimit}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || Number(val) >= 0) {
                          setFormVoucher({ ...formVoucher, usageLimit: val });
                        }
                      }}
                      placeholder="0 = Không giới hạn"
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Thời Gian Bắt Đầu */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-600 dark:text-stone-300 font-medium flex items-center gap-1.5 text-xs">
                        <FontAwesomeIcon icon={faCalendarDays} className="text-[#9a741e] dark:text-[#d4af37]" />
                        Thời Gian Bắt Đầu:
                      </label>
                      <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">Bắt buộc</span>
                    </div>

                    <div className="relative">
                      <input
                        type="datetime-local"
                        required
                        style={{ colorScheme: 'dark' }}
                        value={formVoucher.startDate}
                        onClick={(e) => (e.currentTarget as any).showPicker?.()}
                        onChange={(e) => setFormVoucher({ ...formVoucher, startDate: e.target.value })}
                        className="w-full px-3 py-2 pr-9 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37] cursor-pointer hover:border-[#d4af37]/40 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          const input = e.currentTarget.parentElement?.querySelector('input');
                          (input as any)?.showPicker?.();
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9a741e] dark:text-[#d4af37] hover:text-[#f3d267] p-1 transition-colors"
                        title="Bấm để chọn ngày giờ"
                      >
                        <FontAwesomeIcon icon={faCalendarDays} className="text-xs" />
                      </button>
                    </div>

                    {formVoucher.startDate && (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-light flex items-center gap-1.5 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
                        <FontAwesomeIcon icon={faClock} className="text-[10px]" />
                        <span>{formatVietnameseDateTime(formVoucher.startDate)}</span>
                      </div>
                    )}

                    {/* Quick Preset Chips for Start Date */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-stone-500">Chọn nhanh:</span>
                      <button
                        type="button"
                        onClick={() => applyQuickStartDate('now')}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        Hiện tại
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickStartDate('today_start')}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        Đầu ngày (00:00)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickStartDate('tomorrow_morning')}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        Sáng mai (08:00)
                      </button>
                    </div>
                  </div>

                  {/* Thời Gian Kết Thúc */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-600 dark:text-stone-300 font-medium flex items-center gap-1.5 text-xs">
                        <FontAwesomeIcon icon={faCalendarDays} className="text-[#9a741e] dark:text-[#d4af37]" />
                        Thời Gian Kết Thúc:
                      </label>
                      <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">Bắt buộc</span>
                    </div>

                    <div className="relative">
                      <input
                        type="datetime-local"
                        required
                        style={{ colorScheme: 'dark' }}
                        value={formVoucher.endDate}
                        onClick={(e) => (e.currentTarget as any).showPicker?.()}
                        onChange={(e) => setFormVoucher({ ...formVoucher, endDate: e.target.value })}
                        className="w-full px-3 py-2 pr-9 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37] cursor-pointer hover:border-[#d4af37]/40 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          const input = e.currentTarget.parentElement?.querySelector('input');
                          (input as any)?.showPicker?.();
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9a741e] dark:text-[#d4af37] hover:text-[#f3d267] p-1 transition-colors"
                        title="Bấm để chọn ngày giờ"
                      >
                        <FontAwesomeIcon icon={faCalendarDays} className="text-xs" />
                      </button>
                    </div>

                    {formVoucher.endDate && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400 font-light flex items-center gap-1.5 bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                        <FontAwesomeIcon icon={faClock} className="text-[10px]" />
                        <span>{formatVietnameseDateTime(formVoucher.endDate)}</span>
                      </div>
                    )}

                    {/* Quick Preset Chips for End Date */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-stone-500">Cộng thêm:</span>
                      <button
                        type="button"
                        onClick={() => applyQuickEndDate(7)}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        +7 Ngày
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickEndDate(14)}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        +14 Ngày
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickEndDate(30)}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        +30 Ngày
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickEndDate(90)}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        +3 Tháng
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickEndDate('end_year')}
                        className="px-2 py-0.5 rounded text-[10px] bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 hover:text-[#d4af37] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-colors"
                      >
                        Hết năm
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Trạng Thái Chiến Dịch:</label>
                  <select
                    value={formVoucher.status}
                    onChange={(e) => setFormVoucher({ ...formVoucher, status: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="active">Kích hoạt ngay (Active)</option>
                    <option value="inactive">Tạm dừng (Inactive)</option>
                  </select>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsVoucherModalOpen(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300 transition-colors"
                  >
                    Hủy Bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={voucherSubmitting}
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg transition-all disabled:opacity-50"
                  >
                    {voucherSubmitting ? 'Đang lưu...' : editingVoucherId ? 'Lưu Thay Đổi' : 'Tạo Chiến Dịch'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL SỬA MỐC HẠNG THÀNH VIÊN
        ========================================================================= */}
        {isTierModalOpen && editingTier && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faCrown} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Điều Chỉnh Mốc Thăng Hạng CRM
                </h3>
                <button
                  onClick={() => setIsTierModalOpen(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleSaveTier} className="space-y-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Tên Hạng:</label>
                  <input
                    type="text"
                    required
                    value={editingTier.name}
                    onChange={(e) => setEditingTier({ ...editingTier, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Mức Chi Tiêu Tối Thiểu Để Thăng Hạng (₫):
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingTier.minSpending}
                    onChange={(e) => setEditingTier({ ...editingTier, minSpending: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">
                    Tỷ Lệ Chiết Khấu Mặc Định Mọi Đơn Hàng (%):
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    required
                    value={editingTier.discountPercent}
                    onChange={(e) => setEditingTier({ ...editingTier, discountPercent: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsTierModalOpen(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300 transition-colors cursor-pointer"
                  >
                    Hủy Bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={tierSubmitting}
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {tierSubmitting ? 'Đang lưu...' : editingTier.id > 0 ? 'Cập Nhật Hạng' : 'Tạo Hạng Mới'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 3: THANH TOÁN & CHỐT ĐƠN TẠI QUẦY (POS CHECKOUT & SPLIT PAYMENT)
        ========================================================================= */}
        {isPosCheckoutOpen && posResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="luxury-card w-full max-w-lg p-6 rounded-2xl border border-[#d4af37]/30 bg-[#0c130e] space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                    <FontAwesomeIcon icon={faCashRegister} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Thanh Toán & Chốt Đơn Tại Quầy (POS)
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Khách: <strong className="text-slate-900 dark:text-white">{posResult.customer.name}</strong> • Hạng:{' '}
                    <span className="text-[#9a741e] dark:text-[#d4af37]">{posResult.customer.tier.name}</span>
                  </span>
                </div>
                <button
                  onClick={() => setIsPosCheckoutOpen(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleConfirmPosCheckout} className="space-y-4 text-xs">
                {/* Order Financial Summary */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/50 space-y-2">
                  <div className="flex justify-between text-slate-600 dark:text-stone-300">
                    <span>Tổng tiền tạm tính:</span>
                    <span className="font-mono text-slate-900 dark:text-white">{formatVND(posSubtotal)}</span>
                  </div>
                  {posAppliedVoucher && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Voucher áp dụng ({posAppliedVoucher.code}):</span>
                      <span className="font-mono font-semibold">
                        -{formatVND(posAppliedVoucher.discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] flex justify-between items-center text-sm">
                    <span className="font-semibold text-slate-900 dark:text-white">Thực thu cần thanh toán:</span>
                    <span className="font-mono font-bold text-lg text-[#9a741e] dark:text-[#d4af37]">
                      {formatVND(
                        Math.max(
                          0,
                          Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0)
                        )
                      )}
                    </span>
                  </div>
                </div>

                {/* Payment Method Tabs */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-2 font-medium">
                    Chọn Phương Thức Thanh Toán:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPosPayMethod('mixed')}
                      className={`py-2 px-2 rounded-lg border text-center transition-all ${
                        posPayMethod === 'mixed'
                          ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#d4af37] font-semibold'
                          : 'border-white/[0.08] bg-slate-50 dark:bg-black/40 text-stone-400 hover:text-white'
                      }`}
                    >
                      <FontAwesomeIcon icon={faReceipt} className="block mx-auto mb-1 text-xs" />
                      Hỗn Hợp (Split)
                    </button>

                    <button
                      type="button"
                      onClick={() => setPosPayMethod('cash')}
                      className={`py-2 px-2 rounded-lg border text-center transition-all ${
                        posPayMethod === 'cash'
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400 font-semibold'
                          : 'border-white/[0.08] bg-slate-50 dark:bg-black/40 text-stone-400 hover:text-white'
                      }`}
                    >
                      <FontAwesomeIcon icon={faMoneyBillWave} className="block mx-auto mb-1 text-xs" />
                      100% Tiền Mặt
                    </button>

                    <button
                      type="button"
                      onClick={() => setPosPayMethod('bank_transfer')}
                      className={`py-2 px-2 rounded-lg border text-center transition-all ${
                        posPayMethod === 'bank_transfer'
                          ? 'border-sky-500 bg-sky-500/20 text-sky-400 font-semibold'
                          : 'border-white/[0.08] bg-slate-50 dark:bg-black/40 text-stone-400 hover:text-white'
                      }`}
                    >
                      <FontAwesomeIcon icon={faBuildingColumns} className="block mx-auto mb-1 text-xs" />
                      100% Chuyển Khoản
                    </button>
                  </div>
                </div>

                {/* Split Payment inputs if 'mixed' */}
                {posPayMethod === 'mixed' && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/40 space-y-3">
                    <h5 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-stone-300">
                      Bóc Tách Dòng Tiền (Két Ca vs Ngân Hàng)
                    </h5>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-slate-600 dark:text-stone-300 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faMoneyBillWave} className="text-emerald-700 dark:text-emerald-400" />
                          Tiền Mặt (Nạp Vào Két Ca):
                        </label>
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatVND(posCashAmount)}
                        </span>
                      </div>
                      <input
                        type="number"
                        required
                        value={posCashAmount}
                        onChange={(e) => setPosCashAmount(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-emerald-500/30 rounded-lg text-white font-mono text-sm focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-slate-600 dark:text-stone-300 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faBuildingColumns} className="text-sky-400" />
                          Chuyển Khoản Ngân Hàng (Nạp Vào STK):
                        </label>
                        <span className="text-[11px] font-mono text-sky-400 font-semibold">
                          {formatVND(posBankAmount)}
                        </span>
                      </div>
                      <input
                        type="number"
                        required
                        value={posBankAmount}
                        onChange={(e) => setPosBankAmount(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-sky-500/30 rounded-lg text-white font-mono text-sm focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="text-slate-600 dark:text-stone-400 block mb-1 text-[11px]">
                        Mã Giao Dịch Ngân Hàng (Ref Code):
                      </label>
                      <input
                        type="text"
                        value={posRefCode}
                        onChange={(e) => setPosRefCode(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.08] rounded-lg text-white font-mono text-xs focus:outline-none focus:border-[#d4af37]"
                      />
                    </div>
                  </div>
                )}

                {/* Validation calculation for Split */}
                {posPayMethod === 'mixed' && (() => {
                  const finalAmount = Math.max(
                    0,
                    Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0)
                  );
                  const cash = Number(posCashAmount) || 0;
                  const bank = Number(posBankAmount) || 0;
                  const sum = cash + bank;
                  const diff = sum - finalAmount;
                  const isExact = diff === 0;

                  return (
                    <div
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        isExact
                          ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
                          : 'bg-red-950/20 border-red-500/40 text-red-300'
                      }`}
                    >
                      <div className="flex justify-between items-center font-medium">
                        <span>Tổng phân bổ:</span>
                        <span className="font-mono font-bold text-sm">{formatVND(sum)}</span>
                      </div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span>Đối soát:</span>
                        {isExact ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <FontAwesomeIcon icon={faCheck} /> Khớp 100% với đơn hàng
                          </span>
                        ) : (
                          <span className="text-red-400 font-semibold">
                            {diff > 0 ? `Thừa ${formatVND(diff)}` : `Còn thiếu ${formatVND(Math.abs(diff))}`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPosCheckoutOpen(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={
                      posCheckoutSubmitting ||
                      (posPayMethod === 'mixed' &&
                        Number(posCashAmount) + Number(posBankAmount) !==
                          Math.max(
                            0,
                            Number(posSubtotal) - (posAppliedVoucher?.discountAmount || 0)
                          ))
                    }
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg disabled:opacity-40 transition-all flex items-center gap-2"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {posCheckoutSubmitting ? 'Đang chốt đơn POS...' : 'Hoàn Tất Thanh Toán & In Phiếu'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

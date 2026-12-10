'use client';

import React, { useState, useEffect, useMemo } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faWrench,
  faPlus,
  faMagnifyingGlass,
  faPenToSquare,
  faTrashCan,
  faXmark,
  faCheck,
  faSpinner,
  faClock,
  faCircleCheck,
  faTriangleExclamation,
  faTag,
  faShieldHalved,
  faCoins,
  faArrowsRotate,
  faToggleOn,
  faToggleOff,
  faLayerGroup,
  faSliders,
  faScrewdriverWrench,
  faDroplet,
  faGem,
  faBolt,
  faCircleExclamation,
  faFilter,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { hasPermission } from '@/utils/permissions';

export type WatchServiceType =
  | 'battery'
  | 'strap'
  | 'resize'
  | 'polish'
  | 'waterproof'
  | 'repair'
  | 'service';

export interface WatchServiceItem {
  id: number;
  name: string;
  serviceType: WatchServiceType;
  basePrice: number | string;
  estimatedDays: number;
  isActive: boolean;
  isWarrantyEligible: boolean;
}

const SERVICE_TYPE_CONFIG: Record<
  WatchServiceType,
  { label: string; badge: string; icon: any }
> = {
  battery: {
    label: 'Thay Pin Bộ Máy',
    badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    icon: faBolt,
  },
  strap: {
    label: 'Thay & Gia Công Dây',
    badge: 'bg-orange-500/10 text-orange-400 border-orange-500/25',
    icon: faSliders,
  },
  resize: {
    label: 'Cắt / Rút Mắt Dây Kim Loại',
    badge: 'bg-blue-500/10 text-blue-400 border-blue-500/25',
    icon: faLayerGroup,
  },
  polish: {
    label: 'Đánh Bóng Gương & Satin',
    badge: 'bg-purple-500/10 text-purple-400 border-purple-500/25',
    icon: faGem,
  },
  waterproof: {
    label: 'Test Áp Suất & Ép Gioăng',
    badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25',
    icon: faDroplet,
  },
  repair: {
    label: 'Sửa Chữa & Cân Chỉnh Sai Số',
    badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    icon: faScrewdriverWrench,
  },
  service: {
    label: 'Bảo Dưỡng Định Kỳ (Overhaul)',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    icon: faWrench,
  },
};

export default function ServicesPage() {
  const { admin } = useAdminAuth();
  const canManage = hasPermission(admin, 'WARRANTIES_MANAGE');
  const canDeleteService = admin?.role === 'admin' || admin?.position === 'manager';

  const [services, setServices] = useState<WatchServiceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [warrantyFilter, setWarrantyFilter] = useState<string>('all');

  // Modal State
  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<WatchServiceItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<WatchServiceItem | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    name: string;
    serviceType: WatchServiceType;
    basePrice: string;
    estimatedDays: number;
    isActive: boolean;
    isWarrantyEligible: boolean;
  }>({
    name: '',
    serviceType: 'repair',
    basePrice: '0',
    estimatedDays: 1,
    isActive: true,
    isWarrantyEligible: false,
  });

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const fetchServices = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/services?all=true');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setServices(res.data.data);
      } else {
        setServices([]);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải bảng giá dịch vụ:', err);
      showToast('error', err?.response?.data?.message || 'Không thể tải bảng giá dịch vụ kỹ thuật');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  useRealtimeSync(['services'], () => {
    fetchServices();
  }, { debounceMs: 400 });

  // Filtered Services
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      // Keyword search
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchName = s.name.toLowerCase().includes(term);
        const matchType = s.serviceType.toLowerCase().includes(term);
        const typeLabel = SERVICE_TYPE_CONFIG[s.serviceType]?.label.toLowerCase() || '';
        if (!matchName && !matchType && !typeLabel.includes(term)) {
          return false;
        }
      }

      // Type filter
      if (typeFilter !== 'all' && s.serviceType !== typeFilter) {
        return false;
      }

      // Status filter
      if (statusFilter === 'active' && !s.isActive) return false;
      if (statusFilter === 'inactive' && s.isActive) return false;

      // Warranty eligibility filter
      if (warrantyFilter === 'eligible' && !s.isWarrantyEligible) return false;
      if (warrantyFilter === 'paid' && s.isWarrantyEligible) return false;

      return true;
    });
  }, [services, searchTerm, typeFilter, statusFilter, warrantyFilter]);

  // KPI Metrics
  const stats = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => s.isActive).length;
    const warrantyEligible = services.filter((s) => s.isWarrantyEligible).length;
    const avgPrice =
      total > 0
        ? services.reduce((acc, s) => acc + Number(s.basePrice || 0), 0) / total
        : 0;
    return { total, active, warrantyEligible, avgPrice };
  }, [services]);

  // Format VND
  const formatVND = (amount: number | string) => {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(num);
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingService(null);
    setFormData({
      name: '',
      serviceType: 'repair',
      basePrice: '',
      estimatedDays: 1,
      isActive: true,
      isWarrantyEligible: false,
    });
    setShowModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (service: WatchServiceItem) => {
    setEditingService(service);
    setFormData({
      name: service.name,
      serviceType: service.serviceType,
      basePrice: String(service.basePrice),
      estimatedDays: service.estimatedDays || 1,
      isActive: service.isActive,
      isWarrantyEligible: service.isWarrantyEligible,
    });
    setShowModal(true);
  };

  // Toggle Active/Inactive Quick Switch
  const handleToggleActive = async (service: WatchServiceItem) => {
    if (!canManage) {
      showToast('error', 'Chỉ Quản lý hoặc Kỹ thuật viên mới có quyền cập nhật trạng thái');
      return;
    }

    setTogglingId(service.id);
    const newStatus = !service.isActive;

    try {
      const res = await apiClient.put(`/services/${service.id}`, {
        isActive: newStatus,
      });

      if (res.data?.success) {
        setServices((prev) =>
          prev.map((s) => (s.id === service.id ? { ...s, isActive: newStatus } : s))
        );
        showToast(
          'success',
          `Đã chuyển dịch vụ "${service.name}" sang: ${newStatus ? 'Đang hoạt động' : 'Tạm ngưng'}`
        );
      }
    } catch (err: any) {
      console.error('Lỗi khi chuyển trạng thái dịch vụ:', err);
      showToast('error', err?.response?.data?.message || 'Không thể cập nhật trạng thái');
    } finally {
      setTogglingId(null);
    }
  };

  // Submit Create/Edit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      showToast('error', 'Vui lòng nhập tên gói dịch vụ');
      return;
    }

    const price = Number(formData.basePrice);
    if (isNaN(price) || price < 0) {
      showToast('error', 'Đơn giá niêm yết không hợp lệ');
      return;
    }

    const days = Number(formData.estimatedDays);
    if (isNaN(days) || days < 1) {
      showToast('error', 'Thời gian dự kiến phải từ 1 ngày trở lên');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        serviceType: formData.serviceType,
        basePrice: price,
        estimatedDays: days,
        isWarrantyEligible: formData.isWarrantyEligible,
        isActive: formData.isActive,
      };

      if (editingService) {
        // UPDATE
        const res = await apiClient.put(`/services/${editingService.id}`, payload);
        if (res.data?.success) {
          showToast('success', `Đã cập nhật dịch vụ "${payload.name}" thành công`);
          setShowModal(false);
          fetchServices();
        }
      } else {
        // CREATE
        const res = await apiClient.post('/services', payload);
        if (res.data?.success) {
          showToast('success', `Đã thêm gói dịch vụ "${payload.name}" thành công`);
          setShowModal(false);
          fetchServices();
        }
      }
    } catch (err: any) {
      console.error('Lỗi khi lưu dịch vụ:', err);
      showToast('error', err?.response?.data?.message || 'Có lỗi xảy ra khi lưu dịch vụ');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Action
  const handleDeleteService = async () => {
    if (!deleteConfirm) return;

    setSubmitting(true);
    try {
      const res = await apiClient.delete(`/services/${deleteConfirm.id}`);
      if (res.data?.success) {
        showToast('success', `Đã xóa dịch vụ "${deleteConfirm.name}" thành công`);
        setDeleteConfirm(null);
        fetchServices();
      }
    } catch (err: any) {
      console.error('Lỗi khi xóa dịch vụ:', err);
      showToast(
        'error',
        err?.response?.data?.message || 'Không thể xóa dịch vụ này. Vui lòng thử chuyển sang ngưng hoạt động.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6 pb-12">
        {/* =========================================================================
            TOAST NOTIFICATION
        ========================================================================= */}
        {toast && (
          <div
            className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-2xl border text-xs font-medium transition-all duration-300 animate-in fade-in slide-in-from-top-2 ${
              toast.type === 'success'
                ? 'bg-[#0a1811] text-emerald-300 border-emerald-500/40 shadow-emerald-950/40'
                : 'bg-[#1a0c0c] text-rose-300 border-rose-500/40 shadow-rose-950/40'
            }`}
          >
            <FontAwesomeIcon
              icon={toast.type === 'success' ? faCircleCheck : faCircleExclamation}
              className={toast.type === 'success' ? 'text-emerald-700 dark:text-emerald-400 text-sm' : 'text-rose-700 dark:text-rose-400 text-sm'}
            />
            <span>{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="ml-2 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>
        )}

        {/* =========================================================================
            HEADER & ACTIONS
        ========================================================================= */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2.5 rounded-xl bg-[#d4af37]/10 text-[#9a741e] dark:text-[#d4af37] border border-[#b38f28]/25 dark:border-[#d4af37]/20">
                <FontAwesomeIcon icon={faWrench} className="text-base" />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-wide uppercase text-slate-900 dark:text-white">
                  Quản Lý Dịch Vụ Kỹ Thuật
                </h1>
                <p className="text-xs text-slate-600 dark:text-stone-400 mt-0.5">
                  Danh mục định mức chi phí, thời gian dự kiến và chính sách bảo hành tại Workshop & Phòng Lab
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchServices}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[#F3F0E9] dark:bg-white/[0.03] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/[0.08] hover:border-white/[0.15] transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              title="Làm mới bảng giá"
            >
              <FontAwesomeIcon icon={faArrowsRotate} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Làm Mới</span>
            </button>

            {canManage && (
              <button
                onClick={handleOpenCreate}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-[#d4af37] to-[#b39029] text-stone-950 hover:brightness-110 shadow-lg shadow-[#d4af37]/15 transition-all flex items-center gap-2 cursor-pointer"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Thêm Dịch Vụ Mới</span>
              </button>
            )}
          </div>
        </div>

        {/* =========================================================================
            KPI CARDS
        ========================================================================= */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.06] shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-stone-400 font-medium">
                Tổng Dịch Vụ
              </p>
              <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                {stats.total}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-stone-500">Đã thiết lập trong hệ thống</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
              <FontAwesomeIcon icon={faTag} />
            </div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.06] shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-stone-400 font-medium">
                Đang Hoạt Động
              </p>
              <p className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                {stats.active}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-stone-500">Sẵn sàng tiếp nhận máy</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <FontAwesomeIcon icon={faCircleCheck} />
            </div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.06] shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-stone-400 font-medium">
                Bảo Hành Miễn Phí
              </p>
              <p className="text-2xl font-bold font-mono text-cyan-400 mt-1">
                {stats.warrantyEligible}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-stone-500">Được hãng tài trợ chi phí</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <FontAwesomeIcon icon={faShieldHalved} />
            </div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.06] shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-stone-400 font-medium">
                Đơn Giá Trung Bình
              </p>
              <p className="text-lg font-bold font-mono text-[#9a741e] dark:text-[#d4af37] mt-1.5">
                {formatVND(stats.avgPrice)}
              </p>
              <span className="text-[10px] text-slate-500 dark:text-stone-500">Trung bình các hạng mục</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 border border-[#b38f28]/25 dark:border-[#d4af37]/20 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
              <FontAwesomeIcon icon={faCoins} />
            </div>
          </div>
        </div>

        {/* =========================================================================
            FILTER & SEARCH BAR
        ========================================================================= */}
        <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] shadow-md space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
              />
              <input
                type="text"
                placeholder="Tìm dịch vụ theo tên gói (pin, dây, lau dầu, đánh bóng...)"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-white dark:bg-[#0c1611] text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-white/[0.08] focus:border-[#d4af37]/50 focus:outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-stone-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-xs" />
                </button>
              )}
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Type Filter */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-[#0c1611] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08]">
                <FontAwesomeIcon icon={faFilter} className="text-[#9a741e] dark:text-[#d4af37] text-[10px]" />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="bg-transparent text-slate-600 dark:text-stone-300 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Tất cả phân loại
                  </option>
                  <option value="battery" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Thay Pin
                  </option>
                  <option value="strap" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Thay Dây
                  </option>
                  <option value="resize" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Cắt Mắt Dây
                  </option>
                  <option value="polish" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Đánh Bóng
                  </option>
                  <option value="waterproof" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Chống Nước
                  </option>
                  <option value="repair" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Sửa Máy
                  </option>
                  <option value="service" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Bảo Dưỡng Overhaul
                  </option>
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-[#0c1611] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08]">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-slate-600 dark:text-stone-300 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Tất cả trạng thái
                  </option>
                  <option value="active" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Đang hoạt động
                  </option>
                  <option value="inactive" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Ngưng hoạt động
                  </option>
                </select>
              </div>

              {/* Warranty Policy Filter */}
              <div className="flex items-center gap-1.5 bg-white dark:bg-[#0c1611] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08]">
                <select
                  value={warrantyFilter}
                  onChange={(e) => setWarrantyFilter(e.target.value)}
                  className="bg-transparent text-slate-600 dark:text-stone-300 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Tất cả chính sách
                  </option>
                  <option value="eligible" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Áp dụng BH miễn phí
                  </option>
                  <option value="paid" className="bg-white dark:bg-[#0c1611] text-slate-900 dark:text-stone-200">
                    Luôn tính phí
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            SERVICES TABLE
        ========================================================================= */}
        <div className="luxury-card rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#08100c] shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white dark:bg-[#0c1611] border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4 w-12 text-center">ID</th>
                  <th className="py-3.5 px-4">Tên Gói Dịch Vụ Kỹ Thuật</th>
                  <th className="py-3.5 px-4">Phân Loại Kỹ Thuật</th>
                  <th className="py-3.5 px-4 text-right">Đơn Giá Niêm Yết</th>
                  <th className="py-3.5 px-4 text-center">Thời Gian Dự Kiến</th>
                  <th className="py-3.5 px-4 text-center">Chính Sách Bảo Hành</th>
                  <th className="py-3.5 px-4 text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right w-28">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-600 dark:text-stone-400">
                      <FontAwesomeIcon icon={faSpinner} className="animate-spin text-xl text-[#9a741e] dark:text-[#d4af37] mb-2" />
                      <p>Đang tải danh mục dịch vụ kỹ thuật...</p>
                    </td>
                  </tr>
                ) : filteredServices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-stone-500">
                      <FontAwesomeIcon icon={faWrench} className="text-3xl text-stone-600 mb-2" />
                      <p className="text-slate-600 dark:text-stone-400 font-medium">Không tìm thấy dịch vụ nào</p>
                      <p className="text-[11px] text-slate-500 dark:text-stone-500 mt-0.5">
                        Thử thay đổi bộ lọc tìm kiếm hoặc thêm dịch vụ mới
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredServices.map((service) => {
                    const typeConfig = SERVICE_TYPE_CONFIG[service.serviceType] || {
                      label: service.serviceType,
                      badge: 'bg-stone-500/10 text-slate-600 dark:text-stone-400 border-stone-500/20',
                      icon: faTag,
                    };

                    return (
                      <tr
                        key={service.id}
                        className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors group"
                      >
                        {/* ID */}
                        <td className="py-3.5 px-4 text-center font-mono text-slate-500 dark:text-stone-500 text-[11px]">
                          #{service.id}
                        </td>

                        {/* Name */}
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] text-xs">
                              <FontAwesomeIcon icon={typeConfig.icon} />
                            </span>
                            <div>
                              <span>{service.name}</span>
                            </div>
                          </div>
                        </td>

                        {/* Service Type */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium border ${typeConfig.badge}`}
                          >
                            <FontAwesomeIcon icon={typeConfig.icon} className="text-[9px]" />
                            {typeConfig.label}
                          </span>
                        </td>

                        {/* Base Price */}
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                          {formatVND(service.basePrice)}
                        </td>

                        {/* Estimated Days */}
                        <td className="py-3.5 px-4 text-center font-mono text-slate-600 dark:text-stone-300">
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <FontAwesomeIcon icon={faClock} className="text-slate-500 dark:text-stone-500 text-[10px]" />
                            {service.estimatedDays} ngày
                          </span>
                        </td>

                        {/* Warranty Policy */}
                        <td className="py-3.5 px-4 text-center">
                          {service.isWarrantyEligible ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                              <FontAwesomeIcon icon={faShieldHalved} className="text-[9px]" />
                              Áp dụng BH Miễn Phí
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] text-slate-600 dark:text-stone-400 bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06]">
                              <FontAwesomeIcon icon={faCoins} className="text-[9px]" />
                              Luôn tính phí
                            </span>
                          )}
                        </td>

                        {/* Status Toggle Switch */}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => handleToggleActive(service)}
                            disabled={!canManage || togglingId === service.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                              service.isActive
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'bg-stone-500/15 text-stone-400 border border-stone-500/30 hover:bg-stone-500/25'
                            }`}
                            title={canManage ? 'Bấm để bật/tắt hoạt động' : ''}
                          >
                            {togglingId === service.id ? (
                              <FontAwesomeIcon icon={faSpinner} className="animate-spin text-[10px]" />
                            ) : (
                              <FontAwesomeIcon
                                icon={service.isActive ? faToggleOn : faToggleOff}
                                className={`text-xs ${service.isActive ? 'text-emerald-400' : 'text-stone-500'}`}
                              />
                            )}
                            <span>{service.isActive ? 'Hoạt Động' : 'Tạm Ngưng'}</span>
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canManage && (
                              <>
                                <button
                                  onClick={() => handleOpenEdit(service)}
                                  className="p-1.5 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all cursor-pointer"
                                  title="Chỉnh sửa dịch vụ"
                                >
                                  <FontAwesomeIcon icon={faPenToSquare} className="text-xs" />
                                </button>
                                {canDeleteService && (
                                  <button
                                    onClick={() => setDeleteConfirm(service)}
                                    className="p-1.5 rounded-lg text-slate-500 dark:text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                                    title="Xóa dịch vụ"
                                  >
                                    <FontAwesomeIcon icon={faTrashCan} className="text-xs" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* =========================================================================
            MODAL: THÊM MỚI / CHỈNH SỬA DỊCH VỤ KỸ THUẬT
        ========================================================================= */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
            <div className="luxury-card w-full max-w-xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c140f] space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <FontAwesomeIcon icon={faWrench} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span>
                      {editingService
                        ? `Cập Nhật Gói Dịch Vụ: ${editingService.name}`
                        : 'Thêm Gói Dịch Vụ Kỹ Thuật Mới'}
                    </span>
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Áp dụng cho định mức bảng giá và tính phí khi tiếp nhận máy
                  </span>
                </div>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Tên dịch vụ */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-stone-300">
                    Tên Gói Dịch Vụ <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Thay pin Thụy Sĩ Renata, Đánh bóng vỏ vàng khối 18K..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-[#08100c] text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-white/[0.08] focus:border-[#d4af37]/50 focus:outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-stone-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Phân loại kỹ thuật */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-stone-300">
                      Phân Loại Kỹ Thuật <span className="text-rose-700 dark:text-rose-400">*</span>
                    </label>
                    <select
                      value={formData.serviceType}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          serviceType: e.target.value as WatchServiceType,
                        })
                      }
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-[#08100c] text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-white/[0.08] focus:border-[#d4af37]/50 focus:outline-none transition-all cursor-pointer"
                    >
                      <option value="battery">Thay Pin Bộ Máy (battery)</option>
                      <option value="strap">Thay & Gia Công Dây (strap)</option>
                      <option value="resize">Cắt / Rút Mắt Dây (resize)</option>
                      <option value="polish">Đánh Bóng Gương / Satin (polish)</option>
                      <option value="waterproof">Test Áp Suất & Chống Nước (waterproof)</option>
                      <option value="repair">Sửa Chữa Máy & Cân Chỉnh (repair)</option>
                      <option value="service">Bảo Dưỡng Định Kỳ Overhaul (service)</option>
                    </select>
                  </div>

                  {/* Đơn giá niêm yết */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-stone-300">
                      Đơn Giá Niêm Yết (VNĐ) <span className="text-rose-700 dark:text-rose-400">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="1000"
                      placeholder="Ví dụ: 300000"
                      value={formData.basePrice}
                      onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-[#08100c] text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-white/[0.08] focus:border-[#d4af37]/50 focus:outline-none transition-all font-mono"
                    />
                    {formData.basePrice && (
                      <p className="text-[10px] text-[#9a741e] dark:text-[#d4af37] font-mono">
                        Xem trước: {formatVND(formData.basePrice)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Thời gian dự kiến (ngày) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-stone-300">
                      Thời Gian Dự Kiến Hoàn Thành (Ngày) <span className="text-rose-700 dark:text-rose-400">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder="1"
                      value={formData.estimatedDays}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          estimatedDays: parseInt(e.target.value) || 1,
                        })
                      }
                      className="w-full px-3.5 py-2.5 bg-white dark:bg-[#08100c] text-xs text-slate-900 dark:text-white rounded-xl border border-slate-200 dark:border-white/[0.08] focus:border-[#d4af37]/50 focus:outline-none transition-all font-mono"
                    />
                  </div>

                  {/* Trạng thái hoạt động */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-stone-300">
                      Trạng Thái Hoạt Động
                    </label>
                    <div className="pt-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={formData.isActive}
                          onChange={(e) =>
                            setFormData({ ...formData, isActive: e.target.checked })
                          }
                          className="w-4 h-4 rounded bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/20 text-[#9a741e] dark:text-[#d4af37] focus:ring-0 focus:ring-offset-0 cursor-pointer"
                        />
                        <span className="text-xs text-slate-600 dark:text-stone-300">
                          {formData.isActive ? 'Đang hoạt động (Hiển thị)' : 'Tạm ngưng cung cấp'}
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Chính sách bảo hành */}
                <div className="p-3.5 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] space-y-2">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formData.isWarrantyEligible}
                      onChange={(e) =>
                        setFormData({ ...formData, isWarrantyEligible: e.target.checked })
                      }
                      className="w-4 h-4 rounded bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/20 text-[#9a741e] dark:text-[#d4af37] focus:ring-0 focus:ring-offset-0 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Áp dụng bảo hành miễn phí (Hãng tài trợ chi phí)
                      </span>
                      <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                        Nếu bật, khách hàng còn hạn bảo hành chính hãng sẽ được miễn phí hoàn toàn hạng mục này (0 đ). Nếu tắt, dịch vụ này sẽ luôn tính phí.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Modal Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white bg-[#F3F0E9] dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all"
                  >
                    Hủy Bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-[#d4af37] to-[#b39029] text-stone-950 hover:brightness-110 shadow-lg shadow-[#d4af37]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                        <span>Đang Lưu...</span>
                      </>
                    ) : (
                      <>
                        <FontAwesomeIcon icon={faCheck} />
                        <span>{editingService ? 'Lưu Cập Nhật' : 'Tạo Dịch Vụ'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL: XÁC NHẬN XÓA DỊCH VỤ
        ========================================================================= */}
        {deleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-rose-500/30 bg-[#120a0a] space-y-4 shadow-2xl">
              <div className="flex items-center gap-3 text-rose-700 dark:text-rose-400">
                <span className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-lg">
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                </span>
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Xác Nhận Xóa Dịch Vụ
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">Hành động này không thể hoàn tác</span>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-stone-300 leading-relaxed">
                Bạn có chắc chắn muốn xóa dịch vụ{' '}
                <span className="font-semibold text-rose-700 dark:text-rose-300">"{deleteConfirm.name}"</span> (Đơn giá:{' '}
                {formatVND(deleteConfirm.basePrice)}) khỏi hệ thống không?
              </p>

              <p className="text-[11px] text-slate-500 dark:text-stone-500 italic">
                * Nếu dịch vụ đã từng được sử dụng trong phiếu sửa chữa hoặc lịch hẹn, hệ thống sẽ từ chối xóa để bảo toàn dữ liệu lịch sử.
              </p>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white bg-[#F3F0E9] dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  onClick={handleDeleteService}
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-900/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                      <span>Đang Xóa...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faTrashCan} />
                      <span>Xác Nhận Xóa</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBuildingColumns,
  faLocationDot,
  faEnvelope,
  faPhone,
  faPercent,
  faFloppyDisk,
  faRotate,
  faCheck,
  faCircleExclamation,
  faShieldHalved,
  faSliders,
  faMoneyBillWave,
} from '@fortawesome/free-solid-svg-icons';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { apiClient } from '@/lib/axios';

interface SystemSettingsData {
  id?: number;
  storeName: string;
  storeEmail: string;
  storeHotline: string;
  maxDiscountPercent: number | string;
  maxDiscountAmount: number | string;
  autoApproveReturn: boolean;
  min: number | string;
  max: number | string;
  storeAddress?: string;
  storeDescription?: string;
  updatedAt?: string;
}

export default function SettingsPage() {
  const { admin } = useAdminAuth();
  const isManagerOrAdmin = admin?.role === 'admin' || admin?.position === 'manager';

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [form, setForm] = useState<SystemSettingsData>({
    storeName: 'BRU_WATCH Genève',
    storeEmail: 'concierge@bruwatch.geneve.com',
    storeHotline: '1900 8888 99',
    maxDiscountPercent: 1.5,
    maxDiscountAmount: 20000000,
    autoApproveReturn: false,
    min: 10,
    max: 30,
    storeDescription: 'Cửa hàng bán lẻ và dịch vụ đồng hồ cao cấp.',
  });

  // Tải cài đặt thực tế từ máy chủ
  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/settings');
      if (res.data?.success && res.data?.data) {
        const data = res.data.data;
        setForm({
          storeName: data.storeName || '',
          storeEmail: data.storeEmail || '',
          storeHotline: data.storeHotline || '',
          maxDiscountPercent: data.maxDiscountPercent ?? 1.5,
          maxDiscountAmount: data.maxDiscountAmount ?? 20000000,
          autoApproveReturn: Boolean(data.autoApproveReturn),
          min: data.min ?? 10,
          max: data.max ?? 30,
          storeAddress: data.storeAddress || '',
          storeDescription: data.storeDescription || 'Cửa hàng bán lẻ và dịch vụ đồng hồ cao cấp.',
          updatedAt: data.updatedAt,
        });
      }
    } catch (err: any) {
      console.error('Lỗi khi tải cài đặt hệ thống:', err);
      showToast('Không thể kết nối máy chủ để tải cài đặt', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  useRealtimeSync(['settings'], () => {
    fetchSettings();
  }, { debounceMs: 350 });

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  // Lưu thiết lập hệ thống vào Database
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrAdmin) {
      showToast('Chỉ Quản lý (Manager/Admin) mới có quyền thay đổi thiết lập hệ thống', 'error');
      return;
    }

    if (!form.storeName.trim() || !form.storeEmail.trim() || !form.storeHotline.trim()) {
      showToast('Vui lòng điền đầy đủ Tên, Email và Số điện thoại hotline!', 'error');
      return;
    }

    const minVal = Number(form.min);
    const maxVal = Number(form.max);
    if (Number.isNaN(minVal) || Number.isNaN(maxVal) || minVal < 0 || maxVal > 100 || minVal > maxVal) {
      showToast('Ngưỡng tự duyệt đổi trả phải hợp lệ (0 <= Min <= Max <= 100)!', 'error');
      return;
    }

    try {
      setSaving(true);
      const res = await apiClient.put('/settings', {
        storeName: form.storeName.trim(),
        storeEmail: form.storeEmail.trim(),
        storeHotline: form.storeHotline.trim(),
        storeAddress: (form.storeAddress || '').trim(),
        storeDescription: (form.storeDescription || '').trim(),
        maxDiscountPercent: Number(form.maxDiscountPercent) || 0,
        maxDiscountAmount: Number(form.maxDiscountAmount) || 0,
        autoApproveReturn: Boolean(form.autoApproveReturn),
        min: minVal,
        max: maxVal,
      });

      if (res.data?.success) {
        showToast('Cập nhật thiết lập hệ thống thành công! Dữ liệu đã lưu vào máy chủ.');
        if (res.data.data) {
          setForm((prev) => ({
            ...prev,
            ...res.data.data,
          }));
        }
      }
    } catch (err: any) {
      console.error('Lỗi khi lưu thiết lập hệ thống:', err);
      showToast(err.response?.data?.message || err.message || 'Lỗi khi lưu thiết lập hệ thống', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      title="Cài Đặt Hệ Thống & Cấu Hình Cửa Hàng"
      subtitle="Quản lý định danh chuỗi boutique đồng hồ cao cấp và hạn mức phê duyệt chiết khấu bán hàng"
    >
      {/* Toast thông báo */}
      {toast && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-2xl flex items-center gap-2 transition-all border ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
              : 'bg-rose-950/90 text-rose-300 border-rose-500/40'
          }`}
        >
          <FontAwesomeIcon icon={toast.type === 'success' ? faCheck : faCircleExclamation} />
          <span>{toast.text}</span>
        </div>
      )}

      <div className="max-w-4xl space-y-6">
        {loading ? (
          <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-2 text-xs">
            <FontAwesomeIcon icon={faRotate} className="text-base text-[#9a741e] dark:text-[#d4af37] animate-spin" />
            <span>Đang tải thông số cấu hình từ máy chủ...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* KHỐI 1: THÔNG TIN ĐỊNH DANH BOUTIQUE (TÊN, EMAIL, SĐT) */}
            <div className="luxury-card rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faBuildingColumns} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                    Thông Tin Định Danh Boutique
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#9a741e] dark:text-[#d4af37] px-2 py-0.5 rounded bg-[#d4af37]/10 border border-[#d4af37]/25">
                  Đồng bộ toàn hệ thống
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                {/* 1. Tên Chuỗi Boutique */}
                <div className="sm:col-span-2">
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faBuildingColumns} className="text-slate-600 dark:text-stone-400 text-[11px]" />
                    <span>Tên Chuỗi Boutique / Showroom</span>
                    <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.storeName}
                    onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                    placeholder="Ví dụ: BRU_WATCH Genève"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-medium"
                    required
                  />
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Hiển thị trên tiêu đề hóa đơn bán lẻ, biên bản bàn giao serial và thương hiệu showroom.
                  </p>
                </div>

                {/* 2. Địa Chỉ Showroom / Trụ Sở */}
                <div className="sm:col-span-2">
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faLocationDot} className="text-slate-600 dark:text-stone-400 text-[11px]" />
                    <span>Địa Chỉ Showroom / Trụ Sở Chính</span>
                    <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.storeAddress || ''}
                    onChange={(e) => setForm({ ...form, storeAddress: e.target.value })}
                    placeholder="Ví dụ: 119 Cao Xuân Dục, Phường 12, Quận 8, TP. Hồ Chí Minh"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-medium"
                    required
                  />
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Địa chỉ hiển thị trên chân trang Website, mục Hệ Thống Showroom và biên bản bảo hành.
                  </p>
                </div>

                {/* 2. Email Liên Hệ */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faEnvelope} className="text-slate-600 dark:text-stone-400 text-[11px]" />
                    <span>Email Liên Hệ / CSKH</span>
                    <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="email"
                    value={form.storeEmail}
                    onChange={(e) => setForm({ ...form, storeEmail: e.target.value })}
                    placeholder="concierge@bruwatch.geneve.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all"
                    required
                  />
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Tiếp nhận phản hồi và gửi thông báo xác nhận đơn hàng cho khách.
                  </p>
                </div>

                {/* 3. Số Điện Thoại / Hotline */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPhone} className="text-slate-600 dark:text-stone-400 text-[11px]" />
                    <span>Số Điện Thoại / Hotline VIP</span>
                    <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.storeHotline}
                    onChange={(e) => setForm({ ...form, storeHotline: e.target.value })}
                    placeholder="Ví dụ: 1900 8888 99 hoặc 0908 123 456"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all"
                    required
                  />
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Đường dây nóng Concierge phục vụ khách VIP 24/7 in trên thẻ bảo hành.
                  </p>
                </div>

                {/* 4. Khẩu Hiệu / Mô Tả Ngắn Dưới Logo */}
                <div className="sm:col-span-2">
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faSliders} className="text-slate-600 dark:text-stone-400 text-[11px]" />
                    <span>Mô Tả Ngắn / Khẩu Hiệu Dưới Logo (Footer Website)</span>
                  </label>
                  <input
                    type="text"
                    value={form.storeDescription || ''}
                    onChange={(e) => setForm({ ...form, storeDescription: e.target.value })}
                    placeholder="Ví dụ: Cửa hàng bán lẻ và dịch vụ đồng hồ cao cấp."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-medium"
                  />
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Hiển thị ngay bên dưới logo thương hiệu ở chân trang Website của khách hàng.
                  </p>
                </div>
              </div>
            </div>

            {/* KHỐI 2: HẠN MỨC CHIẾT KHẤU & PHÊ DUYỆT BÁN HÀNG */}
            <div className="luxury-card rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faPercent} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                    Chính Sách & Hạn Mức Chiết Khấu Nhân Viên
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25">
                  Kiểm soát rủi ro tài chính
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                {/* Hạn mức % chiết khấu nhân viên tự duyệt */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPercent} className="text-amber-700 dark:text-amber-400 text-[11px]" />
                    <span>Hạn Mức Chiết Khấu Nhân Viên Tự Quyết (%)</span>
                    <span className="text-rose-700 dark:text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      value={form.maxDiscountPercent}
                      onChange={(e) => setForm({ ...form, maxDiscountPercent: e.target.value })}
                      placeholder="1.5"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-mono font-semibold"
                      required
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-600 dark:text-stone-400 font-bold">
                      %
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Nếu tư vấn viên nhập chiết khấu vượt mức này, hệ thống sẽ yêu cầu tạo Phiếu Phê Duyệt gửi Quản lý.
                  </p>
                </div>

                {/* Hạn mức tiền mặt chiết khấu tối đa */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faMoneyBillWave} className="text-emerald-700 dark:text-emerald-400 text-[11px]" />
                    <span>Trần Chiết Khấu Tối Đa Bằng Tiền (₫)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="500000"
                      min="0"
                      value={form.maxDiscountAmount}
                      onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                      placeholder="20000000"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-mono font-semibold"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-600 dark:text-stone-400 font-bold">
                      ₫
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-1 font-light">
                    Hiện tại: <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold">{Number(form.maxDiscountAmount || 0).toLocaleString('vi-VN')} ₫</span>
                  </p>
                </div>
              </div>
            </div>

            {/* KHỐI 3: TỰ ĐỘNG DUYỆT ĐỔI TRẢ THEO KHUNG KHẤU TRỪ MIN - MAX */}
            <div className="luxury-card rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faSliders} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                    Tự Động Duyệt Đổi Trả Theo Khung Khấu Trừ (Min – Max)
                  </h3>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(form.autoApproveReturn)}
                    disabled={!isManagerOrAdmin}
                    onChange={(e) => setForm({ ...form, autoApproveReturn: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 rounded-full bg-white/[0.1] peer-checked:bg-[#00844e] border border-slate-200 dark:border-white/[0.12] relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 peer-checked:after:translate-x-5 after:w-3.5 after:h-3.5 after:rounded-full after:bg-white after:transition-transform" />
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      form.autoApproveReturn ? 'text-emerald-400' : 'text-stone-400'
                    }`}
                  >
                    {form.autoApproveReturn ? 'Đang BẬT tự duyệt' : 'Đang TẮT (Admin duyệt tay)'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPercent} className="text-amber-700 dark:text-amber-400 text-[11px]" />
                    <span>Min (%)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      value={form.min}
                      onChange={(e) => setForm({ ...form, min: e.target.value })}
                      placeholder="10"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-mono font-semibold"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-600 dark:text-stone-400 font-bold">
                      %
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPercent} className="text-emerald-700 dark:text-emerald-400 text-[11px]" />
                    <span>Max (%)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      value={form.max}
                      onChange={(e) => setForm({ ...form, max: e.target.value })}
                      placeholder="30"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/30 focus:outline-none transition-all font-mono font-semibold"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-600 dark:text-stone-400 font-bold">
                      %
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 dark:text-stone-400 font-light">
                {form.autoApproveReturn ? (
                  <>
                    Khi KTV thẩm định mức khấu trừ từ{' '}
                    <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold">{form.min || 0}%</span> đến{' '}
                    <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold">{form.max || 0}%</span>, phiếu sẽ{' '}
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">tự động duyệt</span>. Ngoài khoảng này vẫn chuyển Admin duyệt tay.
                  </>
                ) : (
                  'Khi tắt, toàn bộ phiếu đổi trả sau thẩm định đều phải chờ Admin phê duyệt.'
                )}
              </p>
            </div>

            {/* HỘP BẢO MẬT & NÚT LƯU THIẾT LẬP */}
            <div className="luxury-card rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 dark:border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] shrink-0">
                  <FontAwesomeIcon icon={faShieldHalved} />
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">Kiểm Toán & Phân Quyền An Toàn</p>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 font-light">
                    Mọi thay đổi cấu hình sẽ được tự động ghi nhận vào Nhật Ký Kiểm Toán (Audit Logs).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={fetchSettings}
                  className="px-3.5 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.06] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Tải lại giá trị cũ"
                >
                  <FontAwesomeIcon icon={faRotate} className="text-xs" />
                  <span>Hoàn tác</span>
                </button>

                <button
                  type="submit"
                  disabled={saving || !isManagerOrAdmin}
                  className="px-5 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                >
                  {saving ? (
                    <>
                      <FontAwesomeIcon icon={faRotate} className="animate-spin text-xs" />
                      <span>Đang Lưu...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faFloppyDisk} className="text-xs" />
                      <span>Lưu Thiết Lập Hệ Thống</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </AdminShell>
  );
}

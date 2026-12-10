'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faImages,
  faFilm,
  faPlay,
  faPause,
  faVolumeHigh,
  faVolumeXmark,
  faPlus,
  faRotateRight,
  faMagnifyingGlass,
  faPenToSquare,
  faTrash,
  faEye,
  faEyeSlash,
  faArrowUpRightFromSquare,
  faSpinner,
  faCheck,
  faXmark,
  faCircleCheck,
  faCircleExclamation,
  faSliders,
  faCloudArrowUp,
  faLink,
  faClock,
  faPhotoFilm,
  faTv,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import AiBannerStudioModal from '@/components/banners/AiBannerStudioModal';
import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';

interface BannerItem {
  id: number;
  title: string;
  subtitle?: string | null;
  mediaType: 'image' | 'video' | 'both';
  imageUrl?: string | null;
  videoUrl?: string | null;
  linkUrl?: string | null;
  buttonText?: string | null;
  position: 'slider_home' | 'hero_cinema' | 'popup' | 'sidebar' | string;
  sortOrder: number;
  status: 'active' | 'inactive';
  startDate?: string | null;
  endDate?: string | null;
  createdByAdminId?: number | null;
  createdAt?: string;
  creator?: {
    id: number;
    name: string;
    email?: string;
    position?: string;
  };
}

export default function BannersPage() {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterPosition, setFilterPosition] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterMediaType, setFilterMediaType] = useState('all');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [showAiStudio, setShowAiStudio] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Upload States
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Form State
  const initialForm = {
    title: '',
    subtitle: '',
    mediaType: 'image' as 'image' | 'video' | 'both',
    imageUrl: '',
    videoUrl: '',
    linkUrl: '',
    buttonText: 'Khám Phá Ngay',
    position: 'slider_home',
    sortOrder: 0,
    status: 'active' as 'active' | 'inactive',
    startDate: '',
    endDate: '',
  };
  const [form, setForm] = useState(initialForm);

  // Toast notification
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Banners from API
  const fetchBanners = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/banners/admin');
      if (res.data?.success) {
        setBanners(res.data.data || []);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể tải danh sách banners.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
  }, []);

  useRealtimeSync(['banners'], () => {
    fetchBanners();
  }, { debounceMs: 350 });

  // Filtered List
  const filteredBanners = useMemo(() => {
    return banners.filter((b) => {
      // Vị trí
      if (filterPosition !== 'all' && b.position !== filterPosition) return false;
      // Trạng thái
      if (filterStatus !== 'all' && b.status !== filterStatus) return false;
      // Loại media
      if (filterMediaType !== 'all' && b.mediaType !== filterMediaType) return false;
      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = b.title?.toLowerCase().includes(q);
        const matchSub = b.subtitle?.toLowerCase().includes(q);
        const matchLink = b.linkUrl?.toLowerCase().includes(q);
        if (!matchTitle && !matchSub && !matchLink) return false;
      }
      return true;
    });
  }, [banners, filterPosition, filterStatus, filterMediaType, search]);

  // Statistics
  const stats = useMemo(() => {
    const total = banners.length;
    const active = banners.filter((b) => b.status === 'active').length;
    const videos = banners.filter((b) => b.mediaType === 'video' || b.mediaType === 'both').length;
    const cinemaHero = banners.filter((b) => b.position === 'hero_cinema').length;
    return { total, active, videos, cinemaHero };
  }, [banners]);

  // Upload Handlers
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Đo kích thước pixel thực tế của file ảnh
    const objectUrl = URL.createObjectURL(file);
    const testImg = new window.Image();
    testImg.onload = async () => {
      URL.revokeObjectURL(objectUrl);
      const { width, height } = testImg;
      if (width < 1200 || height < 500) {
        showToast(
          'error',
          `⚠️ CẢNH BÁO ĐỘ NÉT: Ảnh bạn chọn có kích thước chỉ ${width}x${height}px! Khi kéo giãn ra màn hình banner 1920px sẽ bị vỡ hạt và mờ. Bạn nên tải ảnh gốc chất lượng cao từ 1920px trở lên.`
        );
      }

      try {
        setUploadingImage(true);
        const formData = new FormData();
        formData.append('media', file);

        const res = await apiClient.post('/upload/media', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        if (res.data?.success && res.data.data?.url) {
          setForm((prev) => ({ ...prev, imageUrl: res.data.data.url }));
          if (width >= 1200) {
            showToast('success', `✓ Đã tải ảnh độ nét cao (${width}x${height}px) thành công!`);
          }
        }
      } catch (err: any) {
        showToast('error', err.response?.data?.message || 'Lỗi khi tải lên hình ảnh.');
      } finally {
        setUploadingImage(false);
      }
    };
    testImg.src = objectUrl;
    e.target.value = '';
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingVideo(true);
      const formData = new FormData();
      formData.append('video', file);

      const res = await apiClient.post('/upload/video', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success && res.data.data?.url) {
        setForm((prev) => ({ ...prev, videoUrl: res.data.data.url }));
        showToast('success', 'Đã tải lên tệp video MP4/WebM thành công.');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi tải lên video.');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  // Open Modals
  const openCreateModal = () => {
    setModalMode('create');
    setEditingId(null);
    setForm(initialForm);
    setShowModal(true);
  };

  const openEditModal = (b: BannerItem) => {
    setModalMode('edit');
    setEditingId(b.id);
    setForm({
      title: b.title || '',
      subtitle: b.subtitle || '',
      mediaType: b.mediaType || 'image',
      imageUrl: b.imageUrl || '',
      videoUrl: b.videoUrl || '',
      linkUrl: b.linkUrl || '',
      buttonText: b.buttonText || 'Khám Phá Ngay',
      position: b.position || 'slider_home',
      sortOrder: b.sortOrder || 0,
      status: b.status || 'active',
      startDate: (() => {
        if (!b.startDate) return '';
        const d = new Date(b.startDate);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      })(),
      endDate: (() => {
        if (!b.endDate) return '';
        const d = new Date(b.endDate);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      })(),
    });
    setShowModal(true);
  };

  // Submit Banner Form
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('error', 'Vui lòng nhập tiêu đề banner.');
      return;
    }

    if (form.mediaType === 'image' && !form.imageUrl) {
      showToast('error', 'Vui lòng tải lên hoặc dán URL hình ảnh.');
      return;
    }

    if (form.mediaType === 'video' && !form.videoUrl) {
      showToast('error', 'Vui lòng tải lên hoặc dán URL video.');
      return;
    }

    if (form.mediaType === 'both' && (!form.imageUrl || !form.videoUrl)) {
      showToast('error', 'Chế độ kết hợp yêu cầu cả URL ảnh Poster và URL Video.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        ...form,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
      };

      if (modalMode === 'create') {
        const res = await apiClient.post('/banners', payload);
        if (res.data?.success) {
          showToast('success', 'Đã tạo banner / video mới thành công!');
          setShowModal(false);
          fetchBanners();
        }
      } else if (editingId) {
        const res = await apiClient.put(`/banners/${editingId}`, payload);
        if (res.data?.success) {
          showToast('success', 'Đã cập nhật banner thành công!');
          setShowModal(false);
          fetchBanners();
        }
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể lưu thông tin banner.');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Status 1-Click
  const handleToggleStatus = async (id: number) => {
    try {
      const res = await apiClient.patch(`/banners/${id}/toggle`);
      if (res.data?.success) {
        const updated = res.data.data;
        setBanners((prev) =>
          prev.map((b) => (b.id === id ? { ...b, status: updated.status } : b))
        );
        showToast(
          'success',
          `Đã ${updated.status === 'active' ? 'bật hiển thị' : 'tắt ẩn'} banner thành công!`
        );
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi đổi trạng thái.');
    }
  };

  // Delete Banner
  const handleDeleteBanner = async (b: BannerItem) => {
    if (!confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn banner "${b.title}" (ID #${b.id})?`)) {
      return;
    }
    try {
      const res = await apiClient.delete(`/banners/${b.id}`);
      if (res.data?.success) {
        setBanners((prev) => prev.filter((item) => item.id !== b.id));
        showToast('success', 'Đã xóa banner thành công.');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi xóa banner.');
    }
  };

  // Helper Label Vị trí
  const getPositionLabel = (pos: string) => {
    switch (pos) {
      case 'hero_cinema':
        return { text: 'Cinema Video Showcase (Trang Chủ)', color: 'purple' };
      case 'slider_home':
        return { text: 'Slider Banner Đầu Trang', color: 'gold' };
      case 'popup':
        return { text: 'Popup Ưu Đãi VIP', color: 'emerald' };
      case 'sidebar':
        return { text: 'Cột Bên Sidebar', color: 'blue' };
      default:
        return { text: pos, color: 'stone' };
    }
  };

  return (
    <AdminShell
      title="Quản Lý Banner & Video Showcase"
      subtitle="Quản trị giao diện hình ảnh, video cinema 4K full-bleed và chiến dịch quảng bá trang chủ"
    >
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border flex items-center gap-3 shadow-2xl backdrop-blur-md transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-300'
          }`}
        >
          <FontAwesomeIcon icon={toast.type === 'success' ? faCircleCheck : faCircleExclamation} />
          <span className="text-xs font-medium">{toast.message}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* =========================================================================
            1. THẺ THỐNG KÊ TỔNG HỢP (STATISTICS)
        ========================================================================= */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] space-y-1">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span>Tổng Banner & Video</span>
              <FontAwesomeIcon icon={faPhotoFilm} className="text-[#9a741e] dark:text-[#d4af37]" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{stats.total}</div>
            <div className="text-[11px] text-slate-500 dark:text-stone-500">Bản ghi trong cơ sở dữ liệu</div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-emerald-500/20 space-y-1">
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 text-xs">
              <span>Đang Hiển Thị (Active)</span>
              <FontAwesomeIcon icon={faEye} />
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">{stats.active}</div>
            <div className="text-[11px] text-slate-500 dark:text-stone-500">Khách hàng đang nhìn thấy</div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-purple-500/20 space-y-1">
            <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 text-xs">
              <span>Nội Dung Video Clip</span>
              <FontAwesomeIcon icon={faFilm} />
            </div>
            <div className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400">{stats.videos}</div>
            <div className="text-[11px] text-slate-500 dark:text-stone-500">Video chuyển động & Cinema</div>
          </div>

          <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-amber-500/20 space-y-1">
            <div className="flex items-center justify-between text-amber-700 dark:text-amber-400 text-xs">
              <span>Showroom Cinema Hero</span>
              <FontAwesomeIcon icon={faTv} />
            </div>
            <div className="text-2xl font-bold font-mono text-[#9a741e] dark:text-[#d4af37]">{stats.cinemaHero}</div>
            <div className="text-[11px] text-slate-500 dark:text-stone-500">Khung Video 4K Trang Chủ</div>
          </div>
        </div>

        {/* =========================================================================
            2. THANH CÔNG CỤ & BỘ LỌC ĐA CHIỀU (TOOLBAR)
        ========================================================================= */}
        <div className="luxury-card p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search */}
            <div className="relative flex-1">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
              />
              <input
                type="text"
                placeholder="Tìm tiêu đề, phụ đề, đường dẫn link..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-xl text-white text-xs placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            {/* Filter Vị trí */}
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={filterPosition}
                onChange={(e) => setFilterPosition(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-xl text-slate-600 dark:text-stone-300 text-xs focus:outline-none focus:border-[#d4af37]"
              >
                <option value="all">Tất Cả Vị Trí</option>
                <option value="slider_home">Slider Banner Đầu Trang</option>
                <option value="hero_cinema">Showroom Cinema Video</option>
                <option value="popup">Popup Sự Kiện VIP</option>
                <option value="sidebar">Sidebar Cột Bên</option>
              </select>

              {/* Filter Media Type */}
              <select
                value={filterMediaType}
                onChange={(e) => setFilterMediaType(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-xl text-slate-600 dark:text-stone-300 text-xs focus:outline-none focus:border-[#d4af37]"
              >
                <option value="all">Tất Cả Định Dạng</option>
                <option value="image">Chỉ Hình Ảnh</option>
                <option value="video">Chỉ Video Clip</option>
                <option value="both">Video + Ảnh Poster</option>
              </select>

              {/* Filter Trạng thái */}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-xl text-slate-600 dark:text-stone-300 text-xs focus:outline-none focus:border-[#d4af37]"
              >
                <option value="all">Tất Cả Trạng Thái</option>
                <option value="active">Đang Bật (Active)</option>
                <option value="inactive">Đang Tắt (Inactive)</option>
              </select>

              {/* Reload Button */}
              <button
                onClick={fetchBanners}
                disabled={loading}
                className="p-2 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer border border-slate-200 dark:border-white/[0.06]"
                title="Tải lại danh sách"
              >
                <FontAwesomeIcon icon={faRotateRight} className={loading ? 'animate-spin' : ''} />
              </button>

              {/* AI Banner Studio Button */}
              <button
                onClick={() => setShowAiStudio(true)}
                className="px-4 py-2 bg-[#006039] hover:bg-[#007a48] text-white font-semibold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-lg whitespace-nowrap"
              >
                <FontAwesomeIcon icon={faWandMagicSparkles} className="text-[#d4af37]" />
                <span>Tạo Banner AI</span>
              </button>

              {/* Add New Banner Button */}
              <button
                onClick={openCreateModal}
                className="px-4 py-2 bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c04b] hover:to-[#c49a32] text-black font-semibold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-lg whitespace-nowrap"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Thêm Banner / Video Mới</span>
              </button>
            </div>
          </div>
        </div>

        {/* =========================================================================
            3. DANH SÁCH BANNERS & VIDEOS (GRID CARDS)
        ========================================================================= */}
        {loading ? (
          <div className="luxury-card p-16 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] text-center space-y-3">
            <FontAwesomeIcon icon={faSpinner} className="animate-spin text-3xl text-[#9a741e] dark:text-[#d4af37]" />
            <p className="text-xs text-slate-600 dark:text-stone-400">Đang tải danh sách banner & video...</p>
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="luxury-card p-12 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#F3F0E9] dark:bg-white/[0.04] text-slate-600 dark:text-stone-400 flex items-center justify-center mx-auto text-xl border border-slate-200 dark:border-white/[0.08]">
              <FontAwesomeIcon icon={faPhotoFilm} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Chưa có banner hoặc video nào</h4>
              <p className="text-xs text-slate-600 dark:text-stone-400 mt-1 max-w-md mx-auto">
                Hiện tại chưa có banner nào phù hợp với bộ lọc. Hãy bắt đầu bằng cách tải lên ảnh hoặc video cinema đầu tiên cho hệ thống.
              </p>
            </div>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer transition-all shadow-md"
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Thêm Banner Ngay</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredBanners.map((b) => {
              const posInfo = getPositionLabel(b.position);
              const isVideo = b.mediaType === 'video' || b.mediaType === 'both';
              const isBoth = b.mediaType === 'both';

              return (
                <div
                  key={b.id}
                  className={`luxury-card rounded-2xl border transition-all overflow-hidden flex flex-col justify-between ${
                    b.status === 'active'
                      ? 'bg-[#08120c] border-white/[0.1] hover:border-[#d4af37]/40 shadow-xl'
                      : 'bg-[#0a0f0c]/60 border-white/[0.04] opacity-75'
                  }`}
                >
                  <div>
                    {/* Media Showcase Player / Image Preview */}
                    <div className="relative w-full h-48 bg-black overflow-hidden group">
                      {isVideo && b.videoUrl ? (
                        <video
                          src={b.videoUrl}
                          poster={b.imageUrl || undefined}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : b.imageUrl ? (
                        <img
                          src={b.imageUrl}
                          alt={b.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-stone-600 gap-2">
                          <FontAwesomeIcon icon={faPhotoFilm} className="text-2xl" />
                          <span className="text-[10px]">Chưa đính kèm media</span>
                        </div>
                      )}

                      {/* Gradient Overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

                      {/* Top Badges */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 z-10">
                        {/* Media Type Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider backdrop-blur-md border ${
                            b.mediaType === 'both'
                              ? 'bg-[#d4af37]/20 text-[#d4af37] border-[#d4af37]/40'
                              : b.mediaType === 'video'
                              ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          }`}
                        >
                          {b.mediaType === 'both' ? (
                            <>
                              <FontAwesomeIcon icon={faFilm} className="mr-1" />
                              Video + Poster
                            </>
                          ) : b.mediaType === 'video' ? (
                            <>
                              <FontAwesomeIcon icon={faFilm} className="mr-1" />
                              Video Clip
                            </>
                          ) : (
                            <>
                              <FontAwesomeIcon icon={faImages} className="mr-1" />
                              Hình Ảnh
                            </>
                          )}
                        </span>

                        {/* Status Toggle Badge */}
                        <button
                          onClick={() => handleToggleStatus(b.id)}
                          className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer backdrop-blur-md flex items-center gap-1.5 ${
                            b.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                              : 'bg-stone-800/80 text-stone-400 border-stone-700 hover:text-white'
                          }`}
                          title="Bấm để bật/tắt hiển thị"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              b.status === 'active' ? 'bg-emerald-400 animate-pulse' : 'bg-stone-500'
                            }`}
                          />
                          <span>{b.status === 'active' ? 'Đang Bật' : 'Tạm Ẩn'}</span>
                        </button>
                      </div>

                      {/* Bottom Quick Overlay: Position & Sort Order */}
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-slate-900 dark:text-white z-10">
                        <span className="font-mono bg-white dark:bg-black/60 px-2 py-0.5 rounded backdrop-blur-md text-[#9a741e] dark:text-[#d4af37] border border-slate-200 dark:border-white/[0.08]">
                          {posInfo.text}
                        </span>
                        <span className="font-mono text-[10px] bg-white dark:bg-black/60 px-1.5 py-0.5 rounded text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08]">
                          Thứ tự: #{b.sortOrder}
                        </span>
                      </div>
                    </div>

                    {/* Content Details */}
                    <div className="p-4 space-y-2.5 text-xs">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm line-clamp-1">{b.title}</h4>
                        {b.subtitle && (
                          <p className="text-slate-600 dark:text-stone-400 text-[11px] line-clamp-1 italic mt-0.5">
                            &quot;{b.subtitle}&quot;
                          </p>
                        )}
                      </div>

                      {/* Links and CTA */}
                      <div className="space-y-1 text-[11px] text-slate-600 dark:text-stone-400 pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                        {b.buttonText && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 dark:text-stone-500">Nút bấm:</span>
                            <span className="font-semibold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06]">
                              {b.buttonText}
                            </span>
                          </div>
                        )}
                        {b.linkUrl ? (
                          <div className="flex items-center gap-1.5 line-clamp-1">
                            <FontAwesomeIcon icon={faLink} className="text-slate-500 dark:text-stone-500 text-[10px]" />
                            <a
                              href={b.linkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-700 dark:text-emerald-400 hover:underline font-mono text-[10px] truncate"
                            >
                              {b.linkUrl}
                            </a>
                          </div>
                        ) : (
                          <span className="text-stone-600 italic">Không gắn liên kết</span>
                        )}
                      </div>

                      {/* Creator & Dates */}
                      <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between text-[10px] text-slate-500 dark:text-stone-500">
                        <span>Tạo bởi: {b.creator?.name || b.creator?.email || 'Admin'}</span>
                        {b.endDate && (
                          <span className="flex items-center gap-1 text-amber-400/80">
                            <FontAwesomeIcon icon={faClock} />
                            Hết hạn: {new Date(b.endDate).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Actions Bottom Bar */}
                  <div className="p-3 bg-slate-50 dark:bg-black/40 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleStatus(b.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white text-[11px] flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200 dark:border-white/[0.06]"
                        title={b.status === 'active' ? 'Ẩn banner' : 'Bật banner'}
                      >
                        <FontAwesomeIcon icon={b.status === 'active' ? faEyeSlash : faEye} />
                        <span>{b.status === 'active' ? 'Ẩn' : 'Bật'}</span>
                      </button>

                      <button
                        onClick={() => openEditModal(b)}
                        className="px-2.5 py-1 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white text-[11px] flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200 dark:border-white/[0.06]"
                      >
                        <FontAwesomeIcon icon={faPenToSquare} />
                        <span>Sửa</span>
                      </button>
                    </div>

                    <button
                      onClick={() => handleDeleteBanner(b)}
                      className="p-1.5 text-slate-500 dark:text-stone-500 hover:text-rose-400 transition-colors cursor-pointer"
                      title="Xóa banner"
                    >
                      <FontAwesomeIcon icon={faTrash} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =========================================================================
          MODAL: THÊM MỚI / CHỈNH SỬA BANNER & VIDEO SHOWCASE
      ========================================================================= */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="luxury-card w-full max-w-2xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={modalMode === 'create' ? faPlus : faPenToSquare} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>{modalMode === 'create' ? 'Tạo Mới Banner / Video Cinema' : 'Chỉnh Sửa Banner & Video'}</span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                  Hỗ trợ tải lên ảnh chất lượng cao hoặc video chuyển động 4K full-bleed
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              {/* 1. Lựa Chọn Loại Phương Tiện (Media Type) */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] block">
                  1. Chọn Định Dạng Trình Diễn (Media Type):
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mediaType: 'image' })}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      form.mediaType === 'image'
                        ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300 shadow-md'
                        : 'bg-white/[0.02] border-white/[0.08] text-stone-400 hover:text-white'
                    }`}
                  >
                    <FontAwesomeIcon icon={faImages} className="text-base" />
                    <span className="font-semibold text-xs">Chỉ Hình Ảnh</span>
                    <span className="text-[9px] text-slate-500 dark:text-stone-500">Banner Slider tĩnh</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mediaType: 'video' })}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      form.mediaType === 'video'
                        ? 'bg-purple-950/40 border-purple-500/60 text-purple-700 dark:text-purple-300 shadow-md'
                        : 'bg-white/[0.02] border-white/[0.08] text-stone-400 hover:text-white'
                    }`}
                  >
                    <FontAwesomeIcon icon={faFilm} className="text-base" />
                    <span className="font-semibold text-xs">Chỉ Video Clip</span>
                    <span className="text-[9px] text-slate-500 dark:text-stone-500">MP4 / WebM lặp vô tận</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, mediaType: 'both' })}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      form.mediaType === 'both'
                        ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37] shadow-md'
                        : 'bg-white/[0.02] border-white/[0.08] text-stone-400 hover:text-white'
                    }`}
                  >
                    <FontAwesomeIcon icon={faPhotoFilm} className="text-base" />
                    <span className="font-semibold text-xs">Video + Ảnh Poster</span>
                    <span className="text-[9px] text-[#d4af37]/80">Haute Horlogerie VIP</span>
                  </button>
                </div>
              </div>

              {/* 2. Khu Vực Tải Lên / Nhập URL Media */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] block">
                  2. Tải Lên Tệp Tin Hoặc Dán Đường Dẫn Trực Tiếp:
                </span>

                {/* Upload Image (Nếu là image hoặc both) */}
                {(form.mediaType === 'image' || form.mediaType === 'both') && (
                  <div className="space-y-1.5">
                    <label className="text-slate-600 dark:text-stone-300 font-semibold block text-xs">
                      {form.mediaType === 'both'
                        ? 'Ảnh Nền Poster (Hiển thị tức thì khi video đang tải) *:'
                        : 'Hình Ảnh Banner (JPEG, PNG, WebP) *:'}
                    </label>
                    <p className="text-[11px] text-amber-300/80 bg-amber-950/30 border border-amber-500/20 px-2.5 py-1.5 rounded-md">
                      💡 <strong>Bí quyết sắc nét:</strong> Nên bấm <strong>&quot;Tải Ảnh&quot;</strong> trực tiếp từ file gốc (kích thước chuẩn <strong>1920x800px</strong> hoặc <strong>2560x1080px</strong>, tỷ lệ 16:9 / 21:9). Tránh dán link ảnh từ Facebook/Zalo hoặc ảnh thumbnail vì sẽ bị vỡ hạt khi phóng to toàn màn hình.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="VD: /uploads/banners/... hoặc https://..."
                        value={form.imageUrl}
                        onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                        className="flex-1 px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono text-xs focus:outline-none focus:border-[#d4af37]"
                      />
                      <label className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.06] hover:bg-white/[0.12] text-slate-900 dark:text-white rounded-lg flex items-center gap-1.5 cursor-pointer transition-all border border-slate-200 dark:border-white/[0.1] whitespace-nowrap">
                        {uploadingImage ? (
                          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <FontAwesomeIcon icon={faCloudArrowUp} />
                        )}
                        <span>{uploadingImage ? 'Đang tải...' : 'Tải Ảnh'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageFileChange}
                          disabled={uploadingImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Upload Video (Nếu là video hoặc both) */}
                {(form.mediaType === 'video' || form.mediaType === 'both') && (
                  <div className="space-y-1.5">
                    <label className="text-slate-600 dark:text-stone-300 font-semibold block text-xs">
                      Video Clip Trình Diễn (MP4, WebM, MOV - Tối đa 100MB) *:
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="VD: /uploads/banners/video-...mp4 hoặc link ngoài..."
                        value={form.videoUrl}
                        onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                        className="flex-1 px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono text-xs focus:outline-none focus:border-purple-400"
                      />
                      <label className="px-4 py-2 bg-purple-900/40 hover:bg-purple-900/60 text-purple-200 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all border border-purple-500/40 whitespace-nowrap">
                        {uploadingVideo ? (
                          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-purple-400" />
                        ) : (
                          <FontAwesomeIcon icon={faFilm} />
                        )}
                        <span>{uploadingVideo ? 'Đang tải video...' : 'Tải Video'}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          onChange={handleVideoFileChange}
                          disabled={uploadingVideo}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Khung Xem Trước Tức Thì (Live Preview) */}
                {(form.imageUrl || form.videoUrl) && (
                  <div className="mt-3 p-2 rounded-xl bg-black border border-slate-200 dark:border-white/[0.08] space-y-1">
                    <div className="text-[10px] text-slate-600 dark:text-stone-400 flex items-center justify-between px-1">
                      <span>Xem trước hiệu ứng hiển thị:</span>
                      <span className="text-[#9a741e] dark:text-[#d4af37]">Real-time Live Preview</span>
                    </div>
                    <div className="relative w-full h-40 rounded-lg overflow-hidden bg-black flex items-center justify-center">
                      {(form.mediaType === 'video' || form.mediaType === 'both') && form.videoUrl ? (
                        <video
                          src={form.videoUrl}
                          poster={form.imageUrl || undefined}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : form.imageUrl ? (
                        <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Tiêu Đề & Thông Điệp */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] block">
                  3. Tiêu Đề & Thông Điệp Truyền Thông:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">
                      Tiêu Đề Banner <span className="text-rose-700 dark:text-rose-400">*</span>:
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Kiệt Tác Audemars Piguet Royal Oak"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Phụ Đề / Slogan Tinh Tế:</label>
                    <input
                      type="text"
                      placeholder="VD: Vành Bát Giác & Vân Grande Tapisserie Huyền Thoại"
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Đường Dẫn Khi Bấm Vào (Link URL):</label>
                    <input
                      type="text"
                      placeholder="VD: /products hoặc /brands/rolex..."
                      value={form.linkUrl}
                      onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Chữ Trên Nút Kêu Gọi (CTA):</label>
                    <input
                      type="text"
                      placeholder="VD: Khám Phá Ngay, Xem Bộ Sưu Tập..."
                      value={form.buttonText}
                      onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Vị Trí & Cấu Hình Hiển Thị */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] block">
                  4. Vị Trí & Cấu Hình Hiển Thị:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Vị Trí Trình Diễn:</label>
                    <select
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="slider_home">Slider Banner Đầu Trang</option>
                      <option value="hero_cinema">Showroom Cinema Video 4K</option>
                      <option value="popup">Popup Sự Kiện VIP</option>
                      <option value="sidebar">Sidebar Cột Bên</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Thứ Tự Sắp Xếp (Số nhỏ hiện trước):</label>
                    <input
                      type="number"
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: parseInt(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Trạng Thái Kích Hoạt:</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="active">Hiển Thị Công Khai (Active)</option>
                      <option value="inactive">Tạm Ẩn Lưu Nháp (Inactive)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="text-slate-600 dark:text-stone-400 block mb-1 text-[11px]">Bắt Đầu Hiển Thị (Tùy chọn):</label>
                    <input
                      type="datetime-local"
                      value={form.startDate}
                      onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white text-xs focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-stone-400 block mb-1 text-[11px]">Kết Thúc Hiển Thị (Tùy chọn):</label>
                    <input
                      type="datetime-local"
                      value={form.endDate}
                      onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white text-xs focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06] transition-all cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c04b] hover:to-[#c49a32] text-black font-bold rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {submitting ? (
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                  ) : (
                    <FontAwesomeIcon icon={faCheck} />
                  )}
                  <span>{modalMode === 'create' ? 'Đăng Banner / Video Mới' : 'Lưu Thay Đổi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Banner Studio Modal */}
      <AiBannerStudioModal
        isOpen={showAiStudio}
        onClose={() => setShowAiStudio(false)}
        onCreated={fetchBanners}
        showToast={showToast}
      />
    </AdminShell>
  );
}

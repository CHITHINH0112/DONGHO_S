'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import apiClient from '@/lib/axios';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStar,
  faCheck,
  faEyeSlash,
  faReply,
  faMagnifyingGlass,
  faRotateRight,
  faSpinner,
  faCircleCheck,
  faClock,
  faXmark,
  faTriangleExclamation,
  faAward,
  faImage,
} from '@fortawesome/free-solid-svg-icons';

interface AdminReviewItem {
  id: number;
  productId: number;
  variantId: number;
  orderId: number;
  rating: number;
  title?: string | null;
  comment?: string | null;
  images?: string[] | null;
  status: 'pending' | 'approved' | 'hidden';
  adminReply?: string | null;
  adminRepliedAt?: string | null;
  editedAt?: string | null;
  createdAt: string;
  user?: { id: number; name: string; email?: string };
  product?: { id: number; name: string; slug: string; imageUrl?: string | null };
  variant?: {
    id: number;
    sku: string;
    mauMatSo?: string | null;
    conditionGrade?: string | null;
  };
  order?: { id: number; orderCode: string };
  replyAdmin?: { id: number; name: string } | null;
}

const resolveMediaUrl = (url?: string | null): string => {
  if (!url) return '';
  const clean = url.trim().replace(/\\/g, '/');
  if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  const backendBase =
    typeof window !== 'undefined'
      ? `${window.location.protocol}//${window.location.hostname}:5000`
      : process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:5000';
  return clean.startsWith('/') ? `${backendBase}${clean}` : `${backendBase}/${clean}`;
};

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    hidden: 0,
    avgRating: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  // Modal phản hồi & duyệt
  const [moderatingItem, setModeratingItem] = useState<AdminReviewItem | null>(null);
  const [moderateForm, setModerateForm] = useState<{
    status: 'pending' | 'approved' | 'hidden';
    adminReply: string;
  }>({ status: 'approved', adminReply: '' });

  // Preview ảnh
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/reviews/admin', {
        params: {
          status: statusFilter,
          rating: ratingFilter,
          search: search.trim() || undefined,
          limit: 50,
        },
      });
      if (res.data?.success) {
        setReviews(res.data.data || []);
        if (res.data.meta?.stats) {
          setStats(res.data.meta.stats);
        }
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể tải danh sách đánh giá');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, ratingFilter, search]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useRealtimeSync(['reviews'], () => {
    fetchReviews();
  });

  const handleQuickStatus = async (
    reviewId: number,
    nextStatus: 'approved' | 'hidden'
  ) => {
    try {
      setSubmittingId(reviewId);
      const res = await apiClient.put(`/reviews/${reviewId}/moderate`, {
        status: nextStatus,
      });
      if (res.data?.success) {
        showToast(
          'success',
          nextStatus === 'approved'
            ? 'Đã duyệt hiển thị đánh giá lên trang sản phẩm!'
            : 'Đã ẩn đánh giá khỏi trang sản phẩm.'
        );
        await fetchReviews();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi cập nhật trạng thái');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleSubmitModerateModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderatingItem) return;
    try {
      setSubmittingId(moderatingItem.id);
      const res = await apiClient.put(`/reviews/${moderatingItem.id}/moderate`, {
        status: moderateForm.status,
        adminReply: moderateForm.adminReply,
      });
      if (res.data?.success) {
        showToast('success', 'Đã lưu kiểm duyệt & phản hồi Concierge!');
        setModeratingItem(null);
        await fetchReviews();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi lưu phản hồi');
    } finally {
      setSubmittingId(null);
    }
  };

  const renderStatusBadge = (status: AdminReviewItem['status']) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
            Đã Duyệt (Hiển Thị)
          </span>
        );
      case 'hidden':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            <FontAwesomeIcon icon={faEyeSlash} className="text-[9px]" />
            Đang Ẩn
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <FontAwesomeIcon icon={faClock} className="text-[9px]" />
            Chờ Admin Duyệt
          </span>
        );
    }
  };

  return (
    <AdminShell
      title="Kiểm Duyệt Đánh Giá Khách Hàng"
      subtitle="Duyệt đánh giá đã xác thực mua hàng, ẩn nội dung không phù hợp và gửi phản hồi chính thức từ Concierge"
    >
      <div className="space-y-6">
        {toast && (
          <div
            className={`fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-md animate-slideDown ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 text-white border-emerald-500/40'
                : 'bg-red-950/90 text-white border-red-500/40'
            }`}
          >
            <FontAwesomeIcon
              icon={toast.type === 'success' ? faCircleCheck : faTriangleExclamation}
            />
            <span className="text-xs font-medium">{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-2 text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white">
              <FontAwesomeIcon icon={faXmark} className="text-xs" />
            </button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className="text-left luxury-card rounded-xl p-4 border border-amber-500/30 bg-[#09100c] hover:border-amber-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5 font-medium">
              <FontAwesomeIcon icon={faClock} className="text-xs" />
              Chờ Admin Duyệt
            </span>
            <p className="text-2xl font-bold text-amber-200 mt-1 font-mono">
              {stats.pending}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('approved')}
            className="text-left luxury-card rounded-xl p-4 border border-emerald-500/30 bg-[#09100c] hover:border-emerald-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
              <FontAwesomeIcon icon={faCircleCheck} className="text-xs" />
              Đã Duyệt Công Khai
            </span>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">
              {stats.approved}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('hidden')}
            className="text-left luxury-card rounded-xl p-4 border border-rose-500/30 bg-[#09100c] hover:border-rose-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-rose-700 dark:text-rose-300 flex items-center gap-1.5 font-medium">
              <FontAwesomeIcon icon={faEyeSlash} className="text-xs" />
              Đang Tạm Ẩn
            </span>
            <p className="text-2xl font-bold text-rose-700 dark:text-rose-400 mt-1 font-mono">
              {stats.hidden}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="text-left luxury-card rounded-xl p-4 border border-[#d4af37]/30 bg-[#09100c] hover:border-[#d4af37] transition-all cursor-pointer"
          >
            <span className="text-[11px] text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5 font-medium">
              <FontAwesomeIcon icon={faAward} className="text-xs" />
              Điểm Trung Bình ({stats.total} đánh giá)
            </span>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {stats.avgRating.toFixed(1)} <span className="text-sm text-[#9a741e] dark:text-[#d4af37]">/ 5.0</span>
            </p>
          </button>
        </div>

        {/* Filters */}
        <div className="luxury-card rounded-xl p-3.5 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `Tất cả (${stats.total})` },
              { id: 'pending', label: `Chờ duyệt (${stats.pending})` },
              { id: 'approved', label: `Đã duyệt (${stats.approved})` },
              { id: 'hidden', label: `Đang ẩn (${stats.hidden})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === t.id
                    ? 'bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/40'
                    : 'bg-white/[0.03] text-stone-400 hover:text-white border border-white/[0.06]'
                }`}
              >
                {t.label}
              </button>
            ))}

            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#040806] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
            >
              <option value="all">Tất cả số sao</option>
              <option value="5">5 Sao</option>
              <option value="4">4 Sao</option>
              <option value="3">3 Sao</option>
              <option value="2">2 Sao</option>
              <option value="1">1 Sao</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-72">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm khách, mẫu, mã đơn, nội dung..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#040806] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-stone-200 placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
              />
            </div>
            <button
              type="button"
              onClick={fetchReviews}
              className="px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-stone-300 flex items-center gap-1.5 cursor-pointer"
            >
              <FontAwesomeIcon icon={faRotateRight} className={loading ? 'fa-spin' : ''} />
              <span>Làm Mới</span>
            </button>
          </div>
        </div>

        {/* Review Cards */}
        {loading ? (
          <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center gap-2 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
            <FontAwesomeIcon icon={faSpinner} className="fa-spin text-2xl text-[#9a741e] dark:text-[#d4af37]" />
            <p className="text-xs">Đang tải danh sách đánh giá...</p>
          </div>
        ) : reviews.length === 0 ? (
          <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a] space-y-2">
            <FontAwesomeIcon icon={faStar} className="text-2xl text-[#d4af37]/50" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">Không có đánh giá nào khớp bộ lọc</p>
            <p className="text-xs text-slate-500 dark:text-stone-500">
              Khi khách hàng hoàn tất đơn hàng và gửi đánh giá, bạn có thể kiểm duyệt và phản hồi tại đây.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => {
              const isBusy = submittingId === rev.id;
              return (
                <div
                  key={rev.id}
                  className="luxury-card rounded-xl p-4 sm:p-5 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a] space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white text-sm">
                          {rev.user?.name || 'Khách hàng'}
                        </span>
                        {rev.user?.email && (
                          <span className="text-[11px] font-mono text-slate-500 dark:text-stone-500">
                            ({rev.user.email})
                          </span>
                        )}
                        {renderStatusBadge(rev.status)}
                        {rev.editedAt && (
                          <span className="text-[10px] font-mono text-slate-600 dark:text-stone-400">
                            • Đã sửa bởi khách
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-stone-400 font-mono">
                        <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold">
                          {rev.product?.name || `Sản phẩm #${rev.productId}`}
                        </span>
                        <span>•</span>
                        <span>SKU: {rev.variant?.sku || `#${rev.variantId}`}</span>
                        {rev.variant?.conditionGrade && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[10px]">
                            Hàng {rev.variant.conditionGrade}
                          </span>
                        )}
                        <span>•</span>
                        <span>Đơn: #{rev.order?.orderCode || rev.orderId}</span>
                        <span>•</span>
                        <span>{new Date(rev.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <FontAwesomeIcon
                          key={s}
                          icon={faStar}
                          className={`text-xs ${s <= rev.rating ? 'text-[#d4af37]' : 'text-stone-700'}`}
                        />
                      ))}
                      <span className="ml-1.5 font-mono text-xs font-bold text-[#9a741e] dark:text-[#d4af37]">
                        {rev.rating}/5
                      </span>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="space-y-2">
                    {rev.title && (
                      <h4 className="text-sm font-medium text-slate-900 dark:text-stone-100">{rev.title}</h4>
                    )}
                    {rev.comment ? (
                      <p className="text-xs text-slate-600 dark:text-stone-300 leading-relaxed whitespace-pre-line">
                        {rev.comment}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-stone-500 italic">(Khách không để lại lời bình luận)</p>
                    )}

                    {/* Attached Images */}
                    {Array.isArray(rev.images) && rev.images.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-[10px] font-mono text-slate-600 dark:text-stone-400 flex items-center gap-1">
                          <FontAwesomeIcon icon={faImage} className="text-[#9a741e] dark:text-[#d4af37]" />
                          Ảnh thực tế:
                        </span>
                        {rev.images.map((imgUrl, idx) => {
                          const fullUrl = resolveMediaUrl(imgUrl);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setPreviewPhoto(fullUrl)}
                              className="w-14 h-14 rounded-lg bg-black/50 border border-slate-200 dark:border-white/[0.1] hover:border-[#d4af37] overflow-hidden cursor-zoom-in"
                            >
                              <img
                                src={fullUrl}
                                alt={`Review ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Admin Reply */}
                    {rev.adminReply && (
                      <div className="p-3 rounded-lg bg-[#0a1811] border border-[#b38f28]/25 dark:border-[#d4af37]/20 text-xs space-y-1">
                        <span className="text-[10px] font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold block">
                          Phản hồi Concierge ({rev.replyAdmin?.name || 'Admin'}):
                        </span>
                        <p className="text-slate-600 dark:text-stone-300">{rev.adminReply}</p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-2 border-t border-slate-200 dark:border-white/[0.05] flex flex-wrap items-center justify-end gap-2">
                    {rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickStatus(rev.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <FontAwesomeIcon icon={faCheck} className="text-[11px]" />
                        <span>Duyệt Hiển Thị</span>
                      </button>
                    )}

                    {rev.status !== 'hidden' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickStatus(rev.id, 'hidden')}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <FontAwesomeIcon icon={faEyeSlash} className="text-[11px]" />
                        <span>Ẩn Đánh Giá</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setModeratingItem(rev);
                        setModerateForm({
                          status: rev.status === 'hidden' ? 'hidden' : 'approved',
                          adminReply: rev.adminReply || '',
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <FontAwesomeIcon icon={faReply} className="text-[11px]" />
                      <span>{rev.adminReply ? 'Sửa Phản Hồi' : 'Phản Hồi & Duyệt'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Phản Hồi & Duyệt */}
        {moderatingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
            <div className="luxury-card rounded-2xl w-full max-w-md border border-[#d4af37]/30 bg-[#F3F0E9] dark:bg-[#070e0a] shadow-2xl p-6 text-slate-900 dark:text-stone-200 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.08]">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Kiểm Duyệt & Phản Hồi Concierge
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-stone-400">
                    Khách: {moderatingItem.user?.name} • {moderatingItem.rating}★
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModeratingItem(null)}
                  className="p-2 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleSubmitModerateModal} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Trạng Thái Hiển Thị
                  </label>
                  <select
                    value={moderateForm.status}
                    onChange={(e) =>
                      setModerateForm((prev) => ({
                        ...prev,
                        status: e.target.value as any,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#030604] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="approved">Đã Duyệt (Hiển thị công khai)</option>
                    <option value="pending">Chờ Duyệt</option>
                    <option value="hidden">Ẩn Đánh Giá</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Lời Phản Hồi Chính Thức Từ Cửa Hàng
                  </label>
                  <textarea
                    rows={4}
                    value={moderateForm.adminReply}
                    onChange={(e) =>
                      setModerateForm((prev) => ({
                        ...prev,
                        adminReply: e.target.value,
                      }))
                    }
                    placeholder="Cảm ơn Quý khách đã tin tưởng lựa chọn kiệt tác thời gian..."
                    className="w-full px-3 py-2 rounded-lg bg-[#030604] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37] resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setModeratingItem(null)}
                    className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-xs text-slate-600 dark:text-stone-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingId === moderatingItem.id}
                    className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FontAwesomeIcon
                      icon={submittingId === moderatingItem.id ? faSpinner : faCheck}
                      className={submittingId === moderatingItem.id ? 'fa-spin' : ''}
                    />
                    <span>Lưu Kiểm Duyệt</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Lightbox preview ảnh */}
        {previewPhoto && (
          <div
            onClick={() => setPreviewPhoto(null)}
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-6 cursor-zoom-out"
          >
            <img
              src={previewPhoto}
              alt="Ảnh đánh giá"
              className="max-w-2xl max-h-[85vh] object-contain rounded-xl border border-slate-200 dark:border-white/10"
            />
          </div>
        )}
      </div>
    </AdminShell>
  );
}

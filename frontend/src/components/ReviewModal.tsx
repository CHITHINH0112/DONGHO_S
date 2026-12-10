"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { apiClient } from "@/lib/axios";
import { normalizeImageUrl } from "@/utils/productMapper";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faStar,
  faXmark,
  faCamera,
  faSpinner,
  faCheck,
  faCircleInfo,
  faTrashCan,
} from "@fortawesome/free-solid-svg-icons";

export interface ExistingReviewData {
  id: number;
  rating: number;
  title?: string | null;
  comment?: string | null;
  images?: string[] | null;
  status?: "pending" | "approved" | "hidden";
}

export interface ReviewTargetItem {
  orderId: number;
  orderCode: string;
  orderItemId: number;
  productId: number;
  productName: string;
  variantSku?: string;
  variantLabel?: string;
  imageUrl?: string;
  existingReview?: ExistingReviewData | null;
}

interface ReviewModalProps {
  target: ReviewTargetItem | null;
  onClose: () => void;
  onSuccess?: (review: any) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: "Rất Chưa Hài Lòng",
  2: "Chưa Hài Lòng",
  3: "Trải Nghiệm Bình Thường",
  4: "Rất Hài Lòng",
  5: "Tuyệt Tác Hoàn Hảo",
};

export default function ReviewModal({ target, onClose, onSuccess }: ReviewModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [title, setTitle] = useState<string>("");
  const [comment, setComment] = useState<string>("");
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (target) {
      setRating(target.existingReview?.rating || 5);
      setTitle(target.existingReview?.title || "");
      setComment(target.existingReview?.comment || "");
      setImages(
        Array.isArray(target.existingReview?.images)
          ? target.existingReview!.images
          : []
      );
      setErrorMsg(null);
    }
  }, [target]);

  if (!target) return null;

  const isEditMode = Boolean(target.existingReview?.id);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = 4 - images.length;
    if (remainingSlots <= 0) {
      setErrorMsg("Mỗi đánh giá được đính kèm tối đa 4 hình ảnh thực tế.");
      return;
    }

    const filesToUpload = Array.from(files).slice(0, remainingSlots);
    const formData = new FormData();
    filesToUpload.forEach((f) => formData.append("images", f));

    try {
      setUploading(true);
      setErrorMsg(null);
      const res = await apiClient.post("/reviews/upload-images", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success && Array.isArray(res.data?.data)) {
        const uploadedUrls = res.data.data
          .map((item: any) => item.relativePath || item.url)
          .filter(Boolean);
        setImages((prev) => [...prev, ...uploadedUrls].slice(0, 4));
      }
    } catch (err: any) {
      setErrorMsg(
        err.response?.data?.message ||
          "Không thể tải lên hình ảnh (chỉ nhận ảnh dưới 5MB)."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setErrorMsg("Vui lòng chọn số sao từ 1 đến 5.");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);
      let res;
      if (isEditMode && target.existingReview) {
        res = await apiClient.put(`/reviews/${target.existingReview.id}`, {
          rating,
          title: title.trim() || null,
          comment: comment.trim() || null,
          images,
        });
      } else {
        res = await apiClient.post("/reviews", {
          orderItemId: target.orderItemId,
          rating,
          title: title.trim() || null,
          comment: comment.trim() || null,
          images,
        });
      }

      if (res.data?.success) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("notifications:refresh"));
        }
        onSuccess?.(res.data.data);
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(
        err.response?.data?.message || "Không thể gửi đánh giá. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeRating = hoverRating || rating;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 dark:bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#07110c] border border-[#d4af37]/30 shadow-2xl p-6 text-[#16201a] dark:text-stone-100 max-h-[90vh] overflow-y-auto space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/[0.08] dark:border-white/[0.08]">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9a761c] dark:text-[#d4af37]">
              CHỨNG NHẬN CHỦ NHÂN SỞ HỮU
            </span>
            <h3 className="font-serif text-xl font-medium dark:font-normal text-[#16201a] dark:text-white mt-0.5">
              {isEditMode ? "Chỉnh Sửa Đánh Giá" : "Đánh Giá Tuyệt Tác Đã Mua"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <FontAwesomeIcon icon={faXmark} className="text-sm" />
          </button>
        </div>

        {/* Product info */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#f7f4ec] dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06]">
          <div className="relative w-14 h-14 rounded-xl bg-white dark:bg-black/60 border border-[#d4af37]/25 overflow-hidden shrink-0">
            <Image
              src={normalizeImageUrl(target.imageUrl)}
              alt={target.productName}
              fill
              unoptimized
              className="object-contain p-1.5"
            />
          </div>
          <div className="min-w-0">
            <p className="font-serif text-sm font-medium text-[#16201a] dark:text-white truncate">{target.productName}</p>
            <p className="text-[11px] font-mono text-[#5a665e] dark:text-stone-400 mt-0.5">
              Đơn #{target.orderCode}
              {target.variantLabel ? ` • ${target.variantLabel}` : ""}
              {target.variantSku ? ` • ${target.variantSku}` : ""}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Star selector */}
          <div className="text-center p-4 rounded-2xl bg-[#f7f4ec] dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] space-y-2">
            <span className="text-xs font-mono text-[#5a665e] dark:text-stone-400 block">
              Mức độ hài lòng của Quý khách
            </span>
            <div className="flex items-center justify-center gap-2.5 py-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110 cursor-pointer"
                >
                  <FontAwesomeIcon
                    icon={faStar}
                    className={`text-2xl transition-colors ${
                      star <= activeRating ? "text-[#d4af37]" : "text-stone-300 dark:text-stone-700"
                    }`}
                  />
                </button>
              ))}
            </div>
            <span className="text-xs font-medium text-[#9a761c] dark:text-[#d4af37] block">
              {RATING_LABELS[activeRating] || ""}
            </span>
          </div>

          {/* Short title */}
          <div>
            <label className="block text-xs font-mono text-[#5a665e] dark:text-stone-300 mb-1.5">
              Tiêu đề ngắn (Tùy chọn)
            </label>
            <input
              type="text"
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Hoàn thiện tinh xảo, lên tay cực kỳ sang trọng..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.1] dark:border-white/[0.1] text-xs text-[#16201a] dark:text-white placeholder:text-[#5a665e]/60 dark:placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          {/* Detailed comment */}
          <div>
            <label className="block text-xs font-mono text-[#5a665e] dark:text-stone-300 mb-1.5">
              Nhận xét chi tiết về đồng hồ & dịch vụ
            </label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Chia sẻ trải nghiệm thực tế về độ hoàn thiện, độ chính xác bộ máy, đóng gói giao hàng..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.1] dark:border-white/[0.1] text-xs text-[#16201a] dark:text-white placeholder:text-[#5a665e]/60 dark:placeholder-stone-500 focus:outline-none focus:border-[#d4af37] resize-none"
            />
          </div>

          {/* Photo upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono text-[#5a665e] dark:text-stone-300">
                Hình ảnh thực tế trên tay ({images.length}/4)
              </label>
              <button
                type="button"
                disabled={uploading || images.length >= 4}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a761c] dark:text-[#d4af37] border border-[#d4af37]/30 text-[11px] font-mono flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <FontAwesomeIcon
                  icon={uploading ? faSpinner : faCamera}
                  className={uploading ? "fa-spin" : ""}
                />
                <span>{uploading ? "Đang tải..." : "Thêm Ảnh Thực Tế"}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/jpg"
                multiple
                onChange={handleUploadFiles}
                className="hidden"
              />
            </div>

            {images.length > 0 && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {images.map((imgUrl, idx) => (
                  <div
                    key={idx}
                    className="relative w-16 h-16 rounded-xl bg-[#f7f4ec] dark:bg-black/60 border border-black/[0.1] dark:border-white/[0.1] overflow-hidden group"
                  >
                    <Image
                      src={normalizeImageUrl(imgUrl)}
                      alt={`Review photo ${idx + 1}`}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition-opacity cursor-pointer"
                      title="Xóa ảnh"
                    >
                      <FontAwesomeIcon icon={faTrashCan} className="text-xs" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#f3efe6] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] flex items-start gap-2 text-[11px] text-[#5a665e] dark:text-stone-400">
            <FontAwesomeIcon icon={faCircleInfo} className="text-[#9a761c] dark:text-[#d4af37] mt-0.5 shrink-0" />
            <span>
              Đánh giá sẽ được Quản trị viên kiểm duyệt trước khi hiển thị công khai trên trang sản phẩm.
            </span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-[#e8e1d2] dark:hover:bg-white/[0.1] text-[#16201a] dark:text-stone-300 text-xs font-mono cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer"
            >
              <FontAwesomeIcon
                icon={submitting ? faSpinner : faCheck}
                className={submitting ? "fa-spin text-xs" : "text-xs"}
              />
              <span>{isEditMode ? "Cập Nhật Đánh Giá" : "Gửi Đánh Giá"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

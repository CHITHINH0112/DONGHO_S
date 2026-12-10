"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import { apiClient } from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { normalizeImageUrl } from "@/utils/productMapper";
import ReviewModal, { ReviewTargetItem } from "@/components/ReviewModal";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faStar,
  faCircleCheck,
  faCamera,
  faReply,
  faPenToSquare,
  faClock,
  faXmark,
  faAward,
} from "@fortawesome/free-solid-svg-icons";

interface ReviewSummary {
  averageRating: number;
  totalReviews: number;
  breakdown: Record<number, number>;
}

interface ProductReviewItem {
  id: number;
  rating: number;
  title?: string | null;
  comment?: string | null;
  images?: string[] | null;
  isVerifiedPurchase?: boolean;
  status?: "pending" | "approved" | "hidden";
  adminReply?: string | null;
  adminRepliedAt?: string | null;
  editedAt?: string | null;
  createdAt: string;
  user?: { id: number; name: string };
  variant?: {
    id: number;
    sku: string;
    mauMatSo?: string | null;
    conditionGrade?: string | null;
  };
  replyAdmin?: { id: number; name: string } | null;
}

interface ProductReviewsSectionProps {
  productId: string | number;
  productName: string;
  productImage?: string;
}

export default function ProductReviewsSection({
  productId,
  productName,
  productImage,
}: ProductReviewsSectionProps) {
  const { user, isAuthenticated } = useAuth();

  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [myPendingReviews, setMyPendingReviews] = useState<ProductReviewItem[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>({
    averageRating: 0,
    totalReviews: 0,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [eligibleUnreviewed, setEligibleUnreviewed] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [filterRating, setFilterRating] = useState<number | "all">("all");
  const [filterHasImages, setFilterHasImages] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");

  const [reviewModalTarget, setReviewModalTarget] = useState<ReviewTargetItem | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const hasAutoOpenedReviewRef = useRef(false);

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, any> = { sort: sortBy, limit: 20 };
      if (filterRating !== "all") params.rating = filterRating;
      if (filterHasImages) params.hasImages = "true";

      const res = await apiClient.get(`/reviews/product/${productId}`, { params });
      if (res.data?.success) {
        setReviews(res.data.data || []);
        if (res.data.meta?.summary) {
          setSummary(res.data.meta.summary);
        }
        const mine = Array.isArray(res.data.meta?.myReviews)
          ? res.data.meta.myReviews.filter((r: ProductReviewItem) => r.status !== "approved")
          : [];
        setMyPendingReviews(mine);
      }
    } catch {
      // ignore fallback gracefully
    } finally {
      setLoading(false);
    }
  }, [productId, filterRating, filterHasImages, sortBy]);

  const fetchEligible = useCallback(async () => {
    if (!isAuthenticated) {
      setEligibleUnreviewed([]);
      return;
    }
    try {
      const res = await apiClient.get("/reviews/my-eligible", {
        params: { productId },
      });
      if (res.data?.success && Array.isArray(res.data.data)) {
        setEligibleUnreviewed(res.data.data.filter((item: any) => !item.review));
      }
    } catch {
      setEligibleUnreviewed([]);
    }
  }, [isAuthenticated, productId]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    fetchEligible();
  }, [fetchEligible]);

  // Tự động cuộn tới khu vực đánh giá và mở popup đánh giá khi đi từ thông báo (?reviewItem=...)
  useEffect(() => {
    if (typeof window === "undefined" || hasAutoOpenedReviewRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const reviewItemParam = params.get("reviewItem");
    const isReviewsHash = window.location.hash === "#reviews";

    if (isReviewsHash || reviewItemParam) {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (reviewItemParam && eligibleUnreviewed.length > 0) {
      const targetId = Number(reviewItemParam);
      const matched =
        eligibleUnreviewed.find((item: any) => Number(item.id) === targetId) ||
        eligibleUnreviewed[0];
      if (matched) {
        hasAutoOpenedReviewRef.current = true;
        setReviewModalTarget({
          orderId: matched.orderId,
          orderCode: matched.order?.orderCode || String(matched.orderId),
          orderItemId: matched.id,
          productId: Number(productId),
          productName,
          variantSku: matched.variant?.sku,
          variantLabel: matched.variant?.mauMatSo,
          imageUrl:
            matched.variant?.images?.[0]?.imageUrl ||
            matched.variant?.product?.imageUrl ||
            productImage,
        });
      }
    }
  }, [eligibleUnreviewed, productId, productName, productImage]);

  const renderStars = (count: number, sizeClass = "text-xs") => (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <FontAwesomeIcon
          key={s}
          icon={faStar}
          className={`${sizeClass} ${s <= count ? "text-[#d4af37]" : "text-stone-700"}`}
        />
      ))}
    </div>
  );

  return (
    <section
      id="reviews"
      ref={sectionRef}
      className="max-w-7xl mx-auto px-6 sm:px-12 mt-20 pt-14 border-t border-border/60 scroll-mt-24"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#d4af37] font-semibold block mb-1">
            TRẢI NGHIỆM THỰC TẾ ĐƯỢC XÁC THỰC
          </span>
          <h3 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
            Đánh Giá Từ Chủ Nhân Sở Hữu
          </h3>
        </div>

        {/* Invite prompt if user has completed unreviewed item for this watch */}
        {eligibleUnreviewed.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const first = eligibleUnreviewed[0];
              setReviewModalTarget({
                orderId: first.orderId,
                orderCode: first.order?.orderCode || String(first.orderId),
                orderItemId: first.id,
                productId: Number(productId),
                productName,
                variantSku: first.variant?.sku,
                variantLabel: first.variant?.mauMatSo,
                imageUrl:
                  first.variant?.images?.[0]?.imageUrl ||
                  first.variant?.product?.imageUrl ||
                  productImage,
              });
            }}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black text-xs font-semibold flex items-center gap-2 shadow-lg transition-all cursor-pointer self-start md:self-auto"
          >
            <FontAwesomeIcon icon={faStar} className="text-xs" />
            <span>Viết Đánh Giá Của Bạn ({eligibleUnreviewed.length} đơn đã mua)</span>
          </button>
        )}
      </div>

      {/* Overview & Breakdown Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8 rounded-3xl bg-card border border-[#d4af37]/20 shadow-lg mb-8">
        <div className="lg:col-span-4 flex flex-col items-center justify-center text-center lg:border-r lg:border-border/50 lg:pr-6 space-y-2">
          <div className="font-serif text-5xl font-light text-[#d4af37]">
            {summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : "0.0"}
            <span className="text-lg text-muted-foreground font-mono"> / 5.0</span>
          </div>
          {renderStars(Math.round(summary.averageRating), "text-base")}
          <p className="text-xs font-mono text-muted-foreground pt-1">
            {summary.totalReviews > 0
              ? `Dựa trên ${summary.totalReviews} đánh giá đã xác thực`
              : "Chưa có đánh giá công khai nào"}
          </p>
        </div>

        <div className="lg:col-span-8 flex flex-col justify-between gap-4">
          {/* Distribution Bars */}
          <div className="space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary.breakdown[star] || 0;
              const pct =
                summary.totalReviews > 0
                  ? Math.round((count / summary.totalReviews) * 100)
                  : 0;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setFilterRating((prev) => (prev === star ? "all" : star))
                  }
                  className="w-full flex items-center gap-3 text-xs font-mono group cursor-pointer"
                >
                  <span className="w-12 text-left text-muted-foreground group-hover:text-[#d4af37] flex items-center gap-1">
                    {star} <FontAwesomeIcon icon={faStar} className="text-[10px] text-[#d4af37]" />
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 text-right text-muted-foreground">
                    {count} ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/40">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterRating("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono border transition-colors cursor-pointer ${
                  filterRating === "all"
                    ? "bg-[#d4af37]/15 text-[#9a761c] dark:text-[#d4af37] border-[#d4af37]/40"
                    : "bg-black/[0.04] dark:bg-white/[0.03] text-muted-foreground border-border/60 hover:text-foreground"
                }`}
              >
                Tất Cả ({summary.totalReviews})
              </button>
              <button
                type="button"
                onClick={() => setFilterHasImages((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  filterHasImages
                    ? "bg-[#d4af37]/15 text-[#9a761c] dark:text-[#d4af37] border-[#d4af37]/40"
                    : "bg-black/[0.04] dark:bg-white/[0.03] text-muted-foreground border-border/60 hover:text-foreground"
                }`}
              >
                <FontAwesomeIcon icon={faCamera} className="text-[10px]" />
                <span>Có Hình Ảnh</span>
              </button>
              {[5, 4, 3].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() =>
                    setFilterRating((prev) => (prev === s ? "all" : s))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono border transition-colors cursor-pointer ${
                    filterRating === s
                      ? "bg-[#d4af37]/15 text-[#9a761c] dark:text-[#d4af37] border-[#d4af37]/40"
                      : "bg-black/[0.04] dark:bg-white/[0.03] text-muted-foreground border-border/60 hover:text-foreground"
                  }`}
                >
                  {s} Sao ({summary.breakdown[s] || 0})
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-[#f7f4ec] dark:bg-black/40 border border-border/70 text-xs font-mono text-foreground focus:outline-none focus:border-[#d4af37]"
            >
              <option value="newest">Mới Nhất</option>
              <option value="highest">Điểm Cao Nhất</option>
              <option value="lowest">Điểm Thấp Nhất</option>
            </select>
          </div>
        </div>
      </div>

      {/* User's own pending/hidden reviews notice */}
      {myPendingReviews.length > 0 && (
        <div className="space-y-3 mb-6">
          {myPendingReviews.map((rev) => (
            <div
              key={rev.id}
              className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                  <FontAwesomeIcon icon={faClock} />
                  <span>
                    {rev.status === "pending"
                      ? "Đánh giá của bạn đang chờ Quản trị viên duyệt"
                      : "Đánh giá của bạn hiện đang tạm ẩn"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {renderStars(rev.rating)}
                  {rev.title && (
                    <span className="text-xs font-medium text-foreground">{rev.title}</span>
                  )}
                </div>
                {rev.comment && (
                  <p className="text-xs text-muted-foreground">{rev.comment}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setReviewModalTarget({
                    orderId: 0,
                    orderCode: "Của Bạn",
                    orderItemId: 0,
                    productId: Number(productId),
                    productName,
                    variantSku: rev.variant?.sku,
                    variantLabel: rev.variant?.mauMatSo || undefined,
                    imageUrl: productImage,
                    existingReview: rev,
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-mono text-foreground inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <FontAwesomeIcon icon={faPenToSquare} className="text-[#d4af37]" />
                <span>Chỉnh Sửa</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Approved Reviews List */}
      {loading ? (
        <div className="py-10 text-center text-xs font-mono text-muted-foreground">
          Đang tải đánh giá từ chủ nhân sở hữu...
        </div>
      ) : reviews.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card/50 border border-border/50 text-center space-y-2">
          <FontAwesomeIcon icon={faAward} className="text-2xl text-[#d4af37]/60" />
          <p className="font-serif text-base text-foreground">
            Chưa có đánh giá nào phù hợp với bộ lọc hiện tại
          </p>
          <p className="text-xs text-muted-foreground">
            Chỉ khách hàng đã mua hàng thành công mới có thể gửi đánh giá chứng thực cho mẫu đồng hồ này.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="p-5 sm:p-6 rounded-3xl bg-black/[0.02] dark:bg-white/[0.02] border border-[#d4af37]/25 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/30 text-[#d4af37] font-serif flex items-center justify-center text-sm shrink-0">
                    {(rev.user?.name || "K").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-serif text-sm text-foreground">
                        {rev.user?.name || "Quý Khách Hàng"}
                      </span>
                      {rev.isVerifiedPurchase && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                          <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
                          <span>Đã Mua Chính Hãng</span>
                        </span>
                      )}
                      {rev.variant?.conditionGrade && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Hàng {rev.variant.conditionGrade}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                      Phiên bản: {rev.variant?.mauMatSo || "Tiêu chuẩn"}
                      {rev.variant?.sku ? ` (${rev.variant.sku})` : ""} •{" "}
                      {new Date(rev.createdAt).toLocaleDateString("vi-VN")}
                      {rev.editedAt ? " (Đã chỉnh sửa)" : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {user?.id && Number(rev.user?.id) === Number(user.id) && (
                    <button
                      type="button"
                      onClick={() =>
                        setReviewModalTarget({
                          orderId: 0,
                          orderCode: "Của Bạn",
                          orderItemId: 0,
                          productId: Number(productId),
                          productName,
                          variantSku: rev.variant?.sku,
                          variantLabel: rev.variant?.mauMatSo || undefined,
                          imageUrl: productImage,
                          existingReview: rev,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.05] hover:bg-black/[0.1] dark:hover:bg-white/[0.1] border border-black/[0.08] dark:border-white/[0.08] text-[10px] font-mono text-foreground dark:text-stone-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FontAwesomeIcon icon={faPenToSquare} className="text-[#d4af37]" />
                      <span>Sửa</span>
                    </button>
                  )}
                  {renderStars(rev.rating, "text-xs")}
                </div>
              </div>

              {rev.title && (
                <h4 className="font-serif text-base font-medium text-foreground">
                  {rev.title}
                </h4>
              )}

              {rev.comment && (
                <p className="text-xs sm:text-sm text-muted-foreground font-light leading-relaxed whitespace-pre-line">
                  {rev.comment}
                </p>
              )}

              {/* Attached photos */}
              {Array.isArray(rev.images) && rev.images.length > 0 && (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {rev.images.map((img, i) => {
                    const url = normalizeImageUrl(img);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setLightboxImage(url)}
                        className="relative w-20 h-20 rounded-xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.08] dark:border-white/[0.08] hover:border-[#d4af37]/50 overflow-hidden transition-colors cursor-zoom-in"
                      >
                        <Image
                          src={url}
                          alt={`Ảnh thực tế ${i + 1}`}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Official Concierge Reply */}
              {rev.adminReply && (
                <div className="mt-3 p-4 rounded-2xl bg-[#f7f4ec] dark:bg-[#0a1610] border border-[#d4af37]/25 dark:border-[#d4af37]/20 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#9a761c] dark:text-[#d4af37]">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <FontAwesomeIcon icon={faReply} className="text-[10px]" />
                      <span>Phản Hồi Từ Luxury Watch Concierge</span>
                    </span>
                    {rev.adminRepliedAt && (
                      <span className="text-[#5a665e] dark:text-stone-500">
                        {new Date(rev.adminRepliedAt).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#16201a] dark:text-stone-300 font-light leading-relaxed">
                    {rev.adminReply}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lightbox photo viewer */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-6 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-6 right-6 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <div className="relative w-full max-w-2xl aspect-square">
            <Image
              src={lightboxImage}
              alt="Ảnh đánh giá phóng to"
              fill
              unoptimized
              className="object-contain"
            />
          </div>
        </div>
      )}

      <ReviewModal
        target={reviewModalTarget}
        onClose={() => setReviewModalTarget(null)}
        onSuccess={() => {
          fetchReviews();
          fetchEligible();
        }}
      />
    </section>
  );
}

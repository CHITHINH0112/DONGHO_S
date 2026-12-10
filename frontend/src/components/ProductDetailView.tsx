"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WATCHES, WatchItem, WatchVariant } from "@/data/watches";
import { useCart } from "@/context/CartContext";
import { watchAudio } from "@/utils/audio";
import RolexCrown from "@/components/RolexCrown";
import ProductCard from "@/components/ProductCard";
import ProductReviewsSection from "@/components/ProductReviewsSection";
import { mapDbProductToWatchItem } from "@/utils/productMapper";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronRight,
  faHeart,
  faScaleBalanced,
  faBagShopping,
  faCalendarCheck,
  faShieldHalved,
  faTruck,
  faAward,
  faGem,
  faRing,
  faMinus,
  faPlus,
  faCheck,
  faCrown,
  faClock,
  faCircleCheck,
  faShareNodes,
  faMagnifyingGlassPlus,
  faWandMagicSparkles,
  faBoxOpen,
  faFingerprint,
  faHandSparkles,
  faWineGlass,
  faCompass,
  faBolt,
  faLayerGroup,
  faCheckDouble,
  faCircleInfo,
  faListUl,
  faGear,
  faTag,
  faDroplet,
  faSliders,
  faCircleXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faHeart as faHeartRegular } from "@fortawesome/free-regular-svg-icons";

interface ProductDetailViewProps {
  watch: WatchItem;
}

export default function ProductDetailView({ watch }: ProductDetailViewProps) {
  const router = useRouter();
  const {
    formatPrice,
    addToCart,
    setIsCartOpen,
    toggleWishlist,
    isInWishlist,
    toggleCompare,
    compareList,
    setIsVipModalOpen,
  } = useCart();

  const [quantity, setQuantity] = useState(1);
  const variants = useMemo(() => watch.variants || [], [watch]);
  const baseVariants = useMemo(() => {
    const roots = variants.filter((v) => !v.parentVariantId);
    return roots.length > 0 ? roots : variants;
  }, [variants]);

  const resaleVariantsByParent = useMemo(() => {
    const grouped: Record<number, WatchVariant[]> = {};
    for (const v of variants) {
      if (v.parentVariantId && v.stockCount > 0 && v.status !== "hidden") {
        if (!grouped[v.parentVariantId]) {
          grouped[v.parentVariantId] = [];
        }
        grouped[v.parentVariantId].push(v);
      }
    }
    return grouped;
  }, [variants]);

  const [selectedVariant, setSelectedVariant] = useState<WatchVariant | null>(
    baseVariants.length > 0 ? baseVariants[0] : null
  );
  const [activeImage, setActiveImage] = useState<string>(() => {
    const initial = baseVariants[0] || variants[0];
    if (initial && initial.images && initial.images.length > 0) {
      return initial.images[0];
    }
    return watch.image;
  });
  const [isCopied, setIsCopied] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [isZooming, setIsZooming] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

  // Gallery array
  // Đồng bộ phiên bản và ảnh khi thay đổi sản phẩm
  useEffect(() => {
    setQuantity(1);
    if (baseVariants.length > 0) {
      setSelectedVariant(baseVariants[0]);
      setActiveImage(baseVariants[0].images?.[0] || watch.image);
    } else {
      setSelectedVariant(null);
      setActiveImage(watch.image);
    }
  }, [watch?.id, baseVariants]);

  const activeBaseVariant = useMemo(() => {
    if (!selectedVariant) return null;
    if (selectedVariant.parentVariantId) {
      return (
        baseVariants.find((bv) => bv.id === selectedVariant.parentVariantId) ||
        selectedVariant
      );
    }
    return selectedVariant;
  }, [selectedVariant, baseVariants]);

  const activeResaleOptions = useMemo(() => {
    if (!activeBaseVariant) return [];
    return resaleVariantsByParent[activeBaseVariant.id] || [];
  }, [activeBaseVariant, resaleVariantsByParent]);

  // Các giá trị đồng bộ theo biến thể đang chọn
  const currentPriceVND = selectedVariant ? selectedVariant.priceVND : watch.priceVND;
  const currentPriceUSD = selectedVariant ? selectedVariant.priceUSD : watch.priceUSD;
  const currentSku = selectedVariant ? selectedVariant.sku : `BRU-${watch.id}`;
  const currentStrap = watch.specs.strap;
  const currentDial = selectedVariant?.mauMatSo || 'Mặt Số Cổ Điển';
  const currentStock = selectedVariant
    ? typeof selectedVariant.stockCount === "number"
      ? selectedVariant.stockCount
      : 0
    : 0;

  const handleSelectVariant = (v: WatchVariant) => {
    watchAudio.tick();
    setSelectedVariant(v);
    const maxStock = typeof v.stockCount === "number" ? v.stockCount : 0;
    setQuantity((prev) => (maxStock > 0 ? Math.min(prev, maxStock) : 1));
    if (v.images && v.images.length > 0) {
      setActiveImage(v.images[0]);
    } else {
      setActiveImage(watch.image);
    }
  };

  const gallery = useMemo(() => {
    // Khi chọn biến thể: chỉ hiển thị hình biến thể đó thôi (không kèm ảnh đại diện product)
    if (selectedVariant && Array.isArray(selectedVariant.images) && selectedVariant.images.length > 0) {
      return Array.from(new Set(selectedVariant.images));
    }
    const combined = [
      watch.image,
      ...(watch.gallery || []),
    ].filter(Boolean);
    return Array.from(new Set(combined));
  }, [watch, selectedVariant]);

  const isFavorited = isInWishlist(watch.id);
  const isCompared = compareList.some((w) => w.id === watch.id);

  // Tải danh sách sản phẩm động từ API phục vụ gợi ý liên quan
  const [dbRelatedWatches, setDbRelatedWatches] = useState<WatchItem[]>([]);

  useEffect(() => {
    let isMounted = true;
    const fetchRelated = async () => {
      try {
        const backendUrl =
          (process.env.NEXT_PUBLIC_API_URL
            ? process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/v1\/?$/, '')
            : process.env.NEXT_PUBLIC_BACKEND_URL) || 'http://127.0.0.1:5000';
        const res = await fetch(`${backendUrl}/api/v1/products?limit=24&status=active`);
        if (res.ok) {
          const json = await res.json();
          if (json?.success && Array.isArray(json?.data)) {
            const mapped = json.data
              .map(mapDbProductToWatchItem)
              .filter((w: WatchItem) => String(w.id) !== String(watch.id));
            if (isMounted && mapped.length > 0) {
              setDbRelatedWatches(mapped);
            }
          }
        }
      } catch (err) {
        // Fallback to static mock watches
      }
    };
    fetchRelated();
    return () => { isMounted = false; };
  }, [watch.id]);

  // Gợi ý các sản phẩm có sự liên quan về hãng hoặc mức giá ngang nhau
  const relatedWatches = useMemo(() => {
    // Chỉ gợi ý sản phẩm thực tế trong Database
    const pool = dbRelatedWatches;

    const targetPrice = currentPriceVND || watch.priceVND || 0;
    const targetBrand = (watch.brand || '').toLowerCase().trim();

    // Tính điểm ưu tiên: cùng hãng (-2 điểm), chênh lệch giá nhỏ nhất (+ tỉ lệ chênh lệch)
    const scored = pool.map((item) => {
      const isSameBrand = (item.brand || '').toLowerCase().trim() === targetBrand;
      const priceDiff = Math.abs((item.priceVND || 0) - targetPrice);
      const priceRatio = targetPrice > 0 ? priceDiff / targetPrice : 1;
      const score = (isSameBrand ? -2.0 : 0) + priceRatio;
      return { item, score };
    });

    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, 3).map((s) => s.item);
  }, [watch, dbRelatedWatches, currentPriceVND]);

  const handleAddToCart = () => {
    addToCart(watch, quantity, selectedVariant);
  };

  const handleBuyNow = async () => {
    if (buyingNow || currentStock <= 0) return;
    setBuyingNow(true);
    try {
      const ok = await addToCart(watch, quantity, selectedVariant);
      if (ok) {
        setIsCartOpen(false);
        router.push("/cart");
      }
    } finally {
      setBuyingNow(false);
    }
  };

  const handleShare = () => {
    watchAudio.click();
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setMousePos({ x, y });
  };

  return (
    <div className="w-full bg-background text-foreground transition-colors duration-400 selection:bg-[#d4af37] selection:text-black">
      {/* Breadcrumb Navigation */}
      <div className="max-w-7xl mx-auto px-6 sm:px-12 pt-28 pb-4">
        <nav className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <Link href="/" className="hover:text-[#d4af37] transition-colors">
            Trang Chủ
          </Link>
          <FontAwesomeIcon icon={faChevronRight} className="w-2.5 h-2.5 text-muted-foreground/60" />
          <Link href="/products" className="hover:text-[#d4af37] transition-colors">
            Bộ Sưu Tập
          </Link>
          <FontAwesomeIcon icon={faChevronRight} className="w-2.5 h-2.5 text-muted-foreground/60" />
          <Link
            href={`/products?brand=${encodeURIComponent(watch.brand)}`}
            className="hover:text-[#d4af37] transition-colors"
          >
            {watch.brand}
          </Link>
          <FontAwesomeIcon icon={faChevronRight} className="w-2.5 h-2.5 text-muted-foreground/60" />
          <span className="text-[#d4af37] truncate max-w-xs">{watch.name}</span>
        </nav>
      </div>

      {/* Hero Showcase Section: Imagery & Purchase Controls */}
      <section className="max-w-7xl mx-auto px-6 sm:px-12 mt-4 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left: Product Imagery, Macro Inspection & Gallery (6 Cols) */}
          <div className="lg:col-span-6 space-y-5">
            {/* Main Stage with Interactive Macro Zoom */}
            <div
              onMouseEnter={() => setIsZooming(true)}
              onMouseLeave={() => setIsZooming(false)}
              onMouseMove={handleMouseMove}
              className="relative aspect-square rounded-3xl bg-[radial-gradient(circle_at_center,_#ffffff_0%,_#faf6ec_60%,_#efe8d8_100%)] dark:bg-[radial-gradient(circle_at_center,_#1f382b_0%,_#0f1c15_60%,_#070e0a_100%)] border border-[#d4af37]/30 overflow-hidden flex items-center justify-center p-8 sm:p-12 shadow-2xl group cursor-crosshair"
            >
              {/* Luxury Ambient Halo Glow */}
              <div className="absolute inset-0 bg-radial-[circle_at_center,_rgba(0,96,57,0.15)_0%,_transparent_75%] pointer-events-none" />

              {/* Shimmer Light Reflection Sweep */}
              <div className="absolute inset-0 animate-shimmer pointer-events-none" />

              {/* Regular Image */}
              <div
                className={`relative w-full h-full transition-transform duration-300 ${isZooming ? "opacity-0" : "opacity-100"
                  }`}
              >
                <Image
                  src={activeImage}
                  alt={watch.name}
                  fill
                  priority
                  unoptimized
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (!target.src.includes('submariner-emerald.jpg')) {
                      target.src = '/images/submariner-emerald.jpg';
                    }
                  }}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-contain drop-shadow-[0_25px_35px_rgba(0,0,0,0.85)]"
                />
              </div>

              {/* Macro Zoom View (2x Magnification) */}
              {isZooming && (
                <div
                  className="absolute inset-0 bg-no-repeat transition-opacity duration-200 pointer-events-none"
                  style={{
                    backgroundImage: `url(${activeImage})`,
                    backgroundPosition: `${mousePos.x}% ${mousePos.y}%`,
                    backgroundSize: "220%",
                  }}
                />
              )}

              {/* Badges */}
              <div className="absolute top-6 left-6 flex flex-col gap-2 z-10 pointer-events-none">
                <span className="px-3.5 py-1 text-xs font-mono font-bold rounded-full bg-[#006039] text-white shadow-md border border-emerald-400/30">
                  {watch.tag}
                </span>
                {watch.isLimited && (
                  <span className="px-3.5 py-1 text-xs font-mono font-bold rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faGem} className="w-3 h-3" /> Phiên Bản Giới Hạn Toàn Cầu
                  </span>
                )}
              </div>

              {/* Zoom Instruction Hint & Share Button */}
              <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between z-10 pointer-events-none">
                <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-[10px] font-mono text-[#d4af37] border border-[#d4af37]/30 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faMagnifyingGlassPlus} className="w-3 h-3" />
                  Rê chuột để soi kính lúp vi cơ khí 2x
                </span>

                <button
                  onClick={handleShare}
                  className="w-10 h-10 rounded-full bg-black/70 hover:bg-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-zinc-300 hover:text-[#d4af37] transition-all pointer-events-auto cursor-pointer"
                  title="Sao chép liên kết kiệt tác"
                  aria-label="Chia sẻ liên kết"
                >
                  <FontAwesomeIcon icon={isCopied ? faCheck : faShareNodes} className="w-4 h-4 text-[#d4af37]" />
                </button>
              </div>
            </div>

            {/* Gallery Thumbnails */}
            {gallery.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                  <span className="uppercase tracking-wider text-[11px] text-[#d4af37] font-semibold flex items-center gap-1.5">
                    <span>Bộ Sưu Tập Góc Chụp</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#d4af37]/15 text-[#d4af37] text-[10px]">
                      {gallery.length} ảnh
                    </span>
                  </span>
                  <span className="text-[10px] text-muted-foreground font-light">
                    Nhấp vào ảnh để soi chi tiết
                  </span>
                </div>
                <div className="flex items-center gap-3 overflow-x-auto pb-2">
                  {gallery.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        watchAudio.tick();
                        setActiveImage(img);
                      }}
                      className={`relative w-22 h-22 rounded-2xl bg-card overflow-hidden border p-1 transition-all cursor-pointer shrink-0 ${activeImage === img
                        ? "border-[#d4af37] ring-2 ring-[#d4af37]/40 scale-105 shadow-md"
                        : "border-border hover:border-[#d4af37]/50 opacity-70 hover:opacity-100"
                        }`}
                    >
                      <Image
                        src={img}
                        alt={`${watch.name} góc ${idx + 1}`}
                        fill
                        unoptimized
                        onError={(e) => {
                          const target = e.currentTarget as HTMLImageElement;
                          if (!target.src.includes('submariner-emerald.jpg')) {
                            target.src = '/images/submariner-emerald.jpg';
                          }
                        }}
                        className="object-contain p-1"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Specifications & Purchasing Controls (6 Cols) */}
          <div className="lg:col-span-6 space-y-6">
            {/* Brand and Series */}
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.25em] text-[#d4af37]">
              <span className="flex items-center gap-2">
                {watch.brand.toLowerCase().includes("rolex") ? (
                  <RolexCrown className="w-4 h-3.5 text-[#d4af37]" />
                ) : (
                  <FontAwesomeIcon icon={faCrown} className="w-3.5 h-3 text-[#d4af37]" />
                )}
                {watch.brand}
              </span>
              <span className="text-muted-foreground font-light">{watch.series}</span>
            </div>

            {/* Title */}
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal text-foreground leading-tight">
              {watch.name}
            </h1>

            {/* Price Box */}
            <div className="p-6 rounded-3xl bg-card border border-[#d4af37]/30 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">
                    {selectedVariant?.conditionGrade
                      ? `GIÁ HÀNG ĐỔI TRẢ (${selectedVariant.conditionGrade})`
                      : "GIÁ NIÊM YẾT CHÍNH THỨC TOÀN CẦU"}
                  </span>
                  {selectedVariant?.conditionGrade && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      Hàng Đổi Trả Kiểm Định • {selectedVariant.conditionGrade}
                    </span>
                  )}
                </div>
                <div className="font-serif text-3xl sm:text-4xl font-normal text-[#d4af37]">
                  {formatPrice(currentPriceUSD, currentPriceVND)}
                </div>
              </div>
              <div className="sm:text-right shrink-0 text-xs font-mono text-muted-foreground">
                {currentStock > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5 whitespace-nowrap font-semibold bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
                    <FontAwesomeIcon icon={faCircleCheck} className="w-3.5 h-3.5 shrink-0" />
                    <span>Sẵn Sàng Bàn Giao ({currentStock} chiếc)</span>
                  </span>
                ) : (
                  <span className="text-red-500 dark:text-red-400 inline-flex items-center gap-1.5 whitespace-nowrap font-semibold bg-red-500/10 border border-red-500/25 px-3 py-1.5 rounded-xl">
                    <FontAwesomeIcon icon={faCircleXmark} className="w-3.5 h-3.5 shrink-0 text-red-500 dark:text-red-400" />
                    <span>Tạm Hết Hàng Trong Kho</span>
                  </span>
                )}
                <span className="text-[11px] block mt-1">
                  Mã SKU: <span className="text-foreground font-semibold">{currentSku}</span>
                </span>
              </div>
            </div>

            {/* Phiên Bản Chế Tác (Variants Selector) */}
            {baseVariants.length > 0 && (
              <div className="space-y-3 p-5 rounded-3xl bg-black/[0.02] dark:bg-white/[0.02] border border-[#d4af37]/25 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-[0.2em] text-[#d4af37] font-semibold flex items-center gap-2">
                    <FontAwesomeIcon icon={faLayerGroup} className="w-3.5 h-3.5" />
                    <span>Phiên Bản Chế Tác ({baseVariants.length} Tùy Chọn)</span>
                  </span>
                  {activeBaseVariant && (
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Đã chọn: <span className="text-[#d4af37] font-semibold">{activeBaseVariant.mauMatSo}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {baseVariants.map((v) => {
                    const isSelected = activeBaseVariant?.id === v.id;
                    const childResale = resaleVariantsByParent[v.id] || [];
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(v)}
                        className={`relative p-3.5 rounded-2xl border text-left transition-all duration-300 flex items-center gap-3.5 cursor-pointer ${isSelected
                          ? "bg-[#d4af37]/15 border-[#d4af37] ring-1 ring-[#d4af37]/40 shadow-md"
                          : "bg-white/75 dark:bg-card/70 border-[#d4af37]/20 hover:border-[#d4af37]/50 hover:bg-[#d4af37]/[0.06] dark:hover:bg-white/[0.04]"
                          }`}
                      >
                        <div className="relative w-12 h-12 rounded-xl bg-[#f3efe6] dark:bg-black/40 border border-black/[0.08] dark:border-white/[0.08] overflow-hidden shrink-0">
                          <Image
                            src={v.images?.[0] || watch.image}
                            alt={v.mauMatSo || watch.name}
                            fill
                            unoptimized
                            onError={(e) => {
                              const target = e.currentTarget as HTMLImageElement;
                              if (!target.src.includes('submariner-emerald.jpg')) {
                                target.src = '/images/submariner-emerald.jpg';
                              }
                            }}
                            className="object-contain p-1"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="font-serif text-xs font-semibold text-foreground truncate">
                              {v.mauMatSo || 'Mặt Số Cổ Điển'}
                            </h4>
                            {isSelected && (
                              <FontAwesomeIcon icon={faCheck} className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate font-sans">
                            {v.sku}
                          </p>
                          <div className="flex items-center justify-between gap-1 mt-1 flex-wrap">
                            <span className="text-xs font-mono font-bold text-[#d4af37]">
                              {formatPrice(v.priceUSD, v.priceVND)}
                            </span>
                            {typeof v.stockCount === "number" && v.stockCount <= 0 ? (
                              <span className="text-[9px] font-mono text-red-400 bg-red-500/10 border border-red-500/25 px-1.5 py-0.5 rounded">
                                Hết hàng
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono text-emerald-400/90">
                                Còn {v.stockCount} chiếc
                              </span>
                            )}
                          </div>
                          {childResale.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {childResale.map((rv) => (
                                <span
                                  key={rv.id}
                                  className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/25"
                                >
                                  Có hàng {rv.conditionGrade}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Các nút lựa chọn Hàng Đổi Trả / Hàng Lướt (99% / 98% / 90%) của phiên bản đang chọn */}
                {activeBaseVariant && activeResaleOptions.length > 0 && (
                  <div className="pt-3 mt-1 border-t border-[#d4af37]/15 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faTag} className="w-3 h-3 text-[#d4af37]" />
                        <span>Chọn Tình Trạng Sản Phẩm ({activeBaseVariant.sku})</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {/* Nút Hàng Mới 100% */}
                      <button
                        type="button"
                        onClick={() => handleSelectVariant(activeBaseVariant)}
                        className={`px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          selectedVariant?.id === activeBaseVariant.id
                            ? "bg-[#d4af37]/15 border-[#d4af37] text-foreground ring-1 ring-[#d4af37]/35"
                            : "bg-card/60 border-border/70 text-muted-foreground hover:border-[#d4af37]/40 hover:text-foreground"
                        }`}
                      >
                        <div>
                          <span className="text-xs font-medium block">Hàng Mới 100%</span>
                          <span className="text-[10px] font-mono text-[#d4af37]">
                            {formatPrice(activeBaseVariant.priceUSD, activeBaseVariant.priceVND)} • Còn {activeBaseVariant.stockCount}
                          </span>
                        </div>
                      </button>

                      {/* Nút Hàng 99% / 98% / 90% do Admin thêm */}
                      {activeResaleOptions.map((rv) => {
                        const isResaleSelected = selectedVariant?.id === rv.id;
                        const rawGrade = (rv.conditionGrade || "Cũ").trim();
                        const displayGradeLabel = /^(hàng|sản phẩm)/i.test(rawGrade)
                          ? rawGrade
                          : `Sản phẩm hàng ${rawGrade}`;
                        return (
                          <button
                            key={rv.id}
                            type="button"
                            onClick={() => handleSelectVariant(rv)}
                            className={`px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                              isResaleSelected
                                ? "bg-amber-500/15 border-amber-400 text-foreground ring-1 ring-amber-400/40"
                                : "bg-card/60 border-amber-500/25 text-muted-foreground hover:border-amber-400/60 hover:text-foreground"
                            }`}
                          >
                            <div>
                              <span className="text-xs font-medium text-amber-700 dark:text-amber-300 block">
                                {displayGradeLabel}
                              </span>
                              <span className="text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37]">
                                {formatPrice(rv.priceUSD, rv.priceVND)} • Còn {rv.stockCount}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}


            {/* Khung Riêng: Mô Tả Sản Phẩm */}
            {watch.description && (
              <div className="p-5 rounded-2xl bg-card border border-[#d4af37]/25 shadow-sm space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#d4af37] font-semibold pb-2 border-b border-border/40">
                  <FontAwesomeIcon icon={faCircleInfo} className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Mô Tả Sản Phẩm</span>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground font-light leading-relaxed font-sans whitespace-pre-line">
                  {watch.description}
                </p>
              </div>
            )}

            {/* Khung Riêng: Các Tính Năng Của Sản Phẩm */}
            {((watch.features && watch.features.length > 0) || (watch.highlights && watch.highlights.length > 0)) && (
              <div className="p-5 rounded-2xl bg-card border border-[#d4af37]/25 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#d4af37] font-semibold pb-2 border-b border-border/40">
                  <FontAwesomeIcon icon={faWandMagicSparkles} className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Các Tính Năng Của Sản Phẩm</span>
                </div>

                {/* Badges tính năng */}
                {watch.features && watch.features.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {watch.features.map((feat) => (
                      <span
                        key={feat.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-400 font-medium"
                      >
                        <FontAwesomeIcon icon={faCheck} className="w-3 h-3 text-emerald-400" />
                        <span>{feat.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Điểm nhấn sản phẩm */}
                {watch.highlights && watch.highlights.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {watch.highlights.map((h, i) => (
                      <div key={i} className="flex items-start gap-2.5 text-xs text-foreground/90">
                        <FontAwesomeIcon icon={faCheck} className="w-3.5 h-3.5 text-[#d4af37] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}


            {/* Bảng Tóm Tắt Thông Số Cốt Lõi (Quick Specs Table) */}
            <div className="rounded-2xl bg-black/[0.02] dark:bg-[#070e0a]/80 border border-[#d4af37]/25 overflow-hidden shadow-sm">
              <div className="px-4 py-2.5 bg-black/[0.04] dark:bg-white/[0.02] border-b border-[#d4af37]/20 flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-[#d4af37] font-semibold flex items-center gap-2">
                  <FontAwesomeIcon icon={faSliders} className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Bảng Thông Số Kỹ Thuật Nhanh</span>
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Chuẩn mực chế tác
                </span>
              </div>
              <div className="divide-y divide-white/[0.05] text-xs font-mono">
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faTag} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Mã SKU / Phiên bản</span>
                  </span>
                  <span className="text-foreground font-semibold">{currentSku}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faCompass} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Đường kính & Bề dày</span>
                  </span>
                  <span className="text-foreground font-semibold">{watch.specs.diameter} • Dày {watch.specs.thickness}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faGem} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Chất Liệu Mặt Kính</span>
                  </span>
                  <span className="text-foreground font-semibold truncate max-w-[210px] text-right">{watch.specs.crystal}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faRing} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Chất Liệu Niềng (Bezel)</span>
                  </span>
                  <span className="text-foreground font-semibold truncate max-w-[210px] text-right">{watch.specs.bezel}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faFingerprint} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Chất Liệu Dây Đeo</span>
                  </span>
                  <span className="text-foreground font-semibold truncate max-w-[210px] text-right">{currentStrap}</span>

                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faClock} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Cỗ Máy Vi Cơ Khí</span>
                  </span>
                  <span className="text-foreground font-semibold truncate max-w-[210px] text-right">{watch.specs.movement}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faDroplet} className="w-3 h-3 text-[#d4af37]/70" />
                    <span>Khả Năng Chống Nước</span>
                  </span>
                  <span className="text-foreground font-semibold">{watch.specs.waterResistance}</span>
                </div>
                <div className="flex items-center justify-between py-2 px-3.5 hover:bg-white/[0.02] transition-colors">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3 text-emerald-400" />
                    <span>Bảo Hành </span>
                  </span>
                  <span className="text-emerald-400 font-semibold">{watch.warrantyMonths ? watch.warrantyMonths + ' Tháng' : "24 Tháng"} Chính Hãng</span>
                </div>
              </div>
            </div>
            {/* Actions & Quantity */}
            <div className="pt-4 border-t border-border space-y-3.5">
              <div className="flex items-center gap-3">
                {/* Quantity Stepper */}
                <div className={`flex items-center border border-[#d4af37]/30 rounded-2xl p-1 bg-black/[0.03] dark:bg-white/[0.03] ${currentStock <= 0 ? "opacity-50 pointer-events-none" : ""}`}>
                  <button
                    disabled={currentStock <= 0 || quantity <= 1}
                    onClick={() => {
                      watchAudio.tick();
                      setQuantity(Math.max(1, quantity - 1));
                    }}
                    className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 text-foreground transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="Giảm số lượng"
                  >
                    <FontAwesomeIcon icon={faMinus} className="w-3 h-3" />
                  </button>
                  <span className="w-12 text-center font-mono font-bold text-sm text-foreground">
                    {currentStock <= 0 ? 0 : quantity}
                  </span>
                  <button
                    disabled={currentStock <= 0 || quantity >= currentStock}
                    onClick={() => {
                      watchAudio.tick();
                      setQuantity(quantity + 1);
                    }}
                    className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 text-foreground transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label="Tăng số lượng"
                  >
                    <FontAwesomeIcon icon={faPlus} className="w-3 h-3" />
                  </button>
                </div>

                {/* Add to Cart Button */}
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={currentStock <= 0 || buyingNow}
                  className={`flex-1 py-4 px-6 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                    currentStock <= 0
                      ? "bg-stone-200 dark:bg-stone-800 text-stone-500 border border-black/[0.08] dark:border-white/[0.08] cursor-not-allowed opacity-70"
                      : "bg-[#006039] hover:bg-[#007a48] text-white border border-emerald-500/30 active:scale-98 cursor-pointer"
                  }`}
                >
                  <FontAwesomeIcon icon={faBagShopping} className="w-4 h-4" />
                  <span>{currentStock <= 0 ? "Phiên Bản Tạm Hết Hàng" : "Thêm Vào Giỏ Hàng"}</span>
                </button>
              </div>

              {/* Buy Now Button -> Redirect to Cart */}
              {currentStock > 0 && (
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={buyingNow}
                  className="w-full py-4 px-6 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 shadow-xl bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black shadow-[#d4af37]/25 active:scale-98 transition-all cursor-pointer disabled:opacity-60"
                >
                  <FontAwesomeIcon icon={faBolt} className="w-4 h-4" />
                  <span>{buyingNow ? "Đang Chuyển Đến Giỏ Hàng..." : "Mua Ngay"}</span>
                </button>
              )}
            </div>

            {/* Guarantees & Security Privileges */}
            <div className="p-4 rounded-3xl bg-black/[0.02] dark:bg-white/[0.02] border border-[#d4af37]/25 shadow-sm grid grid-cols-3 gap-3 text-center text-xs font-mono text-muted-foreground">
              <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.03] border border-[#d4af37]/20 shadow-sm">
                <FontAwesomeIcon icon={faShieldHalved} className="w-4 h-4 text-emerald-600 dark:text-emerald-500 mx-auto mb-1.5 block" />
                <span className="text-[11px] block text-foreground font-medium">Bảo Hành {watch.warrantyMonths ? `${watch.warrantyMonths} Tháng` : "5 Năm"}</span>
                <span className="text-[9px] text-muted-foreground">Chứng chỉ quốc tế</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.03] border border-[#d4af37]/20 shadow-sm">
                <FontAwesomeIcon icon={faTruck} className="w-4 h-4 text-[#9a741e] dark:text-[#d4af37] mx-auto mb-1.5 block" />
                <span className="text-[11px] block text-foreground font-medium">Giao Hàng Tận Nơi</span>
                <span className="text-[9px] text-muted-foreground">An toàn & bảo mật</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.03] border border-[#d4af37]/20 shadow-sm">
                <FontAwesomeIcon icon={faAward} className="w-4 h-4 text-emerald-600 dark:text-emerald-500 mx-auto mb-1.5 block" />
                <span className="text-[11px] block text-foreground font-medium">Chuẩn Thụy Sĩ</span>
                <span className="text-[9px] text-muted-foreground">Giám định COSC</span>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* Đánh giá từ chủ nhân sở hữu (Verified Purchase Reviews) */}
      <ProductReviewsSection
        productId={watch.id}
        productName={watch.name}
        productImage={watch.image}
      />

      {/* Related Watches Recommendations */}
      {relatedWatches.length > 0 && (
        <section className="max-w-7xl mx-auto px-6 sm:px-12 py-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-xs font-mono uppercase tracking-[0.2em] text-[#d4af37] block mb-2">
                TUYỂN CHỌN TƯƠNG ĐỒNG
              </span>
              <h3 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
                Những Kiệt Tác Cùng Phân Khúc
              </h3>
            </div>
            <Link
              href="/products"
              className="text-xs font-mono uppercase text-[#d4af37] hover:underline flex items-center gap-1.5"
            >
              <span>Xem Tất Cả Bộ Sưu Tập</span>
              <FontAwesomeIcon icon={faChevronRight} className="w-2.5 h-2.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
            {relatedWatches.map((w) => (
              <ProductCard key={w.id} watch={w} />
            ))}
          </div>
        </section>
      )}

    </div>
  );
}

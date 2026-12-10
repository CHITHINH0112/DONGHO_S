"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/axios";
import { mapDbProductToWatchItem } from "@/utils/productMapper";
import { WatchItem } from "@/data/watches";
import ProductCard from "./ProductCard";
import RolexCrown from "./RolexCrown";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
  faArrowRight,
  faCrown,
  faSpinner,
} from "@fortawesome/free-solid-svg-icons";

interface BrandGroup {
  brandName: string;
  items: WatchItem[];
}

function BrandCarouselRow({ group }: { group: BrandGroup }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const timer = setTimeout(updateScrollButtons, 150);
    window.addEventListener("resize", updateScrollButtons);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", updateScrollButtons);
    };
  }, [group.items.length, updateScrollButtons]);

  const handleScroll = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    watchAudio.tick();
    const step = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  };

  const isRolex = group.brandName.toLowerCase().includes("rolex");

  return (
    <div className="space-y-4">
      {/* Brand Row Header */}
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#d4af37]/15">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 flex items-center justify-center text-[#b38f28] dark:text-[#d4af37] shrink-0">
            {isRolex ? (
              <RolexCrown className="w-4 h-3.5" />
            ) : (
              <FontAwesomeIcon icon={faCrown} className="w-3.5 h-3.5" />
            )}
          </div>
          <div>
            <div className="flex items-baseline gap-2.5">
              <h3 className="font-serif text-xl sm:text-2xl font-normal text-foreground tracking-tight">
                {group.brandName}
              </h3>
              <span className="text-xs text-muted-foreground font-light">
                ({group.items.length} mẫu)
              </span>
            </div>
          </div>
        </div>

        <Link
          href={`/products?brand=${encodeURIComponent(group.brandName)}`}
          onClick={() => watchAudio.click()}
          className="text-xs sm:text-[13px] font-medium text-[#b38f28] dark:text-[#d4af37] hover:underline inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <span>Xem tất cả</span>
          <FontAwesomeIcon icon={faArrowRight} className="w-3 h-3" />
        </Link>
      </div>

      {/* Horizontal Carousel Container */}
      <div className="relative group/carousel">
        {/* Left Arrow Button */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => handleScroll("left")}
            aria-label={`Cuộn trái bộ sưu tập ${group.brandName}`}
            className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 sm:-translate-x-4 z-20 w-10 h-10 rounded-full bg-card/95 dark:bg-[#0c1611]/95 border border-[#d4af37]/35 text-foreground hover:text-[#d4af37] hover:border-[#d4af37] shadow-xl flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
          >
            <FontAwesomeIcon icon={faChevronLeft} className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Right Arrow Button */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => handleScroll("right")}
            aria-label={`Cuộn phải bộ sưu tập ${group.brandName}`}
            className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-2 sm:translate-x-4 z-20 w-10 h-10 rounded-full bg-card/95 dark:bg-[#0c1611]/95 border border-[#d4af37]/35 text-foreground hover:text-[#d4af37] hover:border-[#d4af37] shadow-xl flex items-center justify-center transition-all cursor-pointer backdrop-blur-md"
          >
            <FontAwesomeIcon icon={faChevronRight} className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Scrollable Track */}
        <div
          ref={scrollRef}
          onScroll={updateScrollButtons}
          className="flex gap-5 overflow-x-auto scroll-smooth snap-x snap-mandatory py-3 px-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {group.items.map((watch) => (
            <div
              key={watch.id}
              className="w-[270px] sm:w-[290px] lg:w-[calc((100%-60px)/4)] shrink-0 snap-start"
            >
              <ProductCard watch={watch} viewMode="grid" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BrandProductCarousels() {
  const [dbWatches, setDbWatches] = useState<WatchItem[]>([]);
  const [brandOrder, setBrandOrder] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        setLoading(true);
        const [resProd, resBrands] = await Promise.allSettled([
          apiClient.get("/products?limit=100&status=active"),
          apiClient.get("/brands"),
        ]);

        if (resProd.status === "fulfilled" && resProd.value.data?.success) {
          const list = resProd.value.data.data;
          if (Array.isArray(list)) {
            const mapped = list.map(mapDbProductToWatchItem);
            if (isMounted) setDbWatches(mapped);
          }
        }

        if (resBrands.status === "fulfilled" && resBrands.value.data?.success) {
          const bList = resBrands.value.data.data;
          if (Array.isArray(bList)) {
            if (isMounted) setBrandOrder(bList.map((b: any) => String(b.name || "").trim()).filter(Boolean));
          }
        }
      } catch (err) {
        console.warn("Không thể tải bộ sưu tập theo hãng:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchData();
    return () => {
      isMounted = false;
    };
  }, []);

  const brandGroups = useMemo<BrandGroup[]>(() => {
    const map = new Map<string, WatchItem[]>();
    for (const watch of dbWatches) {
      const bName = (watch.brand || "Khác").trim();
      if (!map.has(bName)) map.set(bName, []);
      map.get(bName)!.push(watch);
    }

    const groups: BrandGroup[] = [];
    const seen = new Set<string>();

    // Ưu tiên giữ thứ tự thương hiệu từ API /brands, hãng nào nhiều sản phẩm hoặc nằm trong danh sách sẽ lên trước
    for (const bName of brandOrder) {
      for (const [key, items] of map.entries()) {
        if (!seen.has(key) && key.toLowerCase() === bName.toLowerCase()) {
          groups.push({ brandName: key, items });
          seen.add(key);
        }
      }
    }

    for (const [key, items] of map.entries()) {
      if (!seen.has(key)) {
        groups.push({ brandName: key, items });
        seen.add(key);
      }
    }

    // Sắp xếp đưa các hãng có nhiều mẫu hơn lên trên cho bố cục phong phú hơn
    return groups.sort((a, b) => b.items.length - a.items.length);
  }, [dbWatches, brandOrder]);

  return (
    <section
      id="luxury-catalog"
      className="py-16 bg-[#F3F0E9] dark:bg-[#070e0a] relative transition-colors duration-400"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-12 relative z-10 space-y-12">
        {/* Section Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#b38f28] dark:text-[#d4af37] block">
              Bộ Sưu Tập Theo Thương Hiệu
            </span>
            <h2 className="font-serif text-2xl sm:text-4xl font-normal text-foreground mt-1">
              Tinh Hoa Chế Tác Từ Các Nhà Mốt Danh Tiếng
            </h2>
          </div>

          <Link
            href="/products"
            onClick={() => watchAudio.click()}
            className="px-6 py-2.5 rounded-full bg-[#d4af37]/10 hover:bg-[#d4af37] text-[#b38f28] dark:text-[#d4af37] hover:text-black border border-[#d4af37]/30 text-xs font-medium tracking-wider uppercase inline-flex items-center gap-2 transition-all w-fit shrink-0"
          >
            <span>Xem Toàn Bộ Kiệt Tác</span>
            <FontAwesomeIcon icon={faArrowRight} className="w-3 h-3" />
          </Link>
        </div>

        {/* Loading or Brand Carousel Shelves */}
        {loading ? (
          <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
            <FontAwesomeIcon icon={faSpinner} className="fa-spin text-3xl text-[#d4af37]" />
            <span className="text-xs text-muted-foreground">
              Đang tải bộ sưu tập theo từng thương hiệu...
            </span>
          </div>
        ) : brandGroups.length === 0 ? (
          <div className="py-16 text-center rounded-3xl bg-card/60 border border-[#d4af37]/15">
            <p className="text-sm text-muted-foreground">
              Hiện chưa có sản phẩm nào được hiển thị.
            </p>
          </div>
        ) : (
          <div className="space-y-14">
            {brandGroups.map((group) => (
              <BrandCarouselRow key={group.brandName} group={group} />
            ))}
          </div>
        )}

        {/* Bottom CTA to Full Catalog */}
        {!loading && brandGroups.length > 0 && (
          <div className="pt-4 text-center">
            <Link
              href="/products"
              onClick={() => watchAudio.click()}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-[0.14em] shadow-lg shadow-[#d4af37]/20 hover:brightness-105 transition-all"
            >
              <span>Khám Phá Toàn Bộ Kiệt Tác</span>
              <FontAwesomeIcon icon={faArrowRight} className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

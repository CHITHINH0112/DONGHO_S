"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
  faArrowRight,
  faPlay,
  faPause,
  faVolumeHigh,
  faVolumeXmark,
  faFilm,
  faImages,
  faGem,
  faCrown,
} from "@fortawesome/free-solid-svg-icons";
import { apiClient } from "@/lib/axios";
import { normalizeImageUrl } from "@/utils/productMapper";

interface BannerSlide {
  id: number | string;
  title: string;
  subtitle?: string | null;
  mediaType: "image" | "video" | "both";
  imageUrl?: string | null;
  videoUrl?: string | null;
  linkUrl?: string | null;
  buttonText?: string | null;
  position?: string;
  badge?: string;
}

// Fallback slides phong cách Haute Horlogerie sang trọng khi chưa có banner trong DB
const DEFAULT_SLIDES: BannerSlide[] = [
  {
    id: "default-1",
    title: "Audemars Piguet Royal Oak Double Balance Wheel",
    subtitle: "Kiệt tác bát giác huyền thoại & cỗ máy cơ khí lộ cơ hai bánh xe cân bằng kép",
    mediaType: "both",
    videoUrl: "/intro.mp4",
    imageUrl: "/uploads/banners/royal-oak-poster.jpg",
    linkUrl: "/products",
    buttonText: "Khám Phá Kiệt Tác",
    badge: "CINEMA 4K SHOWCASE",
  },
  {
    id: "default-2",
    title: "Rolex Cosmograph Daytona 126500LN",
    subtitle: "Biểu tượng tốc độ đỉnh cao cùng bộ máy Calibre 4131 chế tác thủ công tại Geneva",
    mediaType: "image",
    imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1920&auto=format&fit=crop",
    linkUrl: "/products",
    buttonText: "Xem Bộ Sưu Tập",
    badge: "LEGENDARY CHRONOGRAPH",
  },
  {
    id: "default-3",
    title: "Đặc Quyền Dịch Vụ Workshop & Bảo Hành Thụy Sĩ",
    subtitle: "Chế độ bảo dưỡng định kỳ 0đ & căn chỉnh sai số cơ khí chuẩn tiêu chuẩn quốc tế",
    mediaType: "image",
    imageUrl: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?q=80&w=1920&auto=format&fit=crop",
    linkUrl: "/services",
    buttonText: "Đặt Lịch VIP Salon",
    badge: "HAUTE HORLOGERIE CARE",
  },
];

export default function HomeBannerSlider() {
  const [slides, setSlides] = useState<BannerSlide[]>(DEFAULT_SLIDES);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const videoRefs = useRef<{ [key: string]: HTMLVideoElement | null }>({});
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch tất cả banner đang kích hoạt từ backend API
  useEffect(() => {
    let isMounted = true;
    const fetchBanners = async () => {
      try {
        const res = await apiClient.get("/banners?position=all");
        if (res.data?.success && Array.isArray(res.data.data) && res.data.data.length > 0) {
          if (isMounted) {
            setSlides(res.data.data);
          }
        }
      } catch (err) {
        // Fallback default
      }
    };

    fetchBanners();
    return () => {
      isMounted = false;
    };
  }, []);

  // Chuyển slide tiếp theo / trước đó
  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  // Điều khiển Play/Pause cho slide video hiện tại
  const togglePlay = () => {
    const currentSlide = slides[currentIndex];
    const key = `slide-${currentSlide.id || currentIndex}`;
    const vid = videoRefs.current[key];
    if (vid) {
      if (isPlaying) {
        vid.pause();
        setIsPlaying(false);
      } else {
        vid.play();
        setIsPlaying(true);
      }
    } else {
      setIsPlaying(!isPlaying);
    }
  };

  // Điều khiển âm thanh
  const toggleMute = () => {
    setIsMuted(!isMuted);
    Object.values(videoRefs.current).forEach((vid) => {
      if (vid) vid.muted = !isMuted;
    });
  };

  // Tự động lướt slide mỗi 5.5s (Tạm dừng khi rê chuột hoặc khi người dùng tạm dừng video)
  useEffect(() => {
    if (slides.length <= 1 || isHovered || !isPlaying) return;

    timerRef.current = setInterval(() => {
      handleNext();
    }, 5500);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slides.length, isHovered, isPlaying, handleNext]);

  if (slides.length === 0) return null;

  return (
    <section
      id="boutique-story"
      className="relative w-full bg-[#F3F0E9] dark:bg-[#050a07] text-foreground dark:text-white overflow-hidden py-6 sm:py-10 transition-colors duration-400"
    >
      {/* Background Ambient Radial Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[850px] h-[850px] bg-[#006039]/5 dark:bg-[#006039]/12 rounded-full blur-[200px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[600px] h-[600px] bg-[#d4af37]/8 dark:bg-[#a37e2c]/8 rounded-full blur-[180px] pointer-events-none" />

      {/* Khung Cinema Full-bleed Thay Thế Hoàn Toàn Video Cũ */}
      <div className="relative w-full overflow-hidden my-4 sm:my-6 shadow-[0_25px_80px_rgba(0,0,0,0.9)]">
        <div
          className="relative w-full h-[60vh] sm:h-[75vh] md:h-[85vh] max-h-[860px] overflow-hidden flex items-center justify-center bg-black group"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Slider Track Lướt Mượt Mà */}
          <div
            className="flex w-full h-full transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]"
            style={{ transform: `translateX(-${currentIndex * 100}%)` }}
          >
            {slides.map((slide, idx) => {
              const isVideo = slide.mediaType === "video" || slide.mediaType === "both";
              const key = `slide-${slide.id || idx}`;

              return (
                <div
                  key={slide.id || idx}
                  className="relative w-full flex-shrink-0 h-full flex items-center justify-start overflow-hidden bg-black"
                >
                  {/* Media Content: Video Full-bleed hoặc Image Full-bleed */}
                  {isVideo && slide.videoUrl ? (
                    <video
                      ref={(el) => {
                        videoRefs.current[key] = el;
                      }}
                      src={normalizeImageUrl(slide.videoUrl)}
                      poster={slide.imageUrl ? normalizeImageUrl(slide.imageUrl) : undefined}
                      autoPlay
                      loop
                      muted={isMuted}
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                  ) : slide.imageUrl ? (
                    <img
                      src={normalizeImageUrl(slide.imageUrl)}
                      alt={slide.title}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 ease-out"
                    />
                  ) : (
                    <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#08150f] to-[#040805]" />
                  )}

                  {/* Luxury Multi-layer Gradient Vignettes (Tối ưu độ trong trẻo, không che mờ mặt số đồng hồ) */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050a07]/85 via-black/15 to-black/25 pointer-events-none" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#050a07]/75 via-transparent to-transparent pointer-events-none" />

                  {/* Top Left Floating Tag */}
                  <div className="absolute top-8 left-6 sm:left-12 z-20 flex items-center gap-2.5 px-4 py-2 rounded-full bg-black/60 backdrop-blur-xl border border-white/[0.08] text-xs font-mono">
                    <span className="w-2 h-2 rounded-full bg-[#00844e] animate-ping" />
                    <span className="text-white/80 uppercase tracking-widest text-[11px]">
                      {slide.badge || (isVideo ? "CINEMA 4K SHOWCASE" : "KIỆT TÁC CẬN CẢNH")}:{" "}
                      <strong className="text-[#d4af37] font-semibold">{slide.title}</strong>
                    </span>
                  </div>

                  {/* Bottom Left Narrative & Call to Action */}
                  <div className="absolute bottom-12 left-6 sm:left-12 z-20 max-w-xl hidden sm:block space-y-2.5">
                    <span className="text-[10px] font-mono tracking-[0.25em] text-[#d4af37] uppercase font-bold">
                      {slide.position === "hero_cinema"
                        ? "CINEMA SHOWROOM 4K"
                        : "BOUTIQUE CURATED COLLECTION"}
                    </span>

                    <h3 className="font-serif text-2xl md:text-3xl lg:text-4xl font-normal text-white leading-snug">
                      {slide.title}
                    </h3>

                    {slide.subtitle && (
                      <p className="text-xs sm:text-sm text-stone-300 font-light leading-relaxed line-clamp-2 max-w-lg">
                        {slide.subtitle}
                      </p>
                    )}

                    <div className="pt-2">
                      <Link
                        href={slide.linkUrl || "/products"}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c04b] hover:to-[#c49a32] text-black font-semibold text-xs transition-all shadow-[0_10px_25px_rgba(212,175,55,0.3)] hover:scale-105 active:scale-95"
                      >
                        <span>{slide.buttonText || "Khám Phá Kiệt Tác"}</span>
                        <FontAwesomeIcon icon={faArrowRight} className="text-xs" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Nút Lướt Trái / Phải (Floating Gliding Navigation Arrows) */}
          {slides.length > 1 && (
            <>
              <button
                onClick={handlePrev}
                className="absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-black/60 hover:bg-black/90 border border-white/[0.1] hover:border-[#d4af37]/60 text-white flex items-center justify-center transition-all backdrop-blur-xl opacity-0 group-hover:opacity-100 z-30 cursor-pointer shadow-2xl active:scale-90"
                aria-label="Slide trước"
              >
                <FontAwesomeIcon icon={faChevronLeft} className="text-sm text-[#d4af37]" />
              </button>

              <button
                onClick={handleNext}
                className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-black/60 hover:bg-black/90 border border-white/[0.1] hover:border-[#d4af37]/60 text-white flex items-center justify-center transition-all backdrop-blur-xl opacity-0 group-hover:opacity-100 z-30 cursor-pointer shadow-2xl active:scale-90"
                aria-label="Slide tiếp theo"
              >
                <FontAwesomeIcon icon={faChevronRight} className="text-sm text-[#d4af37]" />
              </button>
            </>
          )}

          {/* Bottom Right Audio/Video Controls */}
          <div className="absolute bottom-10 right-6 sm:right-12 z-30 flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-black/70 hover:bg-[#006039] border border-[#d4af37]/30 text-white text-xs font-mono transition-all backdrop-blur-xl shadow-2xl active:scale-95 cursor-pointer"
              title={isPlaying ? "Tạm dừng lướt / phát" : "Tiếp tục lướt / phát"}
            >
              <FontAwesomeIcon icon={isPlaying ? faPause : faPlay} className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>{isPlaying ? "Tạm dừng" : "Phát tiếp"}</span>
            </button>

            <button
              onClick={toggleMute}
              className="w-10 h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/[0.1] text-white flex items-center justify-center transition-all backdrop-blur-xl shadow-2xl active:scale-95 cursor-pointer"
              title={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
            >
              <FontAwesomeIcon
                icon={isMuted ? faVolumeXmark : faVolumeHigh}
                className={`w-4 h-4 ${isMuted ? "text-white/60" : "text-[#d4af37]"}`}
              />
            </button>
          </div>

          {/* Thanh Tiến Trình / Chỉ Số Slide (Bottom Segmented Indicator Bar) */}
          {slides.length > 1 && (
            <div className="absolute bottom-4 left-6 sm:left-12 right-6 sm:right-12 z-30 flex items-center gap-2">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-1 rounded-full transition-all duration-500 cursor-pointer ${
                    currentIndex === idx
                      ? "flex-1 bg-gradient-to-r from-[#d4af37] to-[#e5c04b] shadow-[0_0_10px_rgba(212,175,55,0.6)]"
                      : "w-8 bg-white/[0.2] hover:bg-white/[0.4]"
                  }`}
                  aria-label={`Chuyển tới slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faWandMagicSparkles,
  faXmark,
  faSpinner,
  faCloudArrowUp,
  faDownload,
  faCheck,
  faImage,
  faPalette,
  faGlobe,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';

interface ProductOption {
  id: number;
  name: string;
  basePrice: number;
  imageUrl?: string | null;
  brand?: { name?: string };
}

interface AiBannerStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  showToast: (type: 'success' | 'error', msg: string) => void;
}

type ConceptId = 'obsidian-gold' | 'rolex-emerald' | 'royal-marble' | 'crimson-vip';

const CONCEPTS: {
  id: ConceptId;
  label: string;
  bg1: string;
  bg2: string;
  glow: string;
  accent: string;
  textMain: string;
  textSub: string;
  btnBg: string;
  btnText: string;
}[] = [
  {
    id: 'obsidian-gold',
    label: 'Đêm Đen Hoàng Kim',
    bg1: '#070b09',
    bg2: '#131d17',
    glow: 'rgba(212, 175, 55, 0.34)',
    accent: '#d4af37',
    textMain: '#ffffff',
    textSub: 'rgba(245, 245, 244, 0.78)',
    btnBg: '#d4af37',
    btnText: '#09090b',
  },
  {
    id: 'rolex-emerald',
    label: 'Ngọc Lục Bảo Rolex',
    bg1: '#031d13',
    bg2: '#00472b',
    glow: 'rgba(16, 185, 129, 0.34)',
    accent: '#f3e3be',
    textMain: '#ffffff',
    textSub: 'rgba(236, 253, 245, 0.82)',
    btnBg: '#f3e3be',
    btnText: '#032014',
  },
  {
    id: 'royal-marble',
    label: 'Cẩm Thạch Champagne',
    bg1: '#F3F0E9',
    bg2: '#e4dccb',
    glow: 'rgba(154, 116, 30, 0.22)',
    accent: '#006039',
    textMain: '#111827',
    textSub: '#334155',
    btnBg: '#006039',
    btnText: '#ffffff',
  },
  {
    id: 'crimson-vip',
    label: 'Đặc Quyền VIP Đỏ',
    bg1: '#1a060a',
    bg2: '#3b0a14',
    glow: 'rgba(244, 63, 94, 0.30)',
    accent: '#fbbf24',
    textMain: '#ffffff',
    textSub: 'rgba(255, 228, 230, 0.82)',
    btnBg: '#fbbf24',
    btnText: '#180508',
  },
];

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export default function AiBannerStudioModal({
  isOpen,
  onClose,
  onCreated,
  showToast,
}: AiBannerStudioModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<ProductOption[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [watchImageUrl, setWatchImageUrl] = useState<string>('');
  const [concept, setConcept] = useState<ConceptId>('obsidian-gold');
  const [showPriceTag, setShowPriceTag] = useState<boolean>(true);
  const [includeTextOnImage, setIncludeTextOnImage] = useState<boolean>(false);
  const [position, setPosition] = useState<'slider_home' | 'hero_cinema'>('slider_home');

  const [eyebrow, setEyebrow] = useState('BRU_WATCH HAUTE HORLOGERIE');
  const [title, setTitle] = useState('Tuyệt Tác Thời Gian Đẳng Cấp Thụy Sĩ');
  const [subtitle, setSubtitle] = useState(
    'Chế tác tinh xảo chuẩn mực Geneva, bảo hành chính hãng và đặc quyền thử tay VIP Salon.'
  );
  const [badge, setBadge] = useState('CHÍNH HÃNG THỤY SĨ');
  const [buttonText, setButtonText] = useState('Khám Phá Ngay');

  const [generatingAi, setGeneratingAi] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [onlineImages, setOnlineImages] = useState<
    { imageUrl: string; thumbnailUrl: string; title: string; source: string }[]
  >([]);
  const [onlineQuery, setOnlineQuery] = useState('');

  // Load products for quick selection
  useEffect(() => {
    if (!isOpen) return;
    apiClient
      .get('/products?limit=100&status=active')
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data?.data)) {
          setProducts(res.data.data);
          if (!selectedProductId && res.data.data.length > 0) {
            const first = res.data.data[0];
            setSelectedProductId(String(first.id));
            setWatchImageUrl(first.imageUrl || '');
            setTitle(first.name);
            setEyebrow(`${(first.brand?.name || 'BRU_WATCH').toUpperCase()} GENÈVE`);
          }
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const selectedProduct = products.find((p) => String(p.id) === selectedProductId) || null;

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    setUploadedFile(null);
    setOnlineImages([]);
    const found = products.find((p) => String(p.id) === id);
    if (found) {
      setWatchImageUrl(found.imageUrl || '');
      setEyebrow(`${(found.brand?.name || 'BRU_WATCH').toUpperCase()} COLLECTION`);
      setTitle(found.name);
      setOnlineQuery(`${found.name} luxury watch dark studio`);
    }
  };

  const handleSearchOnlineImages = async () => {
    const queryToUse =
      onlineQuery.trim() || (selectedProduct ? `${selectedProduct.name} luxury watch` : title.trim());
    if (!queryToUse) {
      showToast('error', 'Vui lòng chọn sản phẩm hoặc nhập tên đồng hồ để tìm ảnh.');
      return;
    }

    try {
      setSearchingOnline(true);
      const res = await apiClient.post('/ai/search-images', {
        query: queryToUse,
        productId: selectedProductId ? Number(selectedProductId) : null,
      });
      const list = res.data?.data || [];
      setOnlineImages(list);
      if (list.length === 0) {
        showToast('error', 'Không tìm thấy ảnh phù hợp trên Internet.');
      } else {
        showToast('success', `Tìm thấy ${list.length} ảnh từ Google Images. Hãy bấm chọn ảnh bạn thích!`);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể tìm ảnh online lúc này.');
    } finally {
      setSearchingOnline(false);
    }
  };

  const handleUploadCustomWatch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (watchImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(watchImageUrl);
    }
    setUploadedFile(file);
    setSelectedProductId('');
    setWatchImageUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  useEffect(() => {
    return () => {
      if (watchImageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(watchImageUrl);
      }
    };
  }, [watchImageUrl]);

  const handleGenerateCopyWithAi = async () => {
    try {
      setGeneratingAi(true);
      const formData = new FormData();
      if (selectedProductId) formData.append('productId', selectedProductId);
      formData.append('concept', concept);
      if (uploadedFile) formData.append('image', uploadedFile);

      const res = await apiClient.post('/ai/banner-copy', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = res.data?.data;
      if (data) {
        if (data.eyebrow) setEyebrow(data.eyebrow);
        if (data.title) setTitle(data.title);
        if (data.subtitle) setSubtitle(data.subtitle);
        if (data.badge) setBadge(data.badge);
        if (data.buttonText) setButtonText(data.buttonText);
        showToast('success', 'Gemini AI đã sáng tạo xong nội dung banner!');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể gọi AI lúc này.');
    } finally {
      setGeneratingAi(false);
    }
  };

  // Render 1920x720 canvas whenever inputs change
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const renderCanvas = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 1920;
      const H = 1080;
      const theme = CONCEPTS.find((c) => c.id === concept) || CONCEPTS[0];

      // 1. Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, theme.bg1);
      bgGrad.addColorStop(1, theme.bg2);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // 2. Ambient spotlight behind watch on the right
      const spot = ctx.createRadialGradient(1380, 540, 60, 1380, 540, 620);
      spot.addColorStop(0, theme.glow);
      spot.addColorStop(0.55, 'rgba(212, 175, 55, 0.08)');
      spot.addColorStop(1, 'transparent');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);

      // 3. Full-Bleed Cinematic Right-Side Photo Blend (hòa nền ngang toàn chiều cao 720px)
      if (watchImageUrl) {
        try {
          const apiBase = (apiClient.defaults.baseURL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
          const resolvedUrl = watchImageUrl.startsWith('/') ? `${apiBase}${watchImageUrl}` : watchImageUrl;
          let safeSrc = resolvedUrl;
          let createdObjectUrl: string | null = null;
          if (!resolvedUrl.startsWith('blob:') && !resolvedUrl.startsWith('data:')) {
            const isLocalBackend =
              resolvedUrl.startsWith(apiBase) ||
              resolvedUrl.includes('localhost:5000') ||
              resolvedUrl.includes('127.0.0.1:5000');
            if (isLocalBackend) {
              const resp = await fetch(resolvedUrl);
              if (resp.ok) {
                const blob = await resp.blob();
                createdObjectUrl = URL.createObjectURL(blob);
                safeSrc = createdObjectUrl;
              }
            } else {
              const proxyResp = await apiClient.get('/ai/proxy-image', {
                params: { url: resolvedUrl },
                responseType: 'blob',
              });
              createdObjectUrl = URL.createObjectURL(proxyResp.data);
              safeSrc = createdObjectUrl;
            }
          }

          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (!cancelled) {
                const panelX = 640;
                const panelW = W - panelX; // 1280px wide, full 720px height
                const ratio = Math.max(panelW / img.width, H / img.height);
                const drawW = img.width * ratio;
                const drawH = img.height * ratio;

                const off = document.createElement('canvas');
                off.width = panelW;
                off.height = H;
                const octx = off.getContext('2d');
                if (octx) {
                  // Center-right crop inside the 1280x720 cinematic panel
                  octx.drawImage(
                    img,
                    (panelW - drawW) * 0.62,
                    (H - drawH) * 0.5,
                    drawW,
                    drawH
                  );

                  // Harmonize photo lighting/color slightly with the chosen banner concept
                  octx.fillStyle = theme.id === 'royal-marble'
                    ? 'rgba(243, 240, 233, 0.14)'
                    : `${theme.bg1}38`;
                  octx.fillRect(0, 0, panelW, H);

                  // Wide horizontal feather from left text area -> full-bleed photo
                  octx.globalCompositeOperation = 'destination-in';
                  const horizFade = octx.createLinearGradient(0, 0, panelW, 0);
                  horizFade.addColorStop(0, 'rgba(0,0,0,0)');
                  horizFade.addColorStop(0.18, 'rgba(0,0,0,0.35)');
                  horizFade.addColorStop(0.42, 'rgba(0,0,0,0.92)');
                  horizFade.addColorStop(0.92, 'rgba(0,0,0,0.96)');
                  horizFade.addColorStop(1, 'rgba(0,0,0,0.72)');
                  octx.fillStyle = horizFade;
                  octx.fillRect(0, 0, panelW, H);

                  ctx.drawImage(off, panelX, 0);
                }
              }
              if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
              resolve();
            };
            img.onerror = () => {
              if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
              if (!cancelled) {
                showToast('error', 'Không thể tải ảnh đồng hồ lên khung xem trước.');
              }
              resolve();
            };
            img.src = safeSrc;
          });
        } catch {
          if (!cancelled) {
            showToast('error', 'Không thể tải ảnh đồng hồ lên khung xem trước.');
          }
        }
      }

      if (cancelled) return;

      // 4. Subtle atmospheric vignette & architectural hairline frame on top
      const leftScrim = ctx.createLinearGradient(0, 0, 1120, 0);
      leftScrim.addColorStop(0, theme.bg1);
      leftScrim.addColorStop(0.65, `${theme.bg1}e6`);
      leftScrim.addColorStop(1, 'transparent');
      ctx.fillStyle = leftScrim;
      ctx.fillRect(0, 0, 1120, H);

      ctx.strokeStyle = theme.id === 'royal-marble' ? 'rgba(0, 96, 57, 0.22)' : 'rgba(212, 175, 55, 0.30)';
      ctx.lineWidth = 2;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      // Resolve actual Next.js loaded fonts so Vietnamese diacritics never split
      const bodyFont =
        (typeof window !== 'undefined' && window.getComputedStyle(document.body).fontFamily) ||
        '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';

      // 5. Left Editorial Typography Block (chỉ vẽ lên ảnh khi admin bật includeTextOnImage)
      if (!includeTextOnImage) return;

      const leftX = 140;
      const maxTextW = 840;

      // Badge Pill
      if (badge.trim()) {
        ctx.font = `700 20px ${bodyFont}`;
        const badgeText = badge.trim().normalize('NFC').toUpperCase();
        const badgeW = ctx.measureText(badgeText).width + 48;
        ctx.fillStyle = theme.id === 'royal-marble' ? 'rgba(0, 96, 57, 0.12)' : 'rgba(212, 175, 55, 0.16)';
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(leftX, 260, badgeW, 44, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.accent;
        ctx.fillText(badgeText, leftX + 24, 289);
      }

      // Eyebrow
      ctx.font = `600 22px ${bodyFont}`;
      ctx.fillStyle = theme.accent;
      ctx.fillText((eyebrow || '').normalize('NFC').toUpperCase(), leftX, 355);

      // Main Title (Crisp Vietnamese-native font, max 2 lines)
      ctx.font = `700 58px ${bodyFont}`;
      ctx.fillStyle = theme.textMain;
      const titleLines = wrapLines(ctx, title.normalize('NFC'), maxTextW, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, leftX, 430 + idx * 74);
      });

      const afterTitleY = 430 + titleLines.length * 74;

      // Subtitle (max 2 lines)
      ctx.font = `400 26px ${bodyFont}`;
      ctx.fillStyle = theme.textSub;
      const subLines = wrapLines(ctx, subtitle.normalize('NFC'), maxTextW, 2);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, leftX, afterTitleY + 14 + idx * 38);
      });

      const ctaY = Math.min(760, afterTitleY + 46 + subLines.length * 38);

      // CTA Button
      ctx.font = `700 22px ${bodyFont}`;
      const ctaLabel = (buttonText.trim() || 'Khám Phá Ngay').normalize('NFC');
      const ctaW = Math.max(240, ctx.measureText(ctaLabel).width + 72);
      ctx.fillStyle = theme.btnBg;
      ctx.beginPath();
      ctx.roundRect(leftX, ctaY, ctaW, 64, 32);
      ctx.fill();

      ctx.fillStyle = theme.btnText;
      ctx.fillText(ctaLabel, leftX + 36, ctaY + 40);

      // Optional Price Callout next to CTA
      if (showPriceTag && selectedProduct?.basePrice) {
        const priceStr = `${Number(selectedProduct.basePrice).toLocaleString('vi-VN')} VNĐ`;
        ctx.font = `700 26px ${bodyFont}`;
        ctx.fillStyle = theme.accent;
        ctx.fillText(priceStr, leftX + ctaW + 34, ctaY + 42);
      }
    };

    renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [isOpen, concept, watchImageUrl, eyebrow, title, subtitle, badge, buttonText, showPriceTag, includeTextOnImage, selectedProduct]);

  const handleExportAndSaveBanner = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      setSavingBanner(true);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
      );
      if (!blob) throw new Error('Không thể xuất ảnh từ Canvas');

      const formData = new FormData();
      formData.append('media', new File([blob], `ai-banner-${Date.now()}.png`, { type: 'image/png' }));

      const uploadRes = await apiClient.post('/upload/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const uploadedUrl = uploadRes.data?.data?.url;
      if (!uploadedUrl) throw new Error('Upload ảnh banner thất bại');

      const bannerRes = await apiClient.post('/banners', {
        title: title.trim() || 'Banner Quảng Cáo AI',
        subtitle: subtitle.trim(),
        mediaType: 'image',
        imageUrl: uploadedUrl,
        linkUrl: selectedProduct ? `/products/${selectedProduct.id}` : '/products',
        buttonText: buttonText.trim() || 'Khám Phá Ngay',
        position,
        sortOrder: 0,
        status: 'active',
      });

      if (bannerRes.data?.success) {
        showToast('success', 'Đã tạo và lưu Banner Quảng Cáo AI lên trang chủ thành công!');
        onCreated();
        onClose();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || err.message || 'Lỗi khi lưu Banner AI.');
    } finally {
      setSavingBanner(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `bru-watch-banner-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-3xl bg-white dark:bg-[#0c1611] border border-slate-200 dark:border-[#d4af37]/30 shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-6 py-4 bg-[#006039] text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37]">
              <FontAwesomeIcon icon={faWandMagicSparkles} />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide">AI Banner Studio (1920 × 1080px — Chuẩn 16:9)</h3>
              <p className="text-[11px] text-emerald-100/80">
                Chọn ảnh đồng hồ → Gemini viết lời quảng cáo → Xuất banner sắc nét tự động
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Live 1920x1080 Canvas Preview */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-lg bg-black max-h-[340px] flex items-center justify-center">
            <canvas ref={canvasRef} width={1920} height={1080} className="w-full h-auto max-h-[340px] object-contain block" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: Source & Concept */}
            <div className="space-y-4 p-4 rounded-2xl bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08]">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-stone-300 flex items-center gap-1.5 mb-1.5">
                  <FontAwesomeIcon icon={faImage} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>1. Chọn đồng hồ trong kho hoặc tải ảnh riêng</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedProductId}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">-- Ảnh tải lên tùy chỉnh --</option>
                    {products.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name} ({Number(p.basePrice).toLocaleString('vi-VN')}đ)
                      </option>
                    ))}
                  </select>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadCustomWatch}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-800 dark:text-white hover:border-[#006039] flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <FontAwesomeIcon icon={faCloudArrowUp} className="text-[#006039] dark:text-[#d4af37]" />
                    <span>Tải ảnh</span>
                  </button>
                </div>

                {/* Tìm ảnh từ Internet (Serper Google Images) */}
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={onlineQuery}
                    onChange={(e) => setOnlineQuery(e.target.value)}
                    placeholder="Từ khóa tìm ảnh trên mạng (VD: Rolex Submariner)..."
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSearchOnlineImages}
                    disabled={searchingOnline}
                    className="px-3 py-1.5 rounded-xl bg-[#006039] hover:bg-[#007a48] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    <FontAwesomeIcon
                      icon={searchingOnline ? faSpinner : faGlobe}
                      className={searchingOnline ? 'animate-spin' : 'text-[#d4af37]'}
                    />
                    <span>{searchingOnline ? 'Đang tìm...' : 'Tìm Ảnh Online'}</span>
                  </button>
                </div>

                {/* Kết quả 6 ảnh từ Google Images */}
                {onlineImages.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {onlineImages.map((img, idx) => {
                      const isPicked = watchImageUrl === img.imageUrl;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setUploadedFile(null);
                            setWatchImageUrl(img.imageUrl);
                          }}
                          title={img.title}
                          className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer bg-black/20 ${
                            isPicked
                              ? 'border-[#d4af37] ring-2 ring-[#d4af37]/40 scale-[1.02]'
                              : 'border-slate-200 dark:border-white/10 hover:border-[#006039]'
                          }`}
                        >
                          <img
                            src={img.thumbnailUrl || img.imageUrl}
                            alt={img.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-stone-300 flex items-center gap-1.5 mb-1.5">
                  <FontAwesomeIcon icon={faPalette} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>2. Chọn phong cách thiết kế Banner</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CONCEPTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setConcept(c.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border text-left flex items-center gap-2 transition-all cursor-pointer ${
                        concept === c.id
                          ? 'bg-[#006039] text-white border-[#006039] shadow-sm'
                          : 'bg-white dark:bg-[#070e0a] text-slate-700 dark:text-stone-300 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: c.bg2 }}
                      />
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTextOnImage}
                    onChange={(e) => setIncludeTextOnImage(e.target.checked)}
                    className="accent-[#006039]"
                  />
                  <span>Vẽ chữ đè lên ảnh (tắt khi dùng Slider web)</span>
                </label>

                {includeTextOnImage && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-stone-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPriceTag}
                      onChange={(e) => setShowPriceTag(e.target.checked)}
                      className="accent-[#006039]"
                    />
                    <span>Hiện giá trên ảnh</span>
                  </label>
                )}

                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as any)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-white"
                >
                  <option value="slider_home">Slider Trang Chủ</option>
                  <option value="hero_cinema">Hero Showcase</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleGenerateCopyWithAi}
                disabled={generatingAi}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e3be48] hover:to-[#c49f32] text-black font-semibold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
              >
                <FontAwesomeIcon icon={generatingAi ? faSpinner : faWandMagicSparkles} className={generatingAi ? 'animate-spin' : ''} />
                <span>{generatingAi ? 'Gemini đang sáng tạo nội dung...' : 'AI Sáng Tạo Tiêu Đề & Lời Quảng Cáo'}</span>
              </button>
            </div>

            {/* Right: Editable Copy Fields */}
            <div className="space-y-3 p-4 rounded-2xl bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08]">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-stone-400">Badge nổi bật</label>
                  <input
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-stone-400">Dòng Eyebrow</label>
                  <input
                    type="text"
                    value={eyebrow}
                    onChange={(e) => setEyebrow(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-stone-400">Tiêu đề chính Banner</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white font-semibold"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-stone-400">Phụ đề mô tả</label>
                <textarea
                  rows={2}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-stone-400">Chữ nút bấm CTA</label>
                <input
                  type="text"
                  value={buttonText}
                  onChange={(e) => setButtonText(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-[#070e0a] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 text-slate-800 dark:text-white text-xs font-medium flex items-center gap-2 cursor-pointer"
            >
              <FontAwesomeIcon icon={faDownload} />
              <span>Tải PNG về máy</span>
            </button>

            <button
              type="button"
              onClick={handleExportAndSaveBanner}
              disabled={savingBanner}
              className="px-5 py-2.5 rounded-xl bg-[#006039] hover:bg-[#007a48] text-white text-xs font-semibold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
            >
              <FontAwesomeIcon icon={savingBanner ? faSpinner : faCheck} className={savingBanner ? 'animate-spin' : ''} />
              <span>{savingBanner ? 'Đang xuất & lưu Banner...' : 'Xuất Ảnh & Lưu Thành Banner'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

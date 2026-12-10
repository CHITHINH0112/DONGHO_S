"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { apiClient } from "@/lib/axios";
import { useCart } from "@/context/CartContext";
import { watchAudio } from "@/utils/audio";
import { normalizeImageUrl } from "@/utils/productMapper";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faRobot,
  faXmark,
  faPaperPlane,
  faSpinner,
  faArrowRight,
  faRotateLeft,
  faCamera,
} from "@fortawesome/free-solid-svg-icons";

interface SuggestedProduct {
  id: number;
  name: string;
  slug: string;
  basePrice: number;
  imageUrl?: string | null;
  brandName?: string;
  inStockCount?: number;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  imageUrl?: string;
  products?: SuggestedProduct[];
}

const QUICK_PROMPTS = [
  "Tìm đồng hồ nam máy cơ sang trọng",
  "Bảng giá dịch vụ thay pin, lau dầu",
  "Chính sách bảo hành & thanh toán VNPay/COD",
  "Kiểm tra đơn hàng & voucher của tôi",
];

const INITIAL_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Xin chào quý khách! Tôi là Trợ lý AI của cửa hàng. Tôi có thể tư vấn chọn đồng hồ, báo giá dịch vụ sửa chữa, giải đáp bảo hành/thanh toán (VNPay/COD) hoặc tra cứu đơn hàng & voucher của quý khách.",
};

const STORAGE_KEY = "bru_ai_chat_history";

const renderFormattedText = (text: string) => {
  const parts = String(text || "").split(/(\[[^\]]+\]\(\/[^)\s]+\)|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\((\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <Link
          key={idx}
          href={linkMatch[2]}
          className="font-semibold text-[#9a761c] dark:text-[#d4af37] underline underline-offset-2 hover:opacity-80 transition-opacity"
        >
          {linkMatch[1]}
        </Link>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

export default function AiConciergeWidget() {
  const { formatPrice } = useCart();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const serializable = messages.slice(-20).map(({ imageUrl, ...rest }) => rest);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isOpen, loading]);

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", content: "Ảnh tối đa 5MB. Quý khách vui lòng chọn ảnh nhỏ hơn." },
      ]);
      return;
    }
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearSelectedImage = () => {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setSelectedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    const imageToSend = textToSend ? null : selectedImage;
    const previewToSend = textToSend ? null : imagePreview;

    if ((!content && !imageToSend) || loading) return;

    watchAudio.click();
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: content || "Tìm mẫu đồng hồ giống trong ảnh này",
      ...(previewToSend ? { imageUrl: previewToSend } : {}),
    };

    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) {
      setInput("");
      setSelectedImage(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
    setLoading(true);

    try {
      let res;
      if (imageToSend) {
        const formData = new FormData();
        formData.append("image", imageToSend);
        if (content) formData.append("message", content);
        res = await apiClient.post("/ai/chat-image", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        res = await apiClient.post("/ai/chat", {
          message: content,
          history: nextHistory,
        });
      }

      const payload = res.data?.data;
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          payload?.reply ||
          "Xin lỗi quý khách, hiện tại tôi chưa thể tra cứu thông tin. Quý khách vui lòng thử lại sau ít phút.",
        products: Array.isArray(payload?.suggestedProducts) ? payload.suggestedProducts : [],
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      const errMsg =
        err.response?.data?.message ||
        "Hệ thống tư vấn AI đang bận. Quý khách có thể xem trực tiếp tại Bộ Sưu Tập Kiệt Tác.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: errMsg,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Chat Panel */}
      {isOpen && (
        <div className="mb-3 w-[340px] sm:w-[390px] h-[520px] max-h-[78vh] rounded-3xl bg-white dark:bg-[#0b1611] border border-slate-200 dark:border-[#d4af37]/30 shadow-2xl flex flex-col overflow-hidden animate-scaleUp">
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#006039] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/15 border border-[#d4af37]/50 flex items-center justify-center">
                <FontAwesomeIcon icon={faRobot} className="w-4 h-4 text-[#d4af37]" />
              </div>
              <div>
                <div className="text-xs font-semibold tracking-wide flex items-center gap-1.5">
                  <span>Tư Vấn Đồng Hồ AI</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                </div>
                <div className="text-[10px] text-emerald-100/80">
                  Tìm kiếm thông minh theo nhu cầu của bạn
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setMessages([INITIAL_MESSAGE]);
                  try {
                    sessionStorage.removeItem(STORAGE_KEY);
                  } catch {}
                }}
                title="Làm mới cuộc trò chuyện"
                className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faRotateLeft} className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng hộp thoại tư vấn"
                className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F3F0E9] dark:bg-[#070e0a]"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line shadow-xs ${
                    msg.role === "user"
                      ? "bg-[#006039] text-white rounded-br-sm"
                      : "bg-white dark:bg-[#112018] text-slate-800 dark:text-stone-100 border border-slate-200 dark:border-white/[0.08] rounded-bl-sm"
                  }`}
                >
                  {msg.imageUrl && (
                    <div className="mb-2 overflow-hidden rounded-xl border border-white/20 bg-black/20">
                      <img
                        src={msg.imageUrl}
                        alt="Ảnh đồng hồ tải lên"
                        className="max-h-36 w-full object-contain"
                      />
                    </div>
                  )}
                  {renderFormattedText(msg.content)}
                </div>

                {/* Suggested Product Cards */}
                {msg.products && msg.products.length > 0 && (
                  <div className="mt-2 w-full space-y-2">
                    {msg.products.slice(0, 4).map((p) => (
                      <Link
                        key={p.id}
                        href={`/products/${p.id}`}
                        onClick={() => watchAudio.click()}
                        className="flex items-center gap-2.5 p-2 rounded-2xl bg-white dark:bg-[#112018] border border-slate-200 dark:border-[#d4af37]/25 hover:border-[#006039] dark:hover:border-[#d4af37] transition-all shadow-xs group"
                      >
                        <div className="relative w-12 h-12 rounded-xl bg-[#e5e7eb] dark:bg-black/40 overflow-hidden shrink-0">
                          <Image
                            src={normalizeImageUrl(p.imageUrl)}
                            alt={p.name}
                            fill
                            unoptimized
                            className="object-contain p-1"
                            sizes="48px"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] font-semibold truncate">
                              {p.brandName || "BRU_WATCH"}
                            </span>
                            {typeof p.inStockCount === "number" && (
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
                                  p.inStockCount > 0
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-stone-400"
                                }`}
                              >
                                {p.inStockCount > 0 ? `Còn ${p.inStockCount}` : "Tạm hết"}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-medium text-slate-900 dark:text-white truncate group-hover:text-[#006039] dark:group-hover:text-[#a7f3d0]">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-semibold text-[#006039] dark:text-[#d4af37]">
                            {formatPrice(Math.round(p.basePrice / 25000), p.basePrice)}
                          </div>
                        </div>
                        <FontAwesomeIcon
                          icon={faArrowRight}
                          className="w-3 h-3 text-slate-400 group-hover:text-[#006039] dark:group-hover:text-[#d4af37] mr-1 shrink-0"
                        />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-[#112018] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-stone-400 flex items-center gap-2">
                  <FontAwesomeIcon icon={faSpinner} className="fa-spin w-3 h-3 text-[#006039] dark:text-[#d4af37]" />
                  <span>Đang tìm kiếm mẫu đồng hồ phù hợp...</span>
                </div>
              </div>
            )}

            {/* Quick Prompts when first opened */}
            {messages.length === 1 && !loading && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="px-2.5 py-1.5 rounded-full bg-white dark:bg-[#112018] hover:bg-[#006039] hover:text-white dark:hover:bg-[#d4af37] dark:hover:text-black border border-slate-200 dark:border-[#d4af37]/30 text-[11px] text-slate-700 dark:text-stone-200 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Selected Image Preview */}
          {imagePreview && (
            <div className="px-3 pt-2.5 pb-1 bg-white dark:bg-[#0b1611] border-t border-slate-200 dark:border-white/[0.08] flex items-center gap-2.5 shrink-0">
              <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-black/40 shrink-0">
                <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0 text-[11px] text-slate-600 dark:text-stone-300 truncate">
                Đã chọn ảnh đồng hồ — bấm gửi để AI tìm mẫu tương ứng
              </div>
              <button
                type="button"
                onClick={clearSelectedImage}
                aria-label="Xóa ảnh đã chọn"
                className="w-6 h-6 rounded-full bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-stone-300 hover:bg-red-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-white dark:bg-[#0b1611] border-t border-slate-200 dark:border-white/[0.08] flex items-center gap-2 shrink-0"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleSelectImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              title="Tìm đồng hồ bằng hình ảnh"
              aria-label="Tải ảnh đồng hồ để tìm kiếm"
              className="w-9 h-9 rounded-full bg-[#F3F0E9] dark:bg-white/[0.06] hover:bg-[#006039]/10 dark:hover:bg-[#d4af37]/15 border border-slate-200 dark:border-white/[0.1] text-[#006039] dark:text-[#d4af37] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <FontAwesomeIcon icon={faCamera} className="w-3.5 h-3.5" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={selectedImage ? "Thêm ghi chú (tùy chọn)..." : "Nhập nhu cầu hoặc gửi ảnh..."}
              disabled={loading}
              className="flex-1 px-3.5 py-2 rounded-full bg-[#F3F0E9] dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#006039] dark:focus:border-[#d4af37]"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !selectedImage)}
              aria-label="Gửi câu hỏi"
              className="w-9 h-9 rounded-full bg-[#006039] hover:bg-[#007a48] disabled:opacity-50 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <FontAwesomeIcon icon={faPaperPlane} className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => {
          watchAudio.click();
          setIsOpen((prev) => !prev);
        }}
        aria-label="Mở AI Tư Vấn Đồng Hồ"
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-[#006039] hover:bg-[#007a48] text-white shadow-xl border border-[#d4af37]/40 transition-all hover:scale-105 active:scale-95 cursor-pointer"
      >
        <FontAwesomeIcon icon={isOpen ? faXmark : faRobot} className="w-4 h-4 text-[#d4af37]" />
        <span className="text-xs font-semibold tracking-wide hidden sm:inline">
          {isOpen ? "Đóng Tư Vấn" : "Tư Vấn AI"}
        </span>
      </button>
    </div>
  );
}

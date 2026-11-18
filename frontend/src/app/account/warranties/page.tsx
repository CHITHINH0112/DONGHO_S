"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AccountNav from "@/components/AccountNav";
import { useAuth } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faCircleCheck,
  faClock,
  faBarcode,
  faRotateRight,
  faPrint,
  faGem,
  faBolt,
  faCheck,
  faAward,
  faCrown,
  faWater,
  faCircleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import apiClient from "@/lib/axios";

interface WarrantyItem {
  id: number;
  warrantyCode: string;
  orderId?: number;
  userId: number;
  serialNumberId: number;
  status: "pending_activation" | "active" | "expired" | "void";
  startDate: string | null;
  endDate: string | null;
  activatedAt: string | null;
  terms: string | null;
  serialNumber?: {
    id: number;
    serialNumber: string;
    variant?: {
      id: number;
      sku: string;
      color?: string;
      material?: string;
      product?: {
        id: number;
        name: string;
        slug?: string;
        imageUrl?: string;
        warrantyMonths?: number;
        chatLieuKinh?: string;
        khaNangChongNuoc?: string;
      };
    };
  };
}

const formatDate = (dateStr: string | null | undefined) => {
  if (!dateStr) return "Chưa xác định";
  try {
    const [datePart] = dateStr.split("T");
    if (!datePart) return dateStr;
    const [year, month, day] = datePart.split("-");
    if (day && month && year) return `${day}/${month}/${year}`;
    return dateStr;
  } catch {
    return dateStr;
  }
};

export default function WarrantiesPage() {
  const { user } = useAuth();
  const [warranties, setWarranties] = useState<WarrantyItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const fetchWarranties = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get("/warranties/my-warranties");
      const data = res.data?.data || [];
      setWarranties(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Lỗi khi tải thẻ bảo hành điện tử:", err);
      setWarranties([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchWarranties();
    }
  }, [user]);

  // Kích hoạt thẻ bảo hành điện tử online
  const handleActivateWarranty = async (warrantyId: number, serialNumberStr: string) => {
    try {
      setActivatingId(warrantyId);
      const res = await apiClient.put(`/warranties/${warrantyId}/activate`);
      try {
        watchAudio.ratchet();
      } catch {}

      setSuccessBanner(
        `Chúc mừng Quý Khách! Thẻ bảo hành điện tử cho kiệt tác #${serialNumberStr} đã được kích hoạt thành công và có hiệu lực ngay bây giờ.`
      );

      // Cập nhật trạng thái trực tiếp trên state
      setWarranties((prev) =>
        prev.map((w) =>
          w.id === warrantyId
            ? {
                ...w,
                status: "active",
                activatedAt: new Date().toISOString(),
              }
            : w
        )
      );
    } catch (err: any) {
      alert(err.response?.data?.message || "Không thể kích hoạt thẻ bảo hành. Vui lòng thử lại sau.");
    } finally {
      setActivatingId(null);
    }
  };

  const pendingCount = warranties.filter((w) => w.status === "pending_activation").length;
  const activeCount = warranties.filter((w) => w.status === "active").length;

  return (
    <div className="min-h-screen bg-[#040806] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <AccountNav />

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-[#0b1610] via-[#08100c] to-[#040806] border border-[#d4af37]/25 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#d4af37]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

          <div className="flex items-center gap-4 relative z-10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#d4af37]/20 via-[#d4af37]/10 to-transparent border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] text-2xl shadow-lg shadow-[#d4af37]/10">
              <FontAwesomeIcon icon={faShieldHalved} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#d4af37]">
                  E-Warranty Vault
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono">
                  Bảo Mật Blockchain 256-bit
                </span>
              </div>
              <h1 className="font-serif text-xl sm:text-2xl text-white font-normal mt-0.5">
                Sổ Thẻ Bảo Hành Điện Tử Chính Hãng
              </h1>
              <p className="text-xs text-stone-400 font-light mt-0.5">
                Mỗi chiếc đồng hồ tại BRU_WATCH mang một mã số Seri độc bản và thẻ bảo hành chính hãng toàn cầu.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 relative z-10 shrink-0">
            <button
              onClick={fetchWarranties}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-stone-300 hover:text-[#d4af37] flex items-center gap-2 transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faRotateRight} className={loading ? "fa-spin" : ""} />
              <span>Cập Nhật Thẻ</span>
            </button>
          </div>
        </div>

        {/* Success Banner Alert */}
        {successBanner && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 to-black/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
            <div className="flex items-center gap-2.5">
              <FontAwesomeIcon icon={faCircleCheck} className="text-emerald-400 text-base shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              onClick={() => setSuccessBanner(null)}
              className="text-stone-400 hover:text-white px-2 py-1 text-xs"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Quick Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-black/40 border border-white/[0.06] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#d4af37] flex items-center justify-center text-sm">
              <FontAwesomeIcon icon={faAward} />
            </div>
            <div>
              <p className="text-[11px] text-stone-400">Tổng Kiệt Tác Sở Hữu</p>
              <p className="text-xl font-bold font-mono text-white">{warranties.length}</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black/40 border border-emerald-500/20 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-sm">
              <FontAwesomeIcon icon={faCircleCheck} />
            </div>
            <div>
              <p className="text-[11px] text-stone-400">Thẻ Đang Có Hiệu Lực</p>
              <p className="text-xl font-bold font-mono text-emerald-400">{activeCount}</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black/40 border border-amber-500/30 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-300 flex items-center justify-center text-sm">
              <FontAwesomeIcon icon={faClock} />
            </div>
            <div>
              <p className="text-[11px] text-amber-200">Thẻ Chờ Quý Khách Kích Hoạt</p>
              <p className="text-xl font-bold font-mono text-amber-300">{pendingCount}</p>
            </div>
          </div>
        </div>

        {/* Main Warranty Cards Display */}
        {loading ? (
          <div className="p-16 text-center text-stone-400 flex flex-col items-center justify-center gap-3">
            <FontAwesomeIcon icon={faRotateRight} className="fa-spin text-3xl text-[#d4af37]" />
            <p className="text-xs uppercase tracking-widest text-[#d4af37]">Đang truy xuất thẻ bảo hành điện tử...</p>
          </div>
        ) : warranties.length === 0 ? (
          <div className="p-16 rounded-3xl bg-black/40 border border-dashed border-white/[0.08] text-center flex flex-col items-center justify-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.03] border border-white/[0.06] text-stone-500 flex items-center justify-center text-2xl">
              <FontAwesomeIcon icon={faShieldHalved} />
            </div>
            <div className="max-w-md">
              <h3 className="font-serif text-lg text-white font-normal">Quý Khách Chưa Có Thẻ Bảo Hành Nào</h3>
              <p className="text-xs text-stone-400 font-light mt-1">
                Khi Quý Khách mua đồng hồ tại quầy showroom hoặc trực tuyến, thẻ bảo hành điện tử gắn liền với mã số Seri sẽ tự động xuất hiện tại đây.
              </p>
            </div>
            <Link
              href="/products"
              className="mt-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-wider shadow-lg shadow-[#d4af37]/20 transition-all hover:scale-105"
            >
              Khám Phá Bộ Sưu Tập Đồng Hồ
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {warranties.map((w) => {
              const serial = w.serialNumber;
              const variant = serial?.variant;
              const product = variant?.product;
              const isPending = w.status === "pending_activation";
              const isActive = w.status === "active";
              const months = product?.warrantyMonths || 24;

              return (
                <div
                  key={w.id}
                  className={`rounded-3xl border transition-all duration-300 relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between shadow-2xl ${
                    isPending
                      ? "bg-gradient-to-br from-[#121008] via-[#0c0d0a] to-[#050705] border-amber-500/40 shadow-amber-950/20"
                      : "bg-gradient-to-br from-[#0c1611] via-[#09110d] to-[#040806] border-[#d4af37]/35 shadow-emerald-950/20"
                  }`}
                >
                  {/* Luxury Watermark Emblem */}
                  <div className="absolute top-2 right-2 text-white/[0.02] text-9xl pointer-events-none font-serif select-none">
                    BRU
                  </div>

                  {/* Card Header */}
                  <div>
                    <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                      <div>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#d4af37] font-mono tracking-widest uppercase">
                          <FontAwesomeIcon icon={faCrown} />
                          <span>Official Warranty Certificate</span>
                        </div>
                        <h3 className="font-serif text-lg sm:text-xl text-white font-normal mt-1 leading-snug">
                          {product?.name || "Kiệt Tác Đồng Hồ Cơ Khí"}
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                          {variant?.color || variant?.material || "Bản Tiêu Chuẩn"} • SKU:{" "}
                          <span className="font-mono text-stone-300">{variant?.sku}</span>
                        </p>
                      </div>

                      {/* Status Badge */}
                      <div>
                        {isPending && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                            <FontAwesomeIcon icon={faClock} className="text-xs" />
                            Chờ Kích Hoạt (Active)
                          </span>
                        )}
                        {isActive && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            <FontAwesomeIcon icon={faCircleCheck} className="text-xs" />
                            Đang Có Hiệu Lực
                          </span>
                        )}
                        {w.status === "expired" && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-stone-700 text-stone-300 border border-stone-600">
                            Hết Hạn Bảo Hành
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Certificate Details Grid */}
                    <div className="my-5 grid grid-cols-2 gap-4 text-xs">
                      {/* Serial Number */}
                      <div className="p-3 rounded-2xl bg-black/50 border border-white/[0.08] space-y-1">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider flex items-center gap-1">
                          <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                          Số Seri Khắc Đáy:
                        </span>
                        <div className="font-mono font-bold text-base text-[#d4af37] tracking-wider truncate">
                          {serial?.serialNumber || "Chưa cấp số"}
                        </div>
                      </div>

                      {/* Warranty Code */}
                      <div className="p-3 rounded-2xl bg-black/50 border border-white/[0.08] space-y-1">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider flex items-center gap-1">
                          <FontAwesomeIcon icon={faAward} className="text-[#d4af37]" />
                          Mã Thẻ Bảo Hành:
                        </span>
                        <div className="font-mono font-semibold text-sm text-stone-200 tracking-wider truncate">
                          {w.warrantyCode}
                        </div>
                      </div>

                      {/* Thời Hạn */}
                      <div className="p-3 rounded-2xl bg-black/50 border border-white/[0.08] space-y-1">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider flex items-center gap-1">
                          <FontAwesomeIcon icon={faGem} className="text-[#d4af37]" />
                          Thời Hạn Bảo Hành:
                        </span>
                        <div className="font-medium text-white">
                          {months} Tháng ({Math.round(months / 12)} Năm)
                        </div>
                      </div>

                      {/* Hiệu Lực Đến */}
                      <div className="p-3 rounded-2xl bg-black/50 border border-white/[0.08] space-y-1">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider flex items-center gap-1">
                          <FontAwesomeIcon icon={faClock} className="text-[#d4af37]" />
                          Hạn Bảo Hành Đến:
                        </span>
                        <div className="font-mono font-medium text-stone-200">
                          {formatDate(w.endDate)}
                        </div>
                      </div>
                    </div>

                    {/* Features & Privileges */}
                    <div className="p-3 rounded-2xl bg-black/30 border border-white/[0.05] text-[11px] text-stone-300 space-y-1.5">
                      <div className="font-semibold text-stone-200 flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#d4af37]">
                        <FontAwesomeIcon icon={faCheck} />
                        Đặc Quyền Bảo Hành Haute Horlogerie:
                      </div>
                      <p className="text-stone-400 text-[11px]">
                        • Kính: {product?.chatLieuKinh || "Sapphire nguyên khối chống lóa"} • Chống nước: {product?.khaNangChongNuoc || "10 ATM (100m)"}
                      </p>
                      <p className="text-stone-400 text-[11px]">
                        • Miễn phí lau dầu & căn chỉnh độ chính xác sai số máy cơ khí định kỳ toàn quốc.
                      </p>
                    </div>
                  </div>

                  {/* Card Action Area */}
                  <div className="mt-5 pt-4 border-t border-white/[0.08]">
                    {isPending ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
                          <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-400 mt-0.5 shrink-0" />
                          <span>
                            Đồng hồ của Quý Khách đã sẵn sàng. Vui lòng bấm nút <b>KÍCH HOẠT</b> bên dưới để xác nhận quyền sở hữu và kích hoạt chế độ bảo hành điện tử chính hãng từ ngày hôm nay!
                          </span>
                        </div>

                        <button
                          onClick={() => handleActivateWarranty(w.id, serial?.serialNumber || "")}
                          disabled={activatingId === w.id}
                          className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#d4af37] via-[#e5c558] to-[#b8952b] text-black font-bold text-xs uppercase tracking-wider shadow-lg shadow-[#d4af37]/25 hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <FontAwesomeIcon icon={faBolt} className="text-sm" />
                          {activatingId === w.id
                            ? "Đang Kích Hoạt Thẻ Bảo Hành..."
                            : "KÍCH HOẠT THẺ BẢO HÀNH (ACTIVE NGAY)"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <div className="text-[11px] text-stone-400">
                          {w.activatedAt && (
                            <span>Đã kích hoạt: {formatDate(w.activatedAt)}</span>
                          )}
                        </div>

                        <button
                          onClick={() => window.print()}
                          className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-stone-200 hover:text-white border border-white/[0.08] text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FontAwesomeIcon icon={faPrint} />
                          <span>In Thẻ / Giấy Chứng Nhận</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

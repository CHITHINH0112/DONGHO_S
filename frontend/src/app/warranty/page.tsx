"use client";

import React, { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import { normalizeImageUrl } from "@/utils/productMapper";
import FoilTiltCard from "@/components/FoilTiltCard";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faMagnifyingGlass,
  faCertificate,
  faCircleCheck,
  faCircleExclamation,
  faWrench,
  faAward,
  faQrcode,
  faSpinner,
  faCrown,
  faClock,
  faRotateRight,
  faBarcode,
  faGem,
  faUser,
  faCheck,
  faStore,
} from "@fortawesome/free-solid-svg-icons";

interface WarrantyData {
  cardCode: string;
  serialNumber: string;
  watchName: string;
  brand: string;
  image: string;
  customerName: string;
  purchaseDate: string;
  expiryDate: string;
  status: "pending_activation" | "active" | "expired" | "void" | string;
  boutique: string;
  calibre?: string;
  waterResistance?: string;
  serviceHistory: {
    date: string;
    action: string;
    watchmaker: string;
  }[];
}

function mapWarrantyToData(data: any, fallbackTarget?: string, fallbackOwnerName?: string): WarrantyData {
  const productInfo = data.serialNumber?.variant?.product || {};
  const variantInfo = data.serialNumber?.variant || {};
  const isDateExpired =
    data.status === "active" &&
    data.ngayHetBaoHanh &&
    new Date(data.ngayHetBaoHanh) < new Date();
  const resolvedStatus = isDateExpired ? "expired" : data.status || "active";

  return {
    cardCode: data.cardCode || fallbackTarget || "BRU-CERT",
    serialNumber:
      data.serialNumber?.serial_number ||
      data.serialNumber?.serialNumber ||
      fallbackTarget ||
      "N/A",
    watchName: productInfo.name || "Kiệt Tác Đồng Hồ Chính Hãng",
    brand:
      (typeof productInfo.brand === "object"
        ? productInfo.brand?.name
        : productInfo.brand) || "Swiss Manufacture",
    image:
      variantInfo.images?.[0]?.imageUrl ||
      variantInfo.imageUrl ||
      productInfo.imageUrl ||
      "/images/submariner-emerald.jpg",
    customerName: data.user?.name || fallbackOwnerName || "Khách Hàng Danh Dự",
    purchaseDate: data.activatedAt
      ? new Date(data.activatedAt).toLocaleDateString("vi-VN")
      : resolvedStatus === "pending_activation"
      ? "Chờ kích hoạt"
      : data.startDate
      ? new Date(data.startDate).toLocaleDateString("vi-VN")
      : "Chính Hãng",
    expiryDate: data.ngayHetBaoHanh
      ? new Date(data.ngayHetBaoHanh).toLocaleDateString("vi-VN")
      : "5 Năm Toàn Cầu",
    status: resolvedStatus,
    boutique: "BRU_WATCH Haute Horlogerie Flagship",
    calibre: "Cỗ Máy In-House Chuẩn Chính Hãng",
    waterResistance: productInfo.khaNangChongNuoc || "Chuẩn Áp Suất Kháng Nước Toàn Diện",
    serviceHistory: [
      {
        date: data.startDate
          ? new Date(data.startDate).toLocaleDateString("vi-VN")
          : "Ngày bàn giao",
        action: "Kích hoạt thẻ bảo hành điện tử chính hãng toàn cầu",
        watchmaker: "Phòng Kiểm Định & Xuất Xưởng BRU_WATCH",
      },
    ],
  };
}

function WarrantyCardItem({ card }: { card: WarrantyData }) {
  const isVoid = card.status === "void";
  const isActive = card.status === "active";
  const isPending = card.status === "pending_activation";

  return (
    <FoilTiltCard
      foilColor={isVoid ? "silver" : isActive ? "gold" : "emerald"}
      maxTilt={5}
      className={`rounded-3xl border p-6 sm:p-8 shadow-2xl text-white relative overflow-hidden flex flex-col justify-between ${
        isVoid
          ? "bg-gradient-to-br from-[#16181d] via-[#0d0e11] to-[#07080a] border-stone-500/35 opacity-95"
          : "bg-gradient-to-br from-[#0b1b13] via-[#08120c] to-[#040806] border-[#d4af37]/50"
      }`}
    >
      <div className="absolute top-0 right-0 w-72 h-72 bg-[#d4af37]/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

      {/* Header Info */}
      <div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-white/[0.1] gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl text-black flex items-center justify-center font-bold text-base font-serif shadow-lg shrink-0 ${
              isVoid
                ? "bg-gradient-to-br from-stone-300 to-stone-500 shadow-stone-800/20"
                : "bg-gradient-to-br from-[#f3e3be] via-[#d4af37] to-[#8c6a21] shadow-[#d4af37]/25"
            }`}>
              <FontAwesomeIcon icon={faShieldHalved} className="w-5 h-5" />
            </div>
            <div>
              <span className={`text-[10px] font-mono tracking-[0.2em] uppercase block ${isVoid ? "text-stone-400" : "text-[#d4af37]"}`}>
                {isVoid ? "CHỨNG THỰC BẢO HÀNH ĐÃ THU HỒI" : "CHỨNG THỰC BẢO HÀNH CHÍNH HÃNG"}
              </span>
              <h3 className="font-serif text-lg sm:text-xl font-normal text-white">
                {card.brand} International Guarantee
              </h3>
            </div>
          </div>

          <div>
            {isVoid ? (
              <span className="text-xs font-mono text-stone-300 bg-stone-700/40 px-3.5 py-1.5 rounded-full border border-stone-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faRotateRight} className="w-3.5 h-3.5 text-stone-300" />
                <span>Đã Thu Hồi Do Đổi / Trả</span>
              </span>
            ) : isActive ? (
              <span className="text-xs font-mono text-emerald-300 bg-emerald-500/15 px-3.5 py-1.5 rounded-full border border-emerald-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faCircleCheck} className="w-3.5 h-3.5" />
                <span>Bảo Hành Hiệu Lực</span>
              </span>
            ) : isPending ? (
              <span className="text-xs font-mono text-amber-300 bg-amber-500/15 px-3.5 py-1.5 rounded-full border border-amber-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faClock} className="w-3.5 h-3.5" />
                <span>Chờ Kích Hoạt</span>
              </span>
            ) : (
              <span className="text-xs font-mono text-red-300 bg-red-500/15 px-3.5 py-1.5 rounded-full border border-red-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faCircleExclamation} className="w-3.5 h-3.5" />
                <span>Hết Hạn Bảo Hành</span>
              </span>
            )}
          </div>
        </div>

        {/* Watch Details & Specs */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 py-6 items-center border-b border-white/[0.1]">
          <div className="md:col-span-4 flex flex-col items-center">
            <div className="relative w-40 h-40 rounded-2xl bg-black/45 border border-white/[0.12] overflow-hidden p-2 shadow-inner">
              <Image
                src={normalizeImageUrl(card.image)}
                alt={card.watchName}
                fill
                unoptimized
                className={`object-contain p-2 ${isVoid ? "grayscale opacity-75" : ""}`}
              />
            </div>
            <div className="mt-3 text-center">
              <span className={`text-[10px] font-mono uppercase ${isVoid ? "text-stone-400" : "text-[#d4af37]"}`}>
                {card.brand}
              </span>
              <h4 className="font-serif text-sm font-medium text-white leading-snug">
                {card.watchName}
              </h4>
            </div>
          </div>

          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">Số Serial Máy Độc Bản</span>
              <strong className={`text-xs sm:text-sm tracking-wider mt-0.5 block break-all font-mono font-bold select-all ${isVoid ? "text-stone-300" : "text-[#d4af37]"}`}>
                {card.serialNumber}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">Mã Thẻ Điện Tử</span>
              <strong className="text-white text-[11px] sm:text-xs tracking-wider mt-0.5 block break-all font-mono select-all">
                {card.cardCode}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">Chủ Sở Hữu Đăng Ký</span>
              <strong className="text-white text-xs font-serif mt-0.5 block break-words">
                {card.customerName}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">Boutique Bàn Giao</span>
              <strong className="text-white/90 text-xs mt-0.5 block break-words">
                {card.boutique}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">Ngày Kích Hoạt</span>
              <strong className="text-white mt-0.5 block">
                {card.purchaseDate}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.08]">
              <span className="text-[10px] text-white/55 uppercase block">
                {isVoid ? "Trạng Thái Hiệu Lực" : "Thời Hạn Bảo Hành"}
              </span>
              <strong className={`mt-0.5 block ${isVoid ? "text-amber-300" : isPending ? "text-amber-300" : "text-emerald-300"}`}>
                {isVoid
                  ? "Đã thu hồi (Đổi cỗ máy mới)"
                  : isPending
                  ? "Chờ kích hoạt khi hoàn tất đơn"
                  : `Đến ${card.expiryDate}`}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info & Actions */}
      <div className="relative z-10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <span className="text-white/60 flex items-center gap-1.5 text-[11px]">
          <FontAwesomeIcon icon={faQrcode} className={`w-3.5 h-3.5 ${isVoid ? "text-stone-400" : "text-[#d4af37]"}`} />
          <span>Bảo mật Blockchain SHA-256</span>
        </span>

        {isVoid ? (
          <span className="text-[11px] text-stone-400 italic flex items-center gap-1.5 py-1">
            <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-400/80 text-xs" />
            <span>Cỗ máy đã thu hồi về boutique. Thẻ không còn áp dụng dịch vụ.</span>
          </span>
        ) : (
          <Link
            href={`/services?type=warranty&serial=${encodeURIComponent(card.serialNumber || "")}&watch=${encodeURIComponent(card.watchName || "")}`}
            className="px-4 py-2 rounded-xl bg-white/[0.1] hover:bg-[#d4af37] hover:text-black text-white text-xs font-mono font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer w-fit border border-white/10"
          >
            <FontAwesomeIcon icon={faWrench} className="w-3 h-3" />
            <span>Đặt Lịch Bảo Dưỡng</span>
          </Link>
        )}
      </div>
    </FoilTiltCard>
  );
}

function WarrantyLookupContent() {
  const searchParams = useSearchParams();
  const initialSerial = searchParams.get("serial") || "";
  const { user, isAuthenticated, openAuthModal } = useAuth();

  const [inputCode, setInputCode] = useState(initialSerial);
  const [searchedList, setSearchedList] = useState<WarrantyData[]>([]);
  const [searchedTickets, setSearchedTickets] = useState<any[]>([]);
  const [myWarranties, setMyWarranties] = useState<WarrantyData[]>([]);
  const [loadingMyCards, setLoadingMyCards] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Tự động tải full toàn bộ thẻ bảo hành của tài khoản khi đã đăng nhập
  const fetchMyWarranties = async () => {
    if (!isAuthenticated || !user) return;
    try {
      setLoadingMyCards(true);
      const res = await apiClient.get("/warranties/my-warranties");
      const data = res.data?.data || [];
      if (Array.isArray(data)) {
        setMyWarranties(data.map((item: any) => mapWarrantyToData(item, undefined, user?.name)));
      }
    } catch (err) {
      console.error("Lỗi khi tải thẻ bảo hành của tôi:", err);
    } finally {
      setLoadingMyCards(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && user) {
      fetchMyWarranties();
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (initialSerial) {
      setInputCode(initialSerial);
      handleSearch(initialSerial);
    }
  }, [initialSerial]);

  const handleSearch = async (codeToSearch?: string) => {
    watchAudio.ratchet();
    const target = (codeToSearch || inputCode).trim().toUpperCase();

    if (!target) {
      setErrorMessage("Vui lòng nhập số Serial cỗ máy, mã thẻ, mã đơn hàng hoặc SĐT.");
      setSearchedList([]);
      setHasSearched(true);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    let foundCards = false;

    try {
      try {
        const res = await apiClient.get(`/warranties/check/${encodeURIComponent(target)}`);
        const data = res.data?.data;
        if (data) {
          const rawList = Array.isArray(data) ? data : [data];
          if (rawList.length > 0) {
            const mappedList = rawList.map((item: any) => mapWarrantyToData(item, target));
            setSearchedList(mappedList);
            foundCards = true;
          }
        }
      } catch {
        setSearchedList([]);
      }

      // Kiểm tra đồng thời tiến trình sửa chữa / bảo dưỡng
      try {
        const ticketRes = await apiClient.get(`/service-tickets/track/${encodeURIComponent(target)}`);
        const ticketData = ticketRes.data?.data;
        if (ticketData && Array.isArray(ticketData) && ticketData.length > 0) {
          setSearchedTickets(ticketData);
          foundCards = true;
        } else {
          setSearchedTickets([]);
        }
      } catch {
        setSearchedTickets([]);
      }

      if (!foundCards) {
        setSearchedList([]);
        setSearchedTickets([]);
        setErrorMessage(
          `Không tìm thấy dữ liệu bảo hành hoặc phiếu sửa chữa cho '${target}'. Quý khách vui lòng kiểm tra lại.`
        );
      }
      setHasSearched(true);
    } catch (err: any) {
      setSearchedList([]);
      setSearchedTickets([]);
      const apiMsg =
        err.response?.data?.message ||
        `Không tìm thấy thông tin bảo hành cho '${target}' trong hệ thống.`;
      setErrorMessage(apiMsg);
      setHasSearched(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-6xl mx-auto">
      {/* Title & Banner */}
      <div className="text-center max-w-2xl mx-auto mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#006039]/20 border border-[#006039]/40 text-[#d4af37] mb-3 shadow-lg">
          <FontAwesomeIcon icon={faShieldHalved} className="w-6 h-6" />
        </div>
        <span className="text-[10px] font-mono tracking-[0.3em] uppercase text-[#9a761c] dark:text-[#d4af37] block">
          OFFICIAL SWISS ELECTRONIC GUARANTEE
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-normal text-foreground mt-1">
          Tra Cứu & Quản Lý Thẻ Bảo Hành Toàn Cầu
        </h1>
        <p className="text-xs text-muted-foreground mt-2 font-light leading-relaxed">
          Toàn bộ kiệt tác đồng hồ của Quý Khách đều được bảo hộ bảo hành điện tử chính hãng chuẩn Thụy Sĩ.
        </p>
      </div>

      {/* Search Input Box */}
      <div className="max-w-3xl mx-auto mb-10">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="relative flex items-center shadow-2xl rounded-2xl overflow-hidden border border-[#d4af37]/40 bg-card"
        >
          <div className="pl-5 text-[#9a761c] dark:text-[#d4af37]">
            <FontAwesomeIcon icon={faMagnifyingGlass} className="w-4 h-4" />
          </div>
          <input
            type="text"
            placeholder="Nhập số Serial, mã thẻ, mã phiếu tiếp nhận (DV-...) hoặc Số Điện Thoại..."
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            className="w-full py-4 pl-4 pr-32 bg-transparent text-foreground placeholder:text-muted-foreground text-xs sm:text-sm font-mono focus:outline-none uppercase"
          />
          <button
            type="submit"
            disabled={loading}
            className="absolute right-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs font-mono uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 flex items-center gap-2"
          >
            {loading && <FontAwesomeIcon icon={faSpinner} className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? "Đang Tra..." : "Tra Cứu"}</span>
          </button>
        </form>

        <p className="text-center text-[11px] font-mono text-muted-foreground mt-3">
          * Gõ bất kỳ: Số Serial máy, Mã thẻ, Mã phiếu dịch vụ (DV-...) hoặc Số điện thoại để tra cứu bảo hành & tiến trình sửa chữa.
        </p>
      </div>

      {/* Guest Invitation to Log In for Full Auto Display */}
      {!isAuthenticated && (
        <div className="max-w-3xl mx-auto mb-10 p-5 rounded-2xl bg-gradient-to-r from-[#faf8f3] to-[#f1ece0] dark:from-[#0d1a13] dark:to-black border border-[#d4af37]/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center shrink-0">
              <FontAwesomeIcon icon={faCrown} />
            </div>
            <div>
              <h4 className="text-sm font-serif text-[#16201a] dark:text-white font-normal">Quý Khách Đã Mua Hàng Tại BRU_WATCH?</h4>
              <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5">
                Đăng nhập tài khoản để xem <strong className="text-[#9a761c] dark:text-[#d4af37]">toàn bộ các thẻ bảo hành</strong> mà không cần phải gõ số Serial.
              </p>
            </div>
          </div>
          <button
            onClick={() => openAuthModal("login")}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs font-mono uppercase tracking-wider shadow-lg shrink-0 cursor-pointer"
          >
            Đăng Nhập Xem Full Thẻ
          </button>
        </div>
      )}

      {/* Search Error Message */}
      {hasSearched && searchedList.length === 0 && searchedTickets.length === 0 && errorMessage && (
        <div className="max-w-2xl mx-auto mb-10 p-6 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-center animate-fadeIn">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 mb-3">
            <FontAwesomeIcon icon={faCircleExclamation} className="w-5 h-5" />
          </div>
          <h3 className="font-serif text-base text-foreground font-medium mb-1">
            Không Tìm Thấy Thông Tin
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {errorMessage}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground/80 mt-3">
            Nếu Quý khách vừa gửi máy hoặc nhận bàn giao đồng hồ, vui lòng liên hệ chuyên viên để kiểm tra trên hệ thống.
          </p>
        </div>
      )}

      {/* Service / Repair Tickets Search Results */}
      {hasSearched && searchedTickets.length > 0 && (
        <div className="space-y-6 mb-16 animate-fadeIn">
          <div className="flex items-center justify-between pb-3 border-b border-[#d4af37]/30">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faWrench} className="text-[#9a761c] dark:text-[#d4af37]" />
              <h3 className="font-serif text-lg text-[#16201a] dark:text-white font-normal">
                Tiến Trình Phiếu Tiếp Nhận & Sửa Chữa:{" "}
                <span className="text-[#9a761c] dark:text-[#d4af37] font-mono font-bold">{searchedTickets.length}</span> Phiếu
              </h3>
            </div>
            <button
              onClick={() => {
                setSearchedTickets([]);
                if (searchedList.length === 0) setHasSearched(false);
              }}
              className="text-xs font-mono text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white cursor-pointer"
            >
              Thu gọn phiếu ✕
            </button>
          </div>

          <div className="space-y-6">
            {searchedTickets.map((ticket: any) => {
              const isExternal = ticket.isExternalWatch;
              const watchName = isExternal
                ? `${ticket.externalBrand || "Đồng Hồ"} ${ticket.externalModel || ""}`
                : ticket.serialNumber?.variant?.product?.name || "Đồng Hồ Chính Hãng";
              const serialText = isExternal
                ? ticket.externalSerial || "Không có số seri"
                : ticket.serialNumber?.serialNumber || "Chưa cấp seri";

              const stageMap: Record<string, number> = {
                received: 1,
                repairing: 2,
                ready_for_pickup: 3,
                completed: 4,
              };
              const curStep = stageMap[ticket.status] || 1;

              return (
                <div
                  key={ticket.id}
                  className="p-6 sm:p-7 rounded-3xl bg-gradient-to-br from-[#faf8f3] via-[#f4efe4] to-[#ece6d8] dark:from-[#0c130f] dark:via-[#080d0a] dark:to-[#040806] border border-[#d4af37]/35 shadow-2xl space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] dark:border-white/[0.08] pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-[#9a761c] dark:text-[#d4af37]">
                          #{ticket.ticketCode}
                        </span>
                        <span className="text-[#5a665e]/80 dark:text-stone-500">•</span>
                        <span className="text-xs text-[#5a665e] dark:text-stone-400">
                          Khách hàng: <b className="text-[#16201a] dark:text-stone-200">{ticket.customerName}</b>
                        </span>
                      </div>
                      <h4 className="font-serif text-lg text-[#16201a] dark:text-white font-normal mt-1">{watchName}</h4>
                      <p className="text-xs text-[#5a665e] dark:text-stone-400 font-mono">
                        Số Seri: <span className="text-[#9a761c] dark:text-[#d4af37]">{serialText}</span>
                      </p>
                    </div>

                    <div>
                      {ticket.status === "received" && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/15 border border-purple-500/40 text-purple-300">
                          1. Đã Tiếp Nhận Máy
                        </span>
                      )}
                      {ticket.status === "repairing" && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 animate-pulse">
                          2. Đang Sửa Chữa / Bảo Dưỡng
                        </span>
                      )}
                      {ticket.status === "ready_for_pickup" && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/15 border border-sky-500/40 text-sky-300 animate-pulse">
                          3. Sẵn Sàng Trả Máy (Quầy Thu Ngân)
                        </span>
                      )}
                      {ticket.status === "completed" && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                          <FontAwesomeIcon icon={faCircleCheck} className="text-xs mr-1" />
                          4. Khách Hàng Đã Nhận Máy
                        </span>
                      )}
                      {ticket.status === "cancelled" && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300">
                          Đã Hủy Phiếu
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 4 Stages Stepper */}
                  <div className="p-4 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.06] dark:border-white/[0.06]">
                    <div className="grid grid-cols-4 text-center">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            curStep > 1
                              ? "bg-emerald-500 text-black"
                              : curStep === 1
                              ? "bg-[#d4af37] text-black ring-4 ring-[#d4af37]/25 animate-pulse"
                              : "bg-white/[0.05] text-stone-500"
                          }`}
                        >
                          {curStep > 1 ? <FontAwesomeIcon icon={faCheck} /> : <FontAwesomeIcon icon={faClock} />}
                        </div>
                        <span
                          className={`mt-2 text-xs font-semibold ${
                            curStep >= 1 ? "text-[#d4af37]" : "text-stone-500"
                          }`}
                        >
                          1. Tiếp Nhận Máy
                        </span>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            curStep > 2
                              ? "bg-emerald-500 text-black"
                              : curStep === 2
                              ? "bg-[#d4af37] text-black ring-4 ring-[#d4af37]/25 animate-pulse"
                              : "bg-white/[0.05] text-stone-500"
                          }`}
                        >
                          {curStep > 2 ? <FontAwesomeIcon icon={faCheck} /> : <FontAwesomeIcon icon={faWrench} />}
                        </div>
                        <span
                          className={`mt-2 text-xs font-semibold ${
                            curStep >= 2 ? "text-[#d4af37]" : "text-stone-500"
                          }`}
                        >
                          2. Đang Sửa Chữa
                        </span>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            curStep > 3
                              ? "bg-emerald-500 text-black"
                              : curStep === 3
                              ? "bg-sky-400 text-black ring-4 ring-sky-400/25 animate-pulse"
                              : "bg-white/[0.05] text-stone-500"
                          }`}
                        >
                          {curStep > 3 ? <FontAwesomeIcon icon={faCheck} /> : <FontAwesomeIcon icon={faStore} />}
                        </div>
                        <span
                          className={`mt-2 text-xs font-semibold ${
                            curStep === 3 ? "text-sky-400 font-bold" : curStep > 3 ? "text-emerald-400" : "text-stone-500"
                          }`}
                        >
                          3. Sẵn Sàng Trả
                        </span>
                      </div>

                      <div className="flex flex-col items-center">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            curStep >= 4
                              ? "bg-emerald-500 text-black ring-2 ring-emerald-400"
                              : "bg-white/[0.05] text-stone-500"
                          }`}
                        >
                          {curStep >= 4 ? <FontAwesomeIcon icon={faCircleCheck} /> : <FontAwesomeIcon icon={faCrown} />}
                        </div>
                        <span
                          className={`mt-2 text-xs font-semibold ${
                            curStep >= 4 ? "text-emerald-400 font-bold" : "text-stone-500"
                          }`}
                        >
                          4. Khách Đã Nhận
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="text-xs space-y-2">
                    <div className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider">
                      Hạng Mục Tiếp Nhận:
                    </div>
                    <div className="space-y-1.5">
                      {ticket.items?.map((it: any, i: number) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-[#f7f4ec]/70 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.05]"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[#16201a] dark:text-white">{it.serviceName}</span>
                            {it.itemType === "warranty" ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                🛡️ Hãng Bảo Hành (0₫)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-700/50 text-[#3a463f] dark:text-stone-300">
                                🔧 Dịch Vụ Có Phí
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[#16201a] dark:text-white font-semibold">
                            {it.itemType === "warranty"
                              ? "0 ₫"
                              : Number(it.finalAmount || 0).toLocaleString("vi-VN") + " ₫"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Link to login or account */}
                  <div className="pt-2 flex justify-end">
                    <Link
                      href="/account/warranties"
                      className="text-xs font-semibold text-[#9a761c] dark:text-[#d4af37] hover:underline flex items-center gap-1.5"
                    >
                      <span>Xem toàn bộ chi tiết trong Trung Tâm Bảo Hành</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search Results Display (Multiple Cards in Full) */}
      {hasSearched && searchedList.length > 0 && (
        <div className="space-y-6 mb-16 animate-fadeIn">
          <div className="flex items-center justify-between pb-3 border-b border-[#d4af37]/30">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faCheck} className="text-emerald-700 dark:text-emerald-400" />
              <h3 className="font-serif text-lg text-[#16201a] dark:text-white font-normal">
                Kết Quả Tìm Thấy: <span className="text-[#9a761c] dark:text-[#d4af37] font-mono font-bold">{searchedList.length}</span> Thẻ Bảo Hành
              </h3>
            </div>
            <button
              onClick={() => {
                setSearchedList([]);
                setHasSearched(false);
                setInputCode("");
              }}
              className="text-xs font-mono text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white"
            >
              Thu gọn tìm kiếm ✕
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {searchedList.map((card, idx) => (
              <WarrantyCardItem key={idx} card={card} />
            ))}
          </div>
        </div>
      )}

      {/* Authenticated User's Collection: Auto Display All Owned Cards in Full */}
      {isAuthenticated && (
        <div className="space-y-6 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-[#faf8f3] via-[#f4efe4] to-[#ece6d8] dark:from-[#0d1a13] dark:via-[#09130e] dark:to-black border border-[#d4af37]/35 shadow-xl">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#7a5d17] text-black flex items-center justify-center font-bold text-lg shadow-md shrink-0">
                <FontAwesomeIcon icon={faAward} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase text-[#9a761c] dark:text-[#d4af37] font-semibold tracking-wider">
                    BẢO TỒN ĐỘC QUYỀN
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {myWarranties.length} Kiệt Tác
                  </span>
                </div>
                <h2 className="font-serif text-lg sm:text-xl text-[#16201a] dark:text-white font-normal mt-0.5">
                  Bộ Sưu Tập Thẻ Bảo Hành Của Quý Khách ({user?.name})
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={fetchMyWarranties}
                disabled={loadingMyCards}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#3a463f] dark:text-stone-300 hover:text-[#d4af37] flex items-center gap-2 transition-all cursor-pointer"
              >
                <FontAwesomeIcon icon={faRotateRight} className={loadingMyCards ? "fa-spin" : ""} />
                <span>Cập Nhật Thẻ</span>
              </button>
              <Link
                href="/account/warranties"
                className="px-4 py-2 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/40 text-xs font-mono text-[#9a761c] dark:text-[#d4af37] font-semibold transition-all flex items-center gap-2 cursor-pointer"
              >
                <span>Vào Sổ Thẻ Chi Tiết →</span>
              </Link>
            </div>
          </div>

          {loadingMyCards ? (
            <div className="p-16 text-center text-[#5a665e] dark:text-stone-400 flex flex-col items-center justify-center gap-3">
              <FontAwesomeIcon icon={faRotateRight} className="fa-spin text-3xl text-[#9a761c] dark:text-[#d4af37]" />
              <p className="text-xs uppercase tracking-widest text-[#9a761c] dark:text-[#d4af37]">Đang truy xuất toàn bộ thẻ bảo hành...</p>
            </div>
          ) : myWarranties.length === 0 ? (
            <div className="p-12 rounded-3xl bg-[#f3efe6]/80 dark:bg-black/40 border border-dashed border-black/[0.08] dark:border-white/[0.08] text-center flex flex-col items-center justify-center gap-3">
              <FontAwesomeIcon icon={faShieldHalved} className="text-2xl text-[#5a665e]/80 dark:text-stone-500" />
              <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light">
                Quý Khách chưa có thẻ bảo hành nào được kích hoạt trong tài khoản này.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {myWarranties.map((card, idx) => (
                <WarrantyCardItem key={idx} card={card} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Guide Cards (Only for Guest who hasn't searched yet) */}
      {!isAuthenticated && !hasSearched && (
        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-5 mt-10">
          <div className="p-6 rounded-2xl bg-card border border-border/40 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
              <FontAwesomeIcon icon={faShieldHalved} className="w-4 h-4" />
            </div>
            <h4 className="font-serif text-sm font-medium text-foreground mb-1">
              Bảo Hành Toàn Diện
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Toàn bộ cỗ máy xuất xưởng đều được bảo hành chính hãng chuẩn Thụy Sĩ theo thời hạn quy định.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-card border border-border/40 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
              <FontAwesomeIcon icon={faQrcode} className="w-4 h-4" />
            </div>
            <h4 className="font-serif text-sm font-medium text-foreground mb-1">
              Định Danh Serial Độc Bản
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Mỗi cỗ máy sở hữu một số Serial duy nhất được lưu trữ vĩnh viễn trên cơ sở dữ liệu.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-card border border-border/40 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
              <FontAwesomeIcon icon={faCertificate} className="w-4 h-4" />
            </div>
            <h4 className="font-serif text-sm font-medium text-foreground mb-1">
              Tra Cứu Nhanh Chóng
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Nhập mã thẻ hoặc số Serial vào ô tìm kiếm phía trên để kiểm tra tình trạng hiệu lực tức thì.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WarrantyLookupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] font-mono text-xs">
          <span>Đang truy xuất dữ liệu bảo hành cỗ máy...</span>
        </div>
      }
    >
      <WarrantyLookupContent />
    </Suspense>
  );
}

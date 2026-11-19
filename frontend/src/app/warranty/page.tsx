"use client";

import React, { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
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

function mapWarrantyToData(data: any, fallbackTarget?: string): WarrantyData {
  const productInfo = data.serialNumber?.variant?.product || {};
  const variantInfo = data.serialNumber?.variant || {};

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
      variantInfo.imageUrl ||
      productInfo.imageUrl ||
      "/images/watches/submariner.png",
    customerName: data.user?.name || "Khách Hàng Danh Dự",
    purchaseDate: data.startDate
      ? new Date(data.startDate).toLocaleDateString("vi-VN")
      : "Chính Hãng",
    expiryDate: data.ngayHetBaoHanh
      ? new Date(data.ngayHetBaoHanh).toLocaleDateString("vi-VN")
      : "5 Năm Toàn Cầu",
    status: data.status || "active",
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
  const isActive = card.status === "active";
  const isPending = card.status === "pending_activation";

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#0a1811] via-[#08120c] to-[#040806] border border-[#d4af37]/45 p-6 sm:p-8 shadow-2xl text-white relative overflow-hidden flex flex-col justify-between">
      <div className="absolute top-0 right-0 w-72 h-72 bg-[#d4af37]/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

      {/* Header Info */}
      <div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-white/[0.08] gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#8c6a21] text-black flex items-center justify-center font-bold text-base font-serif shadow-lg shadow-[#d4af37]/20 shrink-0">
              <FontAwesomeIcon icon={faShieldHalved} className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#d4af37] block">
                CHỨNG THỰC BẢO HÀNH CHÍNH HÃNG
              </span>
              <h3 className="font-serif text-lg sm:text-xl font-normal text-white">
                {card.brand} International Guarantee
              </h3>
            </div>
          </div>

          <div>
            {isActive ? (
              <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-3.5 py-1.5 rounded-full border border-emerald-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faCircleCheck} className="w-3.5 h-3.5" />
                <span>Bảo Hành Hiệu Lực</span>
              </span>
            ) : isPending ? (
              <span className="text-xs font-mono text-amber-300 bg-amber-500/15 px-3.5 py-1.5 rounded-full border border-amber-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faClock} className="w-3.5 h-3.5" />
                <span>Chờ Kích Hoạt</span>
              </span>
            ) : (
              <span className="text-xs font-mono text-red-400 bg-red-500/10 px-3.5 py-1.5 rounded-full border border-red-500/40 uppercase tracking-wider font-semibold flex items-center gap-1.5 w-fit">
                <FontAwesomeIcon icon={faCircleExclamation} className="w-3.5 h-3.5" />
                <span>Hết Hạn Bảo Hành</span>
              </span>
            )}
          </div>
        </div>

        {/* Watch Details & Specs */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 py-6 items-center border-b border-white/[0.08]">
          <div className="md:col-span-4 flex flex-col items-center">
            <div className="relative w-40 h-40 rounded-2xl bg-black/40 border border-white/[0.08] overflow-hidden p-2 shadow-inner">
              <Image
                src={card.image}
                alt={card.watchName}
                fill
                className="object-contain p-2"
              />
            </div>
            <div className="mt-3 text-center">
              <span className="text-[10px] font-mono uppercase text-[#d4af37]">
                {card.brand}
              </span>
              <h4 className="font-serif text-sm font-medium text-white line-clamp-1">
                {card.watchName}
              </h4>
            </div>
          </div>

          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Số Serial Máy Độc Bản</span>
              <strong className="text-[#d4af37] text-sm tracking-wider mt-0.5 block truncate">
                {card.serialNumber}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Mã Thẻ Điện Tử</span>
              <strong className="text-white text-xs tracking-wider mt-0.5 block truncate">
                {card.cardCode}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Chủ Sở Hữu Đăng Ký</span>
              <strong className="text-white text-xs font-serif mt-0.5 block truncate">
                {card.customerName}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Boutique Bàn Giao</span>
              <strong className="text-white/90 text-xs mt-0.5 block truncate">
                {card.boutique}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Ngày Kích Hoạt</span>
              <strong className="text-white mt-0.5 block">
                {card.purchaseDate}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <span className="text-[10px] text-white/50 uppercase block">Thời Hạn Bảo Hành</span>
              <strong className="text-emerald-400 mt-0.5 block">
                Đến {card.expiryDate}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info & Actions */}
      <div className="relative z-10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <span className="text-white/50 flex items-center gap-1.5 text-[11px]">
          <FontAwesomeIcon icon={faQrcode} className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>Bảo mật Blockchain SHA-256</span>
        </span>

        <Link
          href="/services"
          className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-[#d4af37] hover:text-black text-white text-xs font-mono font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer w-fit"
        >
          <FontAwesomeIcon icon={faWrench} className="w-3 h-3" />
          <span>Đặt Lịch Bảo Dưỡng</span>
        </Link>
      </div>
    </div>
  );
}

function WarrantyLookupContent() {
  const searchParams = useSearchParams();
  const initialSerial = searchParams.get("serial") || "";
  const { user, isAuthenticated, openAuthModal } = useAuth();

  const [inputCode, setInputCode] = useState(initialSerial);
  const [searchedList, setSearchedList] = useState<WarrantyData[]>([]);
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
        setMyWarranties(data.map((item: any) => mapWarrantyToData(item)));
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

    try {
      const res = await apiClient.get(`/warranties/check/${encodeURIComponent(target)}`);
      const data = res.data?.data;

      if (data) {
        const rawList = Array.isArray(data) ? data : [data];
        if (rawList.length > 0) {
          const mappedList = rawList.map((item: any) => mapWarrantyToData(item, target));
          setSearchedList(mappedList);
          setHasSearched(true);
        } else {
          setSearchedList([]);
          setErrorMessage(
            `Không tìm thấy dữ liệu bảo hành cho '${target}'. Quý khách vui lòng kiểm tra lại.`
          );
          setHasSearched(true);
        }
      } else {
        setSearchedList([]);
        setErrorMessage(
          `Không tìm thấy dữ liệu bảo hành cho '${target}'. Quý khách vui lòng kiểm tra lại.`
        );
        setHasSearched(true);
      }
    } catch (err: any) {
      setSearchedList([]);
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
        <span className="text-[10px] font-mono tracking-[0.3em] uppercase text-[#d4af37] block">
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
          <div className="pl-5 text-[#d4af37]">
            <FontAwesomeIcon icon={faMagnifyingGlass} className="w-4 h-4" />
          </div>
          <input
            type="text"
            placeholder="Nhập số Serial, mã thẻ, mã đơn (ORD-...) hoặc Số Điện Thoại..."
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
          * Gõ bất kỳ: Số Serial máy, Mã thẻ, Mã đơn hàng hoặc Số điện thoại mua hàng để tìm full thẻ.
        </p>
      </div>

      {/* Guest Invitation to Log In for Full Auto Display */}
      {!isAuthenticated && (
        <div className="max-w-3xl mx-auto mb-10 p-5 rounded-2xl bg-gradient-to-r from-[#0d1a13] to-black border border-[#d4af37]/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 text-[#d4af37] flex items-center justify-center shrink-0">
              <FontAwesomeIcon icon={faCrown} />
            </div>
            <div>
              <h4 className="text-sm font-serif text-white font-normal">Quý Khách Đã Mua Hàng Tại BRU_WATCH?</h4>
              <p className="text-xs text-stone-400 font-light mt-0.5">
                Đăng nhập tài khoản để xem <strong className="text-[#d4af37]">toàn bộ các thẻ bảo hành</strong> mà không cần phải gõ số Serial.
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
      {hasSearched && searchedList.length === 0 && errorMessage && (
        <div className="max-w-2xl mx-auto mb-10 p-6 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-center animate-fadeIn">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-500/10 text-amber-400 mb-3">
            <FontAwesomeIcon icon={faCircleExclamation} className="w-5 h-5" />
          </div>
          <h3 className="font-serif text-base text-foreground font-medium mb-1">
            Không Tìm Thấy Thông Tin Bảo Hành
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {errorMessage}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground/80 mt-3">
            Nếu Quý khách vừa nhận bàn giao đồng hồ, vui lòng liên hệ chuyên viên để được kích hoạt bảo hành điện tử trên hệ thống.
          </p>
        </div>
      )}

      {/* Search Results Display (Multiple Cards in Full) */}
      {hasSearched && searchedList.length > 0 && (
        <div className="space-y-6 mb-16 animate-fadeIn">
          <div className="flex items-center justify-between pb-3 border-b border-[#d4af37]/30">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faCheck} className="text-emerald-400" />
              <h3 className="font-serif text-lg text-white font-normal">
                Kết Quả Tìm Thấy: <span className="text-[#d4af37] font-mono font-bold">{searchedList.length}</span> Thẻ Bảo Hành
              </h3>
            </div>
            <button
              onClick={() => {
                setSearchedList([]);
                setHasSearched(false);
                setInputCode("");
              }}
              className="text-xs font-mono text-stone-400 hover:text-white"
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-gradient-to-r from-[#0d1a13] via-[#09130e] to-black border border-[#d4af37]/35 shadow-xl">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#7a5d17] text-black flex items-center justify-center font-bold text-lg shadow-md shrink-0">
                <FontAwesomeIcon icon={faAward} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase text-[#d4af37] font-semibold tracking-wider">
                    BẢO TỒN ĐỘC QUYỀN
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {myWarranties.length} Kiệt Tác
                  </span>
                </div>
                <h2 className="font-serif text-lg sm:text-xl text-white font-normal mt-0.5">
                  Bộ Sưu Tập Thẻ Bảo Hành Của Quý Khách ({user?.name})
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={fetchMyWarranties}
                disabled={loadingMyCards}
                className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-mono text-stone-300 hover:text-[#d4af37] flex items-center gap-2 transition-all cursor-pointer"
              >
                <FontAwesomeIcon icon={faRotateRight} className={loadingMyCards ? "fa-spin" : ""} />
                <span>Cập Nhật Thẻ</span>
              </button>
              <Link
                href="/account/warranties"
                className="px-4 py-2 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/40 text-xs font-mono text-[#d4af37] font-semibold transition-all flex items-center gap-2 cursor-pointer"
              >
                <span>Vào Sổ Thẻ Chi Tiết →</span>
              </Link>
            </div>
          </div>

          {loadingMyCards ? (
            <div className="p-16 text-center text-stone-400 flex flex-col items-center justify-center gap-3">
              <FontAwesomeIcon icon={faRotateRight} className="fa-spin text-3xl text-[#d4af37]" />
              <p className="text-xs uppercase tracking-widest text-[#d4af37]">Đang truy xuất toàn bộ thẻ bảo hành...</p>
            </div>
          ) : myWarranties.length === 0 ? (
            <div className="p-12 rounded-3xl bg-black/40 border border-dashed border-white/[0.08] text-center flex flex-col items-center justify-center gap-3">
              <FontAwesomeIcon icon={faShieldHalved} className="text-2xl text-stone-500" />
              <p className="text-xs text-stone-400 font-light">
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
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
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
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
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
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#d4af37] flex items-center justify-center mx-auto mb-3 text-sm">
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
        <div className="min-h-screen bg-background flex items-center justify-center text-[#d4af37] font-mono text-xs">
          <span>Đang truy xuất dữ liệu bảo hành cỗ máy...</span>
        </div>
      }
    >
      <WarrantyLookupContent />
    </Suspense>
  );
}

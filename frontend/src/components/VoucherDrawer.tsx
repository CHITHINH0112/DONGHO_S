"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faTicket,
  faXmark,
  faCheck,
  faWandMagicSparkles,
  faClock,
  faCrown,
  faGem,
  faTag,
  faShieldHalved,
  faArrowRight,
  faCircleExclamation,
  faGift,
  faStore,
  faGlobe,
  faPlus,
  faTrashCan,
} from "@fortawesome/free-solid-svg-icons";
import apiClient from "@/lib/axios";

interface WalletVoucher {
  userVoucherId: number;
  voucherId: number;
  code: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount: number | null;
  startDate: string;
  endDate: string;
  applicableChannel: "online" | "offline" | "all";
  requiredTierName: string;
  isApplicable: boolean;
  inapplicableReason: string;
  estimatedDiscount: number;
  savedAt: string;
}

interface PublicVoucher {
  id: number;
  code: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount: number | null;
  startDate: string;
  endDate: string;
  applicableChannel: "online" | "offline" | "all";
  usageLimit: number;
  usedCount: number;
  remainingCount: number | null;
  requiredTierName: string;
  requiredTierId: number;
  isExpired: boolean;
  isOut: boolean;
  isSaved: boolean;
  canClaim: boolean;
}

export default function VoucherDrawer() {
  const {
    isVoucherDrawerOpen,
    setIsVoucherDrawerOpen,
    appliedVoucher,
    applyVoucher,
    removeVoucher,
    subtotalVND,
    subtotalUSD,
    formatPrice,
    showToast,
    refreshVouchersCount,
  } = useCart();

  const { user, isAuthenticated, openAuthModal } = useAuth();

  const [activeTab, setActiveTab] = useState<"wallet" | "hunt">("wallet");
  const [walletVouchers, setWalletVouchers] = useState<WalletVoucher[]>([]);
  const [publicVouchers, setPublicVouchers] = useState<PublicVoucher[]>([]);
  const [loading, setLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [customInputCode, setCustomInputCode] = useState("");
  const [applyingCode, setApplyingCode] = useState(false);

  // Load vouchers when drawer opens
  const fetchVouchers = useCallback(async () => {
    setLoading(true);
    try {
      if (isAuthenticated) {
        const [walletRes, publicRes] = await Promise.all([
          apiClient
            .get(`/vouchers/my-wallet?channel=online&subtotal=${subtotalVND}`)
            .catch(() => ({ data: { data: [] } })),
          apiClient.get("/vouchers/public").catch(() => ({ data: { data: [] } })),
        ]);
        setWalletVouchers(walletRes.data?.data || []);
        setPublicVouchers(publicRes.data?.data || []);
      } else {
        const publicRes = await apiClient
          .get("/vouchers/public")
          .catch(() => ({ data: { data: [] } }));
        setWalletVouchers([]);
        setPublicVouchers(publicRes.data?.data || []);
      }
    } catch (err) {
      console.error("Lỗi tải danh sách voucher:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, subtotalVND]);

  useEffect(() => {
    if (isVoucherDrawerOpen) {
      fetchVouchers();
    }
  }, [isVoucherDrawerOpen, fetchVouchers]);

  if (!isVoucherDrawerOpen) return null;

  const handleClose = () => {
    watchAudio.click();
    setIsVoucherDrawerOpen(false);
  };

  // Claim voucher into personal wallet
  const handleClaim = async (v: PublicVoucher) => {
    if (!isAuthenticated) {
      watchAudio.click();
      showToast("Quý khách vui lòng đăng nhập để lưu mã đặc quyền vào ví cá nhân.");
      openAuthModal("login");
      return;
    }
    setClaimingId(v.id);
    try {
      const res = await apiClient.post("/vouchers/claim", { voucherId: v.id });
      watchAudio.chime();
      showToast(res.data?.message || `Đã lưu mã "${v.code}" vào ví cá nhân!`);
      await fetchVouchers();
      await refreshVouchersCount();
    } catch (err: any) {
      const msg = err.response?.data?.message || "Không thể thu thập mã giảm giá lúc này.";
      showToast(msg);
    } finally {
      setClaimingId(null);
    }
  };

  // Apply voucher by manual code input
  const handleApplyCustomCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = customInputCode.trim().toUpperCase();
    if (!cleanCode) return;

    setApplyingCode(true);
    try {
      // Find in wallet or public first
      const foundInWallet = walletVouchers.find(
        (v) => v.code.toUpperCase() === cleanCode
      );
      if (foundInWallet) {
        if (!foundInWallet.isApplicable && subtotalVND < foundInWallet.minOrderValue) {
          showToast(
            `Đơn hàng cần đạt tối thiểu ${Number(
              foundInWallet.minOrderValue
            ).toLocaleString("vi-VN")}₫ để áp dụng.`
          );
          setApplyingCode(false);
          return;
        }
        applyVoucher(foundInWallet);
        setCustomInputCode("");
        setApplyingCode(false);
        return;
      }

      // Check with backend validate API
      const valRes = await apiClient.post("/vouchers/validate", {
        voucherCode: cleanCode,
        subtotal: subtotalVND,
        channel: "online",
      });

      if (valRes.data?.data) {
        applyVoucher(valRes.data.data.voucher || valRes.data.data);
        setCustomInputCode("");
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        "Mã ưu đãi không hợp lệ, đã hết hạn hoặc chưa đạt điều kiện đơn hàng.";
      showToast(msg);
    } finally {
      setApplyingCode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/55 dark:bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white/95 dark:bg-[#09130e]/95 border-l border-[#d4af37]/25 shadow-2xl flex flex-col justify-between text-[#16201a] dark:text-white backdrop-blur-2xl">
          {/* Top Header */}
          <div className="p-6 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#d4af37]/20 to-[#006039]/15 dark:to-[#006039]/40 border border-[#d4af37]/40 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center shadow-lg shadow-[#d4af37]/10">
                <FontAwesomeIcon icon={faTicket} className="w-5 h-5 text-[#9a761c] dark:text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-medium dark:font-normal text-[#16201a] dark:text-white">
                  Giỏ Voucher Của Quý Khách
                </h3>
                <span className="text-xs font-mono text-[#5a665e] dark:text-white/50 font-light">
                  Đặc quyền ưu đãi & Khuyến mãi Haute Horlogerie
                </span>
              </div>
            </div>
            <button
              onClick={handleClose}
              className="w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-white/70 hover:text-[#16201a] dark:hover:text-white transition-all cursor-pointer"
              title="Đóng giỏ voucher"
            >
              <FontAwesomeIcon icon={faXmark} className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Code Input Box */}
          <div className="px-6 pt-5 pb-3">
            <form onSubmit={handleApplyCustomCode} className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Nhập mã ưu đãi (ví dụ: BRU2026)..."
                  value={customInputCode}
                  onChange={(e) => setCustomInputCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.1] dark:border-white/[0.1] focus:border-[#d4af37] text-xs font-mono text-[#16201a] dark:text-white placeholder-[#5a665e]/60 dark:placeholder-white/40 focus:outline-none transition-colors uppercase tracking-wider"
                />
              </div>
              <button
                type="submit"
                disabled={!customInputCode.trim() || applyingCode}
                className="px-5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#b8952b] text-black font-mono font-semibold text-xs transition-all uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                {applyingCode ? "Đang xử lý..." : "Áp Dụng"}
              </button>
            </form>
          </div>

          {/* Currently Applied Voucher Banner */}
          {appliedVoucher && (
            <div className="mx-6 p-3.5 rounded-2xl bg-gradient-to-r from-[#006039]/10 dark:from-[#006039]/25 to-[#d4af37]/10 border border-[#006039]/40 dark:border-[#006039]/60 flex items-center justify-between animate-fadeIn">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#006039]/15 dark:bg-[#006039]/40 border border-[#006039]/35 dark:border-[#006039]/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                  <FontAwesomeIcon icon={faCheck} className="text-sm" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#9a761c] dark:text-[#d4af37]">
                      {appliedVoucher.code}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                      Đang áp dụng
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#5a665e] dark:text-white/70 mt-0.5">
                    Đã giảm trừ:{" "}
                    <strong className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatPrice(0, appliedVoucher.discountAmount)}
                    </strong>
                  </div>
                </div>
              </div>
              <button
                onClick={removeVoucher}
                className="text-xs font-mono text-[#5a665e] dark:text-white/50 hover:text-rose-500 dark:hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="Gỡ mã giảm giá này"
              >
                <FontAwesomeIcon icon={faTrashCan} className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Subtotal Indicator */}
          <div className="px-6 py-2.5 flex items-center justify-between text-xs font-mono text-[#5a665e] dark:text-white/50 border-b border-black/[0.05] dark:border-white/[0.04]">
            <span>Giá trị đơn hiện tại:</span>
            <span className="text-[#16201a] dark:text-stone-200 font-semibold">
              {formatPrice(subtotalUSD, subtotalVND)}
            </span>
          </div>

          {/* Navigation Tabs */}
          <div className="px-6 pt-3 flex border-b border-black/[0.06] dark:border-white/[0.08] gap-4 text-xs font-mono">
            <button
              onClick={() => {
                watchAudio.tick();
                setActiveTab("wallet");
              }}
              className={`pb-3 font-semibold uppercase tracking-wider relative transition-colors cursor-pointer ${
                activeTab === "wallet"
                  ? "text-[#9a761c] dark:text-[#d4af37]"
                  : "text-[#5a665e] dark:text-white/50 hover:text-[#16201a] dark:hover:text-white"
              }`}
            >
              <span>Ví Voucher Của Tôi</span>
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-[10px] font-normal">
                {walletVouchers.length}
              </span>
              {activeTab === "wallet" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d4af37] rounded-full" />
              )}
            </button>

            <button
              onClick={() => {
                watchAudio.tick();
                setActiveTab("hunt");
              }}
              className={`pb-3 font-semibold uppercase tracking-wider relative transition-colors cursor-pointer ${
                activeTab === "hunt"
                  ? "text-[#9a761c] dark:text-[#d4af37]"
                  : "text-[#5a665e] dark:text-white/50 hover:text-[#16201a] dark:hover:text-white"
              }`}
            >
              <span>Săn Mã Đặc Quyền</span>
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-[10px] font-normal">
                {publicVouchers.length}
              </span>
              {activeTab === "hunt" && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#d4af37] rounded-full" />
              )}
            </button>
          </div>

          {/* Tab Content List */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {loading ? (
              <div className="py-20 text-center flex flex-col items-center">
                <div className="w-10 h-10 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin mb-3" />
                <span className="text-xs font-mono text-[#5a665e] dark:text-white/50">
                  Đang đồng bộ Giỏ Voucher bảo mật...
                </span>
              </div>
            ) : activeTab === "wallet" ? (
              /* TAB 1: WALLET */
              !isAuthenticated ? (
                /* Unauthenticated prompt */
                <div className="py-12 px-6 rounded-3xl bg-[#f7f4ec] dark:bg-white/[0.02] border border-[#d4af37]/20 dark:border-white/[0.08] text-center flex flex-col items-center">
                  <div className="w-14 h-14 rounded-2xl bg-[#006039]/10 dark:bg-[#006039]/20 border border-[#006039]/25 dark:border-[#006039]/40 flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] mb-4">
                    <FontAwesomeIcon icon={faCrown} className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base font-medium dark:font-normal text-[#16201a] dark:text-white mb-1.5">
                    Đặc Quyền Thành Viên BRU_WATCH
                  </h4>
                  <p className="text-xs text-[#5a665e] dark:text-white/60 font-light leading-relaxed max-w-xs mb-6">
                    Đăng nhập để xem toàn bộ Thẻ Voucher cá nhân, thăng hạng tích lũy VIP và áp dụng mã giảm giá độc quyền.
                  </p>
                  <button
                    onClick={() => {
                      watchAudio.click();
                      openAuthModal("login");
                    }}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black font-mono text-xs font-bold uppercase tracking-wider shadow-lg transition-all cursor-pointer"
                  >
                    Đăng Nhập Ngay
                  </button>
                  <button
                    onClick={() => setActiveTab("hunt")}
                    className="mt-3 text-xs font-mono text-[#9a761c] dark:text-[#d4af37] hover:underline"
                  >
                    Hoặc khám phá mã công khai →
                  </button>
                </div>
              ) : walletVouchers.length === 0 ? (
                /* Empty Wallet */
                <div className="py-16 text-center flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-white/40 mb-3">
                    <FontAwesomeIcon icon={faTicket} className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base font-medium dark:font-normal text-[#16201a] dark:text-white mb-1">
                    Ví Voucher Đang Trống
                  </h4>
                  <p className="text-xs text-[#5a665e] dark:text-white/50 max-w-xs font-light mb-6">
                    Quý khách chưa lưu mã giảm giá nào vào ví. Hãy chuyển sang mục Săn Mã để lưu ngay.
                  </p>
                  <button
                    onClick={() => setActiveTab("hunt")}
                    className="px-6 py-2.5 rounded-full bg-[#d4af37] hover:bg-[#b8952b] text-black font-mono text-xs font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer"
                  >
                    Săn Mã Ngay
                  </button>
                </div>
              ) : (
                /* Wallet Voucher Cards */
                walletVouchers.map((v) => {
                  const isCurrent = appliedVoucher?.voucherId === v.voucherId;
                  const isApplicable =
                    v.isApplicable && subtotalVND >= v.minOrderValue;

                  return (
                    <div
                      key={v.userVoucherId}
                      className={`relative rounded-2xl border p-4 transition-all duration-300 ${
                        isCurrent
                          ? "bg-[#006039]/10 dark:bg-[#006039]/20 border-emerald-500/60 shadow-lg shadow-emerald-950/10 dark:shadow-emerald-950/40"
                          : isApplicable
                          ? "bg-[#f7f4ec] dark:bg-white/[0.03] border-[#d4af37]/25 dark:border-white/[0.08] hover:border-[#d4af37]/50"
                          : "bg-black/[0.02] dark:bg-white/[0.01] border-black/[0.05] dark:border-white/[0.04] opacity-60"
                      }`}
                    >
                      {/* Top Row: Code & Badge */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold tracking-wider text-[#9a761c] dark:text-[#d4af37]">
                              {v.code}
                            </span>
                            {v.requiredTierName &&
                              v.requiredTierName !== "Tất cả thành viên" && (
                                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                  <FontAwesomeIcon icon={faCrown} className="text-[8px]" />
                                  <span>{v.requiredTierName}</span>
                                </span>
                              )}
                          </div>
                          <div className="text-xs font-serif font-medium dark:font-normal text-[#16201a] dark:text-white mt-1">
                            {v.discountType === "percent"
                              ? `Giảm ${v.discountValue}% trên tổng đơn`
                              : `Giảm ${formatPrice(0, v.discountValue)}`}
                            {v.maxDiscountAmount && v.discountType === "percent" && (
                              <span className="text-[#5a665e] dark:text-white/60 font-mono text-[11px] block">
                                (Tối đa {formatPrice(0, v.maxDiscountAmount)})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Discount Pill */}
                        <div className="px-2.5 py-1 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/35 text-[#9a761c] dark:text-[#d4af37] font-mono text-xs font-bold shrink-0">
                          {v.discountType === "percent"
                            ? `-${v.discountValue}%`
                            : `-${formatPrice(0, v.discountValue)}`}
                        </div>
                      </div>

                      {/* Conditions */}
                      <div className="space-y-1 text-[11px] font-mono text-[#5a665e] dark:text-white/50 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                        <div className="flex items-center justify-between">
                          <span>Đơn tối thiểu:</span>
                          <span className="text-[#16201a] dark:text-stone-300">
                            {formatPrice(0, v.minOrderValue)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Hạn dùng:</span>
                          <span className="flex items-center gap-1 text-[#16201a] dark:text-stone-300">
                            <FontAwesomeIcon icon={faClock} className="text-[10px] text-[#9a761c] dark:text-[#d4af37]" />
                            {new Date(v.endDate).toLocaleDateString("vi-VN")}
                          </span>
                        </div>
                      </div>

                      {/* Action Bar */}
                      <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                        {!isApplicable ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-rose-600 dark:text-rose-300/80">
                            <FontAwesomeIcon
                              icon={faCircleExclamation}
                              className="text-xs"
                            />
                            <span>
                              {v.inapplicableReason ||
                                `Cần mua thêm ${formatPrice(
                                  0,
                                  v.minOrderValue - subtotalVND
                                )}`}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-medium">
                            Khả dụng cho đơn hàng này
                          </span>
                        )}

                        {isCurrent ? (
                          <button
                            onClick={removeVoucher}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 dark:bg-emerald-500/20 hover:bg-rose-500/15 dark:hover:bg-rose-500/20 border border-emerald-500/40 hover:border-rose-500/40 text-emerald-700 dark:text-emerald-300 hover:text-rose-600 dark:hover:text-rose-300 font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <FontAwesomeIcon icon={faCheck} />
                            <span>Đã Chọn (Hủy)</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => applyVoucher(v)}
                            disabled={!isApplicable}
                            className={`px-4 py-1.5 rounded-lg font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                              isApplicable
                                ? "bg-[#d4af37] hover:bg-[#b8952b] text-black shadow-md shadow-[#d4af37]/20 active:scale-95"
                                : "bg-black/[0.05] dark:bg-white/[0.06] text-[#5a665e]/50 dark:text-white/30 cursor-not-allowed"
                            }`}
                          >
                            Áp Dụng
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              /* TAB 2: HUNT VOUCHERS (SĂN MÃ CÔNG KHAI) */
              publicVouchers.length === 0 ? (
                <div className="py-16 text-center flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full bg-black/[0.04] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-white/40 mb-3">
                    <FontAwesomeIcon icon={faGift} className="w-6 h-6" />
                  </div>
                  <h4 className="font-serif text-base font-medium dark:font-normal text-[#16201a] dark:text-white mb-1">
                    Chưa Có Mã Mới
                  </h4>
                  <p className="text-xs text-[#5a665e] dark:text-white/50 max-w-xs font-light">
                    Boutique hiện đang chuẩn bị các chiến dịch quà tặng tiếp theo. Quý khách vui lòng quay lại sau.
                  </p>
                </div>
              ) : (
                publicVouchers.map((pv) => {
                  const isClaiming = claimingId === pv.id;

                  return (
                    <div
                      key={pv.id}
                      className="rounded-2xl border border-[#d4af37]/25 dark:border-white/[0.08] bg-[#f7f4ec] dark:bg-white/[0.02] hover:border-[#d4af37]/50 p-4 transition-all duration-300 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold tracking-wider text-[#9a761c] dark:text-[#d4af37]">
                              {pv.code}
                            </span>
                            {pv.requiredTierName &&
                              pv.requiredTierName !== "Tất cả thành viên" && (
                                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                  <FontAwesomeIcon icon={faCrown} className="text-[8px]" />
                                  <span>{pv.requiredTierName}</span>
                                </span>
                              )}
                          </div>
                          <div className="text-xs font-serif font-medium dark:font-normal text-[#16201a] dark:text-white mt-1">
                            {pv.discountType === "percent"
                              ? `Giảm ${pv.discountValue}% trên tổng đơn`
                              : `Giảm ${formatPrice(0, pv.discountValue)}`}
                            {pv.maxDiscountAmount && pv.discountType === "percent" && (
                              <span className="text-[#5a665e] dark:text-white/60 font-mono text-[11px] block">
                                (Tối đa {formatPrice(0, pv.maxDiscountAmount)})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="px-2.5 py-1 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/35 text-[#9a761c] dark:text-[#d4af37] font-mono text-xs font-bold shrink-0">
                          {pv.discountType === "percent"
                            ? `-${pv.discountValue}%`
                            : `-${formatPrice(0, pv.discountValue)}`}
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px] font-mono text-[#5a665e] dark:text-white/50 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                        <div className="flex items-center justify-between">
                          <span>Đơn tối thiểu:</span>
                          <span className="text-[#16201a] dark:text-stone-300">
                            {formatPrice(0, pv.minOrderValue)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Hạn dùng:</span>
                          <span className="flex items-center gap-1 text-[#16201a] dark:text-stone-300">
                            <FontAwesomeIcon icon={faClock} className="text-[10px] text-[#9a761c] dark:text-[#d4af37]" />
                            {new Date(pv.endDate).toLocaleDateString("vi-VN")}
                          </span>
                        </div>
                        {pv.remainingCount !== null && (
                          <div className="flex items-center justify-between">
                            <span>Lượt còn lại:</span>
                            <span className="text-[#9a761c] dark:text-[#d4af37] font-semibold">
                              {pv.remainingCount} lượt
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                        <span className="text-[10px] font-mono text-[#5a665e] dark:text-white/40">
                          {pv.applicableChannel === "online"
                            ? "Áp dụng Online"
                            : "Áp dụng Toàn hệ thống"}
                        </span>

                        {pv.isSaved ? (
                          <span className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-mono text-xs font-semibold flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faCheck} className="text-xs" />
                            <span>Đã Trong Ví</span>
                          </span>
                        ) : pv.canClaim ? (
                          <button
                            onClick={() => handleClaim(pv)}
                            disabled={isClaiming}
                            className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black font-mono text-xs font-bold uppercase tracking-wider shadow-md hover:scale-102 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <FontAwesomeIcon icon={faPlus} className="text-xs" />
                            <span>
                              {isClaiming ? "Đang lưu..." : "Lưu Vào Ví"}
                            </span>
                          </button>
                        ) : (
                          <span className="px-3 py-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.05] text-[#5a665e]/60 dark:text-white/40 font-mono text-xs">
                            Hết lượt
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            )}
          </div>

          {/* Drawer Footer & Direct Account Navigation */}
          <div className="p-6 border-t border-black/[0.06] dark:border-white/[0.06] bg-[#f3efe6]/80 dark:bg-black/40 space-y-3">
            <Link
              href="/account/vouchers"
              onClick={() => {
                watchAudio.click();
                setIsVoucherDrawerOpen(false);
              }}
              className="w-full py-3 rounded-xl bg-white dark:bg-white/[0.04] hover:bg-[#f7f4ec] dark:hover:bg-white/[0.08] border border-black/[0.1] dark:border-white/[0.08] text-[#16201a] dark:text-stone-300 hover:text-black dark:hover:text-white font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer text-center"
            >
              <FontAwesomeIcon icon={faShieldHalved} className="text-[#9a761c] dark:text-[#d4af37]" />
              <span>Xem Ví Voucher Chi Tiết & Hạng VIP</span>
              <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

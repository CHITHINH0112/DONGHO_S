"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AccountNav from "@/components/AccountNav";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faTicket,
  faCrown,
  faWandMagicSparkles,
  faCheck,
  faCopy,
  faArrowRight,
  faClock,
  faStore,
  faGlobe,
  faCoins,
  faArrowTrendUp,
  faShieldHalved,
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

interface MemberTier {
  id: number;
  name: string;
  minSpending: number;
  discountPercent: number;
}

export default function AccountVouchersPage() {
  const { user } = useAuth();
  const { showToast, refreshVouchersCount } = useCart();

  const [activeTab, setActiveTab] = useState<"wallet" | "hunt">("wallet");
  const [walletVouchers, setWalletVouchers] = useState<WalletVoucher[]>([]);
  const [publicVouchers, setPublicVouchers] = useState<PublicVoucher[]>([]);
  const [tiers, setTiers] = useState<MemberTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<number | null>(null);

  // Fetch Wallet & Public Vouchers
  const loadData = async () => {
    setLoading(true);
    try {
      const [walletRes, publicRes, tiersRes] = await Promise.all([
        apiClient.get("/vouchers/my-wallet").catch(() => ({ data: { data: [] } })),
        apiClient.get("/vouchers/public").catch(() => ({ data: { data: [] } })),
        apiClient.get("/member-tiers").catch(() => ({ data: { data: [] } })),
      ]);

      if (walletRes.data?.data) {
        setWalletVouchers(walletRes.data.data);
      }
      if (publicRes.data?.data) {
        setPublicVouchers(publicRes.data.data);
      }
      if (tiersRes.data?.data) {
        setTiers(tiersRes.data.data);
      }
    } catch (err: any) {
      console.error("Lỗi tải ví voucher:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  // Handle Claim Voucher (FOR UPDATE protected in backend)
  const handleClaim = async (voucherId: number) => {
    setClaimingId(voucherId);
    watchAudio.tick();

    try {
      const res = await apiClient.post("/vouchers/claim", { voucherId });
      showToast(res.data?.message || "Đã lưu mã giảm giá vào ví thành công!");
      watchAudio.chime();
      await Promise.all([loadData(), refreshVouchersCount()]);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể lưu mã giảm giá này.");
    } finally {
      setClaimingId(null);
    }
  };

  // Copy Code to Clipboard
  const handleCopyCode = (code: string) => {
    watchAudio.click();
    navigator.clipboard.writeText(code);
    showToast(`Đã sao chép mã "${code}" vào bộ nhớ tạm!`);
  };

  const formatVND = (amount: number | string | null | undefined) => {
    if (!amount) return "0 ₫";
    return Number(amount).toLocaleString("vi-VN") + " ₫";
  };

  if (!user) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto">
        <AccountNav />
      </div>
    );
  }

  // Calculate CRM Tier Progress
  const currentSpending = user.spendingTotalVND || 0;
  const sortedTiers = [...tiers].sort((a, b) => Number(a.minSpending) - Number(b.minSpending));
  
  let currentTier = sortedTiers[0] || { name: "Thành viên Mới", minSpending: 0, discountPercent: 0 };
  let nextTier: MemberTier | null = null;

  for (let i = 0; i < sortedTiers.length; i++) {
    if (currentSpending >= Number(sortedTiers[i].minSpending)) {
      currentTier = sortedTiers[i];
      nextTier = sortedTiers[i + 1] || null;
    }
  }

  let progressPercent = 100;
  let remainingToNextTier = 0;
  if (nextTier) {
    const minCurrent = Number(currentTier.minSpending);
    const minNext = Number(nextTier.minSpending);
    remainingToNextTier = Math.max(0, minNext - currentSpending);
    progressPercent = Math.min(100, Math.round(((currentSpending - minCurrent) / (minNext - minCurrent)) * 100));
  }

  return (
    <div className="min-h-screen pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto">
      <AccountNav />

      <div className="space-y-8">
        {/* CRM Loyalty & Rank-up Overview Card */}
        <div className="rounded-3xl bg-white dark:bg-gradient-to-br dark:from-[#0c130e] dark:via-[#101b13] dark:to-[#0a0f0b] border border-[#d4af37]/30 p-6 sm:p-8 shadow-xl dark:shadow-2xl relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#9a761c] dark:text-[#d4af37] font-mono">
                <FontAwesomeIcon icon={faCrown} />
                <span>Đặc Quyền Hội Viên CRM</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-light text-[#16201a] dark:text-white">
                Hạng Hiện Tại: <span className="text-[#9a761c] dark:text-[#d4af37] font-normal">{currentTier.name}</span>
              </h2>
              <p className="text-xs text-[#5a665e] dark:text-stone-300 font-light max-w-xl leading-relaxed">
                Chiết khấu mặc định{" "}
                <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">
                  {Number(currentTier.discountPercent)}%
                </span>{" "}
                trên mọi đơn hàng. Doanh số được tích lũy tự động khi đơn hàng bàn giao thành công.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#f7f4ec] dark:bg-black/40 border border-black/[0.08] dark:border-white/[0.08] text-right shrink-0">
              <span className="text-[11px] text-[#5a665e] dark:text-stone-400 block font-mono">Tổng Chi Tiêu Tích Lũy</span>
              <span className="text-xl sm:text-2xl font-mono font-bold text-[#9a761c] dark:text-[#d4af37]">
                {formatVND(currentSpending)}
              </span>
            </div>
          </div>

          {/* Rank Progress Bar */}
          {nextTier && (
            <div className="mt-6 pt-6 border-t border-black/[0.08] dark:border-white/[0.08] space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#5a665e] dark:text-stone-300">
                  Tiến độ thăng hạng <span className="text-[#9a761c] dark:text-[#d4af37] font-medium">{nextTier.name}</span>:
                </span>
                <span className="font-mono text-[#5a665e] dark:text-stone-400">
                  Cần thêm <span className="text-[#16201a] dark:text-white font-medium">{formatVND(remainingToNextTier)}</span> để đạt mốc{" "}
                  {formatVND(nextTier.minSpending)}
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.05] overflow-hidden border border-black/[0.08] dark:border-white/[0.08] p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#d4af37] via-[#e6c86e] to-[#d4af37] transition-all duration-700"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-black/[0.08] dark:border-white/[0.08] gap-8">
          <button
            onClick={() => setActiveTab("wallet")}
            className={`pb-3 text-xs tracking-wider uppercase font-medium transition-all relative flex items-center gap-2 cursor-pointer ${
              activeTab === "wallet" ? "text-[#9a761c] dark:text-[#d4af37]" : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-stone-200"
            }`}
          >
            <FontAwesomeIcon icon={faTicket} />
            Ví Voucher Của Tôi ({walletVouchers.length})
            {activeTab === "wallet" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#d4af37]" />
            )}
          </button>

          <button
            onClick={() => setActiveTab("hunt")}
            className={`pb-3 text-xs tracking-wider uppercase font-medium transition-all relative flex items-center gap-2 cursor-pointer ${
              activeTab === "hunt" ? "text-[#9a761c] dark:text-[#d4af37]" : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-stone-200"
            }`}
          >
            <FontAwesomeIcon icon={faWandMagicSparkles} />
            Săn Mã Khuyến Mãi ({publicVouchers.length})
            {activeTab === "hunt" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#d4af37]" />
            )}
          </button>
        </div>

        {/* =========================================================================
            TAB 1: VÍ VOUCHER CỦA TÔI
        ========================================================================= */}
        {activeTab === "wallet" && (
          <div className="space-y-6">
            {loading ? (
              <div className="py-16 text-center text-xs text-[#5a665e] dark:text-stone-500">
                Đang mở ví voucher bảo mật của Quý khách...
              </div>
            ) : walletVouchers.length === 0 ? (
              <div className="rounded-3xl border border-black/[0.08] dark:border-white/[0.06] bg-white dark:bg-black/30 p-12 text-center space-y-4 shadow-sm">
                <div className="w-16 h-16 rounded-full bg-[#f3efe6] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center mx-auto text-[#9a761c]/70 dark:text-[#d4af37]/60">
                  <FontAwesomeIcon icon={faTicket} className="w-6 h-6" />
                </div>
                <h3 className="font-serif text-lg text-[#16201a] dark:text-white font-medium dark:font-light">Ví Voucher Hiện Đang Trống</h3>
                <p className="text-xs text-[#5a665e] dark:text-stone-400 max-w-sm mx-auto">
                  Quý khách chưa lưu mã giảm giá nào. Hãy chuyển sang mục "Săn Mã Khuyến Mãi" để thu thập mã vào ví!
                </p>
                <button
                  onClick={() => setActiveTab("hunt")}
                  className="px-6 py-2.5 rounded-full bg-[#d4af37] text-black font-semibold text-xs tracking-wider uppercase shadow-lg hover:bg-[#c29f2f] transition-all cursor-pointer"
                >
                  Săn Mã Ngay
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {walletVouchers.map((uv) => (
                  <div
                    key={uv.userVoucherId}
                    className="rounded-2xl border border-[#d4af37]/30 bg-white dark:bg-gradient-to-b dark:from-black/70 dark:to-black/40 p-5 shadow-lg dark:shadow-xl relative overflow-hidden flex flex-col justify-between group hover:border-[#d4af37] transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9a761c] dark:text-[#d4af37] bg-[#d4af37]/10 px-2 py-0.5 rounded-full border border-[#d4af37]/30">
                          Trong ví của Quý khách
                        </span>
                        <span className="text-[11px] text-[#5a665e] dark:text-stone-400 font-mono">
                          HSD: {new Date(uv.endDate).toLocaleDateString("vi-VN")}
                        </span>
                      </div>

                      <div className="pt-1">
                        <div className="font-mono text-xl font-bold tracking-wider text-[#16201a] dark:text-white">
                          {uv.code}
                        </div>
                        <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                          {uv.discountType === "percent"
                            ? `Giảm ${uv.discountValue}%`
                            : `Giảm ${formatVND(uv.discountValue)}`}
                          {uv.maxDiscountAmount && (
                            <span className="text-xs text-[#5a665e] dark:text-stone-400 font-normal block">
                              Tối đa {formatVND(uv.maxDiscountAmount)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] space-y-1.5 text-xs text-[#5a665e] dark:text-stone-400">
                        <div className="flex justify-between">
                          <span>Đơn tối thiểu:</span>
                          <span className="text-[#16201a] dark:text-white font-mono font-medium">
                            {formatVND(uv.minOrderValue)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Kênh áp dụng:</span>
                          <span className="text-[#16201a] dark:text-stone-300">
                            {uv.applicableChannel === "all"
                              ? "Online & Quầy POS"
                              : uv.applicableChannel === "offline"
                              ? "Chỉ tại Quầy POS"
                              : "Website Online"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Hạng yêu cầu:</span>
                          <span className="text-[#9a761c] dark:text-[#d4af37] font-medium">{uv.requiredTierName}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center gap-2">
                      <button
                        onClick={() => handleCopyCode(uv.code)}
                        className="flex-1 py-2 rounded-xl bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-[#e8e1d2] dark:hover:bg-white/[0.08] text-[#16201a] dark:text-stone-300 text-xs font-mono flex items-center justify-center gap-1.5 border border-black/[0.08] dark:border-white/[0.08] transition-colors cursor-pointer"
                      >
                        <FontAwesomeIcon icon={faCopy} className="text-[11px]" />
                        Sao Chép
                      </button>
                      <Link
                        href="/products"
                        className="flex-1 py-2 rounded-xl bg-[#d4af37] hover:bg-[#c29f2f] text-black text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        Dùng Ngay
                        <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 2: SĂN MÃ KHUYẾN MÃI (PUBLIC CAMPAIGNS)
        ========================================================================= */}
        {activeTab === "hunt" && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs text-[#5a665e] dark:text-stone-300 shadow-sm">
              <span>
                Thu thập các mã giảm giá hấp dẫn vào ví để hệ thống tự động nhận diện tại bước Thanh toán!
              </span>
              <span className="text-[#9a761c] dark:text-[#d4af37] font-mono">Bảo mật giao dịch chống race-condition</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {publicVouchers.map((pv) => (
                <div
                  key={pv.id}
                  className="rounded-2xl border border-[#d4af37]/25 dark:border-white/[0.08] bg-white dark:bg-black/40 p-5 shadow-lg dark:shadow-xl relative overflow-hidden flex flex-col justify-between hover:border-[#d4af37]/60 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9a761c] dark:text-[#d4af37] bg-[#d4af37]/10 px-2 py-0.5 rounded-full border border-[#d4af37]/30">
                        {pv.applicableChannel === "all"
                          ? "Đa Kênh"
                          : pv.applicableChannel === "offline"
                          ? "Tại Quầy"
                          : "Online"}
                      </span>
                      <span className="text-[11px] text-[#5a665e] dark:text-stone-400 font-mono">
                        HSD: {new Date(pv.endDate).toLocaleDateString("vi-VN")}
                      </span>
                    </div>

                    <div className="pt-1">
                      <div className="font-mono text-xl font-bold tracking-wider text-[#16201a] dark:text-white">
                        {pv.code}
                      </div>
                      <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                        {pv.discountType === "percent"
                          ? `Giảm ${pv.discountValue}%`
                          : `Giảm ${formatVND(pv.discountValue)}`}
                        {pv.maxDiscountAmount && (
                          <span className="text-xs text-[#5a665e] dark:text-stone-400 font-normal block">
                            Tối đa {formatVND(pv.maxDiscountAmount)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] space-y-1.5 text-xs text-[#5a665e] dark:text-stone-400">
                      <div className="flex justify-between">
                        <span>Đơn tối thiểu:</span>
                        <span className="text-[#16201a] dark:text-white font-mono font-medium">
                          {formatVND(pv.minOrderValue)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Hạng yêu cầu:</span>
                        <span className="text-[#9a761c] dark:text-[#d4af37] font-medium">{pv.requiredTierName}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Lượt còn lại:</span>
                        <span className="text-[#16201a] dark:text-stone-300 font-mono">
                          {pv.remainingCount !== null ? pv.remainingCount : "Không giới hạn"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
                    {pv.isSaved ? (
                      <div className="py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold text-center flex items-center justify-center gap-1.5">
                        <FontAwesomeIcon icon={faCheck} />
                        Đã Lưu Trong Ví
                      </div>
                    ) : pv.isOut ? (
                      <div className="py-2.5 rounded-xl bg-stone-500/10 border border-stone-500/20 text-[#5a665e] dark:text-stone-500 text-xs text-center font-medium">
                        Đã Hết Lượt Sử Dụng
                      </div>
                    ) : (
                      <button
                        onClick={() => handleClaim(pv.id)}
                        disabled={claimingId === pv.id}
                        className="w-full py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <FontAwesomeIcon icon={faTicket} />
                        {claimingId === pv.id ? "Đang lưu..." : "Lưu Vào Ví"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


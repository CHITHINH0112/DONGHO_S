"use client";

import React, { useState } from "react";
import AccountNav from "@/components/AccountNav";
import FoilTiltCard from "@/components/FoilTiltCard";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { watchAudio } from "@/utils/audio";
import { isValidVietnamPhone, normalizeVietnamPhone } from "@/utils/phoneValidator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faUser,
  faPhone,
  faEnvelope,
  faPenToSquare,
  faCircleCheck,
  faShieldHalved,
  faCrown,
  faGem,
  faCertificate,
  faCoins,
  faArrowTrendUp,
  faPercent,
  faGift,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";

export default function AccountProfilePage() {
  const { user, updateProfile } = useAuth();
  const { showToast, formatPrice } = useCart();

  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
  });

  if (!user) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto">
        <AccountNav />
      </div>
    );
  }

  // Thông tin tính toán Hạng thành viên & Tiến độ thăng hạng
  const currentSpending = Number(user.spendingTotalVND || 0);
  const currentTierName = user.tierName || user.vipTier || "Thành viên Mới";
  const currentDiscount = Number(user.discountPercent || 0);

  const TIERS_CONFIG = [
    { id: 1, name: "Thành viên Mới", min: 0, discount: 0, icon: faCertificate, color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30", label: "Chuẩn" },
    { id: 2, name: "Thành viên Bạc", min: 10000000, discount: 2, icon: faShieldHalved, color: "text-slate-200 bg-slate-400/10 border-slate-400/30", label: "Chiết khấu 2%" },
    { id: 3, name: "Thành viên Vàng", min: 50000000, discount: 5, icon: faGem, color: "text-amber-300 bg-amber-500/10 border-amber-500/30", label: "Chiết khấu 5%" },
    { id: 4, name: "Thành viên VIP", min: 100000000, discount: 10, icon: faCrown, color: "text-[#d4af37] bg-[#d4af37]/10 border-[#d4af37]/35", label: "Chiết khấu 10%" },
  ];

  let nextTier = null;
  let prevTierBase = 0;

  if (currentTierName.includes("VIP") || currentTierName.includes("Diamond")) {
    nextTier = null;
    prevTierBase = 50000000;
  } else if (currentTierName.includes("Vàng") || currentTierName.includes("Gold")) {
    nextTier = TIERS_CONFIG[3];
    prevTierBase = 50000000;
  } else if (currentTierName.includes("Bạc") || currentTierName.includes("Silver")) {
    nextTier = TIERS_CONFIG[2];
    prevTierBase = 10000000;
  } else {
    nextTier = TIERS_CONFIG[1];
    prevTierBase = 0;
  }

  const targetSpending = nextTier ? nextTier.min : 100000000;
  const progressPercent = nextTier
    ? Math.min(100, Math.max(0, Math.round(((currentSpending - prevTierBase) / (targetSpending - prevTierBase)) * 100)))
    : 100;
  const remainingSpending = nextTier ? Math.max(0, targetSpending - currentSpending) : 0;

  const getTierIcon = (name: string) => {
    if (name.includes("VIP")) return faCrown;
    if (name.includes("Vàng")) return faGem;
    if (name.includes("Bạc")) return faShieldHalved;
    return faCertificate;
  };

  const getTierBadgeStyle = (name: string) => {
    if (name.includes("VIP")) return "text-[#d4af37] bg-[#d4af37]/15 border-[#d4af37]/40 shadow-sm";
    if (name.includes("Vàng")) return "text-amber-300 bg-amber-500/15 border-amber-500/35";
    if (name.includes("Bạc")) return "text-slate-200 bg-slate-400/15 border-slate-400/35";
    return "text-emerald-400 bg-emerald-500/15 border-emerald-500/35";
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast("Vui lòng nhập họ và tên.");
      return;
    }
    const cleanPhone = normalizeVietnamPhone(formData.phone);
    if (!isValidVietnamPhone(cleanPhone)) {
      showToast("Số điện thoại không hợp lệ (yêu cầu 10 chữ số thật của Việt Nam, ví dụ: 0918888888).");
      return;
    }
    watchAudio.chime();
    const res = await updateProfile({
      name: formData.name.trim(),
      phone: cleanPhone,
    });
    if (res && !res.success) {
      showToast(res.message || "Không thể lưu hồ sơ lên máy chủ.");
      return;
    }
    setFormData((prev) => ({ ...prev, name: formData.name.trim(), phone: cleanPhone }));
    setIsEditing(false);
    showToast("Cập nhật hồ sơ tài khoản thành công.");
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto">
      <AccountNav />

      <div className="max-w-3xl mx-auto space-y-6">
        {/* VIP Membership Privilege & Tier Card */}
        <FoilTiltCard
          foilColor="gold"
          maxTilt={3.5}
          className="luxury-card p-6 sm:p-8 rounded-3xl border border-[#d4af37]/30 bg-white dark:bg-gradient-to-br dark:from-[#0c1811] dark:via-[#08110c] dark:to-[#050a07] text-[#16201a] dark:text-white shadow-xl dark:shadow-2xl relative overflow-hidden space-y-6"
        >
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#d4af37]/10 dark:bg-[#d4af37]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

          {/* Header Bar: Tier Badge & Card ID */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#d4af37]/20 dark:border-[#d4af37]/15 pb-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d4af37]/20 to-[#f3efe6] dark:to-[#070e0a] border border-[#d4af37]/40 flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] text-xl shadow-sm dark:shadow-black/40 shrink-0">
                <FontAwesomeIcon icon={getTierIcon(currentTierName)} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-serif text-lg sm:text-xl font-medium dark:font-normal text-[#16201a] dark:text-white">
                    Đặc Quyền Hội Viên
                  </h3>
                  <span className={`text-[10px] font-mono px-3 py-1 rounded-full border uppercase tracking-wider font-semibold flex items-center gap-1.5 ${getTierBadgeStyle(currentTierName)}`}>
                    <FontAwesomeIcon icon={getTierIcon(currentTierName)} className="text-[9px]" />
                    <span>{currentTierName}</span>
                  </span>
                </div>
                <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5">
                  Thẻ định danh VIP: <strong className="font-mono text-[#9a761c] dark:text-[#d4af37]">{user.privilegeCardNumber}</strong>
                </p>
              </div>
            </div>

            {currentDiscount > 0 ? (
              <div className="px-4 py-2 rounded-2xl bg-[#d4af37]/10 border border-[#d4af37]/30 text-right self-start sm:self-auto">
                <span className="text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37] uppercase tracking-wider block">Đặc quyền giảm giá</span>
                <span className="font-serif text-lg font-bold text-[#9a761c] dark:text-[#d4af37]">-{currentDiscount}% Toàn Đơn</span>
              </div>
            ) : (
              <div className="px-3.5 py-1.5 rounded-full bg-[#f3efe6] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#5a665e] dark:text-stone-400 self-start sm:self-auto">
                <span>Hội viên chuẩn BRU_WATCH</span>
              </div>
            )}
          </div>

          {/* KPI Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent border border-black/[0.06] dark:border-white/[0.05] space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                <FontAwesomeIcon icon={faCoins} className="text-[#9a761c] dark:text-[#d4af37]" />
                Tổng Chi Tiêu Tích Lũy
              </span>
              <div className="font-serif text-lg font-medium text-[#16201a] dark:text-white">
                {formatPrice(Math.round(currentSpending / 25000), currentSpending)}
              </div>
              <p className="text-[10px] font-mono text-[#5a665e]/80 dark:text-stone-500">Cập nhật theo đơn hoàn tất</p>
            </div>

            <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent border border-black/[0.06] dark:border-white/[0.05] space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                <FontAwesomeIcon icon={faPercent} className="text-emerald-600 dark:text-emerald-400" />
                Chiết Khấu Mua Hàng
              </span>
              <div className="font-serif text-lg font-medium text-emerald-700 dark:text-emerald-400">
                {currentDiscount > 0 ? `Giảm ${currentDiscount}%` : "0% (Chuẩn)"}
              </div>
              <p className="text-[10px] font-mono text-[#5a665e]/80 dark:text-stone-500">Tự động trừ trực tiếp ở giỏ</p>
            </div>

            <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent border border-black/[0.06] dark:border-white/[0.05] space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                <FontAwesomeIcon icon={faArrowTrendUp} className="text-amber-600 dark:text-amber-400" />
                Mục Tiêu Kế Tiếp
              </span>
              <div className="font-serif text-lg font-medium text-[#9a761c] dark:text-[#d4af37] truncate">
                {nextTier ? nextTier.name : "Hạng Cao Nhất"}
              </div>
              <p className="text-[10px] font-mono text-[#5a665e] dark:text-stone-400 truncate">
                {nextTier ? `Còn ${formatPrice(Math.round(remainingSpending / 25000), remainingSpending)}` : "Đặc quyền vĩnh viễn"}
              </p>
            </div>
          </div>

          {/* Progress Bar To Next Tier */}
          <div className="p-4 rounded-2xl bg-[#f7f4ec] dark:bg-black/40 border border-[#d4af37]/25 dark:border-[#d4af37]/20 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#5a665e] dark:text-stone-300 flex items-center gap-2">
                <span>Tiến trình thăng hạng:</span>
                <strong className="text-[#9a761c] dark:text-[#d4af37]">{currentTierName}</strong>
                {nextTier && (
                  <>
                    <span className="text-[#5a665e]/60 dark:text-stone-500">➔</span>
                    <strong className="text-[#16201a] dark:text-white">{nextTier.name}</strong>
                  </>
                )}
              </span>
              <span className="text-[#9a761c] dark:text-[#d4af37] font-bold">{progressPercent}%</span>
            </div>

            {/* Bar Track */}
            <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#006039] via-[#d4af37] to-[#e5c66b] transition-all duration-500 shadow-sm"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#5a665e] dark:text-stone-400 pt-0.5">
              <span>{formatPrice(Math.round(currentSpending / 25000), currentSpending)}</span>
              <span>{nextTier ? formatPrice(Math.round(targetSpending / 25000), targetSpending) : "100.000.000 ₫+"}</span>
            </div>
          </div>

          {/* Roadmap 4 Tiers */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {TIERS_CONFIG.map((tier) => {
              const isCurrent = currentTierName === tier.name;
              const isReached = currentSpending >= tier.min;

              return (
                <div
                  key={tier.id}
                  className={`p-3 rounded-xl border transition-all text-xs font-mono space-y-1 ${
                    isCurrent
                      ? "bg-[#d4af37]/15 dark:bg-[#d4af37]/10 border-[#d4af37]/60 dark:border-[#d4af37]/50 shadow-md ring-1 ring-[#d4af37]/30"
                      : isReached
                      ? "bg-[#f3efe6] dark:bg-white/[0.03] border-emerald-500/35 dark:border-emerald-500/30 text-[#16201a] dark:text-stone-300"
                      : "bg-black/[0.02] dark:bg-black/20 border-black/[0.06] dark:border-white/[0.05] text-[#5a665e] dark:text-stone-500 opacity-70 dark:opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <FontAwesomeIcon icon={tier.icon} className={isCurrent ? "text-[#9a761c] dark:text-[#d4af37]" : isReached ? "text-emerald-600 dark:text-emerald-400" : "text-stone-400 dark:text-stone-600"} />
                    {isCurrent ? (
                      <span className="text-[9px] bg-[#d4af37] text-black px-1.5 py-0.2 rounded font-bold uppercase">Hiện tại</span>
                    ) : isReached ? (
                      <FontAwesomeIcon icon={faCheck} className="text-[10px] text-emerald-600 dark:text-emerald-400" />
                    ) : null}
                  </div>
                  <strong className={`block text-xs font-serif ${isCurrent ? "text-[#16201a] dark:text-white" : isReached ? "text-[#16201a] dark:text-stone-200" : "text-[#5a665e] dark:text-stone-500"}`}>
                    {tier.name}
                  </strong>
                  <div className="text-[10px] text-[#5a665e] dark:text-stone-400">
                    {tier.discount > 0 ? `Giảm ${tier.discount}%` : "Gốc 0%"}
                  </div>
                </div>
              );
            })}
          </div>
        </FoilTiltCard>

        {/* Personal Information Card */}
        <div className="luxury-card p-6 sm:p-8 rounded-3xl border border-[#d4af37]/25 bg-white dark:bg-gradient-to-br dark:from-[#0c1811] dark:via-[#08110c] dark:to-[#050a07] text-[#16201a] dark:text-white shadow-xl dark:shadow-2xl relative overflow-hidden space-y-6">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#d4af37]/20 dark:border-[#d4af37]/15 pb-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#006039]/15 to-[#f3efe6] dark:from-[#1b3827] dark:to-[#070e0a] border border-[#d4af37]/40 flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] text-lg font-serif font-bold shadow-sm dark:shadow-black/40">
                {user.name ? user.name.substring(0, 2).toUpperCase() : "US"}
              </div>
              <div>
                <h3 className="font-serif text-lg sm:text-xl font-medium dark:font-normal text-[#16201a] dark:text-white">
                  Hồ Sơ Cá Nhân
                </h3>
                <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5">
                  Quản lý và cập nhật thông tin tài khoản mua hàng tại BRU_WATCH
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                watchAudio.click();
                setIsEditing(!isEditing);
                setFormData({
                  name: user.name || "",
                  phone: user.phone || "",
                  email: user.email || "",
                });
              }}
              className="px-4 py-2 rounded-xl bg-[#f3efe6] dark:bg-gradient-to-r dark:from-[#d4af37]/15 dark:to-[#d4af37]/5 hover:bg-[#ebe4d6] dark:hover:from-[#d4af37]/25 dark:hover:to-[#d4af37]/15 border border-[#d4af37]/30 hover:border-[#d4af37]/60 text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer text-[#16201a] dark:text-white shadow-sm self-start sm:self-auto"
            >
              <FontAwesomeIcon icon={faPenToSquare} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
              <span>{isEditing ? "Hủy Chỉnh Sửa" : "Chỉnh Sửa Hồ Sơ"}</span>
            </button>
          </div>

          {/* Form Editing Mode */}
          {isEditing ? (
            <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faUser} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                    Họ Và Tên
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.06] border border-[#d4af37]/30 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/40 text-xs text-[#16201a] dark:text-white focus:outline-none transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPhone} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                    Số Điện Thoại
                  </label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.06] border border-[#d4af37]/30 focus:border-[#d4af37] focus:ring-1 focus:ring-[#d4af37]/40 text-xs text-[#16201a] dark:text-white focus:outline-none font-mono transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faEnvelope} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                  Địa Chỉ Email (Định danh tài khoản - Không thể đổi)
                </label>
                <input
                  type="email"
                  disabled
                  value={formData.email}
                  className="w-full px-4 py-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/10 text-xs text-[#5a665e] dark:text-stone-400 cursor-not-allowed font-mono"
                />
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-5 py-2.5 rounded-xl border border-black/[0.12] dark:border-white/15 hover:border-[#d4af37]/40 text-xs font-mono text-[#5a665e] dark:text-stone-300 cursor-pointer transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b8952b] hover:from-[#e0c46c] hover:to-[#997926] text-black text-xs font-semibold font-mono uppercase tracking-wider cursor-pointer shadow-lg shadow-[#d4af37]/25 transition-all"
                >
                  Lưu Thay Đổi
                </button>
              </div>
            </form>
          ) : (
            /* View Mode */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Tile 1: Họ tên */}
              <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent flex items-start gap-3.5 border border-black/[0.06] dark:border-white/[0.05]">
                <div className="w-9 h-9 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/25 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center shrink-0 text-xs">
                  <FontAwesomeIcon icon={faUser} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 block">
                    Họ Và Tên
                  </span>
                  <span className="font-serif text-sm font-medium text-[#16201a] dark:text-white mt-0.5 block truncate">
                    {user.name || "Chưa cập nhật"}
                  </span>
                </div>
              </div>

              {/* Tile 2: Số điện thoại */}
              <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent flex items-start gap-3.5 border border-black/[0.06] dark:border-white/[0.05]">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 text-xs">
                  <FontAwesomeIcon icon={faPhone} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 block">
                    Số Điện Thoại
                  </span>
                  <span className="font-mono text-sm font-medium text-[#16201a] dark:text-white mt-0.5 block truncate">
                    {user.phone || "Chưa cập nhật"}
                  </span>
                </div>
              </div>

              {/* Tile 3: Email */}
              <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent flex items-start gap-3.5 border border-black/[0.06] dark:border-white/[0.05]">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0 text-xs">
                  <FontAwesomeIcon icon={faEnvelope} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 block">
                    Địa Chỉ Email
                  </span>
                  <span className="font-mono text-xs font-medium text-[#16201a] dark:text-white mt-0.5 block truncate">
                    {user.email}
                  </span>
                </div>
              </div>

              {/* Tile 4: Trạng thái tài khoản */}
              <div className="p-4 rounded-2xl luxury-card-inset bg-[#f7f4ec] dark:bg-transparent flex items-start gap-3.5 border border-black/[0.06] dark:border-white/[0.05]">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 text-xs">
                  <FontAwesomeIcon icon={faShieldHalved} className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 block">
                    Trạng Thái Tài Khoản
                  </span>
                  <span className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-0.5 flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faCircleCheck} className="text-[10px]" />
                    Đang hoạt động (Bảo mật 100%)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

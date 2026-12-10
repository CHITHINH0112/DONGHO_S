"use client";

import React, { useState, useEffect, useRef } from "react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { isValidVietnamPhone, normalizeVietnamPhone } from "@/utils/phoneValidator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faXmark,
  faGem,
  faWineGlass,
  faShieldHalved,
  faCalendarCheck,
  faCalendarDays,
  faCircleCheck,
  faSpinner,
} from "@fortawesome/free-solid-svg-icons";

export default function VipBookingModal() {
  const { isVipModalOpen, setIsVipModalOpen, showToast } = useCart();
  const { user } = useAuth();
  const [salon, setSalon] = useState("hanoi");
  const [date, setDate] = useState("");
  const [minDate, setMinDate] = useState("");
  const [time, setTime] = useState("14:00");
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [isSuccess, setIsSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMinDate(new Date().toISOString().split("T")[0]);
  }, []);

  useEffect(() => {
    if (user) {
      if (user.name) setName(user.name);
      if (user.phone) setPhone(user.phone);
    }
  }, [user]);

  if (!isVipModalOpen) return null;

  const handleClose = () => {
    watchAudio.click();
    setIsVipModalOpen(false);
    setIsSuccess(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !date) {
      showToast("Vui lòng điền đầy đủ Họ tên, Số điện thoại và Ngày hẹn.");
      return;
    }
    const cleanPhone = normalizeVietnamPhone(phone);
    if (!isValidVietnamPhone(cleanPhone)) {
      showToast("Số điện thoại không hợp lệ. Quý khách vui lòng nhập 10 chữ số di động thật của Việt Nam (ví dụ: 0918888888).");
      return;
    }
    try {
      setSubmitting(true);
      const salonNames: Record<string, string> = {
        hanoi: "Hà Nội Metropole",
        hcm: "Sài Gòn Opera House",
        geneva: "Genève Rue du Rhône",
      };
      await apiClient.post("/services/bookings", {
        customerName: name.trim(),
        customerPhone: cleanPhone,
        preferredDate: date,
        timeSlot: time,
        salonBranch: salonNames[salon] || salon,
        locationType: "salon",
        watchInfo: "Trải nghiệm tiếp đón riêng tư tại phòng khánh tiết VIP Salon",
        note: `Khách VIP đặt hẹn salon lúc ${time}`,
      });
      watchAudio.chime();
      setIsSuccess(true);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể đặt lịch hẹn. Vui lòng thử lại sau.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/55 dark:bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#0d1217] text-[#16201a] dark:text-white rounded-3xl border border-[#d4af37]/30 shadow-2xl p-6 sm:p-8 overflow-hidden">
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-5 right-5 w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-zinc-300 hover:text-[#9a761c] dark:hover:text-[#d4af37] transition-all cursor-pointer"
          aria-label="Đóng cửa sổ đặt lịch"
        >
          <FontAwesomeIcon icon={faXmark} className="w-4 h-4" />
        </button>

        {!isSuccess ? (
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#9a761c] dark:text-[#d4af37] mb-2">
              <FontAwesomeIcon icon={faGem} className="w-3.5 h-3.5" />
              Đặc Quyền Thượng Khách
            </div>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#16201a] dark:text-white">
              Tiếp Đón Riêng Tư Tại VIP Salon
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-[#5a665e] dark:text-zinc-300 leading-relaxed font-light">
              Trải nghiệm thử trên tay các kiệt tác đồng hồ độc bản trong phòng khánh tiết bảo mật với champagne hảo hạng và chuyên gia giám định Thụy Sĩ.
            </p>

            {/* Perks */}
            <div className="grid grid-cols-3 gap-2.5 my-6">
              <div className="p-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.05] text-center">
                <FontAwesomeIcon icon={faWineGlass} className="w-4 h-4 text-[#9a761c] dark:text-[#d4af37] mx-auto mb-1.5 block" />
                <span className="text-[11px] font-mono text-[#16201a] dark:text-zinc-300 block">
                  Champagne & Cigar
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.05] text-center">
                <FontAwesomeIcon icon={faShieldHalved} className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mx-auto mb-1.5 block" />
                <span className="text-[11px] font-mono text-[#16201a] dark:text-zinc-300 block">
                  Phòng Kính Bảo Mật
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.05] text-center">
                <FontAwesomeIcon icon={faGem} className="w-4 h-4 text-[#9a761c] dark:text-[#d4af37] mx-auto mb-1.5 block" />
                <span className="text-[11px] font-mono text-[#16201a] dark:text-zinc-300 block">
                  Nghệ Nhân Tư Vấn
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-mono uppercase text-[#9a761c] dark:text-[#d4af37]/80 text-[11px] mb-1.5">
                  Chọn Địa Điểm Boutique VIP
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs">
                  {[
                    { id: "hanoi", name: "Hà Nội Metropole" },
                    { id: "hcm", name: "Sài Gòn Opera House" },
                    { id: "geneva", name: "Genève Rue du Rhône" },
                  ].map((loc) => (
                    <button
                      type="button"
                      key={loc.id}
                      onClick={() => {
                        watchAudio.tick();
                        setSalon(loc.id);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        salon === loc.id
                          ? "bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black border-[#d4af37] font-bold shadow-md shadow-[#d4af37]/20"
                          : "bg-[#f7f4ec] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.08] text-[#5a665e] dark:text-zinc-400 hover:text-[#16201a] dark:hover:text-white"
                      }`}
                    >
                      {loc.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-mono uppercase text-[#5a665e] dark:text-zinc-400 text-[11px] flex items-center gap-1">
                      <FontAwesomeIcon icon={faCalendarDays} className="text-[#9a761c] dark:text-[#d4af37]" />
                      <span>Ngày Hẹn</span>
                    </label>
                  </div>
                  <div className="relative">
                    <input
                      ref={dateInputRef}
                      required
                      type="date"
                      min={minDate || undefined}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch {}
                      }}
                      className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.04] border border-[#d4af37]/35 text-[#16201a] dark:text-white focus:outline-none focus:border-[#d4af37] font-mono cursor-pointer dark:[color-scheme:dark]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          dateInputRef.current?.showPicker?.();
                        } catch {}
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9a761c] dark:text-[#d4af37] hover:text-[#16201a] dark:hover:text-white transition-colors cursor-pointer"
                      title="Mở lịch chọn ngày"
                    >
                      <FontAwesomeIcon icon={faCalendarDays} className="text-xs" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-mono uppercase text-[#5a665e] dark:text-zinc-400 text-[11px] mb-1">
                    Khung Giờ VIP
                  </label>
                  <select
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-[#0d1217] border border-[#d4af37]/30 dark:border-[#d4af37]/25 text-[#16201a] dark:text-white cursor-pointer focus:outline-none focus:border-[#d4af37] font-mono"
                  >
                    <option value="10:00">10:00 Sáng - Buổi Sáng</option>
                    <option value="14:00">14:00 Chiều - Trà Chiều</option>
                    <option value="16:30">16:30 Chiều - Hoàng Hôn</option>
                    <option value="19:00">19:00 Tối - Private Lounge</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono uppercase text-[#5a665e] dark:text-zinc-400 text-[11px] mb-1">
                    Danh Xưng & Họ Tên
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Nguyễn Văn A"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.04] border border-[#d4af37]/30 dark:border-[#d4af37]/25 text-[#16201a] dark:text-white placeholder:text-[#5a665e]/60 dark:placeholder-zinc-500 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="block font-mono uppercase text-[#5a665e] dark:text-zinc-400 text-[11px] mb-1">
                    Số Điện Thoại Trực Tiếp
                  </label>
                  <input
                    required
                    type="tel"
                    placeholder="+84 988 888 888"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.04] border border-[#d4af37]/30 dark:border-[#d4af37]/25 text-[#16201a] dark:text-white placeholder:text-[#5a665e]/60 dark:placeholder-zinc-500 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-4 py-3.5 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#b38f28] to-[#92711d] hover:from-[#e5c158] hover:to-[#a88224] text-black font-serif font-bold text-sm shadow-xl active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} className="w-4 h-4 animate-spin" />
                    <span>Đang Ghi Nhận Giữ Chỗ...</span>
                  </>
                ) : (
                  <>
                    <FontAwesomeIcon icon={faCalendarCheck} className="w-4 h-4" />
                    <span>Xác Nhận Giữ Chỗ Khánh Tiết VIP</span>
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="py-8 text-center animate-scaleUp">
            <div className="w-16 h-16 rounded-full bg-[#d4af37]/20 border border-[#d4af37] flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] mx-auto mb-4">
              <FontAwesomeIcon icon={faCircleCheck} className="w-8 h-8" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#16201a] dark:text-white">
              Đã Xác Nhận Cuộc Hẹn VIP
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-[#5a665e] dark:text-zinc-300 leading-relaxed max-w-md mx-auto font-light">
              Trân trọng cảm ơn Quý khách <strong className="text-[#16201a] dark:text-white font-medium">{name}</strong>. Giám đốc Boutique sẽ chuẩn bị phòng khánh tiết riêng cùng bộ sưu tập kiệt tác vào lúc <strong>{time}</strong> ngày <strong>{date || "đã chọn"}</strong>.
            </p>
            <div className="mt-6 p-4 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-[#d4af37]/30 text-xs font-mono text-[#9a761c] dark:text-[#d4af37]">
              Mã xác nhận khách VIP: #SALON-VIP-8899
            </div>
            <button
              onClick={handleClose}
              className="mt-6 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Đóng Cửa Sổ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}


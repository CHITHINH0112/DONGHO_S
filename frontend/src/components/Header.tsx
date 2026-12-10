"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "@/context/ThemeContext";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useStoreSettings } from "@/context/StoreSettingsContext";
import { watchAudio } from "@/utils/audio";
import NotificationBell from "@/components/NotificationBell";
import {
  fetchPendingUnpaidOrdersFromServer,
  PENDING_ORDERS_EVENT,
  readPendingUnpaidOrderHint,
} from "@/utils/pendingPayment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faSun,
  faMoon,
  faBagShopping,
  faHeart,
  faScaleBalanced,
  faBars,
  faXmark,
  faCalendarCheck,
  faVolumeHigh,
  faVolumeXmark,
  faUser,
  faCrown,
  faGem,
  faArrowRightFromBracket,
  faLocationDot,
  faBoxArchive,
  faWrench,
  faCertificate,
  faBuildingColumns,
  faChevronDown,
  faTicket,
  faShieldHalved,
  faMagnifyingGlass,
} from "@fortawesome/free-solid-svg-icons";

export default function Header() {
  const { theme, toggleTheme, soundEnabled, toggleSound } = useTheme();
  const { settings } = useStoreSettings();
  const {
    totalItems,
    setIsCartOpen,
    wishlist,
    compareList,
    setIsCompareOpen,
    setIsVipModalOpen,
    setIsVoucherDrawerOpen,
    availableVouchersCount,
  } = useCart();
  const { user, isAuthenticated, logout, openAuthModal } = useAuth();

  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [pendingUnpaidCount, setPendingUnpaidCount] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    watchAudio.click();
    const trimmed = searchQuery.trim();
    setMobileMenuOpen(false);
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : "/products");
  };

  // Kiểm tra đơn hàng trả trước đang chờ thanh toán của khách để hiển thị nhắc nhở
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setPendingUnpaidCount(0);
      return;
    }

    const localHint = readPendingUnpaidOrderHint(user.id);
    if (localHint) {
      setPendingUnpaidCount((prev) => (prev > 0 ? prev : 1));
    }

    let cancelled = false;
    const syncPending = async () => {
      try {
        const list = await fetchPendingUnpaidOrdersFromServer();
        if (!cancelled) {
          setPendingUnpaidCount(list.length);
        }
      } catch {
        // ignore background sync errors
      }
    };

    syncPending();

    const handleSyncTrigger = () => {
      syncPending();
    };
    window.addEventListener("pageshow", handleSyncTrigger);
    window.addEventListener(PENDING_ORDERS_EVENT, handleSyncTrigger);
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", handleSyncTrigger);
      window.removeEventListener(PENDING_ORDERS_EVENT, handleSyncTrigger);
    };
  }, [isAuthenticated, user]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 30);
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Click outside to close user dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNavClick = (id: string) => {
    watchAudio.click();
    setMobileMenuOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    } else {
      window.location.href = `/#${id}`;
    }
  };

  const getVipBadgeColor = (tier?: string) => {
    if (!tier) return "text-emerald-400 bg-emerald-500/15 border-emerald-500/35";
    if (tier.includes("VIP") || tier.includes("Diamond")) {
      return "text-[#d4af37] bg-[#d4af37]/15 border-[#d4af37]/40 shadow-sm";
    }
    if (tier.includes("Vàng") || tier.includes("Gold")) {
      return "text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35";
    }
    if (tier.includes("Bạc") || tier.includes("Silver") || tier.includes("Platinum")) {
      return "text-slate-700 dark:text-slate-200 bg-slate-400/15 border-slate-400/35";
    }
    return "text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border-emerald-500/35";
  };

  const getTierIcon = (tier?: string) => {
    if (!tier) return faCertificate;
    if (tier.includes("VIP") || tier.includes("Diamond")) return faCrown;
    if (tier.includes("Vàng") || tier.includes("Gold")) return faGem;
    if (tier.includes("Bạc") || tier.includes("Silver")) return faShieldHalved;
    return faCertificate;
  };

  const getFormattedTierName = (tier?: string) => {
    if (!tier) return "HỘI VIÊN MỚI";
    if (tier.includes("VIP")) return "HẠNG VIP";
    if (tier.includes("Vàng")) return "HẠNG VÀNG";
    if (tier.includes("Bạc")) return "HẠNG BẠC";
    if (tier.includes("Mới")) return "HỘI VIÊN MỚI";
    return tier.toUpperCase();
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 px-4 sm:px-8 ${scrolled ? "py-2" : "py-3.5"
          }`}
      >
        <div
          className={`max-w-7xl mx-auto px-5 sm:px-7 py-2.5 rounded-full transition-all duration-500 flex items-center justify-between border bg-card/90 backdrop-blur-2xl border-[#d4af37]/30 shadow-[0_12px_40px_rgba(0,0,0,0.15)] dark:shadow-[0_15px_40px_rgba(0,0,0,0.7)] text-foreground`}
        >
          {/* Boutique Brand Logo */}
          <Link
            href="/"
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#d4af37] to-[#8c6a21] flex items-center justify-center text-black font-serif font-bold text-xs shadow-md group-hover:scale-105 transition-transform">
              B
            </div>
            <div className="flex flex-col">
              <span className="font-serif font-medium tracking-[0.16em] text-sm sm:text-base text-foreground group-hover:text-[#d4af37] transition-colors leading-none">
                {settings.storeName}
              </span>
              <span className="text-[7px] font-mono tracking-[0.25em] uppercase text-muted-foreground mt-0.5">
                BRU_WATCH • GENÈVE
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-6 font-mono text-[11px] tracking-wider uppercase font-medium text-foreground/80">
            <Link
              href="/products"
              className="text-[#9a761c] dark:text-[#d4af37] hover:text-[#b38f28] dark:hover:text-[#f3e3be] transition-colors font-semibold flex items-center gap-1.5"
            >
              <span>Kiệt Tác</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#d4af37] animate-pulse" />
            </Link>

            <Link
              href="/services"
              className="hover:text-[#d4af37] transition-colors cursor-pointer"
            >
              Dịch Vụ
            </Link>

            <Link
              href="/warranty"
              className="hover:text-[#d4af37] transition-colors cursor-pointer"
            >
              Bảo Hành
            </Link>
          </nav>

          {/* Actions & Utilities */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Search Bar kế nút Sáng/Tối */}
            <form
              onSubmit={handleHeaderSearch}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 dark:bg-white/[0.06] border border-[#b38f28]/35 dark:border-[#d4af37]/25 focus-within:border-[#006039] dark:focus-within:border-[#d4af37] shadow-xs transition-all w-44 lg:w-56 xl:w-64"
            >
              <button
                type="submit"
                aria-label="Tìm kiếm đồng hồ"
                className="text-[#9a741e] dark:text-[#d4af37] hover:text-[#006039] dark:hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <FontAwesomeIcon icon={faMagnifyingGlass} className="w-3.5 h-3.5" />
              </button>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm đồng hồ, thương hiệu..."
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa"
                  className="text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
                </button>
              )}
            </form>

            {/* Dark / Light Toggle */}
            <button
              onClick={toggleTheme}
              title={theme === "light" ? "Chuyển chế độ Dark Mode" : "Chuyển chế độ Light Mode"}
              aria-label={theme === "light" ? "Chuyển chế độ Dark Mode" : "Chuyển chế độ Light Mode"}
              className="w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#d4af37]/20 border border-[#d4af37]/25 flex items-center justify-center transition-all cursor-pointer text-foreground"
            >
              <FontAwesomeIcon
                icon={theme === "light" ? faMoon : faSun}
                className="w-3.5 h-3.5 text-[#d4af37]"
              />
            </button>

            {/* Compare */}
            {compareList.length > 0 && (
              <button
                onClick={() => {
                  watchAudio.click();
                  setIsCompareOpen(true);
                }}
                className="relative w-9 h-9 rounded-full bg-[#d4af37]/15 border border-[#d4af37]/30 flex items-center justify-center text-[#d4af37] cursor-pointer"
                title="So sánh đồng hồ"
                aria-label="So sánh đồng hồ"
              >
                <FontAwesomeIcon icon={faScaleBalanced} className="w-3.5 h-3.5" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#d4af37] text-black font-mono text-[9px] font-bold flex items-center justify-center">
                  {compareList.length}
                </span>
              </button>
            )}



            {/* User Notifications Center (Orders, Warranties, Repairs, Review Prompts) */}
            <NotificationBell />

            {/* Giỏ Voucher Button */}
            <button
              onClick={() => {
                watchAudio.click();
                setIsVoucherDrawerOpen(true);
              }}
              title="Giỏ Voucher & Ưu Đãi Đặc Quyền"
              aria-label="Giỏ Voucher & Ưu Đãi Đặc Quyền"
              className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#d4af37]/20 border border-[#d4af37]/25 text-foreground font-mono text-xs transition-all hover:scale-102 active:scale-95 cursor-pointer"
            >
              <FontAwesomeIcon icon={faTicket} className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="hidden xl:inline font-medium">Giỏ Voucher</span>
              {availableVouchersCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#d4af37] text-black text-[10px] font-bold">
                  {availableVouchersCount}
                </span>
              )}
            </button>

            {/* Shopping Cart Button */}
            <Link
              href="/cart"
              onClick={() => {
                watchAudio.click();
              }}
              className="flex items-center gap-2 pl-3.5 pr-4 py-2 rounded-full bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] text-black font-mono text-xs font-semibold uppercase tracking-wider shadow-md hover:scale-102 active:scale-95 transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faBagShopping} className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-bold">Giỏ Hàng</span>
              <span className="w-4 h-4 rounded-full bg-black text-[#d4af37] text-[10px] font-bold flex items-center justify-center">
                {totalItems}
              </span>
            </Link>

            {/* User Account Button & Dropdown */}
            <div className="relative" ref={dropdownRef}>
              {isAuthenticated && user ? (
                <div>
                  <button
                    onClick={() => {
                      watchAudio.click();
                      setUserDropdownOpen(!userDropdownOpen);
                    }}
                    className="flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#d4af37]/15 border border-[#d4af37]/35 text-foreground transition-all cursor-pointer"
                    title="Tài khoản"
                  >
                    <div className="relative w-6 h-6 rounded-full bg-gradient-to-br from-[#d4af37] to-[#8c6a21] text-black flex items-center justify-center font-bold text-[10px] font-serif shadow">
                      {user.name.charAt(0)}
                      {pendingUnpaidCount > 0 && (
                        <span
                          title={`${pendingUnpaidCount} đơn hàng chờ thanh toán`}
                          className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border border-black"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-mono font-medium max-w-[80px] sm:max-w-[100px] truncate hidden md:inline">
                      {user.name.split(" ").slice(-1)[0]}
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className={`w-2.5 h-2.5 text-muted-foreground transition-transform duration-200 ${userDropdownOpen ? "rotate-180 text-[#d4af37]" : ""
                        }`}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  {userDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white/95 dark:bg-[#09130e]/95 border border-[#d4af37]/30 shadow-2xl p-2.5 text-foreground dark:text-white backdrop-blur-2xl z-50 animate-fadeIn space-y-1">
                      {/* User Info Bar */}
                      <div className="p-2.5 rounded-xl bg-[#f3efe6] dark:bg-white/[0.04] border border-[#d4af37]/15 dark:border-white/[0.06] mb-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-serif font-medium dark:font-normal text-[#16201a] dark:text-white truncate max-w-[130px]">
                            {user.name}
                          </span>
                          <span
                            className={`text-[9px] font-mono px-2 py-0.5 rounded-full border uppercase tracking-wider font-semibold inline-flex items-center gap-1 shrink-0 ${getVipBadgeColor(
                              user.tierName || user.vipTier
                            )}`}
                          >
                            <FontAwesomeIcon icon={getTierIcon(user.tierName || user.vipTier)} className="text-[8px]" />
                            <span>{getFormattedTierName(user.tierName || user.vipTier)}</span>
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-[#5a665e] dark:text-white/50 truncate mt-0.5 flex items-center justify-between">
                          <span className="truncate">{user.email}</span>
                          {user.discountPercent && user.discountPercent > 0 ? (
                            <span className="text-[#9a761c] dark:text-[#d4af37] font-semibold text-[9px] shrink-0 ml-1">Giảm {user.discountPercent}%</span>
                          ) : null}
                        </div>
                      </div>

                      {/* Menu Links */}
                      <Link
                        href="/account"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-[#16201a]/85 dark:text-white/80 hover:text-[#16201a] dark:hover:text-white hover:bg-[#f3efe6] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <FontAwesomeIcon icon={faUser} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
                        <span>Hồ Sơ</span>
                      </Link>

                      <Link
                        href={pendingUnpaidCount > 0 ? "/account/orders?status=unpaid" : "/account/orders"}
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-[#16201a]/85 dark:text-white/80 hover:text-[#16201a] dark:hover:text-white hover:bg-[#f3efe6] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <FontAwesomeIcon icon={faBoxArchive} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
                          <span>Lịch Sử Đơn Mua</span>
                        </span>
                        {pendingUnpaidCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                            {pendingUnpaidCount} chờ TT
                          </span>
                        )}
                      </Link>

                      <Link
                        href="/account/addresses"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-[#16201a]/85 dark:text-white/80 hover:text-[#16201a] dark:hover:text-white hover:bg-[#f3efe6] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <FontAwesomeIcon icon={faLocationDot} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
                        <span>Sổ Địa Chỉ Bảo Mật</span>
                      </Link>

                      <Link
                        href="/account/vouchers"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-[#16201a]/85 dark:text-white/80 hover:text-[#16201a] dark:hover:text-white hover:bg-[#f3efe6] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <FontAwesomeIcon icon={faTicket} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
                        <span>Ví Voucher & Săn Mã</span>
                      </Link>

                      <Link
                        href="/account/warranties"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-[#16201a]/85 dark:text-white/80 hover:text-[#16201a] dark:hover:text-white hover:bg-[#f3efe6] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <FontAwesomeIcon icon={faShieldHalved} className="w-3.5 h-3.5 text-[#9a761c] dark:text-[#d4af37]" />
                        <span>Thẻ Bảo Hành Điện Tử</span>
                      </Link>



                      <div className="pt-1 border-t border-black/[0.06] dark:border-white/[0.06]">
                        <button
                          onClick={() => {
                            logout();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-mono text-rose-600 dark:text-rose-400/90 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors text-left cursor-pointer"
                        >
                          <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-3.5 h-3.5" />
                          <span>Đăng Xuất An Toàn</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => openAuthModal("login")}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#d4af37]/20 border border-[#d4af37]/25 text-xs font-mono transition-all cursor-pointer text-foreground"
                  title="Đăng nhập"
                >
                  <FontAwesomeIcon icon={faUser} className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span className="hidden xl:inline text-[11px] font-medium tracking-wider uppercase">
                    Đăng Nhập
                  </span>
                </button>
              )}
            </div>

            {/* Mobile Menu Hamburger Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.06] border border-[#d4af37]/25 flex items-center justify-center text-foreground cursor-pointer"
              aria-label="Menu"
            >
              <FontAwesomeIcon
                icon={mobileMenuOpen ? faXmark : faBars}
                className="w-4 h-4 text-[#d4af37]"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden bg-background/95 backdrop-blur-2xl flex flex-col justify-center px-8 py-16 animate-fadeIn">
          <div className="flex flex-col gap-5 text-foreground">
            <form
              onSubmit={handleHeaderSearch}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/85 dark:bg-white/[0.06] border border-[#b38f28]/35 dark:border-[#d4af37]/30"
            >
              <FontAwesomeIcon icon={faMagnifyingGlass} className="w-3.5 h-3.5 text-[#9a741e] dark:text-[#d4af37]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm đồng hồ, thương hiệu..."
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {isAuthenticated && user ? (
              <div className="p-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-[#d4af37]/30 flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono text-[#d4af37] uppercase">{user.vipTier}</div>
                  <div className="font-serif text-lg font-normal text-foreground">{user.name}</div>
                </div>
                <Link
                  href="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-1.5 rounded-full bg-[#d4af37] text-black text-xs font-mono font-bold uppercase"
                >
                  Vào Hồ Sơ
                </Link>
              </div>
            ) : (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal("login");
                }}
                className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] border border-[#d4af37]/30 flex items-center justify-center gap-2 text-[#9a761c] dark:text-[#d4af37] font-mono text-xs uppercase font-semibold"
              >
                <FontAwesomeIcon icon={faUser} className="w-3.5 h-3.5" />
                <span>Đăng Nhập</span>
              </button>
            )}

            <Link
              href="/products"
              onClick={() => setMobileMenuOpen(false)}
              className="text-left font-serif text-xl font-normal text-[#d4af37]"
            >
              Bộ Sưu Tập Kiệt Tác
            </Link>

            <Link
              href="/services"
              onClick={() => setMobileMenuOpen(false)}
              className="text-left font-serif text-xl font-normal hover:text-[#d4af37]"
            >
              Dịch Vụ Sửa Chữa BRU_WATCH
            </Link>

            <Link
              href="/warranty"
              onClick={() => setMobileMenuOpen(false)}
              className="text-left font-serif text-xl font-normal hover:text-[#d4af37]"
            >
              Tra Cứu Bảo Hành Toàn Cầu
            </Link>

            <button
              onClick={() => handleNavClick("luxury-brands")}
              className="text-left font-serif text-xl font-normal hover:text-[#d4af37]"
            >
              Các Hãng Đồng Hồ Danh Tiếng
            </button>

            <div className="pt-4 border-t border-border flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                Âm thanh cơ học:
              </span>
              <button
                onClick={toggleSound}
                className="px-3 py-1.5 rounded-full border border-border text-xs font-mono flex items-center gap-1.5"
              >
                <FontAwesomeIcon icon={soundEnabled ? faVolumeHigh : faVolumeXmark} className="w-3 h-3 text-[#d4af37]" />
                <span>{soundEnabled ? "Bật" : "Tắt"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import {
  PendingUnpaidOrderHint,
  readPendingUnpaidOrderHint,
  savePendingUnpaidOrderHint,
  clearPendingUnpaidOrderHint,
  fetchPendingUnpaidOrdersFromServer,
  getRemainingPaymentMs,
  formatRemainingCountdown,
  PENDING_ORDERS_EVENT,
} from "@/utils/pendingPayment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faClock,
  faCreditCard,
  faEye,
  faCircleXmark,
  faSpinner,
  faBagShopping,
  faShieldHalved,
  faArrowRight,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";

interface PendingPaymentBannerProps {
  variant?: "checkout-empty" | "cart";
  refreshSignal?: number;
  onHasPendingChange?: (hasPending: boolean) => void;
}

export default function PendingPaymentBanner({
  variant = "cart",
  refreshSignal = 0,
  onHasPendingChange,
}: PendingPaymentBannerProps) {
  const { user } = useAuth();
  const { formatPrice, showToast } = useCart();

  const [pendingOrders, setPendingOrders] = useState<PendingUnpaidOrderHint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [repayingOrderId, setRepayingOrderId] = useState<number | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(0);

  const loadPendingOrders = useCallback(async () => {
    const localHint = readPendingUnpaidOrderHint(user?.id);
    if (!user) {
      const fallback = localHint ? [localHint] : [];
      setPendingOrders(fallback);
      onHasPendingChange?.(fallback.length > 0);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const serverOrders = await fetchPendingUnpaidOrdersFromServer();
      setPendingOrders(serverOrders);
      onHasPendingChange?.(serverOrders.length > 0);
    } catch {
      const fallback = localHint ? [localHint] : [];
      setPendingOrders(fallback);
      onHasPendingChange?.(fallback.length > 0);
    } finally {
      setLoading(false);
    }
  }, [user, onHasPendingChange]);

  useEffect(() => {
    loadPendingOrders();
  }, [loadPendingOrders, refreshSignal]);

  // Re-sync when browser restores page from Back/Forward Cache (BFCache) or pending list updates
  useEffect(() => {
    const handlePageShow = () => {
      setRepayingOrderId(null);
      loadPendingOrders();
    };
    const handlePendingChanged = () => {
      loadPendingOrders();
    };
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener(PENDING_ORDERS_EVENT, handlePendingChanged);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener(PENDING_ORDERS_EVENT, handlePendingChanged);
    };
  }, [loadPendingOrders]);

  // Live countdown ticker while there are pending unpaid orders
  useEffect(() => {
    if (pendingOrders.length === 0) return;
    setNowTick(Date.now());
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingOrders.length]);

  const handleContinuePay = async (order: PendingUnpaidOrderHint) => {
    try {
      setRepayingOrderId(order.id);
      watchAudio.click();
      const res = await apiClient.post(`/orders/${order.id}/repay`, {
        paymentMethod: "vnpay",
      });
      const paymentUrl = res.data?.meta?.paymentUrl || res.data?.data?.paymentUrl;
      if (paymentUrl) {
        savePendingUnpaidOrderHint(order, paymentUrl);
        showToast("Đang quay lại cổng thanh toán VNPay...");
        window.location.href = paymentUrl;
        return;
      }
      showToast("Không thể khởi tạo liên kết VNPay. Vui lòng xem chi tiết đơn hàng.");
    } catch (err: any) {
      showToast(
        err.response?.data?.message ||
          "Không thể kết nối lại cổng thanh toán lúc này."
      );
      loadPendingOrders();
    } finally {
      setRepayingOrderId(null);
    }
  };

  const handleCancelPendingOrder = async (order: PendingUnpaidOrderHint) => {
    try {
      setCancellingOrderId(order.id);
      watchAudio.chime();
      const res = await apiClient.post(`/orders/${order.id}/cancel`, {
        reason: "Khách hàng hủy đơn chưa thanh toán khi quay lại từ cổng thanh toán",
      });
      if (res.data?.success) {
        clearPendingUnpaidOrderHint(order.id);
        setConfirmCancelId(null);
        showToast(`Đã hủy đơn hàng #${order.orderCode}.`);
        await loadPendingOrders();
      } else {
        showToast(res.data?.message || "Không thể hủy đơn hàng.");
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể hủy đơn hàng lúc này.");
    } finally {
      setCancellingOrderId(null);
    }
  };

  if (loading && pendingOrders.length === 0) {
    return null;
  }

  if (pendingOrders.length === 0) {
    return null;
  }

  const primaryOrder = pendingOrders[0];
  const remainingMs = getRemainingPaymentMs(primaryOrder.createdAt);
  // keep dependency on nowTick active for live re-render
  void nowTick;
  const countdownText = formatRemainingCountdown(remainingMs);
  const amountVND = Number(primaryOrder.tongTienDonHang || 0);
  const approxUSD = Math.round(amountVND / 25000);

  if (variant === "cart") {
    return (
      <div className="mb-8 rounded-3xl bg-gradient-to-r from-amber-50 via-[#fffcf5] to-white dark:from-amber-950/35 dark:via-[#0d1812] dark:to-[#08100c] border border-[#d4af37]/35 p-5 sm:p-6 shadow-xl backdrop-blur-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <FontAwesomeIcon icon={faClock} className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300 font-semibold">
                  Đơn hàng đang chờ thanh toán
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                  {remainingMs > 0 ? `Giữ đơn ${countdownText}` : "Sắp hết hạn thanh toán"}
                </span>
                {pendingOrders.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-[11px] font-mono text-[#5a665e] dark:text-stone-300">
                    +{pendingOrders.length - 1} đơn khác
                  </span>
                )}
              </div>
              <p className="font-serif text-base sm:text-lg text-[#16201a] dark:text-stone-100 font-normal">
                Đơn <span className="text-[#9a761c] dark:text-[#d4af37]">#{primaryOrder.orderCode}</span>
                {primaryOrder.primaryItemName ? ` • ${primaryOrder.primaryItemName}` : ""} —{" "}
                <span className="text-[#9a761c] dark:text-[#d4af37] font-medium tabular-nums">
                  {formatPrice(approxUSD, amountVND)}
                </span>
              </p>
              <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light">
                Nếu Quý khách vừa quay lại từ cổng thanh toán, bấm nút bên cạnh để thanh toán tiếp hoặc đổi sang phương thức COD.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={repayingOrderId === primaryOrder.id}
              onClick={() => handleContinuePay(primaryOrder)}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
            >
              {repayingOrderId === primaryOrder.id ? (
                <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
              ) : (
                <FontAwesomeIcon icon={faCreditCard} />
              )}
              <span>Thanh Toán Tiếp VNPay</span>
            </button>

            <Link
              href={`/account/orders/${primaryOrder.id}`}
              className="px-4 py-2.5 rounded-full bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-[#e8e1d2] dark:hover:bg-white/[0.1] border border-[#d4af37]/30 text-[#16201a] dark:text-stone-200 font-mono text-xs font-medium flex items-center gap-2 transition-colors"
            >
              <FontAwesomeIcon icon={faEye} className="text-[#9a761c] dark:text-[#d4af37]" />
              <span>Chi Tiết Đơn</span>
            </Link>

            {pendingOrders.length > 1 && (
              <Link
                href="/account/orders?status=unpaid"
                className="px-3.5 py-2.5 rounded-full text-xs font-mono text-[#d4af37] hover:underline flex items-center gap-1"
              >
                <span>Tất cả ({pendingOrders.length})</span>
                <FontAwesomeIcon icon={faArrowRight} className="w-3 h-3" />
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  // variant === "checkout-empty"
  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-3xl mx-auto flex flex-col items-center justify-center">
      <div className="w-full rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0e1a13] dark:to-[#070e0a] border border-[#d4af37]/25 p-6 sm:p-10 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-500 dark:text-amber-300 shadow-lg">
            <FontAwesomeIcon icon={faClock} className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#b38f28] dark:text-[#d4af37] font-semibold">
            Đơn Hàng Chờ Hoàn Tất Thanh Toán
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
            Quý Khách Chưa Hoàn Tất Thanh Toán Cho Đơn #{primaryOrder.orderCode}
          </h2>
          <p className="text-sm text-muted-foreground max-w-lg font-light leading-relaxed">
            Đơn hàng đã được khởi tạo an toàn trên hệ thống (vì vậy giỏ hàng đã được dọn để tránh đặt trùng). Quý khách có thể tiếp tục thanh toán ngay bên dưới hoặc chọn phương thức khác.
          </p>
        </div>

        {/* Summary Box */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
          <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
            <span className="text-xs text-muted-foreground block">Mã đơn hàng</span>
            <span className="font-mono font-semibold text-[#b38f28] dark:text-[#d4af37] block truncate">
              #{primaryOrder.orderCode}
            </span>
          </div>
          <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
            <span className="text-xs text-muted-foreground block">Tổng thanh toán</span>
            <span className="font-serif text-lg font-medium text-foreground block tabular-nums">
              {formatPrice(approxUSD, amountVND)}
            </span>
          </div>
          <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
            <span className="text-xs text-muted-foreground block">Thời gian giữ đơn</span>
            <span className="font-mono font-semibold text-amber-600 dark:text-amber-300 block tabular-nums">
              {remainingMs > 0 ? `Còn ${countdownText}` : "Sắp tự động hủy"}
            </span>
          </div>
        </div>

        {primaryOrder.primaryItemName && (
          <div className="px-4 py-3 rounded-2xl bg-secondary/30 dark:bg-white/[0.03] border border-[#d4af37]/15 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-foreground">
              <FontAwesomeIcon icon={faShieldHalved} className="text-[#d4af37]" />
              <span className="font-medium truncate">
                {primaryOrder.primaryItemName}
                {primaryOrder.itemsCount && primaryOrder.itemsCount > 1
                  ? ` (+${primaryOrder.itemsCount - 1} sản phẩm khác)`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                watchAudio.tick();
                loadPendingOrders();
              }}
              className="text-muted-foreground hover:text-[#d4af37] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <FontAwesomeIcon icon={faRotateRight} className="w-3 h-3" />
              <span>Làm mới</span>
            </button>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={repayingOrderId === primaryOrder.id}
            onClick={() => handleContinuePay(primaryOrder)}
            className="px-7 py-3.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
          >
            {repayingOrderId === primaryOrder.id ? (
              <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
            ) : (
              <FontAwesomeIcon icon={faCreditCard} />
            )}
            <span>
              {repayingOrderId === primaryOrder.id
                ? "Đang Kết Nối VNPay..."
                : "Tiếp Tục Thanh Toán VNPay"}
            </span>
          </button>

          <Link
            href={`/account/orders/${primaryOrder.id}`}
            onClick={() => watchAudio.click()}
            className="px-6 py-3.5 rounded-full border border-[#d4af37]/30 hover:border-[#d4af37]/65 text-foreground text-xs uppercase tracking-[0.12em] font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <FontAwesomeIcon icon={faEye} className="text-[#d4af37]" />
            <span>Chi Tiết / Đổi Sang COD</span>
          </Link>

          {confirmCancelId === primaryOrder.id ? (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={cancellingOrderId === primaryOrder.id}
                onClick={() => handleCancelPendingOrder(primaryOrder)}
                className="px-4 py-3.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/45 text-rose-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {cancellingOrderId === primaryOrder.id ? (
                  <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                ) : (
                  <FontAwesomeIcon icon={faCircleXmark} />
                )}
                <span>Xác Nhận Hủy</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelId(null)}
                className="px-3 py-3.5 rounded-full border border-black/[0.08] dark:border-white/[0.08] text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Giữ lại
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                watchAudio.tick();
                setConfirmCancelId(primaryOrder.id);
              }}
              className="px-5 py-3.5 rounded-full border border-rose-500/25 hover:border-rose-500/50 text-rose-500 dark:text-rose-400 text-xs uppercase tracking-[0.1em] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FontAwesomeIcon icon={faCircleXmark} />
              <span>Hủy Đơn</span>
            </button>
          )}
        </div>

        {/* Multiple pending orders list & secondary navigation */}
        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <Link
            href="/account/orders?status=unpaid"
            className="hover:text-[#d4af37] transition-colors inline-flex items-center gap-1.5"
          >
            <span>
              Xem tất cả đơn chờ thanh toán ({pendingOrders.length})
            </span>
            <FontAwesomeIcon icon={faArrowRight} className="w-3 h-3" />
          </Link>

          <Link
            href="/products"
            className="hover:text-[#d4af37] transition-colors inline-flex items-center gap-1.5"
          >
            <FontAwesomeIcon icon={faBagShopping} className="w-3 h-3" />
            <span>Tiếp tục khám phá bộ sưu tập</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { Suspense, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import apiClient from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faTruck,
  faShieldHalved,
  faQrcode,
  faCertificate,
  faBoxArchive,
  faArrowRight,
  faCopy,
  faHouse,
  faDownload,
  faClock,
  faBolt,
  faSpinner,
  faCheck,
  faBuildingColumns,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import { BOUTIQUE_BANK_CONFIG, generateVietQrUrl } from "@/config/bankConfig";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId");
  const { orders, markOrderAsPaid } = useAuth();
  const { formatPrice, showToast } = useCart();

  const currentOrder = orders.find((o) => o.id === orderId) || orders[0];

  const [isPaid, setIsPaid] = useState<boolean>(currentOrder?.paymentStatus === "paid");
  const [paidReceipt, setPaidReceipt] = useState<any>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [underpaidInfo, setUnderpaidInfo] = useState<{
    paidAmount: number;
    expectedAmount: number;
    remainingAmount: number;
  } | null>(null);

  // Đồng bộ trạng thái nếu order có cập nhật từ context
  useEffect(() => {
    if (currentOrder?.paymentStatus === "paid") {
      setIsPaid(true);
    }
  }, [currentOrder?.paymentStatus]);

  // SePay Real-time Auto-Polling (Tự động lắng nghe giao dịch 24/7 mỗi 2.5s)
  useEffect(() => {
    if (isPaid || !currentOrder?.id) return;

    let isMounted = true;
    const pollInterval = setInterval(async () => {
      try {
        const res = await apiClient.get(`/payment/sepay-status/${encodeURIComponent(currentOrder.id)}`);
        if (isMounted && res.data?.data?.isPaid && !res.data?.data?.isUnderpaid) {
          setIsPaid(true);
          setUnderpaidInfo(null);
          setPaidReceipt(res.data.data.receipt);
          if (markOrderAsPaid) {
            markOrderAsPaid(currentOrder.id);
          }
          watchAudio.chime();
          showToast("Ting ting! SePay xác nhận đã nhận chuyển khoản thành công.");
          clearInterval(pollInterval);
        } else if (isMounted && (res.data?.data?.isUnderpaid || res.data?.data?.status === 'partially_paid')) {
          setIsPaid(false);
          const rec = res.data.data.receipt;
          if (rec) {
            setUnderpaidInfo({
              paidAmount: rec.paidAmount,
              expectedAmount: rec.expectedAmount,
              remainingAmount: rec.remainingAmount,
            });
          }
        }
      } catch (err) {
        // Im lặng để tiếp tục poll ngầm
      }
    }, 2500);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [currentOrder?.id, isPaid, markOrderAsPaid, showToast]);

  // Tính số tiền thiếu: Luôn bằng 50% số tiền của đơn hàng (đảm bảo luôn < totalVND kể cả đơn giá trị nhỏ như 123đ)
  const underpaidSimAmount = currentOrder?.totalVND > 1
    ? Math.floor(currentOrder.totalVND / 2)
    : 0;

  // Dev Webhook Simulator (Bắn webhook SePay giả lập để test ngay lập tức)
  const handleSimulateSepayWebhook = async (simulateUnderpaid = false) => {
    if (!currentOrder) return;
    setIsSimulating(true);
    try {
      const transferAmount = simulateUnderpaid ? underpaidSimAmount : currentOrder.totalVND;
      const mockPayload = {
        isSimulated: true,
        gateway: BOUTIQUE_BANK_CONFIG.bankName || "Vietcombank",
        transactionDate: new Date().toISOString(),
        accountNumber: BOUTIQUE_BANK_CONFIG.accountNumber,
        content: currentOrder.id,
        description: `Thanh toan don hang ${currentOrder.id}`,
        transferType: "in",
        transferAmount: transferAmount,
        expectedAmount: currentOrder.totalVND,
        referenceCode: `SEPAY_MBVCB.${Date.now()}`,
      };

      const res = await apiClient.post("/payment/sepay-webhook", mockPayload);
      if (res.data?.success && !simulateUnderpaid && !res.data?.data?.isUnderpaid) {
        setIsPaid(true);
        setUnderpaidInfo(null);
        setPaidReceipt({
          gateway: mockPayload.gateway,
          referenceCode: mockPayload.referenceCode,
          paidAmount: mockPayload.transferAmount,
          paidAt: mockPayload.transactionDate,
          accountNumber: mockPayload.accountNumber,
        });
        if (markOrderAsPaid) {
          markOrderAsPaid(currentOrder.id);
        }
        watchAudio.chime();
        showToast("⚡ [DEV TEST] SePay: Đã xác nhận thanh toán ĐỦ 100%!");
      } else {
        const remaining = Math.max(0, currentOrder.totalVND - transferAmount);
        setIsPaid(false);
        setUnderpaidInfo({
          paidAmount: transferAmount,
          expectedAmount: currentOrder.totalVND,
          remainingAmount: remaining,
        });
        showToast(`⚠️ [DEV TEST] Khách chỉ chuyển ${transferAmount.toLocaleString("vi-VN")}₫ / Tổng ${currentOrder.totalVND.toLocaleString("vi-VN")}₫!`);
      }
    } catch (err: any) {
      showToast("Lỗi bắn Webhook SePay: " + (err.response?.data?.message || err.message));
    } finally {
      setIsSimulating(false);
    }
  };

  // Reset trạng thái thanh toán về chưa thanh toán (dành cho Dev Test vòng lặp)
  const handleResetPayment = async () => {
    if (!currentOrder) return;
    try {
      await apiClient.post(`/payment/sepay-reset/${encodeURIComponent(currentOrder.id)}`);
      setIsPaid(false);
      setUnderpaidInfo(null);
      setPaidReceipt(null);
      showToast("🔄 Đã reset đơn hàng về trạng thái Chưa Thanh Toán để test tiếp!");
    } catch (err: any) {
      showToast("Lỗi reset đơn: " + (err.response?.data?.message || err.message));
    }
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`Đã sao chép ${label}.`);
  };

  if (!currentOrder) {
    return (
      <div className="min-h-screen pt-32 pb-20 px-4 text-center">
        <h2 className="font-serif text-2xl text-foreground">Không tìm thấy thông tin đơn hàng</h2>
        <Link href="/" className="mt-4 inline-block text-xs font-mono text-[#d4af37] underline">
          Về trang chủ
        </Link>
      </div>
    );
  }

  // VietQR parameters generated dynamically by standard Napas EMVCo
  const vietQrUrl = generateVietQrUrl(currentOrder.totalVND, currentOrder.id, BOUTIQUE_BANK_CONFIG);

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-4xl mx-auto">
      {/* Success Badge & Header */}
      <div className="text-center space-y-3 mb-10">
        <div className={`w-18 h-18 rounded-full border-2 flex items-center justify-center mx-auto text-3xl shadow-xl transition-all duration-500 ${isPaid
          ? "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-emerald-950/50 scale-105"
          : "bg-[#006039]/20 border-emerald-500/50 text-emerald-400 shadow-emerald-950/30 animate-scaleUp"
          }`}>
          <FontAwesomeIcon icon={faCircleCheck} />
        </div>
        <span className="text-[11px] font-mono tracking-[0.3em] uppercase text-[#d4af37] block">
          BIÊN NHẬN ĐIỆN TỬ BẢO MẬT BRU_WATCH
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-normal text-foreground">
          {isPaid ? "Giao Dịch Đã Hoàn Tất Thanh Toán" : "Đơn Đặt Mua Đã Được Tiếp Nhận"}
        </h1>
        <p className="text-xs text-muted-foreground font-light max-w-lg mx-auto leading-relaxed">
          {isPaid ? (
            <span>SePay đã xác nhận thanh toán cho đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong>. Bộ phận Giám Đốc An Ninh đang tiến hành niêm phong kẹp chì bàn giao.</span>
          ) : (
            <span>Kính gửi Quý khách, đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> đã được lưu trong hệ thống và sẵn sàng tiếp nhận thanh toán VietQR.</span>
          )}
        </p>
      </div>

      <div className="space-y-8">
        {/* If Bank Transfer: Show QR Code & Account Info OR Paid Certificate */}
        {(currentOrder.paymentMethod === "bank_transfer_qr" || currentOrder.paymentMethod === "bank_transfer") && (
          isPaid ? (
            /* Luxury Paid Card (SePay Verified) */
            <div className="rounded-3xl bg-gradient-to-br from-[#006039]/25 via-card to-[#070e0a] border-2 border-emerald-500/60 p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-5 animate-scaleUp">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-emerald-500/30 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center text-xl shadow-lg shadow-emerald-950/40">
                    <FontAwesomeIcon icon={faCheck} />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono tracking-widest text-[#d4af37] uppercase block">
                      SEPAY INSTANT SETTLEMENT • NAPAS 24/7
                    </span>
                    <h3 className="font-serif text-lg sm:text-xl font-normal text-emerald-300">
                      Giao Dịch Đã Được Xác Nhận Thành Công
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-mono">
                  <FontAwesomeIcon icon={faBolt} className="text-emerald-400 text-xs" />
                  <span>Đã Khớp Lệnh Tự Động</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="p-3.5 rounded-2xl bg-black/40 border border-emerald-500/20 space-y-1">
                  <span className="text-muted-foreground block text-[10px] uppercase">Số Tiền Tiếp Nhận</span>
                  <span className="text-emerald-400 font-serif text-base font-semibold block">
                    {formatPrice(currentOrder.totalUSD, currentOrder.totalVND)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/40 border border-emerald-500/20 space-y-1">
                  <span className="text-muted-foreground block text-[10px] uppercase">Ngân Hàng Thụ Hưởng</span>
                  <span className="text-foreground font-semibold block">
                    {paidReceipt?.gateway || BOUTIQUE_BANK_CONFIG.bankName}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/40 border border-emerald-500/20 space-y-1">
                  <span className="text-muted-foreground block text-[10px] uppercase">Mã Tham Chiếu GD</span>
                  <span className="text-[#d4af37] font-semibold block truncate">
                    {paidReceipt?.referenceCode || `SEPAY_${currentOrder.id}`}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <p className="leading-relaxed">
                  Sản phẩm của Quý khách đã chính thức bước vào khâu niêm phong và chuẩn bị bàn giao vận chuyển.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-emerald-400 font-mono text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                    ✓ Kích Hoạt Bảo Hành Toàn Cầu
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPayment}
                    className="px-3 py-1 rounded-lg bg-black/40 hover:bg-black/60 border border-emerald-500/30 text-[11px] font-mono text-emerald-300 hover:text-white flex items-center gap-1.5 cursor-pointer transition-all"
                    title="Reset đơn hàng về trạng thái chưa thanh toán để test lại các kịch bản khác"
                  >
                    <FontAwesomeIcon icon={faRotateRight} className="w-2.5 h-2.5 text-[#d4af37]" />
                    <span>🔄 [DEV TEST] Reset Đơn</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Unpaid: Show QR Code & Account Info & Dev Simulator */
            <div className="rounded-3xl bg-card border border-[#d4af37]/40 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="flex flex-col md:flex-row items-center gap-8">
                {/* QR Image Box */}
                <div className="flex flex-col items-center gap-3 shrink-0">
                  <div className="relative w-56 aspect-square rounded-2xl bg-white p-3 shadow-xl border border-[#d4af37]/30 flex flex-col items-center justify-center">
                    <Image
                      src={vietQrUrl}
                      alt="Mã QR Chuyển Khoản VietQR Napas"
                      fill
                      className="object-contain p-2"
                      unoptimized
                    />
                  </div>
                  <a
                    href={vietQrUrl}
                    download={`VietQR-${currentOrder.id}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-mono text-stone-300 hover:text-white transition-all cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faDownload} className="text-[#d4af37]" />
                    <span>Tải Ảnh Mã QR</span>
                  </a>
                </div>

                {/* Bank Details */}
                <div className="flex-1 space-y-3 text-xs font-mono">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-emerald-400 font-semibold uppercase tracking-wider text-xs">
                      <FontAwesomeIcon icon={faQrcode} className="w-3.5 h-3.5" />
                      <span>Quét Mã VietQR Hoặc Chuyển Khoản Nhanh 24/7</span>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                      <FontAwesomeIcon icon={faBolt} className="text-[9px]" />
                      <span>Napas 24/7</span>
                    </span>
                  </div>

                  <div className="space-y-2 pt-1 text-foreground/80">
                    <div className="flex justify-between p-2.5 rounded-xl bg-muted/40 border border-border">
                      <span className="text-muted-foreground">Ngân Hàng:</span>
                      <strong className="text-foreground">{BOUTIQUE_BANK_CONFIG.bankName}</strong>
                    </div>

                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-muted/40 border border-border">
                      <span className="text-muted-foreground">Số Tài Khoản:</span>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#d4af37] text-sm">{BOUTIQUE_BANK_CONFIG.accountNumber}</strong>
                        <button
                          type="button"
                          onClick={() => handleCopy(BOUTIQUE_BANK_CONFIG.accountNumber, "số tài khoản")}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Sao chép"
                        >
                          <FontAwesomeIcon icon={faCopy} className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-between p-2.5 rounded-xl bg-muted/40 border border-border">
                      <span className="text-muted-foreground">Chủ Tài Khoản:</span>
                      <strong className="text-foreground">{BOUTIQUE_BANK_CONFIG.accountHolder}</strong>
                    </div>

                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-muted/40 border border-border">
                      <span className="text-muted-foreground">Số Tiền Cần Chuyển:</span>
                      <div className="flex items-center gap-2">
                        <strong className="text-emerald-400 text-sm font-serif">
                          {formatPrice(currentOrder.totalUSD, currentOrder.totalVND)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleCopy(String(currentOrder.totalVND), "số tiền")}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Sao chép số tiền"
                        >
                          <FontAwesomeIcon icon={faCopy} className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-between items-center p-2.5 rounded-xl bg-muted/40 border border-border">
                      <span className="text-muted-foreground">Nội Dung Chuyển Khoản:</span>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#d4af37] font-bold">{currentOrder.id}</strong>
                        <button
                          type="button"
                          onClick={() => handleCopy(currentOrder.id, "nội dung chuyển khoản")}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Sao chép"
                        >
                          <FontAwesomeIcon icon={faCopy} className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 text-[11px] text-muted-foreground font-light leading-relaxed flex items-start gap-1.5">
                    <FontAwesomeIcon icon={faClock} className="text-[#d4af37] mt-0.5" />
                    <span>
                      Đơn hàng được bảo lưu trong 24 giờ. Quý khách vui lòng giữ đúng nội dung chuyển khoản <strong className="text-white font-mono">{currentOrder.id}</strong> để SePay đối soát tự động nhanh chóng nhất.
                    </span>
                  </div>

                  {/* Cảnh báo nếu chuyển thiếu tiền */}
                  {underpaidInfo && (
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2.5 animate-fadeIn">
                      <FontAwesomeIcon icon={faShieldHalved} className="text-amber-400 mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <strong className="text-white block font-semibold">⚠️ CẢNH BÁO ĐỐI SOÁT: Khách Hàng Chuyển Thiếu Tiền</strong>
                        <p className="text-amber-200/90 text-[11px] leading-relaxed">
                          Hệ thống đã ghi nhận: <span className="font-mono font-bold text-white">{underpaidInfo.paidAmount.toLocaleString("vi-VN")}₫</span> / Tổng hóa đơn: <span className="font-mono text-white">{underpaidInfo.expectedAmount.toLocaleString("vi-VN")}₫</span>.
                          <br />
                          Còn thiếu <span className="font-mono font-bold text-amber-300 underline">{underpaidInfo.remainingAmount.toLocaleString("vi-VN")}₫</span> để hệ thống duyệt đơn và bàn giao kiệt tác.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Real-time Status & Dev Simulator */}
                  <div className="pt-3 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </span>
                      <span>Đang lắng nghe SePay 24/7 (tự động nhận lệnh)...</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        disabled={isSimulating}
                        onClick={() => handleSimulateSepayWebhook(false)}
                        className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 hover:text-white text-xs font-mono flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-102"
                        title="Bắn webhook giả lập thanh toán ĐỦ 100% số tiền đơn hàng"
                      >
                        {isSimulating ? (
                          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-emerald-400" />
                        ) : (
                          <FontAwesomeIcon icon={faBolt} className="text-emerald-400" />
                        )}
                        <span>⚡ [TEST] Giả Lập Chuyển ĐỦ Tiền</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSimulating}
                        onClick={() => handleSimulateSepayWebhook(true)}
                        className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:text-white text-xs font-mono flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-102"
                        title={`Bắn webhook giả lập chỉ chuyển ${underpaidSimAmount.toLocaleString("vi-VN")}₫ (50% giá trị đơn hàng) để kiểm tra đối soát`}
                      >
                        <FontAwesomeIcon icon={faShieldHalved} className="text-amber-400" />
                        <span>⚠️ [TEST] Chuyển Thiếu ({underpaidSimAmount.toLocaleString("vi-VN")}₫)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleResetPayment}
                        className="flex-1 sm:flex-none px-3 py-2 rounded-xl bg-muted/30 hover:bg-muted/60 border border-border text-muted-foreground hover:text-white text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        title="Xóa cache và đưa đơn về trạng thái chưa thanh toán để test lại"
                      >
                        <FontAwesomeIcon icon={faRotateRight} className="w-3 h-3 text-[#d4af37]" />
                        <span>🔄 Reset</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        )}

        {/* Security Dispatch Route & Armored Vehicle Details */}
        <div className="rounded-3xl bg-card border border-border p-6 sm:p-7 space-y-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#006039]/20 text-emerald-400 border border-[#006039]/40 flex items-center justify-center">
              <FontAwesomeIcon icon={faTruck} className="w-4 h-4 text-[#d4af37]" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-normal text-foreground">
                Tiến Trình Giao Nhận Hàng
              </h3>
              <p className="text-xs font-mono text-muted-foreground">
                Mã vận đơn bảo an: <strong className="text-[#d4af37]">{currentOrder.armoredTrackingCode}</strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-muted/30 border border-border text-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Bước 1 • Niêm Phong
              </span>
              <strong className="text-foreground block font-serif">Kẹp Chì Điện Tử</strong>
              <p className="text-muted-foreground text-[11px] font-light">
                Đồng hồ được đặt trong hộp cao cấp, đảm bảo an toàn.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-muted/30 border border-border text-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Bước 2 • Vận Chuyển
              </span>
              <strong className="text-foreground block font-serif">Đang Giao Hàng</strong>
              <p className="text-muted-foreground text-[11px] font-light">
                Di chuyển theo tuyến đường bí mật được mã hóa thời gian thực.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-muted/30 border border-border text-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                Bước 3 • Bàn Giao Tận Tay
              </span>
              <strong className="text-foreground block font-serif">Kiểm Tra Trên Cổ Tay</strong>
              <p className="text-muted-foreground text-[11px] font-light">
                Quý khách ký nhận và kích hoạt thẻ bảo hành điện tử chính hãng.
              </p>
            </div>
          </div>
        </div>

        {/* Assigned Timepieces & Allocated Serials */}
        <div className="rounded-3xl bg-card border border-border p-6 sm:p-7 space-y-4 shadow-lg">
          <h4 className="font-serif text-base font-normal text-foreground flex items-center justify-between">
            <span>Danh Sách Kiệt Tác & Số Serial Cấp Tạm</span>
            <span className="text-xs font-mono text-emerald-400">
              Đã Chứng Nhận
            </span>
          </h4>

          <div className="divide-y divide-border/60">
            {currentOrder.items.map((item, idx) => (
              <div
                key={idx}
                className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5">
                  <div className="relative w-14 h-14 rounded-xl bg-black/40 border border-border overflow-hidden shrink-0">
                    <Image
                      src={item.watch.image}
                      alt={item.watch.name}
                      fill
                      className="object-contain p-1"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#d4af37]">
                      {item.watch.brand}
                    </span>
                    <h5 className="font-serif text-sm font-medium text-foreground">
                      {item.watch.name}
                    </h5>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#d4af37]/10 border border-[#d4af37]/25 text-[10px] font-mono text-[#d4af37] mt-1">
                      <FontAwesomeIcon icon={faCertificate} className="w-2.5 h-2.5" />
                      <span>Số Serial: <strong>{item.serialNumber}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono text-xs">
                  <span className="text-muted-foreground">x{item.quantity}</span>
                  <div className="font-semibold text-foreground font-serif text-sm mt-0.5">
                    {formatPrice(item.watch.priceUSD * item.quantity, item.watch.priceVND * item.quantity)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Link
            href="/account/orders"
            className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-[#d4af37] hover:bg-[#b8952b] text-black font-semibold text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-transform hover:scale-102"
          >
            <FontAwesomeIcon icon={faBoxArchive} className="w-3.5 h-3.5" />
            <span>Theo Dõi Vận Đơn Tại Hồ Sơ</span>
          </Link>

          <Link
            href="/warranty"
            className="w-full sm:w-auto px-7 py-3.5 rounded-full border border-border hover:border-[#d4af37] text-foreground text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
          >
            <FontAwesomeIcon icon={faShieldHalved} className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Tra Cứu Bảo Hành</span>
          </Link>

          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3.5 rounded-full border border-border hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
          >
            <FontAwesomeIcon icon={faHouse} className="w-3 h-3" />
            <span>Về Trang Chủ</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-[#d4af37] font-mono text-xs">
          <span>Đang tạo biên lai bảo mật điện tử...</span>
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}

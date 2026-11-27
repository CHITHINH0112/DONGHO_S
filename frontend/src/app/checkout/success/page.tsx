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
  faCircleExclamation,
  faTriangleExclamation,
  faCreditCard,
  faTruck,
  faShieldHalved,
  faCertificate,
  faBoxArchive,
  faHouse,
  faClock,
  faBolt,
  faSpinner,
  faCheck,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";

const VNPAY_RESPONSE_MESSAGES: Record<string, { title: string; desc: string }> = {
  "00": {
    title: "Giao Dịch Đã Hoàn Tất Thanh Toán",
    desc: "Cổng VNPay đã xác nhận thanh toán thành công.",
  },
  "07": {
    title: "Giao Dịch Nghi Ngờ",
    desc: "Trừ tiền thành công nhưng giao dịch bị nghi ngờ (liên quan tới lừa đảo, bất thường).",
  },
  "09": {
    title: "Thẻ Chưa Kích Hoạt Internet Banking",
    desc: "Thẻ/Tài khoản của Quý khách chưa đăng ký dịch vụ Internet Banking tại ngân hàng.",
  },
  "10": {
    title: "Xác Thực Quá Số Lần",
    desc: "Khách hàng xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.",
  },
  "11": {
    title: "Phiên Giao Dịch Đã Quá Hạn",
    desc: "Đã hết thời gian chờ thanh toán trên Cổng VNPay. Quý khách vui lòng bấm nút bên dưới để thanh toán lại.",
  },
  "12": {
    title: "Thẻ/Tài Khoản Đang Bị Khóa",
    desc: "Thẻ hoặc tài khoản thanh toán của Quý khách đang bị khóa.",
  },
  "13": {
    title: "Mã OTP Không Chính Xác",
    desc: "Quý khách đã nhập sai mã xác thực OTP giao dịch.",
  },
  "24": {
    title: "Giao Dịch Thanh Toán VNPay Đã Bị Hủy",
    desc: "Quý khách vừa bấm hủy phiên giao dịch trên Cổng VNPay. Đơn hàng của Quý khách vẫn được bảo lưu an toàn trong hệ thống.",
  },
  "51": {
    title: "Số Dư Tài Khoản Không Đủ",
    desc: "Tài khoản của Quý khách không đủ số dư để thực hiện giao dịch này.",
  },
  "65": {
    title: "Vượt Quá Hạn Mức Giao Dịch",
    desc: "Tài khoản của Quý khách đã vượt quá hạn mức thanh toán trong ngày.",
  },
  "75": {
    title: "Ngân Hàng Đang Bảo Trì",
    desc: "Ngân hàng phát hành thẻ đang trong thời gian bảo trì hệ thống.",
  },
  "79": {
    title: "Nhập Sai Mật Khẩu Quá Số Lần",
    desc: "Quý khách đã nhập sai mật khẩu quá số lần quy định của ngân hàng.",
  },
  "99": {
    title: "Giao Dịch Không Thành Công",
    desc: "Giao dịch bị từ chối hoặc phát sinh lỗi từ cổng thanh toán/ngân hàng.",
  },
};

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const vnpTxnRef = searchParams.get("vnp_TxnRef");
  const rawOrderId = searchParams.get("orderId") || vnpTxnRef;
  const orderId = rawOrderId && rawOrderId.includes("_") ? rawOrderId.split("_")[0] : rawOrderId;
  const vnpResponseCode = searchParams.get("vnp_ResponseCode");
  const { orders, markOrderAsPaid } = useAuth();
  const { formatPrice, showToast } = useCart();

  const currentOrder = orders.find((o) => o.id === orderId || (orderId && String(o.id).includes(orderId))) || orders[0];

  const [isPaid, setIsPaid] = useState<boolean>(currentOrder?.paymentStatus === "paid");
  const [paidReceipt, setPaidReceipt] = useState<any>(null);
  const [vnpayVerified, setVnpayVerified] = useState<boolean>(false);
  const [isRetryingVNPay, setIsRetryingVNPay] = useState(false);

  // VNPay Return Callback Verification
  useEffect(() => {
    if (!vnpResponseCode || vnpayVerified) return;

    const queryString = window.location.search.replace(/^\?/, "");
    if (!queryString) return;

    apiClient
      .get(`/payment/vnpay/callback?${queryString}`)
      .then((res) => {
        setVnpayVerified(true);
        if (res.data?.data?.isSuccess) {
          setIsPaid(true);
          const vnpData = res.data.data;
          setPaidReceipt({
            gateway: "Cổng Thanh Toán VNPay Sandbox",
            referenceCode: vnpData.transactionNo || searchParams.get("vnp_TransactionNo") || `VNP-${Date.now()}`,
            paidAmount: vnpData.amount || Number(searchParams.get("vnp_Amount") || 0) / 100,
            paidAt: new Date().toISOString(),
            bankCode: vnpData.bankCode || searchParams.get("vnp_BankCode") || "NCB",
            cardType: vnpData.cardType || searchParams.get("vnp_CardType") || "ATM",
          });
          const targetId = vnpData.orderCode || vnpData.orderId || orderId;
          if (targetId && markOrderAsPaid) {
            markOrderAsPaid(String(targetId));
          }
          watchAudio.chime();
          showToast("Xác thực thanh toán qua Cổng VNPay Sandbox thành công!");
        } else {
          setIsPaid(false);
          if (vnpResponseCode === "24") {
            showToast("Quý khách đã hủy phiên thanh toán trên Cổng VNPay.");
          } else {
            showToast(VNPAY_RESPONSE_MESSAGES[vnpResponseCode]?.desc || "Giao dịch VNPay không thành công.");
          }
        }
      })
      .catch((err) => {
        console.warn("Lỗi xác thực callback VNPay:", err);
      });
  }, [vnpResponseCode, vnpayVerified, orderId, markOrderAsPaid, showToast, searchParams]);

  // Đồng bộ trạng thái nếu order có cập nhật từ context
  useEffect(() => {
    if (currentOrder?.paymentStatus === "paid") {
      setIsPaid(true);
    }
  }, [currentOrder?.paymentStatus]);

  // Thanh toán lại bằng VNPay
  const handleRetryVNPay = async () => {
    if (!currentOrder) return;
    setIsRetryingVNPay(true);
    try {
      const res = await apiClient.post("/payment/vnpay/create-url", {
        orderId: currentOrder.id,
        amount: currentOrder.totalVND,
        bankCode: "",
        orderInfo: `Thanh toan don hang #${currentOrder.id} tai BRU_WATCH`,
      });
      if (res.data?.data?.paymentUrl) {
        window.location.href = res.data.data.paymentUrl;
      } else {
        showToast("Không thể tạo liên kết thanh toán VNPay. Vui lòng thử lại!");
      }
    } catch (err: any) {
      showToast("Lỗi kết nối Cổng VNPay: " + (err.response?.data?.message || err.message));
    } finally {
      setIsRetryingVNPay(false);
    }
  };

  // Dev Giả Lập VNPay Thành Công
  const handleSimulateVNPaySuccess = () => {
    if (!currentOrder) return;
    setIsPaid(true);
    setPaidReceipt({
      gateway: "Cổng Thanh Toán VNPay Sandbox",
      referenceCode: `VNP_SIM_${Date.now()}`,
      paidAmount: currentOrder.totalVND,
      paidAt: new Date().toISOString(),
      bankCode: "NCB",
      cardType: "ATM",
    });
    if (markOrderAsPaid) {
      markOrderAsPaid(currentOrder.id);
    }
    watchAudio.chime();
    showToast("⚡ [DEV TEST] Đã giả lập thanh toán VNPay thành công!");
  };

  // Reset trạng thái thanh toán về chưa thanh toán
  const handleResetPayment = () => {
    setIsPaid(false);
    setPaidReceipt(null);
    showToast("🔄 Đã reset đơn hàng về trạng thái Chưa Thanh Toán để tiếp tục thử nghiệm!");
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

  // Phân tích trạng thái giao dịch
  const isCODMethod = currentOrder.paymentMethod === "armored_cod" || (currentOrder.paymentMethod as string) === "cod";
  const isCancelledVNPay = !isCODMethod && !isPaid && vnpResponseCode === "24";
  const isFailedVNPay = !isCODMethod && !isPaid && !!vnpResponseCode && vnpResponseCode !== "00" && vnpResponseCode !== "24";
  const isPendingVNPay = !isCODMethod && !isPaid && !vnpResponseCode;

  // Cấu hình tiêu đề & biểu tượng Hero
  let heroIcon = faCircleCheck;
  let heroIconWrapper = "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-emerald-950/50 scale-105";
  let heroBadge = "BIÊN NHẬN ĐIỆN TỬ BẢO MẬT BRU_WATCH";
  let heroTitle = "Giao Dịch Đã Hoàn Tất Thanh Toán";
  let heroDescription = (
    <span>Đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> đã hoàn tất thanh toán. Xin cảm ơn quý khách đã tin tưởng.</span>
  );

  if (isPaid) {
    heroIcon = faCircleCheck;
    heroIconWrapper = "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-emerald-950/50 scale-105";
    heroBadge = "XÁC NHẬN THANH TOÁN THÀNH CÔNG";
    heroTitle = "Giao Dịch Đã Hoàn Tất Thanh Toán";
    heroDescription = (
      <span>Thanh toán cho đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> đã được xác nhận thành công qua {paidReceipt?.gateway || "Cổng VNPay"}. Bộ phận Giám Đốc An Ninh đang tiến hành niêm phong kẹp chì bàn giao.</span>
    );
  } else if (isCancelledVNPay) {
    heroIcon = faCircleExclamation;
    heroIconWrapper = "bg-amber-500/20 border-amber-500/50 text-amber-400 shadow-amber-950/30 animate-pulse";
    heroBadge = "PHIÊN GIAO DỊCH VNPAY ĐÃ BỊ HỦY (MÃ 24)";
    heroTitle = "Giao Dịch Thanh Toán VNPay Đã Bị Hủy";
    heroDescription = (
      <span>Quý khách vừa bấm hủy phiên giao dịch trên Cổng VNPay. Đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> vẫn đang được bảo lưu an toàn trong 24 giờ. Quý khách có thể tiến hành thanh toán lại ngay bên dưới.</span>
    );
  } else if (isFailedVNPay) {
    heroIcon = faTriangleExclamation;
    heroIconWrapper = "bg-rose-500/20 border-rose-500/50 text-rose-400 shadow-rose-950/30 animate-pulse";
    heroBadge = `THANH TOÁN VNPAY CHƯA HOÀN TẤT (MÃ ${vnpResponseCode})`;
    heroTitle = "Giao Dịch VNPay Chưa Thành Công";
    heroDescription = (
      <span>{VNPAY_RESPONSE_MESSAGES[vnpResponseCode!]?.desc || `Giao dịch VNPay không thành công (Mã lỗi: ${vnpResponseCode}).`} Đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> vẫn đang được bảo lưu an toàn.</span>
    );
  } else if (isPendingVNPay) {
    heroIcon = faClock;
    heroIconWrapper = "bg-amber-500/20 border-amber-500/50 text-amber-400 shadow-amber-950/30";
    heroBadge = "CHỜ THANH TOÁN CỔNG VNPAY";
    heroTitle = "Đơn Đặt Mua Đang Chờ Thanh Toán VNPay";
    heroDescription = (
      <span>Kính gửi Quý khách, đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> đã được lưu trong hệ thống và đang chờ hoàn tất thanh toán qua Cổng VNPay.</span>
    );
  } else if (isCODMethod) {
    heroIcon = faTruck;
    heroIconWrapper = "bg-[#006039]/20 border-emerald-500/50 text-emerald-400 shadow-emerald-950/30";
    heroBadge = "TIẾP NHẬN ĐƠN HÀNG COD THƯỢNG LƯU";
    heroTitle = "Đơn Đặt Mua Đã Được Tiếp Nhận (COD)";
    heroDescription = (
      <span>Đơn hàng <strong className="text-[#d4af37]">#{currentOrder.id}</strong> sẽ được thanh toán trực tiếp khi nhân viên an ninh bàn giao và Quý khách kiểm định sản phẩm trên tay.</span>
    );
  }

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-4xl mx-auto">
      {/* Success / Warning Badge & Header */}
      <div className="text-center space-y-3 mb-10">
        <div className={`w-18 h-18 rounded-full border-2 flex items-center justify-center mx-auto text-3xl shadow-xl transition-all duration-500 ${heroIconWrapper}`}>
          <FontAwesomeIcon icon={heroIcon} />
        </div>
        <span className="text-[11px] font-mono tracking-[0.3em] uppercase text-[#d4af37] block">
          {heroBadge}
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-normal text-foreground">
          {heroTitle}
        </h1>
        <p className="text-xs text-muted-foreground font-light max-w-lg mx-auto leading-relaxed">
          {heroDescription}
        </p>
      </div>

      <div className="space-y-8">
        {/* ======================================================== */}
        {/* KHỐI 1: NẾU ĐÃ THANH TOÁN THÀNH CÔNG VNPAY                */}
        {/* ======================================================== */}
        {isPaid && (
          <div className="rounded-3xl bg-gradient-to-br from-[#006039]/25 via-card to-[#070e0a] border-2 border-emerald-500/60 p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-5 animate-scaleUp">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-emerald-500/30 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center text-xl shadow-lg shadow-emerald-950/40">
                  <FontAwesomeIcon icon={faCheck} />
                </div>
                <div>
                  <span className="text-[10px] font-mono tracking-widest text-[#d4af37] uppercase block">
                    {paidReceipt?.gateway || "CỔNG THANH TOÁN VNPAY SANDBOX"} • GIAO DỊCH TRỰC TUYẾN
                  </span>
                  <h3 className="font-serif text-lg sm:text-xl font-normal text-emerald-300">
                    Giao Dịch Đã Được Xác Nhận Thành Công
                  </h3>
                </div>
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
                <span className="text-muted-foreground block text-[10px] uppercase">Ngân Hàng Thanh Toán</span>
                <span className="text-foreground font-semibold block">
                  {paidReceipt?.bankCode || "Ngân hàng NCB (VNPay)"}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/40 border border-emerald-500/20 space-y-1">
                <span className="text-muted-foreground block text-[10px] uppercase">Mã Tham Chiếu GD</span>
                <span className="text-[#d4af37] font-semibold block truncate">
                  {paidReceipt?.referenceCode || `VNP_${currentOrder.id}`}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <p className="leading-relaxed">
                Sản phẩm của Quý khách đã chính thức bước vào khâu niêm phong và chuẩn bị bàn giao vận chuyển.
              </p>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* KHỐI 2: NẾU ĐƠN VNPAY CHƯA THANH TOÁN (HỦY / LỖI / CHỜ THANH TOÁN)        */}
        {/* ========================================================================= */}
        {!isPaid && !isCODMethod && (
          <div className="rounded-3xl bg-gradient-to-br from-amber-950/20 via-card to-black/60 border-2 border-amber-500/50 p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-6 animate-scaleUp">
            {/* Header Card */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center text-xl shadow-lg shadow-amber-950/30">
                  <FontAwesomeIcon icon={faCreditCard} />
                </div>
                <div>
                  <span className="text-[10px] font-mono tracking-widest text-[#d4af37] uppercase block">
                    CỔNG THANH TOÁN TRỰC TUYẾN VNPAY • ATM NỘI ĐỊA & VNPAY-QR
                  </span>
                  <h3 className="font-serif text-lg sm:text-xl font-normal text-amber-200">
                    {isCancelledVNPay ? "Phiên Giao Dịch Đã Bị Hủy Bỏ" : isFailedVNPay ? "Giao Dịch VNPay Chưa Hoàn Tất" : "Đang Chờ Quý Khách Thanh Toán"}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-mono">
                <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-400 text-xs" />
                <span>{isCancelledVNPay ? "ĐÃ HỦY (MÃ 24)" : isFailedVNPay ? `LỖI (MÃ ${vnpResponseCode})` : "CHƯA THANH TOÁN"}</span>
              </div>
            </div>

            {/* Thông báo lý do rõ ràng */}
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200/90 space-y-1.5 leading-relaxed">
              <div className="flex items-center gap-2 text-amber-300 font-semibold font-mono text-xs uppercase">
                <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-400" />
                <span>
                  {isCancelledVNPay
                    ? "Quý khách vừa bấm Hủy giao dịch trên Cổng VNPay"
                    : isFailedVNPay
                      ? (VNPAY_RESPONSE_MESSAGES[vnpResponseCode!]?.title || "Giao dịch VNPay chưa hoàn tất")
                      : "Đơn hàng đang chờ thanh toán qua VNPay"}
                </span>
              </div>
              <p className="text-[11px] text-amber-200/80">
                {isCancelledVNPay ? (
                  <>
                    Quý khách đã chủ động hủy thanh toán tại trang thanh toán của VNPay. Đơn hàng của Quý khách vẫn được <strong>bảo lưu trong 24 giờ</strong> với đầy đủ giá trị ưu đãi và phân bổ số serial cấp tạm. Quý khách có thể bấm <strong>&ldquo;Thanh Toán Lại Bằng Cổng VNPay&rdquo;</strong> bên dưới để hoàn tất giao dịch bất cứ lúc nào.
                  </>
                ) : isFailedVNPay ? (
                  <>
                    {VNPAY_RESPONSE_MESSAGES[vnpResponseCode!]?.desc || "Giao dịch không thành công."} Quý khách có thể bấm thanh toán lại bằng VNPay để chọn lại ngân hàng hoặc thử lại.
                  </>
                ) : (
                  <>
                    Đơn hàng đã được lưu an toàn trong hệ thống. Quý khách vui lòng hoàn tất thanh toán để kích hoạt quy trình niêm phong kẹp chì và xuất kho vận chuyển.
                  </>
                )}
              </p>
            </div>

            {/* Tóm tắt số tiền */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="p-3.5 rounded-2xl bg-black/40 border border-amber-500/20 space-y-1">
                <span className="text-muted-foreground block text-[10px] uppercase">Số Tiền Cần Thanh Toán</span>
                <span className="text-[#d4af37] font-serif text-base font-semibold block">
                  {formatPrice(currentOrder.totalUSD, currentOrder.totalVND)}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/40 border border-amber-500/20 space-y-1">
                <span className="text-muted-foreground block text-[10px] uppercase">Cổng Thanh Toán</span>
                <span className="text-foreground font-semibold block">
                  VNPay Sandbox (ATM / VNPAY-QR)
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/40 border border-amber-500/20 space-y-1">
                <span className="text-muted-foreground block text-[10px] uppercase">Mã Đơn Hàng</span>
                <span className="text-foreground font-semibold block truncate">
                  {currentOrder.id}
                </span>
              </div>
            </div>

            {/* Hàng nút hành động chính */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="w-full sm:w-auto">
                {/* Nút Thanh Toán Lại VNPay */}
                <button
                  type="button"
                  disabled={isRetryingVNPay}
                  onClick={handleRetryVNPay}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#d4af37] hover:bg-[#b8952b] text-black font-semibold text-xs font-mono uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-xl shadow-amber-950/40 transition-all hover:scale-102 cursor-pointer"
                >
                  {isRetryingVNPay ? (
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin text-black" />
                  ) : (
                    <FontAwesomeIcon icon={faBolt} className="text-black" />
                  )}
                  <span>{isRetryingVNPay ? "Đang Kết Nối VNPay..." : "Thanh Toán Lại Bằng Cổng VNPay"}</span>
                </button>
              </div>

              {/* Dev Test Controls */}
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleSimulateVNPaySuccess}
                  className="px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 hover:text-white text-[11px] font-mono flex items-center gap-1.5 cursor-pointer transition-all"
                  title="Giả lập thanh toán VNPay thành công ngay lập tức để test giao diện nhận hàng"
                >
                  <FontAwesomeIcon icon={faCheck} className="text-emerald-400 text-xs" />
                  <span>⚡ [TEST] Giả Lập Trả Tiền Thành Công</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetPayment}
                  className="px-3 py-2 rounded-xl bg-muted/30 hover:bg-muted/60 border border-border text-muted-foreground hover:text-white text-[11px] font-mono flex items-center gap-1 cursor-pointer transition-all"
                  title="Xóa cache và đưa đơn về trạng thái chưa thanh toán để test lại"
                >
                  <FontAwesomeIcon icon={faRotateRight} className="w-2.5 h-2.5 text-[#d4af37]" />
                  <span>🔄 Reset</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* KHỐI 3: NẾU LÀ ĐƠN COD (THANH TOÁN KHI NHẬN HÀNG)                         */}
        {/* ========================================================================= */}
        {!isPaid && isCODMethod && (
          <div className="rounded-3xl bg-card border border-emerald-500/30 p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center text-xl">
                <FontAwesomeIcon icon={faTruck} />
              </div>
              <div>
                <span className="text-[10px] font-mono tracking-widest text-[#d4af37] uppercase block">
                  PHƯƠNG THỨC COD • KIỂM ĐỊNH TRỰC TIẾP
                </span>
                <h3 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                  Thanh Toán Tiền Mặt Khi Nhận Hàng
                </h3>
              </div>
            </div>
            <p className="text-xs text-muted-foreground font-light leading-relaxed">
              Quý khách sẽ được mở hộp niêm phong, kiểm định máy đo cơ khí và số serial chính hãng trên cổ tay trước khi tiến hành thanh toán cho nhân viên bảo an vận chuyển.
            </p>
          </div>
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

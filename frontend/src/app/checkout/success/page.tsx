"use client";

import React, { Suspense, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import apiClient from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { normalizeImageUrl } from "@/utils/productMapper";
import {
  clearPendingUnpaidOrderHint,
  readPendingUnpaidOrderHint,
  savePendingUnpaidOrderHint,
} from "@/utils/pendingPayment";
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
  const { user, orders, markOrderAsPaid } = useAuth();
  const { formatPrice, showToast } = useCart();

  const [fetchedOrder, setFetchedOrder] = useState<any>(null);
  const [fetchingOrder, setFetchingOrder] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState<boolean>(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Đồng bộ trực tiếp đơn hàng thật từ DB nếu user đã đăng nhập
  useEffect(() => {
    if (!user) return;
    const hint = readPendingUnpaidOrderHint(user.id);
    const lookupId = orderId || (hint?.id ? String(hint.id) : null);
    if (!lookupId) return;

    let mounted = true;
    setFetchingOrder(true);
    apiClient
      .get(`/orders/${encodeURIComponent(lookupId)}`)
      .then((res) => {
        if (mounted && res.data?.success && res.data?.data) {
          setFetchedOrder(res.data.data);
          if (res.data.data.paymentStatus === "paid") {
            clearPendingUnpaidOrderHint(res.data.data.id);
          }
        }
      })
      .catch(() => {
        // Fallback sang dữ liệu local nếu cần
      })
      .finally(() => {
        if (mounted) setFetchingOrder(false);
      });

    return () => {
      mounted = false;
    };
  }, [user, orderId]);

  const localOrder = orderId
    ? orders.find((o) => String(o.id) === String(orderId) || String(o.id).includes(orderId))
    : orders[0];

  const currentOrder: any = fetchedOrder
    ? {
        id: fetchedOrder.orderCode || String(fetchedOrder.id),
        backendId: Number(fetchedOrder.id),
        totalVND: Number(fetchedOrder.tongTienDonHang || 0),
        totalUSD: Math.round(Number(fetchedOrder.tongTienDonHang || 0) / 25000),
        paymentMethod:
          fetchedOrder.paymentMethod === "cod" ? "armored_cod" : fetchedOrder.paymentMethod,
        paymentStatus: fetchedOrder.paymentStatus === "paid" ? "paid" : "pending",
        armoredTrackingCode: fetchedOrder.shipment?.trackingCode || `GHN-LUX-${fetchedOrder.id}`,
        items: (fetchedOrder.items || []).map((it: any) => ({
          quantity: Number(it.quantity || 1),
          serialNumber: it.serials?.[0]?.serialNumber || "",
          watch: {
            brand: it.variant?.product?.brand?.name || "BRU_WATCH",
            name: it.variant?.product?.name || "Đồng Hồ Chế Tác",
            image:
              it.variant?.images?.[0]?.imageUrl ||
              it.variant?.product?.imageUrl ||
              "/images/submariner-emerald.jpg",
            priceVND: Number(it.giaSanPhamTaiLucDo || it.variant?.price || 0),
            priceUSD: Math.round(
              Number(it.giaSanPhamTaiLucDo || it.variant?.price || 0) / 25000
            ),
          },
        })),
      }
    : localOrder;

  const [isPaid, setIsPaid] = useState<boolean>(currentOrder?.paymentStatus === "paid");
  const [paidReceipt, setPaidReceipt] = useState<any>(null);
  const [vnpayVerified, setVnpayVerified] = useState<boolean>(false);
  const [isRetryingVNPay, setIsRetryingVNPay] = useState(false);
  const vnpVerifyInFlightRef = React.useRef<boolean>(false);

  // VNPay Return Callback Verification
  useEffect(() => {
    if (!vnpResponseCode || vnpayVerified || vnpVerifyInFlightRef.current) return;

    const queryString = window.location.search.replace(/^\?/, "");
    if (!queryString) return;

    vnpVerifyInFlightRef.current = true;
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
          clearPendingUnpaidOrderHint(vnpData.orderId || targetId);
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
        vnpVerifyInFlightRef.current = false;
        console.warn("Lỗi xác thực callback VNPay:", err);
        showToast("Không thể xác thực kết quả VNPay lúc này. Vui lòng kiểm tra lại đơn hàng.");
      });
  }, [vnpResponseCode, vnpayVerified, orderId]);

  // Đồng bộ trạng thái nếu order có cập nhật từ context
  useEffect(() => {
    if (currentOrder?.paymentStatus === "paid") {
      setIsPaid(true);
      clearPendingUnpaidOrderHint(currentOrder?.backendId || currentOrder?.id);
    } else if (currentOrder && vnpResponseCode !== "00") {
      setIsPaid(false);
    }
  }, [currentOrder?.paymentStatus, currentOrder?.backendId, currentOrder?.id, vnpResponseCode]);

  // Thanh toán lại bằng VNPay
  const handleRetryVNPay = async () => {
    if (!currentOrder) return;
    setIsRetryingVNPay(true);
    try {
      if (currentOrder.backendId) {
        const res = await apiClient.post(`/orders/${currentOrder.backendId}/repay`, {
          paymentMethod: "vnpay",
        });
        const repayUrl = res.data?.meta?.paymentUrl || res.data?.data?.paymentUrl;
        if (repayUrl) {
          savePendingUnpaidOrderHint(
            {
              id: currentOrder.backendId,
              orderCode: currentOrder.id,
              tongTienDonHang: currentOrder.totalVND,
              paymentMethod: "vnpay",
              paymentStatus: "unpaid",
              orderStatus: "pending",
              createdAt: fetchedOrder?.createdAt || new Date().toISOString(),
              userId: user?.id ? Number(user.id) : null,
            },
            repayUrl
          );
          window.location.href = repayUrl;
          return;
        }
      }

      const res = await apiClient.post("/payment/vnpay/create-url", {
        orderId: currentOrder.backendId || currentOrder.id,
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
    clearPendingUnpaidOrderHint(currentOrder.backendId || currentOrder.id);
    watchAudio.chime();
    showToast("⚡ [DEV TEST] Đã giả lập thanh toán VNPay thành công!");
  };

  // Reset trạng thái thanh toán về chưa thanh toán
  const handleResetPayment = () => {
    setIsPaid(false);
    setPaidReceipt(null);
    showToast("🔄 Đã reset đơn hàng về trạng thái Chưa Thanh Toán để tiếp tục thử nghiệm!");
  };

  if (!currentOrder && fetchingOrder) {
    return (
      <div className="min-h-screen pt-32 pb-20 px-4 text-center flex flex-col items-center justify-center gap-3">
        <FontAwesomeIcon icon={faSpinner} className="w-7 h-7 text-[#d4af37] animate-spin" />
        <p className="text-xs font-mono text-muted-foreground">
          Đang đồng bộ thông tin đơn hàng từ hệ thống...
        </p>
      </div>
    );
  }

  if (!hydrated || fetchingOrder) {
    return (
      <div className="min-h-screen pt-32 pb-20 px-4 text-center space-y-3">
        <FontAwesomeIcon icon={faSpinner} className="w-6 h-6 animate-spin text-[#d4af37]" />
        <p className="text-xs font-mono text-muted-foreground">Đang đồng bộ hồ sơ đơn hàng...</p>
      </div>
    );
  }

  if (!currentOrder) {
    return (
      <div className="min-h-screen pt-32 pb-20 px-4 text-center space-y-3">
        <h2 className="font-serif text-2xl font-normal text-foreground">Không tìm thấy thông tin đơn hàng</h2>
        <div className="flex items-center justify-center gap-4 pt-2">
          <Link href="/account/orders" className="text-xs font-medium text-[#b38f28] dark:text-[#d4af37] hover:underline">
            Xem lịch sử đơn mua
          </Link>
          <Link href="/" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Về trang chủ
          </Link>
        </div>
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
  let heroIconWrapper = "bg-emerald-500/15 border-emerald-400/40 text-emerald-500 dark:text-emerald-300";
  let heroBadge = "Xác nhận thanh toán";
  let heroTitle = "Thanh Toán Thành Công";
  let heroDescription = (
    <span>Đơn hàng <strong className="text-[#b38f28] dark:text-[#d4af37]">#{currentOrder.id}</strong> đã hoàn tất thanh toán. Cảm ơn Quý khách.</span>
  );

  if (isPaid) {
    heroIcon = faCircleCheck;
    heroIconWrapper = "bg-emerald-500/15 border-emerald-400/40 text-emerald-500 dark:text-emerald-300";
    heroBadge = "Đã thanh toán";
    heroTitle = "Thanh Toán Thành Công";
    heroDescription = (
      <span>Đơn hàng <strong className="text-[#b38f28] dark:text-[#d4af37]">#{currentOrder.id}</strong> đã được xác nhận qua {paidReceipt?.gateway || "VNPay"} và đang chuẩn bị bàn giao.</span>
    );
  } else if (isCancelledVNPay) {
    heroIcon = faCircleExclamation;
    heroIconWrapper = "bg-amber-500/15 border-amber-500/40 text-amber-500 dark:text-amber-400";
    heroBadge = "Giao dịch đã hủy";
    heroTitle = "Thanh Toán VNPay Chưa Hoàn Tất";
    heroDescription = (
      <span>Đơn hàng <strong className="text-[#b38f28] dark:text-[#d4af37]">#{currentOrder.id}</strong> vẫn được bảo lưu an toàn. Quý khách có thể thanh toán lại bên dưới.</span>
    );
  } else if (isFailedVNPay) {
    heroIcon = faTriangleExclamation;
    heroIconWrapper = "bg-rose-500/15 border-rose-500/40 text-rose-500 dark:text-rose-400";
    heroBadge = `Chưa hoàn tất (Mã ${vnpResponseCode})`;
    heroTitle = "Giao Dịch Chưa Thành Công";
    heroDescription = (
      <span>{VNPAY_RESPONSE_MESSAGES[vnpResponseCode!]?.desc || `Giao dịch không thành công (Mã: ${vnpResponseCode}).`}</span>
    );
  } else if (isPendingVNPay) {
    heroIcon = faClock;
    heroIconWrapper = "bg-amber-500/15 border-amber-500/40 text-amber-500 dark:text-amber-400";
    heroBadge = "Chờ thanh toán";
    heroTitle = "Đơn Hàng Chờ Thanh Toán";
    heroDescription = (
      <span>Đơn hàng <strong className="text-[#b38f28] dark:text-[#d4af37]">#{currentOrder.id}</strong> đã được lưu và đang chờ thanh toán qua VNPay.</span>
    );
  } else if (isCODMethod) {
    heroIcon = faTruck;
    heroIconWrapper = "bg-[#006039]/15 border-[#d4af37]/35 text-[#d4af37]";
    heroBadge = "Tiếp nhận đơn hàng";
    heroTitle = "Đặt Hàng Thành Công (COD)";
    heroDescription = (
      <span>Đơn hàng <strong className="text-[#b38f28] dark:text-[#d4af37]">#{currentOrder.id}</strong> sẽ được thanh toán khi Quý khách kiểm tra và nhận đồng hồ.</span>
    );
  }

  return (
    <div className="relative min-h-screen pt-28 pb-24 px-4 sm:px-8 max-w-4xl mx-auto">
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[320px] rounded-full bg-[#d4af37]/[0.04] blur-3xl" />
      </div>

      {/* Header */}
      <div className="text-center space-y-3 mb-10">
        <div className={`w-16 h-16 rounded-full border flex items-center justify-center mx-auto text-2xl shadow-lg transition-all duration-500 ${heroIconWrapper}`}>
          <FontAwesomeIcon icon={heroIcon} />
        </div>
        <span className="text-xs font-medium tracking-[0.16em] uppercase text-[#b38f28] dark:text-[#d4af37] block">
          {heroBadge}
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-normal text-foreground">
          {heroTitle}
        </h1>
        <p className="text-sm text-muted-foreground font-light max-w-lg mx-auto leading-relaxed">
          {heroDescription}
        </p>
      </div>

      <div className="space-y-6">
        {/* KHỐI 1: ĐÃ THANH TOÁN VNPAY */}
        {isPaid && (
          <div className="rounded-3xl bg-card/95 dark:bg-gradient-to-br dark:from-[#006039]/20 dark:via-[#0b1510] dark:to-[#070e0a] border border-emerald-500/30 p-6 sm:p-8 shadow-lg space-y-5">
            <div className="flex items-center gap-3.5 border-b border-black/[0.06] dark:border-white/[0.06] pb-4">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-lg">
                <FontAwesomeIcon icon={faCheck} />
              </div>
              <div>
                <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium block">
                  {paidReceipt?.gateway || "Cổng thanh toán VNPay"}
                </span>
                <h3 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                  Giao Dịch Đã Xác Nhận
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Số tiền</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-serif text-lg font-medium block tabular-nums">
                  {formatPrice(currentOrder.totalUSD, currentOrder.totalVND)}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Ngân hàng</span>
                <span className="text-foreground font-medium block">
                  {paidReceipt?.bankCode || "NCB (VNPay)"}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Mã tham chiếu</span>
                <span className="text-[#b38f28] dark:text-[#d4af37] font-medium block truncate tabular-nums">
                  {paidReceipt?.referenceCode || `VNP_${currentOrder.id}`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* KHỐI 2: VNPAY CHƯA THANH TOÁN */}
        {!isPaid && !isCODMethod && (
          <div className="rounded-3xl bg-card/95 dark:bg-gradient-to-br dark:from-amber-950/20 dark:via-[#0b1510] dark:to-[#070e0a] border border-amber-500/30 p-6 sm:p-8 shadow-lg space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.06] pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center text-lg">
                  <FontAwesomeIcon icon={faCreditCard} />
                </div>
                <div>
                  <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium block">
                    Cổng thanh toán VNPay
                  </span>
                  <h3 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                    {isCancelledVNPay ? "Đã Hủy Phiên Giao Dịch" : isFailedVNPay ? "Thanh Toán Chưa Thành Công" : "Chờ Thanh Toán"}
                  </h3>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 text-xs font-medium w-fit">
                <FontAwesomeIcon icon={faCircleExclamation} className="w-3 h-3" />
                <span>{isCancelledVNPay ? "Đã hủy" : isFailedVNPay ? `Mã lỗi ${vnpResponseCode}` : "Chưa thanh toán"}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Số tiền cần thanh toán</span>
                <span className="text-[#b38f28] dark:text-[#d4af37] font-serif text-lg font-medium block tabular-nums">
                  {formatPrice(currentOrder.totalUSD, currentOrder.totalVND)}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Phương thức</span>
                <span className="text-foreground font-medium block">VNPay (ATM / QR)</span>
              </div>
              <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-black/35 border border-black/[0.05] dark:border-white/[0.06] space-y-1">
                <span className="text-muted-foreground block text-xs">Mã đơn hàng</span>
                <span className="text-foreground font-medium block truncate tabular-nums">{currentOrder.id}</span>
              </div>
            </div>

            <div className="pt-1 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                disabled={isRetryingVNPay}
                onClick={handleRetryVNPay}
                className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#d4af37] to-[#b89225] text-black font-semibold text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:brightness-105 transition-all cursor-pointer"
              >
                {isRetryingVNPay ? (
                  <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                ) : (
                  <FontAwesomeIcon icon={faBolt} />
                )}
                <span>{isRetryingVNPay ? "Đang Kết Nối..." : "Thanh Toán Lại Qua VNPay"}</span>
              </button>

              {process.env.NODE_ENV === "development" && (
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={handleSimulateVNPaySuccess}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all"
                    title="Giả lập thanh toán VNPay thành công để test"
                  >
                    <FontAwesomeIcon icon={faCheck} className="w-3 h-3" />
                    <span>Giả lập thành công</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetPayment}
                    className="px-3.5 py-2.5 rounded-xl bg-secondary/40 dark:bg-white/[0.04] hover:bg-secondary dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] text-muted-foreground hover:text-foreground text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all"
                    title="Đặt lại trạng thái chưa thanh toán"
                  >
                    <FontAwesomeIcon icon={faRotateRight} className="w-3 h-3 text-[#d4af37]" />
                    <span>Reset</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* KHỐI 3: COD */}
        {!isPaid && isCODMethod && (
          <div className="rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0e1a13] dark:to-[#08100c] border border-[#d4af37]/20 p-6 sm:p-8 shadow-sm space-y-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#006039]/15 text-[#d4af37] border border-[#d4af37]/25 flex items-center justify-center text-lg">
                <FontAwesomeIcon icon={faTruck} />
              </div>
              <div>
                <h3 className="font-serif text-lg sm:text-xl font-normal text-foreground">
                  Thanh Toán Khi Nhận Hàng (COD)
                </h3>
                <p className="text-xs sm:text-[13px] text-muted-foreground font-light">
                  Quý khách được mở hộp kiểm tra số Serial trước khi thanh toán.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Delivery Steps */}
        <div className="rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0d1812]/90 dark:to-[#08100c]/95 border border-[#d4af37]/15 p-6 sm:p-7 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-normal text-foreground">
              Tiến Trình Giao Nhận
            </h3>
            <span className="text-xs text-muted-foreground tabular-nums">
              Mã vận đơn: <strong className="text-[#b38f28] dark:text-[#d4af37] font-medium">{currentOrder.armoredTrackingCode}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-white/[0.02] border border-black/[0.05] dark:border-white/[0.06] space-y-1">
              <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium block">1. Đóng gói</span>
              <strong className="text-foreground block font-serif text-sm font-medium">Kiểm định & niêm phong</strong>
              <p className="text-muted-foreground text-xs font-light">Kiểm tra ngoại quan và số Serial.</p>
            </div>

            <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-white/[0.02] border border-black/[0.05] dark:border-white/[0.06] space-y-1">
              <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium block">2. Vận chuyển</span>
              <strong className="text-foreground block font-serif text-sm font-medium">Giao hàng bảo hiểm</strong>
              <p className="text-muted-foreground text-xs font-light">Bảo hiểm 100% giá trị đơn hàng.</p>
            </div>

            <div className="p-4 rounded-2xl bg-secondary/40 dark:bg-white/[0.02] border border-black/[0.05] dark:border-white/[0.06] space-y-1">
              <span className="text-xs text-[#b38f28] dark:text-[#d4af37] font-medium block">3. Bàn giao</span>
              <strong className="text-foreground block font-serif text-sm font-medium">Nhận máy & bảo hành</strong>
              <p className="text-muted-foreground text-xs font-light">Kích hoạt thẻ bảo hành điện tử.</p>
            </div>
          </div>
        </div>

        {/* Ordered Items */}
        <div className="rounded-3xl bg-card/95 dark:bg-gradient-to-b dark:from-[#0d1812]/90 dark:to-[#08100c]/95 border border-[#d4af37]/15 p-6 sm:p-7 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-normal text-foreground">
              Sản Phẩm Đã Đặt
            </h3>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Chính hãng
            </span>
          </div>

          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {(currentOrder.items as any[]).map((item: any, idx: number) => (
              <div key={idx} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative w-14 h-14 rounded-2xl bg-secondary/40 dark:bg-black/40 border border-[#d4af37]/15 overflow-hidden shrink-0">
                    <Image
                      src={normalizeImageUrl(item.watch.image)}
                      alt={item.watch.name}
                      fill
                      unoptimized
                      className="object-contain p-1.5"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-[#b38f28] dark:text-[#d4af37]">
                      {item.watch.brand}
                    </span>
                    <h4 className="font-serif text-sm sm:text-base font-medium text-foreground">
                      {item.watch.name}
                    </h4>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/20 text-xs text-[#b38f28] dark:text-[#d4af37] mt-1">
                      <FontAwesomeIcon icon={faCertificate} className="w-3 h-3" />
                      <span>Serial: <strong className="font-medium">{item.serialNumber}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="text-right text-xs sm:text-sm">
                  <span className="text-muted-foreground">x{item.quantity}</span>
                  <div className="font-medium text-foreground font-serif text-sm sm:text-base mt-0.5 tabular-nums">
                    {formatPrice(item.watch.priceUSD * item.quantity, item.watch.priceVND * item.quantity)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
          <Link
            href={currentOrder.backendId ? `/account/orders/${currentOrder.backendId}` : "/account/orders"}
            className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b89225] text-black font-semibold text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:brightness-105 transition-all"
          >
            <FontAwesomeIcon icon={faBoxArchive} className="w-3.5 h-3.5" />
            <span>{currentOrder.backendId ? "Chi Tiết & Thanh Toán Đơn" : "Theo Dõi Đơn Hàng"}</span>
          </Link>

          <Link
            href="/warranty"
            className="w-full sm:w-auto px-6 py-3.5 rounded-full border border-[#d4af37]/25 hover:border-[#d4af37]/60 text-foreground text-xs uppercase tracking-[0.12em] font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <FontAwesomeIcon icon={faShieldHalved} className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Tra Cứu Bảo Hành</span>
          </Link>

          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3.5 rounded-full border border-black/[0.08] dark:border-white/[0.1] hover:bg-secondary/50 dark:hover:bg-white/[0.05] text-muted-foreground hover:text-foreground text-xs uppercase tracking-[0.12em] font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <FontAwesomeIcon icon={faHouse} className="w-3 h-3" />
            <span>Trang Chủ</span>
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
        <div className="min-h-screen bg-background flex items-center justify-center text-[#d4af37] text-xs font-medium">
          <span>Đang tạo biên lai điện tử...</span>
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}

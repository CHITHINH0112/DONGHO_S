"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import AccountNav from "@/components/AccountNav";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { normalizeImageUrl } from "@/utils/productMapper";
import ReviewModal, { ReviewTargetItem } from "@/components/ReviewModal";
import {
  clearPendingUnpaidOrderHint,
  savePendingUnpaidOrderHint,
} from "@/utils/pendingPayment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxArchive,
  faTruck,
  faShieldHalved,
  faCertificate,
  faLocationDot,
  faCircleCheck,
  faCircleXmark,
  faClock,
  faArrowLeft,
  faWrench,
  faSpinner,
  faPrint,
  faCreditCard,
  faArrowRight,
  faPhone,
  faEnvelope,
  faUser,
  faReceipt,
  faCheck,
  faStar,
} from "@fortawesome/free-solid-svg-icons";

export interface OrderItemType {
  id: number;
  giaSanPhamTaiLucDo: number;
  quantity: number;
  variant?: {
    id: number;
    sku: string;
    mauMatSo?: string;
    mauDayDeo?: string;
    mauNieng?: string;
    price: number;
    product?: {
      id: number;
      name: string;
      slug: string;
      imageUrl?: string;
      loaiBoMay?: string;
      chatLieuKinh?: string;
      chatLieuNieng?: string;
      chatLieuDayDeo?: string;
      duongKinhMatSo?: string;
      khaNangChongNuoc?: string;
    };
    images?: Array<{ id: number; imageUrl: string }>;
  };
  serials?: Array<{ id: number; serialNumber: string; status: string; location?: string }>;
  review?: {
    id: number;
    rating: number;
    title?: string | null;
    comment?: string | null;
    images?: string[] | null;
    status: "pending" | "approved" | "hidden";
  } | null;
}

export interface OrderDetailType {
  id: number;
  orderCode: string;
  banOnlineHoacOffline: "online" | "offline";
  userId: number;
  userAddressId: number | null;
  tongTienBanDau: number;
  tongTienDonHang: number;
  paymentMethod: "cod" | "cash" | "card" | "bank_transfer" | "vnpay";
  paymentStatus: "unpaid" | "paid" | "refunded";
  orderStatus: "pending" | "confirmed" | "packing" | "shipping" | "completed" | "cancelled" | "returned";
  createdAt: string;
  user?: {
    id: number;
    name: string;
    email: string;
    phone: string;
  };
  address?: {
    id: number;
    receiverName: string;
    phone: string;
    address: string;
  };
  shipment?: {
    id: number;
    tenHangGiao: string;
    trackingCode: string;
    shippingFee: number;
    status: string;
    note?: string;
  };
  items: OrderItemType[];
}

function OrderDetailContent() {
  const params = useParams();
  const router = useRouter();
  const orderId = params?.id as string;

  const { user } = useAuth();
  const { formatPrice, showToast } = useCart();

  const [order, setOrder] = useState<OrderDetailType | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [trackingTimeline, setTrackingTimeline] = useState<any[]>([]);
  const [isRepaying, setIsRepaying] = useState<boolean>(false);
  const [repayMethod, setRepayMethod] = useState<"vnpay" | "cod">("vnpay");
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [reviewTarget, setReviewTarget] = useState<ReviewTargetItem | null>(null);

  // Fetch Chi tiết Đơn hàng
  const fetchOrderDetail = useCallback(async () => {
    if (!orderId) return;
    try {
      setLoading(true);
      const res = await apiClient.get(`/orders/${orderId}`);
      if (res.data?.success && res.data?.data) {
        const orderData: OrderDetailType = res.data.data;
        setOrder(orderData);
        if (orderData.paymentStatus === "paid" || orderData.orderStatus !== "pending") {
          clearPendingUnpaidOrderHint(orderData.id);
        }
        setRepayMethod(orderData.paymentMethod === "cod" ? "cod" : "vnpay");

        // Fetch Timeline hành trình GHN
        const trackingCode = orderData.shipment?.trackingCode || `GHN-LUX-${orderData.id}-8899`;
        try {
          const trackRes = await apiClient.get(`/shipments/tracking/${trackingCode}?orderStatus=${orderData.orderStatus}`);
          if (trackRes.data?.success && trackRes.data?.data?.timeline) {
            setTrackingTimeline(trackRes.data.data.timeline);
          }
        } catch {
          // timeline fallback
        }
      } else {
        showToast("Không tìm thấy thông tin đơn hàng này.");
      }
    } catch (err: any) {
      console.error("Lỗi khi tải chi tiết đơn hàng:", err);
      showToast(err.response?.data?.message || "Không thể tải chi tiết đơn hàng lúc này.");
    } finally {
      setLoading(false);
    }
  }, [orderId, showToast]);

  useEffect(() => {
    fetchOrderDetail();
  }, [fetchOrderDetail]);

  // Xử lý Thanh Toán Lại
  const handleRepay = async () => {
    if (!order) return;
    try {
      setIsRepaying(true);
      watchAudio.click();

      const res = await apiClient.post(`/orders/${order.id}/repay`, {
        paymentMethod: repayMethod,
      });

      if (res.data?.success) {
        const paymentUrl = res.data?.meta?.paymentUrl;
        if (repayMethod === "vnpay" && paymentUrl) {
          savePendingUnpaidOrderHint(order, paymentUrl);
          showToast("Đang chuyển hướng tới Cổng Thanh Toán VNPay Sandbox...");
          watchAudio.chime();
          window.location.href = paymentUrl;
          return;
        }

        if (repayMethod === "cod") {
          clearPendingUnpaidOrderHint(order.id);
          showToast("Đã chuyển phương thức thanh toán sang Bàn Giao & Thanh Toán Tận Tay (COD).");
          fetchOrderDetail();
        }
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || "Không thể khởi tạo lại thanh toán lúc này.";
      showToast(msg);
    } finally {
      setIsRepaying(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    try {
      setIsCancelling(true);
      watchAudio.chime();
      const res = await apiClient.post(`/orders/${order.id}/cancel`, {
        reason: cancelReason || "Khách hàng yêu cầu hủy đơn hàng",
      });
      if (res.data?.success) {
        clearPendingUnpaidOrderHint(order.id);
        showToast("Đã hủy đơn hàng thành công.");
        setShowCancelModal(false);
        setCancelReason("");
        fetchOrderDetail();
      } else {
        showToast(res.data?.message || "Không thể hủy đơn hàng lúc này.");
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể hủy đơn hàng.");
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#050b07] text-[#16201a] dark:text-white pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto flex flex-col items-center justify-center space-y-4">
        <FontAwesomeIcon icon={faSpinner} className="text-3xl text-[#9a761c] dark:text-[#d4af37] animate-spin" />
        <span className="text-xs font-mono text-[#5a665e] dark:text-stone-400">Đang truy xuất hồ sơ đơn hàng từ hệ thống...</span>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#050b07] text-[#16201a] dark:text-white pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto space-y-6">
        <AccountNav />
        <div className="text-center py-20 bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none border border-black/[0.08] dark:border-white/[0.08] rounded-3xl p-8">
          <FontAwesomeIcon icon={faBoxArchive} className="text-4xl text-stone-600 mb-4" />
          <h3 className="font-serif text-xl text-[#16201a] dark:text-stone-200">Không tìm thấy đơn hàng</h3>
          <p className="text-xs text-[#5a665e] dark:text-stone-400 font-mono mt-1 mb-6">Mã đơn hàng không tồn tại hoặc Quý khách không có quyền truy cập.</p>
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#006039] hover:bg-[#007a48] text-white text-xs font-mono transition-all"
          >
            <FontAwesomeIcon icon={faArrowLeft} />
            <span>Quay lại sổ đơn hàng</span>
          </Link>
        </div>
      </div>
    );
  }

  const isUnpaid = order.paymentStatus === "unpaid";
  const trackingCode = order.shipment?.trackingCode || `GHN-LUX-${order.id}-8899`;
  const shippingFee = Math.max(0, Number(order.shipment?.shippingFee ?? 0));

  return (
    <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#050b07] text-[#16201a] dark:text-white pt-28 pb-24 px-4 sm:px-8 max-w-7xl mx-auto selection:bg-[#006039] selection:text-white">
      <AccountNav />

      {/* Top Back Action & Title */}
      <div className="space-y-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#d4af37]/20">
          <div className="flex items-center gap-3">
            <Link
              href="/account/orders"
              className="w-10 h-10 rounded-2xl bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#3a463f] dark:text-stone-300 hover:text-[#16201a] dark:hover:text-white transition-all"
              title="Quay lại danh sách"
            >
              <FontAwesomeIcon icon={faArrowLeft} className="text-sm" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#9a761c] dark:text-[#d4af37] font-semibold">
                  HỒ SƠ ĐƠN HÀNG VIP #{order.orderCode}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-[#5a665e] dark:text-stone-400 font-mono">
                  {new Date(order.createdAt).toLocaleDateString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </span>
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-light text-[#16201a] dark:text-stone-100 mt-0.5">
                Chi Tiết Bàn Giao & Vận Đơn GHN
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Payment Status Badge */}
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold flex items-center gap-1.5 border ${
                order.paymentStatus === "paid"
                  ? "bg-emerald-500/15 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-amber-500/15 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-500/40"
              }`}
            >
              <FontAwesomeIcon icon={order.paymentStatus === "paid" ? faCircleCheck : faClock} className="text-[11px]" />
              <span>{order.paymentStatus === "paid" ? "Đã Thanh Toán Thành Công" : "Chưa Hoàn Tất Thanh Toán"}</span>
            </span>

            {/* Order Status Badge */}
            <span className="inline-flex items-center whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-mono font-semibold bg-[#006039]/20 text-[#d4af37] border border-[#d4af37]/30">
              {order.orderStatus === "completed"
                ? "Bàn Giao Hoàn Tất"
                : order.orderStatus === "shipping"
                ? "Đang Vận Chuyển GHN"
                : order.orderStatus === "packing"
                ? "Đang Đóng Hộp Chuyên Dụng"
                : order.orderStatus === "confirmed"
                ? "Đã Xác Nhận Đơn"
                : order.orderStatus === "returned"
                ? "Đã Đổi / Trả Hàng"
                : order.orderStatus === "cancelled"
                ? "Đã Hủy Đơn"
                : "Chờ Tiếp Nhận"}
            </span>

            {order.orderStatus === "pending" && order.paymentStatus !== "paid" && (
              <button
                onClick={() => {
                  watchAudio.click();
                  setShowCancelModal(true);
                }}
                className="px-3.5 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-mono text-rose-700 dark:text-rose-300 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <FontAwesomeIcon icon={faCircleXmark} className="text-[11px]" />
                <span>Hủy Đơn Hàng</span>
              </button>
            )}

            <button
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-full bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#3a463f] dark:text-stone-300 flex items-center gap-1.5 transition-all"
            >
              <FontAwesomeIcon icon={faPrint} className="text-[11px]" />
              <span>In Phiếu</span>
            </button>
          </div>
        </div>

        {/* CẢNH BÁO & KHU VỰC THANH TOÁN LẠI (NẾU CHƯA THANH TOÁN) */}
        {isUnpaid && (
          <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-50 via-[#faf6ec] to-amber-50 dark:from-amber-950/40 dark:via-[#0a180f] dark:to-amber-950/30 border border-amber-500/40 relative overflow-hidden shadow-xl animate-pulse-glow">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <FontAwesomeIcon icon={faClock} className="text-lg" />
                  <span className="font-mono text-xs uppercase tracking-wider font-semibold">
                    CẦN HOÀN TẤT THANH TOÁN
                  </span>
                </div>
                <h3 className="font-serif text-lg sm:text-xl text-[#16201a] dark:text-stone-100 font-light">
                  Đơn hàng của Quý khách đang chờ thanh toán để xác nhận lịch xuất kho GHN Express
                </h3>
                <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light max-w-2xl">
                  Để đảm bảo cỗ máy thời gian được niêm phong đúng cam kết và vận chuyển hỏa tốc, Quý khách vui lòng chọn phương thức thanh toán và bấm &ldquo;Thanh Toán Lại Ngay&rdquo;.
                </p>
              </div>

              {/* Action Form */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <select
                  value={repayMethod}
                  onChange={(e) => setRepayMethod(e.target.value as any)}
                  className="bg-white/90 dark:bg-black/70 border border-[#d4af37]/30 text-[#16201a] dark:text-stone-200 text-xs font-mono rounded-2xl px-4 py-3 focus:outline-none focus:border-[#d4af37] transition-all cursor-pointer"
                >
                  <option value="vnpay">Cổng VNPay (VNPAY-QR & Thẻ ATM nội địa)</option>
                  <option value="cod">Thanh toán khi nhận hàng (COD GHN)</option>
                </select>

                <button
                  onClick={handleRepay}
                  disabled={isRepaying}
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#d4af37] to-[#b38f2a] hover:from-[#e5c158] hover:to-[#c49e35] text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg hover:shadow-[#d4af37]/25 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isRepaying ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="animate-spin text-sm" />
                      <span>Đang Khởi Tạo...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faCreditCard} className="text-sm" />
                      <span>Thanh Toán Lại Ngay</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2 Cột Nội Dung Chính */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* CỘT TRÁI (2/3): Danh sách sản phẩm & Timeline GHN */}
          <div className="lg:col-span-2 space-y-8">
            {/* 1. Danh sách sản phẩm */}
            <div className="bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none border border-black/[0.08] dark:border-white/[0.08] rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
                <h3 className="font-serif text-lg font-light text-[#16201a] dark:text-stone-100 flex items-center gap-2.5">
                  <FontAwesomeIcon icon={faBoxArchive} className="text-[#9a761c] dark:text-[#d4af37] text-sm" />
                  <span>Danh Sách Cỗ Máy Thời Gian ({order.items?.length || 0})</span>
                </h3>
                <span className="text-xs font-mono text-[#5a665e] dark:text-stone-400">Niêm phong chứng thư Thụy Sĩ</span>
              </div>

              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                {order.items?.map((item, idx) => {
                  const v = item.variant;
                  const prod = v?.product;
                  const rawImg = v?.images?.[0]?.imageUrl || prod?.imageUrl || "/images/submariner-emerald.jpg";
                  const itemImg = normalizeImageUrl(rawImg);
                  const itemPrice = Number(item.giaSanPhamTaiLucDo || v?.price || 0);
                  const serialsList = Array.isArray(item.serials)
                    ? item.serials.filter((s) => Boolean(s?.serialNumber))
                    : [];
                  const primarySerial = serialsList[0]?.serialNumber || "";

                  return (
                    <div key={idx} className="py-5 first:pt-0 last:pb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                      <div className="flex items-center gap-4">
                        <div className="relative w-20 h-20 rounded-2xl bg-[#f7f4ec] dark:bg-black/60 border border-[#d4af37]/25 overflow-hidden shrink-0 shadow-inner">
                          <Image
                            src={itemImg}
                            alt={prod?.name || "Watch"}
                            fill
                            unoptimized
                            className="object-contain p-2"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37] uppercase tracking-wider font-semibold">
                            CHẾ TÁC CAO CẤP • GENÈVE
                          </span>
                          <h4 className="font-serif text-base font-normal text-[#16201a] dark:text-stone-100">
                            {prod?.name || "Đồng Hồ Cơ Khí Chế Tác"}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5a665e] dark:text-stone-400">
                            <span>Mặt số: <strong className="text-[#16201a] dark:text-stone-200">{v?.mauMatSo || "Cổ điển"}</strong></span>
                            {v?.mauDayDeo && <span>• Dây: <strong className="text-[#16201a] dark:text-stone-200">{v.mauDayDeo}</strong></span>}
                            {v?.mauNieng && <span>• Niềng: <strong className="text-[#16201a] dark:text-stone-200">{v.mauNieng}</strong></span>}
                            <span>• SL: <strong className="text-[#16201a] dark:text-white">{item.quantity}</strong></span>
                          </div>
                          {serialsList.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {serialsList.map((sObj, sIndex) => (
                                <div
                                  key={sObj.id || sIndex}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 text-[11px] font-mono text-[#9a761c] dark:text-[#d4af37]"
                                >
                                  <FontAwesomeIcon icon={faCertificate} className="text-xs" />
                                  <span>
                                    Serial Máy{serialsList.length > 1 ? ` #${sIndex + 1}` : ""}: <strong>{sObj.serialNumber}</strong>
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="block text-[11px] font-mono italic text-[#5a665e]/80 dark:text-stone-500 mt-1">
                              Đang chờ thủ kho niêm phong số Serial...
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-end justify-between w-full sm:w-auto gap-2">
                        <span className="font-serif text-base text-[#9a761c] dark:text-[#d4af37] font-medium">
                          {formatPrice(Math.round(itemPrice * item.quantity / 25000), itemPrice * item.quantity)}
                        </span>
                        {primarySerial && (
                          <Link
                            href={`/warranty?serial=${encodeURIComponent(primarySerial)}`}
                            className="px-3 py-1.5 rounded-xl bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-[11px] font-mono text-[#3a463f] dark:text-stone-300 hover:text-[#16201a] dark:hover:text-white flex items-center gap-1.5 transition-all"
                          >
                            <FontAwesomeIcon icon={faShieldHalved} className="text-[#9a761c] dark:text-[#d4af37] text-[10px]" />
                            <span>Tra Cứu Bảo Hành</span>
                          </Link>
                        )}
                        {order.orderStatus === "completed" && (
                          <button
                            type="button"
                            onClick={() =>
                              setReviewTarget({
                                orderId: order.id,
                                orderCode: order.orderCode,
                                orderItemId: item.id,
                                productId: prod?.id || 0,
                                productName: prod?.name || "Đồng Hồ Cơ Khí Chế Tác",
                                variantSku: v?.sku,
                                variantLabel: v?.mauMatSo,
                                imageUrl: itemImg,
                                existingReview: item.review || null,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/35 text-[11px] font-mono text-[#9a761c] dark:text-[#d4af37] flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <FontAwesomeIcon icon={faStar} className="text-[10px]" />
                            <span>
                              {item.review
                                ? `${item.review.rating}★ (${
                                    item.review.status === "pending"
                                      ? "Chờ duyệt"
                                      : item.review.status === "hidden"
                                      ? "Đang ẩn"
                                      : "Đã duyệt"
                                  }) • Sửa`
                                : "Đánh Giá"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Timeline Hành Trình Vận Chuyển GHN Express */}
            <div className="bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none border border-black/[0.08] dark:border-white/[0.08] rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9a761c] dark:text-[#d4af37] font-semibold">
                    HÀNH TRÌNH BƯU KIỆN
                  </span>
                  <h3 className="font-serif text-lg font-light text-[#16201a] dark:text-stone-100 flex items-center gap-2 mt-0.5">
                    <FontAwesomeIcon icon={faTruck} className="text-emerald-700 dark:text-emerald-400 text-sm" />
                    <span>Lộ Trình Giao Hàng Nhanh (GHN Express)</span>
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-xs font-mono text-[#3a463f] dark:text-stone-300 bg-[#f3efe6] dark:bg-white/[0.04] px-3.5 py-1.5 rounded-full border border-black/[0.08] dark:border-white/[0.08]">
                    Vận đơn: <strong className="text-[#9a761c] dark:text-[#d4af37] font-bold">{trackingCode}</strong>
                  </div>
                  <a
                    href="https://5sao.ghn.dev/ops-live"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-mono flex items-center gap-1.5 transition-all shadow-sm"
                    title="Mở cổng điều phối bưu tá GHN"
                  >
                    <FontAwesomeIcon icon={faTruck} className="text-[10px]" />
                    <span>Tra Cứu Bưu Cục GHN</span>
                  </a>
                </div>
              </div>

              {/* Interactive Timeline 5 Mốc */}
              <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-[2px] before:bg-black/[0.08] dark:before:bg-white/[0.08]">
                {trackingTimeline.map((item, index) => {
                  const isDone = item.status === "completed";
                  const isCurrent = item.status === "in_progress";
                  return (
                    <div key={index} className="relative flex items-start gap-4">
                      {/* Status Dot */}
                      <div
                        className={`absolute -left-6 top-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] border transition-all ${
                          isDone
                            ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/30"
                            : isCurrent
                            ? "bg-[#d4af37] border-amber-300 text-black animate-pulse"
                            : "bg-[#f3efe6] dark:bg-[#0b1b13] border-black/20 dark:border-white/20 text-[#5a665e] dark:text-stone-500"
                        }`}
                      >
                        {isDone ? <FontAwesomeIcon icon={faCheck} className="text-[9px]" /> : index + 1}
                      </div>

                      {/* Content */}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4
                            className={`font-serif text-sm font-medium ${
                              isDone ? "text-[#16201a] dark:text-stone-100" : isCurrent ? "text-[#9a761c] dark:text-[#d4af37]" : "text-[#5a665e] dark:text-stone-400"
                            }`}
                          >
                            {item.title}
                          </h4>
                          <span className="text-[10px] font-mono text-[#5a665e]/80 dark:text-stone-500 bg-[#f7f4ec] dark:bg-white/[0.03] px-2 py-0.5 rounded">
                            {item.time}
                          </span>
                        </div>
                        <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-[#f7f4ec]/70 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs font-mono text-[#5a665e] dark:text-stone-400">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faShieldHalved} className="text-emerald-700 dark:text-emerald-400" />
                  <span>Dịch vụ niêm phong & đồng kiểm bưu kiện lúc nhận hàng</span>
                </div>
                <span className="text-emerald-700 dark:text-emerald-400">Miễn Phí Bảo Hiểm</span>
              </div>
            </div>
          </div>

          {/* CỘT PHẢI (1/3): Thông tin khách, Địa chỉ, và Tổng tiền */}
          <div className="space-y-8">
            {/* 1. Thông tin Người Nhận & Địa Chỉ */}
            <div className="bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none border border-black/[0.08] dark:border-white/[0.08] rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="pb-3 border-b border-black/[0.06] dark:border-white/[0.06]">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9a761c] dark:text-[#d4af37] font-semibold">
                  THÔNG TIN GIAO NHẬN
                </span>
                <h3 className="font-serif text-base font-light text-[#16201a] dark:text-stone-100 mt-0.5">
                  Địa Chỉ & Người Nhận
                </h3>
              </div>

              <div className="space-y-3.5 text-xs font-mono">
                <div className="flex items-start gap-3">
                  <FontAwesomeIcon icon={faUser} className="text-[#9a761c] dark:text-[#d4af37] w-3.5 mt-0.5" />
                  <div>
                    <span className="text-[#5a665e] dark:text-stone-400 block text-[11px]">Người nhận hàng:</span>
                    <strong className="text-[#16201a] dark:text-stone-100 text-sm">{order.address?.receiverName || order.user?.name || "Quý khách"}</strong>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <FontAwesomeIcon icon={faPhone} className="text-[#9a761c] dark:text-[#d4af37] w-3.5 mt-0.5" />
                  <div>
                    <span className="text-[#5a665e] dark:text-stone-400 block text-[11px]">Số điện thoại:</span>
                    <strong className="text-[#16201a] dark:text-stone-100">{order.address?.phone || order.user?.phone || "Chưa cập nhật"}</strong>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <FontAwesomeIcon icon={faLocationDot} className="text-[#9a761c] dark:text-[#d4af37] w-3.5 mt-0.5" />
                  <div>
                    <span className="text-[#5a665e] dark:text-stone-400 block text-[11px]">Địa chỉ bàn giao:</span>
                    <p className="text-[#16201a] dark:text-stone-200 leading-relaxed font-sans text-xs">
                      {order.address?.address || "Nhận tại Flagship Salon"}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <FontAwesomeIcon icon={faEnvelope} className="text-[#9a761c] dark:text-[#d4af37] w-3.5 mt-0.5" />
                  <div>
                    <span className="text-[#5a665e] dark:text-stone-400 block text-[11px]">Email liên hệ:</span>
                    <strong className="text-[#16201a] dark:text-stone-200">{order.user?.email || "Chưa cập nhật"}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Chi Tiết Thanh Toán & Chi Phí */}
            <div className="bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none border border-[#d4af37]/25 rounded-3xl p-6 sm:p-7 space-y-5 shadow-xl">
              <div className="pb-3 border-b border-[#d4af37]/15">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#9a761c] dark:text-[#d4af37] font-semibold">
                  TỔNG HỢP CHI PHÍ
                </span>
                <h3 className="font-serif text-base font-light text-[#16201a] dark:text-stone-100 mt-0.5">
                  Thanh Toán & Hóa Đơn
                </h3>
              </div>

              <div className="space-y-3 text-xs font-mono">
                <div className="flex items-center justify-between text-[#5a665e] dark:text-stone-400">
                  <span>Phương thức:</span>
                  <span className="text-[#16201a] dark:text-stone-200 font-semibold uppercase">
                    {order.paymentMethod === "vnpay"
                      ? "Cổng VNPay"
                      : order.paymentMethod === "bank_transfer"
                      ? "Chuyển khoản Ngân hàng"
                      : order.paymentMethod === "cash"
                      ? "Tiền mặt tại Salon"
                      : "Bàn giao thu tiền (COD)"}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[#5a665e] dark:text-stone-400">
                  <span>Giá trị cỗ máy:</span>
                  <span className="text-[#16201a] dark:text-stone-200">
                    {formatPrice(Math.round(order.tongTienBanDau / 25000), order.tongTienBanDau)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[#5a665e] dark:text-stone-400">
                  <span>Cước GHN Express:</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {shippingFee === 0 ? "Miễn Phí" : formatPrice(Math.round(shippingFee / 25000), shippingFee)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[#5a665e] dark:text-stone-400">
                  <span>Bảo hiểm vận chuyển:</span>
                  <span className="text-emerald-700 dark:text-emerald-400">0 VNĐ (Tài trợ 100%)</span>
                </div>

                <div className="pt-3 border-t border-black/[0.08] dark:border-white/[0.08] flex items-baseline justify-between">
                  <span className="text-sm font-serif text-[#16201a] dark:text-stone-200">Tổng thanh toán:</span>
                  <div className="text-right">
                    <span className="font-serif text-xl sm:text-2xl text-[#9a761c] dark:text-[#d4af37] font-normal block">
                      {formatPrice(Math.round(order.tongTienDonHang / 25000), order.tongTienDonHang)}
                    </span>
                    <span className="text-[10px] font-mono text-[#5a665e] dark:text-stone-400">Đã bao gồm VAT & niêm phong</span>
                  </div>
                </div>
              </div>

              {/* Nút hành động nhanh */}
              {isUnpaid ? (
                <button
                  onClick={handleRepay}
                  disabled={isRepaying}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#d4af37] to-[#b38f2a] hover:from-[#e5c158] hover:to-[#c49e35] text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faCreditCard} />
                  <span>Thanh Toán Lại Đơn Hàng</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-mono flex items-center justify-center gap-2">
                  <FontAwesomeIcon icon={faCircleCheck} />
                  <span>Đã ghi nhận thanh toán hoàn tất</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Xác Nhận Hủy Đơn Hàng */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white dark:bg-[#0c1811] border border-rose-500/30 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-5 text-[#16201a] dark:text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center text-lg">
                <FontAwesomeIcon icon={faCircleXmark} />
              </div>
              <div>
                <h3 className="font-serif text-lg font-normal text-[#16201a] dark:text-stone-100">
                  Xác Nhận Hủy Đơn Hàng
                </h3>
                <p className="text-xs text-[#5a665e] dark:text-stone-400 font-mono">
                  Đơn hàng #{order.orderCode}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#3a463f] dark:text-stone-300 font-light leading-relaxed">
              Quý khách có chắc chắn muốn hủy đơn hàng này không? Cỗ máy thời gian sẽ được trả lại kho niêm phong.
            </p>

            <div className="space-y-2">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 block">
                Lý Do Hủy Đơn Hàng
              </label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-black/60 border border-black/[0.1] dark:border-white/[0.1] text-xs text-[#16201a] dark:text-stone-200 focus:outline-none focus:border-[#d4af37] font-mono cursor-pointer"
              >
                <option value="Đổi ý, muốn chọn cỗ máy khác">Đổi ý, muốn chọn cỗ máy khác</option>
                <option value="Thay đổi địa chỉ / người nhận">Thay đổi địa chỉ / người nhận</option>
                <option value="Đổi phương thức thanh toán">Đổi phương thức thanh toán</option>
                <option value="Chưa sắp xếp được lịch nhận hàng">Chưa sắp xếp được lịch nhận hàng</option>
                <option value="Lý do khác">Lý do khác</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setShowCancelModal(false)}
                className="py-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] hover:border-white/[0.2] text-xs font-mono text-[#3a463f] dark:text-stone-300 transition-colors cursor-pointer"
              >
                Giữ Lại Đơn
              </button>

              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancelOrder}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-mono font-semibold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-900/30 disabled:opacity-50"
              >
                {isCancelling ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin text-xs" />
                    <span>Đang Hủy...</span>
                  </>
                ) : (
                  <span>Xác Nhận Hủy</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <ReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSuccess={() => {
          showToast("Đã gửi đánh giá! Đánh giá đang chờ Quản trị viên duyệt.");
          fetchOrderDetail();
        }}
      />
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] font-mono text-xs">
          <div className="flex items-center gap-3">
            <FontAwesomeIcon icon={faSpinner} className="animate-spin text-lg" />
            <span>Đang tải chi tiết đơn hàng Haute Horlogerie...</span>
          </div>
        </div>
      }
    >
      <OrderDetailContent />
    </Suspense>
  );
}


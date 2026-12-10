"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import AccountNav from "@/components/AccountNav";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { normalizeImageUrl } from "@/utils/productMapper";
import ReviewModal, { ReviewTargetItem } from "@/components/ReviewModal";
import {
  isOnlineAwaitingPayment,
  getRemainingPaymentMs,
  formatRemainingCountdown,
  clearPendingUnpaidOrderHint,
} from "@/utils/pendingPayment";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxArchive,
  faTruck,
  faShieldHalved,
  faCertificate,
  faRotateRight,
  faLocationDot,
  faCircleCheck,
  faCircleXmark,
  faClock,
  faRotateLeft,
  faArrowRight,
  faWrench,
  faXmark,
  faEye,
  faCreditCard,
  faQrcode,
  faSpinner,
  faPrint,
  faHouse,
  faCheck,
  faMagnifyingGlass,
  faStar,
} from "@fortawesome/free-solid-svg-icons";

export interface BackendOrder {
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
  items: Array<{
    id: number;
    giaSanPhamTaiLucDo: number;
    quantity: number;
    variant?: {
      id: number;
      sku: string;
      mauMatSo: string;
      mauDayDeo?: string;
      mauNieng?: string;
      price: number;
      product?: {
        id: number;
        name: string;
        slug: string;
        imageUrl?: string;
      };
      images?: Array<{ id: number; imageUrl: string }>;
    };
    serials?: Array<{ id: number; serialNumber: string; status: string }>;
    review?: {
      id: number;
      rating: number;
      title?: string | null;
      comment?: string | null;
      images?: string[] | null;
      status: "pending" | "approved" | "hidden";
    } | null;
  }>;
}

function AccountOrdersContent() {
  const { user } = useAuth();
  const { formatPrice, showToast } = useCart();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [orders, setOrders] = useState<BackendOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<boolean>(false);
  const [selectedOrder, setSelectedOrder] = useState<BackendOrder | null>(null);
  const [trackingTimeline, setTrackingTimeline] = useState<any[]>([]);
  const [loadingTracking, setLoadingTracking] = useState<boolean>(false);

  // Filter tabs & Search
  const initialStatusParam = searchParams.get("status") || "all";
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusParam);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [nowTick, setNowTick] = useState<number>(0);

  useEffect(() => {
    const statusParam = searchParams.get("status");
    if (statusParam) {
      setStatusFilter(statusParam);
    }
  }, [searchParams]);

  // Cancel order modal state
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("Đổi ý, muốn chọn cỗ máy khác");
  const [isSubmittingCancel, setIsSubmittingCancel] = useState<boolean>(false);

  // Return modal state
  const [selectedReturnItem, setSelectedReturnItem] = useState<{
    orderId: number;
    serial: string;
    serialId?: number;
    productName?: string;
  } | null>(null);
  const [returnTypeSelection, setReturnTypeSelection] = useState<
    "warranty" | "sizing" | "exchange" | "inspection"
  >("warranty");
  const [returnReason, setReturnReason] = useState("");
  const [returnSubmitted, setReturnSubmitted] = useState(false);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<ReviewTargetItem | null>(null);

  // Tải danh sách đơn hàng thực tế của chính tài khoản này từ MySQL CSDL
  const fetchOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setFetchError(false);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setFetchError(false);
      const res = await apiClient.get("/orders?limit=50");
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setOrders(res.data.data);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn("Chưa thể tải đơn hàng từ máy chủ:", err);
      setFetchError(true);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchOrders();
    } else {
      setOrders([]);
    }
  }, [user, fetchOrders]);

  // Hỗ trợ mở nhanh modal đánh giá khi bấm từ Thông báo (kể cả khi đang ở sẵn trang /account/orders)
  const reviewItemParam = searchParams.get("reviewItem");
  useEffect(() => {
    if (!reviewItemParam || orders.length === 0) return;
    const targetItemId = Number(reviewItemParam);
    for (const ord of orders) {
      const matched = ord.items?.find((it) => it.id === targetItemId);
      if (matched && ord.orderStatus === "completed") {
        setReviewTarget({
          orderId: ord.id,
          orderCode: ord.orderCode,
          orderItemId: matched.id,
          productId: matched.variant?.product?.id || 0,
          productName: matched.variant?.product?.name || "Đồng Hồ Chế Tác",
          variantSku: matched.variant?.sku,
          variantLabel: matched.variant?.mauMatSo,
          imageUrl:
            matched.variant?.images?.[0]?.imageUrl ||
            matched.variant?.product?.imageUrl,
          existingReview: matched.review || null,
        });
        router.replace("/account/orders", { scroll: false });
        break;
      }
    }
  }, [reviewItemParam, orders, router]);

  // Khi mở xem chi tiết đơn hàng, tự động tải hành trình GHN
  const handleOpenOrderDetail = async (order: BackendOrder) => {
    watchAudio.click();
    setSelectedOrder(order);

    const trackingCode = order.shipment?.trackingCode || `GHN-LUX-${order.id}-8899`;
    try {
      setLoadingTracking(true);
      const res = await apiClient.get(`/shipments/tracking/${trackingCode}?orderStatus=${order.orderStatus}`);
      if (res.data?.success && res.data?.data?.timeline) {
        setTrackingTimeline(res.data.data.timeline);
      }
    } catch {
      setTrackingTimeline([]);
    } finally {
      setLoadingTracking(false);
    }
  };

  const awaitingPaymentOrders = orders.filter((o) => isOnlineAwaitingPayment(o));
  const awaitingPaymentCount = awaitingPaymentOrders.length;

  useEffect(() => {
    if (awaitingPaymentCount === 0) return;
    setNowTick(Date.now());
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [awaitingPaymentCount]);

  useEffect(() => {
    if (!loading && !fetchError && user && orders.length >= 0) {
      if (awaitingPaymentCount === 0) {
        clearPendingUnpaidOrderHint();
      }
    }
  }, [loading, fetchError, user, orders.length, awaitingPaymentCount]);

  if (!user) {
    return (
      <div className="min-h-screen pt-28 pb-16 px-4 sm:px-8 max-w-7xl mx-auto">
        <AccountNav />
      </div>
    );
  }

  const getOrderStatusBadge = (status: BackendOrder["orderStatus"]) => {
    switch (status) {
      case "completed":
        return {
          label: "Bàn Giao Hoàn Tất",
          color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
          icon: faCircleCheck,
        };
      case "shipping":
        return {
          label: "Đang Vận Chuyển GHN",
          color: "text-blue-400 bg-blue-500/10 border-blue-500/30",
          icon: faTruck,
        };
      case "packing":
        return {
          label: "Đang Đóng Gói Niêm Phong",
          color: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30",
          icon: faBoxArchive,
        };
      case "confirmed":
        return {
          label: "Đã Thẩm Định Cỗ Máy",
          color: "text-[#d4af37] bg-[#d4af37]/10 border-[#d4af37]/30",
          icon: faCertificate,
        };
      case "returned":
        return {
          label: "Đã Đổi / Trả Hàng",
          color: "text-amber-300 bg-amber-500/10 border-amber-500/30",
          icon: faRotateLeft,
        };
      case "cancelled":
        return {
          label: "Đã Hủy Đơn",
          color: "text-rose-400 bg-rose-500/10 border-rose-500/30",
          icon: faCircleXmark,
        };
      case "pending":
      default:
        return {
          label: "Chờ Tiếp Nhận & Xác Thực",
          color: "text-amber-400 bg-amber-500/10 border-amber-500/30",
          icon: faClock,
        };
    }
  };

  const getPaymentBadge = (method: string, status: string) => {
    let methodText = "Thanh toán khi nhận hàng (COD)";
    if (method === "vnpay") methodText = "Cổng VNPay";
    if (method === "bank_transfer") methodText = "Chuyển khoản ngân hàng";

    return (
      <div className="flex items-center gap-1.5 text-[11px] font-mono">
        <span className="text-[#5a665e] dark:text-stone-400">{methodText}</span>
        <span>•</span>
        <span
          className={`px-2 py-0.5 rounded font-semibold ${
            status === "paid"
              ? "text-emerald-400 bg-emerald-500/10 border border-emerald-500/30"
              : "text-amber-400 bg-amber-500/10 border border-amber-500/30"
          }`}
        >
          {status === "paid" ? "Đã Thanh Toán" : "Chưa Thanh Toán"}
        </span>
      </div>
    );
  };

  // Lọc theo tabs & Từ khóa tìm kiếm
  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== "all") {
      if (statusFilter === "unpaid" && !isOnlineAwaitingPayment(o)) return false;
      if (statusFilter === "pending" && o.orderStatus !== "pending") return false;
      if (statusFilter === "shipping" && o.orderStatus !== "shipping" && o.orderStatus !== "packing") return false;
      if (statusFilter === "completed" && o.orderStatus !== "completed") return false;
      if (statusFilter === "cancelled" && o.orderStatus !== "cancelled") return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const codeMatch = o.orderCode?.toLowerCase().includes(q);
      const trackingMatch = o.shipment?.trackingCode?.toLowerCase().includes(q);
      const itemMatch = o.items?.some((i) => i.variant?.product?.name?.toLowerCase().includes(q));
      if (!codeMatch && !trackingMatch && !itemMatch) return false;
    }
    return true;
  });

  const handleConfirmCancelOrder = async () => {
    if (!cancellingOrderId) return;
    try {
      setIsSubmittingCancel(true);
      watchAudio.chime();
      const res = await apiClient.post(`/orders/${cancellingOrderId}/cancel`, {
        reason: cancelReason || "Khách hàng yêu cầu hủy đơn hàng",
      });
      if (res.data?.success) {
        clearPendingUnpaidOrderHint(cancellingOrderId);
        showToast("Đã hủy đơn hàng thành công.");
        setCancellingOrderId(null);
        setCancelReason("Đổi ý, muốn chọn cỗ máy khác");
        fetchOrders();
      } else {
        showToast(res.data?.message || "Không thể hủy đơn hàng lúc này.");
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể hủy đơn hàng.");
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const handleOpenReturnModal = (
    orderId: number,
    serial: string,
    serialId?: number,
    productName?: string
  ) => {
    watchAudio.click();
    setSelectedReturnItem({ orderId, serial, serialId, productName });
    setReturnTypeSelection("warranty");
    setReturnReason("");
    setReturnSubmitted(false);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReturnItem) return;
    watchAudio.chime();

    try {
      if (returnTypeSelection === "exchange") {
        if (!selectedReturnItem.serialId) {
          showToast("Không tìm thấy mã định danh Serial hợp lệ để gửi yêu cầu đổi trả.");
          return;
        }
        await apiClient.post(`/orders/${selectedReturnItem.orderId}/returns`, {
          oldSerialNumberId: selectedReturnItem.serialId,
          returnType: "exchange",
          reason: returnReason.trim(),
        });
      } else {
        const cleanPhone = (user?.phone || "").replace(/\s+/g, "");
        if (!cleanPhone) {
          showToast("Vui lòng cập nhật số điện thoại trong Hồ Sơ trước khi đặt lịch kỹ thuật.");
          return;
        }
        const typeLabelMap: Record<string, string> = {
          warranty: "Bảo dưỡng định kỳ",
          sizing: "Cắt/nối mắt dây đeo",
          inspection: "Kiểm định sai số COSC",
        };
        await apiClient.post("/services/bookings", {
          customerName: user?.name || "Khách hàng VIP",
          customerPhone: cleanPhone,
          serialNumberId: selectedReturnItem.serialId || undefined,
          watchInfo: `${selectedReturnItem.productName || "Đồng hồ"} (Serial: ${selectedReturnItem.serial})`,
          locationType: "salon",
          salonBranch: "Showroom BRU_WATCH",
          notes: `[${typeLabelMap[returnTypeSelection] || returnTypeSelection}] ${returnReason.trim()}`,
        });
      }

      setReturnSubmitted(true);
      setTimeout(() => {
        setSelectedReturnItem(null);
        showToast("Yêu cầu hỗ trợ theo Serial đã được ghi nhận vào hệ thống.");
        fetchOrders();
      }, 1500);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể gửi yêu cầu lúc này. Vui lòng thử lại.");
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#050b07] text-[#16201a] dark:text-white pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto selection:bg-[#006039] selection:text-white">
      <AccountNav />

      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#d4af37]/15">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#9a761c] dark:text-[#d4af37] font-semibold block mb-1">
              SỔ QUẢN LÝ ĐƠN HÀNG VIP
            </span>
            <h3 className="font-serif text-xl sm:text-2xl font-light text-[#16201a] dark:text-stone-100">
              Lịch Sử Giao Dịch & Vận Đơn GHN Express
            </h3>
            <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5">
              Toàn bộ kiệt tác bàn giao đều được niêm phong và bảo hiểm 100% giá trị cỗ máy.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                watchAudio.tick();
                fetchOrders();
              }}
              className="px-4 py-2 rounded-xl bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono text-[#3a463f] dark:text-stone-300 flex items-center gap-2 cursor-pointer transition-colors"
              title="Đồng bộ lại"
            >
              <FontAwesomeIcon icon={faRotateRight} className="text-[10px]" />
              <span>Đồng Bộ</span>
            </button>
            <span className="text-xs font-mono text-[#9a761c] dark:text-[#d4af37] bg-[#d4af37]/10 px-3.5 py-1.5 rounded-full border border-[#d4af37]/25 font-semibold">
              {orders.length} Đơn Hàng
            </span>
          </div>
        </div>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono">
            {[
              { id: "all", label: "Tất Cả" },
              {
                id: "unpaid",
                label:
                  awaitingPaymentCount > 0
                    ? `Chờ Thanh Toán (${awaitingPaymentCount})`
                    : "Chờ Thanh Toán",
              },
              { id: "pending", label: "Chờ Tiếp Nhận" },
              { id: "shipping", label: "Đang Vận Chuyển GHN" },
              { id: "completed", label: "Đã Bàn Giao" },
              { id: "cancelled", label: "Đã Hủy" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  watchAudio.tick();
                  setStatusFilter(tab.id);
                }}
                className={`px-4 py-2 rounded-xl transition-all cursor-pointer shrink-0 ${
                  statusFilter === tab.id
                    ? "bg-[#d4af37] text-black font-bold shadow-md"
                    : "bg-white dark:bg-white/[0.03] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/[0.06]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-80">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5a665e]/80 dark:text-stone-500 text-xs"
            />
            <input
              type="text"
              placeholder="Tìm theo mã đơn, mã GHN, tên cỗ máy..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] focus:border-[#d4af37] text-xs font-mono text-[#16201a] dark:text-stone-200 placeholder:text-stone-500 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Orders List */}
        {loading ? (
          <div className="py-24 text-center flex flex-col items-center justify-center gap-3">
            <FontAwesomeIcon icon={faSpinner} className="fa-spin text-3xl text-[#9a761c] dark:text-[#d4af37]" />
            <span className="text-xs font-mono text-[#5a665e] dark:text-stone-400">
              Đang đồng bộ đơn hàng từ máy chủ bảo mật...
            </span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-24 text-center rounded-3xl bg-white dark:bg-[#08120d]/80 shadow-lg dark:shadow-none border border-[#d4af37]/20 p-8 flex flex-col items-center shadow-xl backdrop-blur-xl">
            <div className="w-16 h-16 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/30 flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] mb-4">
              <FontAwesomeIcon icon={faBoxArchive} className="w-6 h-6" />
            </div>
            <h4 className="font-serif text-lg font-normal text-[#16201a] dark:text-stone-100">
              Chưa có đơn hàng nào phù hợp
            </h4>
            <p className="text-xs text-[#5a665e] dark:text-stone-400 max-w-sm mt-1.5 font-light">
              Quý khách chưa có đơn hàng nào trong mục này. Hãy chiêm ngưỡng các cỗ máy độc bản trong bộ sưu tập.
            </p>
            <Link
              href="/products"
              className="mt-6 px-7 py-3 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b8952b] hover:from-[#e5c66b] hover:to-[#997926] text-black font-semibold text-xs font-mono uppercase tracking-wider transition-all shadow-lg shadow-[#d4af37]/20"
            >
              Khám Phá Kiệt Tác
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredOrders.map((order) => {
              const statusInfo = getOrderStatusBadge(order.orderStatus);
              const trackingCode = order.shipment?.trackingCode || `GHN-LUX-${order.id}-8899`;
              const carrier = order.shipment?.tenHangGiao || "Giao Hàng Nhanh (GHN Express)";
              const isAwaitingPayment = isOnlineAwaitingPayment(order);
              void nowTick;
              const remainingMs = isAwaitingPayment ? getRemainingPaymentMs(order.createdAt) : 0;

              return (
                <div
                  key={order.id}
                  className="rounded-3xl bg-white dark:bg-[#08120d]/90 shadow-lg dark:shadow-none border border-[#d4af37]/20 hover:border-[#d4af37]/50 transition-all duration-300 shadow-xl overflow-hidden backdrop-blur-xl group"
                >
                  {/* Order Top Bar */}
                  <div className="p-5 sm:p-6 bg-[#f3efe6]/80 dark:bg-black/40 border-b border-[#d4af37]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-mono text-sm font-bold text-[#9a761c] dark:text-[#d4af37] tracking-wider">
                          #{order.orderCode || `ORD-${order.id}`}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-3 py-1 rounded-full border uppercase tracking-wider font-semibold flex items-center gap-1.5 ${statusInfo.color}`}
                        >
                          <FontAwesomeIcon icon={statusInfo.icon} className="w-2.5 h-2.5" />
                          <span>{statusInfo.label}</span>
                        </span>
                        {isAwaitingPayment && (
                          <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 font-semibold tabular-nums flex items-center gap-1">
                            <FontAwesomeIcon icon={faClock} className="w-2.5 h-2.5" />
                            <span>
                              {remainingMs > 0
                                ? `Giữ đơn ${formatRemainingCountdown(remainingMs)}`
                                : "Quá hạn giữ đơn"}
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[#5a665e] dark:text-stone-400 mt-1 flex items-center gap-2">
                        <span>Ngày đặt: {order.createdAt ? new Date(order.createdAt).toLocaleDateString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "Vừa xong"}</span>
                        <span>•</span>
                        {getPaymentBadge(order.paymentMethod, order.paymentStatus)}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 sm:text-right">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#5a665e]/80 dark:text-stone-500 block">
                          Tổng Giá Trị Đơn Hàng
                        </span>
                        <span className="font-serif text-lg sm:text-xl font-normal text-[#9a761c] dark:text-[#d4af37]">
                          {formatPrice(Math.round(Number(order.tongTienDonHang) / 25000), Number(order.tongTienDonHang))}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.orderStatus === "pending" && order.paymentStatus !== "paid" && (
                          <button
                            onClick={() => {
                              watchAudio.click();
                              setCancellingOrderId(order.id);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-mono text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Hủy đơn hàng này"
                          >
                            <FontAwesomeIcon icon={faCircleXmark} className="text-xs" />
                            <span>Hủy Đơn</span>
                          </button>
                        )}

                        {order.paymentStatus === "unpaid" && (
                          <Link
                            href={`/account/orders/${order.id}`}
                            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-xs font-mono text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <FontAwesomeIcon icon={faCreditCard} className="text-xs" />
                            <span>Thanh Toán Lại</span>
                          </Link>
                        )}

                        <Link
                          href={`/account/orders/${order.id}`}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37]/20 to-[#d4af37]/10 hover:from-[#d4af37]/35 hover:to-[#d4af37]/20 border border-[#d4af37]/40 hover:border-[#d4af37]/70 text-xs font-mono text-[#9a761c] dark:text-[#d4af37] font-semibold flex items-center gap-2 transition-all shadow-sm"
                        >
                          <FontAwesomeIcon icon={faEye} className="text-xs" />
                          <span>Chi Tiết Đơn Hàng</span>
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Shipment Tracking Code Bar */}
                  <div className="px-6 py-3.5 bg-gradient-to-r from-[#006039]/15 via-[#006039]/5 to-transparent border-b border-[#d4af37]/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono">
                    <div className="flex flex-wrap items-center gap-2 text-[#16201a] dark:text-stone-200">
                      <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <FontAwesomeIcon icon={faTruck} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                      </div>
                      <span>Hãng giao: <strong className="text-[#3a463f] dark:text-stone-300">{carrier}</strong></span>
                      <span>•</span>
                      <span>Mã vận đơn: </span>
                      <strong className="text-[#9a761c] dark:text-[#d4af37] tracking-wider font-semibold">
                        {trackingCode}
                      </strong>
                    </div>

                    <div className="flex items-center gap-3">
                      <a
                        href="https://5sao.ghn.dev/ops-live"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-mono flex items-center gap-1.5 transition-all shadow-sm"
                        title="Tra cứu vận đơn thực tế trên hệ thống GHN"
                      >
                        <FontAwesomeIcon icon={faTruck} className="text-[10px]" />
                        <span>Tra Cứu Bưu Cục GHN</span>
                      </a>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 hidden sm:flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faShieldHalved} className="text-xs" />
                        <span>Bảo hiểm 100%</span>
                      </div>
                    </div>
                  </div>

                  {/* Items List Preview */}
                  <div className="p-6 divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                    {order.items?.map((item, idx) => {
                      const v = item.variant;
                      const prod = v?.product;
                      const rawImg = v?.images?.[0]?.imageUrl || prod?.imageUrl || "/images/submariner-emerald.jpg";
                      const itemImg = normalizeImageUrl(rawImg);
                      const itemPrice = Number(item.giaSanPhamTaiLucDo || v?.price || 0);
                      const isMultiQty = (item.quantity || 1) > 1;
                      const singleSerialObj = item.serials?.[0];
                      const singleSerial = singleSerialObj?.serialNumber || "";

                      return (
                        <div
                          key={idx}
                          className="py-4 first:pt-0 last:pb-0 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-4">
                              <div className="relative w-16 h-16 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-[#d4af37]/20 overflow-hidden shrink-0 shadow-inner">
                                <Image
                                  src={itemImg}
                                  alt={prod?.name || "Watch"}
                                  fill
                                  unoptimized
                                  className="object-contain p-1.5"
                                />
                              </div>
                              <div>
                                <span className="text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37] uppercase tracking-wider font-semibold">
                                  THỤY SĨ CHÍNH HÃNG
                                </span>
                                <h5 className="font-serif text-sm font-normal text-[#16201a] dark:text-stone-100">
                                  {prod?.name || "Đồng Hồ Cơ Khí Chế Tác"}
                                </h5>
                                <div className="flex items-center gap-2 text-xs font-mono text-[#5a665e] dark:text-stone-400 mt-0.5">
                                  <span className="text-[#9a761c] dark:text-[#d4af37]">{v?.mauMatSo || "Mặt số cổ điển"}</span>
                                  <span>•</span>
                                  <span>Số lượng: <strong className="text-[#16201a] dark:text-white">{item.quantity}</strong></span>
                                  <span>•</span>
                                  <span className="text-[#16201a] dark:text-stone-200 font-semibold">
                                    {formatPrice(Math.round(itemPrice / 25000), itemPrice * (item.quantity || 1))}
                                  </span>
                                </div>

                                {/* Nếu chỉ mua 1 chiếc: hiển thị badge serial thực tế */}
                                {!isMultiQty && (
                                  singleSerial ? (
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/25 text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37] mt-1.5">
                                      <FontAwesomeIcon icon={faCertificate} className="w-2.5 h-2.5" />
                                      <span>Serial Máy: <strong>{singleSerial}</strong></span>
                                    </div>
                                  ) : (
                                    <span className="block text-[#5a665e]/80 dark:text-stone-500 italic text-[11px] mt-1.5 font-mono">
                                      Đang chờ thủ kho niêm phong số Seri...
                                    </span>
                                  )
                                )}
                              </div>
                            </div>

                            {/* Nếu chỉ mua 1 chiếc: hiển thị nút tra cứu, đổi trả & đánh giá */}
                            {!isMultiQty && (
                              <div className="flex flex-wrap items-center gap-2 sm:self-center shrink-0">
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
                                    className={`px-3.5 py-2 rounded-xl text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer border ${
                                      item.review
                                        ? "bg-[#d4af37]/10 border-[#d4af37]/30 text-[#d4af37] hover:bg-[#d4af37]/20"
                                        : "bg-gradient-to-r from-[#d4af37]/20 to-amber-500/10 border-[#d4af37]/45 text-[#d4af37] hover:from-[#d4af37]/30 hover:to-amber-500/20"
                                    }`}
                                  >
                                    <FontAwesomeIcon icon={faStar} className="w-3 h-3" />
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
                                {singleSerial && (
                                  <>
                                    <Link
                                      href={`/warranty?serial=${encodeURIComponent(singleSerial)}`}
                                      className="px-3.5 py-2 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono transition-all flex items-center gap-1.5 text-[#3a463f] dark:text-stone-300 hover:text-[#16201a] dark:hover:text-white"
                                    >
                                      <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                                      <span>Tra Cứu Bảo Hành</span>
                                    </Link>

                                    <button
                                      onClick={() =>
                                        handleOpenReturnModal(
                                          order.id,
                                          singleSerial,
                                          singleSerialObj?.id,
                                          prod?.name
                                        )
                                      }
                                      className="px-3.5 py-2 rounded-xl border border-black/[0.08] dark:border-white/[0.08] hover:border-amber-500/50 text-xs font-mono transition-all text-[#5a665e] dark:text-stone-400 hover:text-amber-400 hover:bg-amber-500/10 flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <FontAwesomeIcon icon={faWrench} className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                      <span>Bảo Dưỡng / Đổi Trả</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Nếu mua nhiều hơn 1 chiếc: hiển thị nút đánh giá chung cho item + danh sách từng máy */}
                          {isMultiQty && order.orderStatus === "completed" && (
                            <div className="pl-0 sm:pl-20 flex items-center justify-between gap-2 pb-1">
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
                                className="px-3.5 py-1.5 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/40 text-xs font-mono text-[#9a761c] dark:text-[#d4af37] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <FontAwesomeIcon icon={faStar} className="w-3 h-3" />
                                <span>
                                  {item.review
                                    ? `Đã đánh giá ${item.review.rating}★ (${
                                        item.review.status === "pending"
                                          ? "Chờ duyệt"
                                          : item.review.status === "hidden"
                                          ? "Đang ẩn"
                                          : "Đã duyệt"
                                      }) • Chỉnh sửa`
                                    : "Đánh Giá Mẫu Đồng Hồ Này"}
                                </span>
                              </button>
                            </div>
                          )}

                          {/* Nếu mua nhiều hơn 1 chiếc: hiển thị danh sách từng cỗ máy với mã Serial và nút bảo hành riêng */}
                          {isMultiQty && (
                            <div className="pl-0 sm:pl-20 space-y-2 pt-1">
                              <span className="text-[11px] font-mono uppercase tracking-wider text-[#5a665e] dark:text-stone-400 font-semibold block">
                                Danh Sách Cỗ Máy & Mã Số Seri ({item.quantity} chiếc):
                              </span>
                              <div className="grid grid-cols-1 gap-2">
                                {Array.from({ length: item.quantity }).map((_, sIdx) => {
                                  const serialObj = item.serials?.[sIdx];
                                  const currentSerial = serialObj?.serialNumber;

                                  return (
                                    <div
                                      key={sIdx}
                                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] text-xs font-mono"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span className="px-2 py-0.5 rounded-md bg-[#d4af37]/10 border border-[#d4af37]/25 text-[10px] text-[#9a761c] dark:text-[#d4af37] font-semibold">
                                          Chiếc #{sIdx + 1} / {item.quantity}
                                        </span>
                                        {currentSerial ? (
                                          <div className="inline-flex items-center gap-1.5 text-[#16201a] dark:text-stone-200">
                                            <FontAwesomeIcon icon={faCertificate} className="w-2.5 h-2.5 text-[#9a761c] dark:text-[#d4af37]" />
                                            <span>Mã Seri Niêm Phong: <strong className="text-[#9a761c] dark:text-[#d4af37]">#{currentSerial}</strong></span>
                                          </div>
                                        ) : (
                                          <span className="text-[#5a665e]/80 dark:text-stone-500 italic text-[11px]">
                                            Đang chờ thủ kho niêm phong số Seri...
                                          </span>
                                        )}
                                      </div>

                                      {currentSerial && (
                                        <div className="flex items-center gap-2 shrink-0">
                                          <Link
                                            href={`/warranty?serial=${encodeURIComponent(currentSerial)}`}
                                            className="px-2.5 py-1.5 rounded-lg bg-[#f7f4ec] dark:bg-white/[0.03] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-[11px] transition-all flex items-center gap-1 text-[#3a463f] dark:text-stone-300 hover:text-[#16201a] dark:hover:text-white"
                                          >
                                            <FontAwesomeIcon icon={faShieldHalved} className="w-2.5 h-2.5 text-[#9a761c] dark:text-[#d4af37]" />
                                            <span>Tra Cứu Bảo Hành</span>
                                          </Link>

                                          <button
                                            onClick={() =>
                                              handleOpenReturnModal(
                                                order.id,
                                                currentSerial,
                                                serialObj?.id,
                                                prod?.name
                                              )
                                            }
                                            className="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.08] hover:border-amber-500/50 text-[11px] transition-all text-[#5a665e] dark:text-stone-400 hover:text-amber-400 hover:bg-amber-500/10 flex items-center gap-1 cursor-pointer"
                                          >
                                            <FontAwesomeIcon icon={faWrench} className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                            <span>Bảo Dưỡng / Đổi Trả</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Shipping Address Footer */}
                  {order.address && (
                    <div className="p-4 sm:px-6 bg-[#f7f4ec] dark:bg-black/30 border-t border-[#d4af37]/10 flex flex-col sm:flex-row sm:items-center justify-between text-xs font-mono text-[#5a665e] dark:text-stone-400 gap-2">
                      <div className="flex items-center gap-2">
                        <FontAwesomeIcon icon={faLocationDot} className="w-3 h-3 text-[#9a761c] dark:text-[#d4af37]" />
                        <span>Địa chỉ bàn giao: </span>
                        <strong className="text-[#16201a] dark:text-stone-200">
                          {order.address.address} ({order.address.receiverName} - {order.address.phone})
                        </strong>
                      </div>
                      <div className="text-[11px] text-[#9a761c] dark:text-[#d4af37]">
                        Bàn giao tận tay • Kiểm tra niêm phong
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL CHI TIẾT ĐƠN HÀNG & TIMELINE GHN */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="max-w-2xl w-full bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none rounded-3xl p-6 sm:p-8 border border-[#d4af37]/35 text-[#16201a] dark:text-white shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-6">
            <button
              onClick={() => setSelectedOrder(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-white/[0.1] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-white/70 hover:text-[#16201a] dark:hover:text-white transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-black/[0.08] dark:border-white/[0.08]">
              <div className="w-11 h-11 rounded-2xl bg-[#006039]/30 text-emerald-700 dark:text-emerald-400 border border-[#006039]/50 flex items-center justify-center text-lg">
                <FontAwesomeIcon icon={faBoxArchive} className="text-[#9a761c] dark:text-[#d4af37]" />
              </div>
              <div>
                <h4 className="font-serif text-xl font-normal text-[#16201a] dark:text-stone-100">
                  Chi Tiết Đơn Hàng #{selectedOrder.orderCode || selectedOrder.id}
                </h4>
                <p className="text-xs font-mono text-[#9a761c] dark:text-[#d4af37]">
                  Vận đơn GHN: {selectedOrder.shipment?.trackingCode || `GHN-LUX-${selectedOrder.id}-8899`}
                </p>
              </div>
            </div>

            {/* TIMELINE HÀNH TRÌNH GIAO HÀNG NHANH (GHN) THỜI GIAN THỰC */}
            <div className="p-5 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-[#d4af37]/20 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-black/[0.06] dark:border-white/[0.06]">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9a761c] dark:text-[#d4af37] font-semibold">
                  <FontAwesomeIcon icon={faTruck} className="text-emerald-700 dark:text-emerald-400" />
                  <span>Timeline Hành Trình Giao Hàng Nhanh (GHN Express)</span>
                </div>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  Theo Dõi Trực Tiếp
                </span>
              </div>

              {loadingTracking ? (
                <div className="py-6 text-center text-xs font-mono text-[#5a665e] dark:text-stone-400 flex items-center justify-center gap-2">
                  <FontAwesomeIcon icon={faSpinner} className="fa-spin text-[#9a761c] dark:text-[#d4af37]" />
                  <span>Đang truy xuất dữ liệu vận đơn từ máy chủ GHN...</span>
                </div>
              ) : (
                <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-white/[0.1]">
                  {trackingTimeline.map((step, sIdx) => {
                    const isCompleted = step.status === "completed";
                    const isCurrent = step.status === "in_progress";

                    return (
                      <div key={sIdx} className="relative group">
                        {/* Dot indicator */}
                        <div
                          className={`absolute -left-6 top-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center text-[9px] border transition-all ${
                            isCompleted
                              ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/30"
                              : isCurrent
                              ? "bg-[#d4af37] border-[#f5d77f] text-black animate-pulse"
                              : "bg-black border-white/20 text-stone-500"
                          }`}
                        >
                          {isCompleted ? <FontAwesomeIcon icon={faCheck} /> : sIdx + 1}
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <h5
                              className={`text-xs font-mono font-semibold ${
                                isCompleted
                                  ? "text-emerald-400"
                                  : isCurrent
                                  ? "text-[#d4af37]"
                                  : "text-stone-400"
                              }`}
                            >
                              {step.title}
                            </h5>
                            <span className="text-[10px] font-mono text-[#5a665e]/80 dark:text-stone-500">
                              {step.time}
                            </span>
                          </div>
                          <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5 leading-relaxed font-sans">
                            {step.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Thông tin cỗ máy trong đơn */}
            <div className="space-y-3">
              <span className="text-xs font-mono uppercase tracking-wider text-[#3a463f] dark:text-stone-300 font-semibold block">
                Danh Sách Cỗ Máy Trong Đơn
              </span>

              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.08] dark:border-white/[0.08] p-4">
                {selectedOrder.items?.map((it, iIdx) => {
                  const v = it.variant;
                  const prod = v?.product;
                  const rawImg = v?.images?.[0]?.imageUrl || prod?.imageUrl || "/images/submariner-emerald.jpg";
                  const itemImg = normalizeImageUrl(rawImg);
                  const itemPrice = Number(it.giaSanPhamTaiLucDo || v?.price || 0);

                  return (
                    <div key={iIdx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 rounded-xl bg-[#f7f4ec] dark:bg-black/60 border border-black/[0.08] dark:border-white/[0.08] overflow-hidden shrink-0">
                          <Image src={itemImg} alt={prod?.name || "Watch"} fill unoptimized className="object-contain p-1" />
                        </div>
                        <div>
                          <h6 className="font-serif text-xs font-normal text-[#16201a] dark:text-stone-100">
                            {prod?.name || "Đồng Hồ Cơ Khí Chế Tác"}
                          </h6>
                          <div className="text-[10px] font-mono text-[#5a665e] dark:text-stone-400">
                            {v?.mauMatSo} • SKU: {v?.sku} • SL: {it.quantity}
                          </div>
                          {it.serials && it.serials.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {it.serials.map((s, sIdx) => (
                                <span
                                  key={s.id || sIdx}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] text-[9px] font-mono border border-[#d4af37]/20"
                                >
                                  #{s.serialNumber}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#9a761c] dark:text-[#d4af37]">
                        {formatPrice(Math.round(itemPrice / 25000), itemPrice * it.quantity)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tóm tắt thanh toán & địa chỉ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
              <div className="p-4 rounded-2xl bg-[#f7f4ec]/70 dark:bg-white/[0.02] border border-black/[0.08] dark:border-white/[0.08] space-y-1.5">
                <span className="text-[#5a665e]/80 dark:text-stone-500 uppercase text-[10px] block">Địa Chỉ Tiếp Nhận</span>
                <strong className="text-[#16201a] dark:text-stone-200 block">{selectedOrder.address?.receiverName} - {selectedOrder.address?.phone}</strong>
                <p className="text-[#5a665e] dark:text-stone-400 text-[11px] leading-relaxed font-sans">{selectedOrder.address?.address}</p>
              </div>

              <div className="p-4 rounded-2xl bg-[#f7f4ec]/70 dark:bg-white/[0.02] border border-black/[0.08] dark:border-white/[0.08] space-y-1.5">
                <span className="text-[#5a665e]/80 dark:text-stone-500 uppercase text-[10px] block">Thanh Toán</span>
                <div className="flex justify-between">
                  <span className="text-[#5a665e] dark:text-stone-400">Hình thức:</span>
                  <span className="text-[#16201a] dark:text-stone-200">{selectedOrder.paymentMethod.toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5a665e] dark:text-stone-400">Tổng thanh toán:</span>
                  <span className="text-[#9a761c] dark:text-[#d4af37] font-bold text-sm">
                    {formatPrice(Math.round(Number(selectedOrder.tongTienDonHang) / 25000), Number(selectedOrder.tongTienDonHang))}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-5 py-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] text-xs font-mono hover:bg-white/[0.05] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return & Service Request Modal */}
      {selectedReturnItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="max-w-lg w-full bg-white dark:bg-[#08120d] shadow-lg dark:shadow-none rounded-3xl p-7 border border-[#d4af37]/30 text-[#16201a] dark:text-white shadow-2xl relative">
            <button
              onClick={() => setSelectedReturnItem(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-white/[0.1] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center text-[#5a665e] dark:text-white/70 hover:text-[#16201a] dark:hover:text-white transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faXmark} className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#006039]/30 text-emerald-700 dark:text-emerald-400 border border-[#006039]/50 flex items-center justify-center">
                <FontAwesomeIcon icon={faWrench} className="w-4 h-4 text-[#9a761c] dark:text-[#d4af37]" />
              </div>
              <div>
                <h4 className="font-serif text-lg font-normal text-[#16201a] dark:text-white">
                  Yêu Cầu Hỗ Trợ Kỹ Thuật / Đổi Trả
                </h4>
                <p className="text-[11px] font-mono text-[#9a761c] dark:text-[#d4af37]">
                  Đơn hàng #{selectedReturnItem.orderId}
                </p>
              </div>
            </div>

            {returnSubmitted ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto text-2xl">
                  <FontAwesomeIcon icon={faCircleCheck} />
                </div>
                <h5 className="font-serif text-lg text-[#16201a] dark:text-white">
                  Đã Tiếp Nhận Yêu Cầu Hỗ Trợ
                </h5>
                <p className="text-xs text-[#5a665e] dark:text-white/60 font-light max-w-xs mx-auto font-sans leading-relaxed">
                  Trưởng bộ phận Kỹ thuật Thụy Sĩ sẽ liên hệ trực tiếp với Quý khách trong vòng 30 phút.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitReturn} className="space-y-4">
                <div className="p-3 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] text-xs font-mono space-y-1">
                  <div className="text-[#5a665e] dark:text-white/50">Số Serial cỗ máy được yêu cầu:</div>
                  <div className="text-[#9a761c] dark:text-[#d4af37] font-bold text-sm tracking-wider">
                    {selectedReturnItem.serial}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase text-[#5a665e] dark:text-white/70">
                    Nhu Cầu Của Quý Khách
                  </label>
                  <select
                    value={returnTypeSelection}
                    onChange={(e) => setReturnTypeSelection(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-[#09130e] border border-black/[0.1] dark:border-white/[0.1] text-xs text-[#16201a] dark:text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="warranty">Bảo dưỡng máy định kỳ (Lau dầu, cân chỉnh Chronometer)</option>
                    <option value="sizing">Cắt/Nối mắt dây đeo kim loại hoặc thay dây da</option>
                    <option value="exchange">Yêu cầu đổi sang phiên bản mặt số khác</option>
                    <option value="inspection">Kiểm định lại sai số chuẩn COSC</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase text-[#5a665e] dark:text-white/70">
                    Mô Tả Chi Tiết Hoặc Yêu Cầu Riêng
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Quý khách vui lòng chia sẻ tình trạng của cỗ máy hoặc thời gian thuận tiện nhất để chuyên viên bảo an đến tận tư gia tiếp nhận..."
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#f3efe6] dark:bg-white/[0.05] border border-black/[0.1] dark:border-white/[0.1] text-xs text-[#16201a] dark:text-white placeholder:text-[#5a665e]/55 dark:placeholder:text-white/30 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedReturnItem(null)}
                    className="px-4 py-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] text-xs font-mono cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#b8952b] text-black text-xs font-semibold font-mono uppercase tracking-wider cursor-pointer shadow-lg"
                  >
                    Gửi Yêu Cầu Bảo Mật
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Xác Nhận Hủy Đơn Hàng */}
      {cancellingOrderId !== null && (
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
                  Mã đơn hàng #{orders.find((o) => o.id === cancellingOrderId)?.orderCode || cancellingOrderId}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#3a463f] dark:text-stone-300 font-light leading-relaxed">
              Quý khách có chắc chắn muốn hủy đơn hàng này không? Cỗ máy thời gian sẽ được trả lại kho niêm phong Thụy Sĩ.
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
                disabled={isSubmittingCancel}
                onClick={() => setCancellingOrderId(null)}
                className="py-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] hover:border-white/[0.2] text-xs font-mono text-[#3a463f] dark:text-stone-300 transition-colors cursor-pointer"
              >
                Giữ Lại Đơn
              </button>

              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={handleConfirmCancelOrder}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-mono font-semibold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-900/30 disabled:opacity-50"
              >
                {isSubmittingCancel ? (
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
          fetchOrders();
        }}
      />
    </div>
  );
}

export default function AccountOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] font-mono text-xs">
          <div className="flex items-center gap-3">
            <FontAwesomeIcon icon={faSpinner} className="animate-spin text-lg" />
            <span>Đang tải lịch sử đơn hàng...</span>
          </div>
        </div>
      }
    >
      <AccountOrdersContent />
    </Suspense>
  );
}

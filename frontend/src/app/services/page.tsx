"use client";

import React, { useState, useEffect, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { isValidVietnamPhone, normalizeVietnamPhone } from "@/utils/phoneValidator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faWrench,
  faShieldHalved,
  faClock,
  faAward,
  faCalendarCheck,
  faCalendarDays,
  faCircleCheck,
  faCrown,
  faSpinner,
  faCircleInfo,
  faBuildingColumns,
  faHouseUser,
  faCommentDots,
  faRotateLeft,
  faReceipt,
  faBarcode,
} from "@fortawesome/free-solid-svg-icons";

interface OrderSerialItem {
  id: number;
  serialNumber: string;
  status: string;
  OrderItemSerial?: {
    itemStatus?: string;
  };
}

const isReturnedOrInactiveSerial = (s: OrderSerialItem) =>
  s.OrderItemSerial?.itemStatus === "returned" ||
  ["returned_to_warehouse", "pre_owned", "available", "defective", "missing_on_import"].includes(
    String(s.status || "")
  );

interface OrderItemDetail {
  id: number;
  quantity: number;
  variant?: {
    id: number;
    sku: string;
    product?: {
      id: number;
      name: string;
    };
  };
  serials?: OrderSerialItem[];
}

interface CustomerOrder {
  id: number;
  orderCode: string;
  orderStatus: string;
  createdAt: string;
  items: OrderItemDetail[];
}

interface DbServiceItem {
  id: number;
  name: string;
  serviceType: string;
  basePrice: string | number;
  estimatedDays: number;
  isActive: boolean;
}

const SERVICE_TYPE_LABELS: Record<string, { category: string; description: string; vipBenefit: string }> = {
  battery: {
    category: "Năng Lượng Pin",
    description: "Sử dụng pin chuẩn Thụy Sĩ / Nhật Bản chính hãng, vệ sinh khoang máy và kiểm tra dòng điện vi cơ học.",
    vipBenefit: "Bảo hành nguồn pin 12 - 24 tháng chính hãng",
  },
  strap: {
    category: "Chế Tác Dây",
    description: "Thay thế và cân chỉnh dây da, dây kim loại, dây cao su cao cấp tương thích chuẩn xác với phom vỏ.",
    vipBenefit: "Tặng kèm vệ sinh và khử mùi dây đeo",
  },
  resize: {
    category: "Cắt Chỉnh Dây",
    description: "Rút hoặc thêm mắt dây kim loại tỉ mỉ theo chu vi cổ tay khách hàng, không làm xước chốt nối.",
    vipBenefit: "Miễn phí căn chỉnh trọn đời cho khách hàng BRU_WATCH",
  },
  polish: {
    category: "Đánh Bóng & Phục Chế",
    description: "Kỹ thuật đánh bóng gương và chải xước satin thủ công bảo tồn góc vát nguyên bản của thân vỏ và vành bezel.",
    vipBenefit: "Kiểm tra độ cân bằng vỏ máy sau khi hoàn thiện",
  },
  waterproof: {
    category: "Kiểm Tra Áp Suất & Ép Gioăng",
    description: "Thay thế toàn bộ gioăng nắp đáy, núm vặn và kiểm tra áp suất buồng chân không chuẩn kháng nước.",
    vipBenefit: "Cấp giấy chứng nhận kháng nước sau kiểm định",
  },
  repair: {
    category: "Sửa Chữa Vi Cơ Học",
    description: "Chẩn đoán và khắc phục sự cố sai số, kẹt cót, đứt dây tóc hoặc hỏng chi tiết truyền động cơ học.",
    vipBenefit: "Bảo hành kỹ thuật sửa chữa 12 tháng",
  },
  service: {
    category: "Bảo Dưỡng Toàn Diện",
    description: "Tháo rã hoàn toàn chi tiết máy, tẩy rửa siêu âm dung dịch chuyên dụng, tra dầu chính hãng Moebius và cân chỉnh sai số.",
    vipBenefit: "Gói bảo dưỡng cao cấp chuẩn chuyên gia kỹ thuật",
  },
};

function ServicesContent() {
  const { showToast } = useCart();
  const { user, openAuthModal } = useAuth();
  const searchParams = useSearchParams();

  const initialType = searchParams.get("type");
  const initialSerial = searchParams.get("serial") || "";
  const initialWatch = searchParams.get("watch") || "";

  const [bookingType, setBookingType] = useState<"warranty" | "service" | "return">(
    initialType === "service" ? "service" : initialType === "return" ? "return" : "warranty"
  );
  const [services, setServices] = useState<DbServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingServiceId, setBookingServiceId] = useState<number | string>("");
  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerPhone, setCustomerPhone] = useState(user?.phone || "");
  const [watchInfo, setWatchInfo] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [minDate, setMinDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);

  // States chọn đơn hàng & Serial tự động
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [selectedSerial, setSelectedSerial] = useState<string>("");

  useEffect(() => {
    setMinDate(new Date().toISOString().split("T")[0]);
  }, []);

  useEffect(() => {
    if (user) {
      if (user.name) setCustomerName(user.name);
      if (user.phone) setCustomerPhone(user.phone);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setCustomerOrders([]);
      return;
    }
    const fetchOrders = async () => {
      try {
        setLoadingOrders(true);
        const res = await apiClient.get("/orders?limit=50");
        if (res.data?.success && Array.isArray(res.data?.data)) {
          const valid = res.data.data.filter((o: CustomerOrder) => {
            if (o.orderStatus === "cancelled" || o.orderStatus === "returned") return false;
            const hasSerials = o.items?.some((it) => Array.isArray(it.serials) && it.serials.length > 0);
            if (!hasSerials) return true;
            return o.items.some((it) => (it.serials || []).some((s) => !isReturnedOrInactiveSerial(s)));
          });
          setCustomerOrders(valid);
        } else {
          setCustomerOrders([]);
        }
      } catch {
        setCustomerOrders([]);
      } finally {
        setLoadingOrders(false);
      }
    };
    fetchOrders();
  }, [user]);

  const currentSelectedOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    return customerOrders.find((o) => String(o.id) === String(selectedOrderId)) || null;
  }, [selectedOrderId, customerOrders]);

  const availableSerialsInOrder = useMemo(() => {
    if (!currentSelectedOrder) return [];
    const list: Array<{
      id?: number;
      productName: string;
      sku?: string;
      serialNumber: string;
    }> = [];

    currentSelectedOrder.items?.forEach((it) => {
      const prodName = it.variant?.product?.name || "Cỗ máy cao cấp";
      const sku = it.variant?.sku;
      if (Array.isArray(it.serials) && it.serials.length > 0) {
        it.serials
          .filter((s) => !isReturnedOrInactiveSerial(s))
          .forEach((s) => {
            list.push({
              id: s.id,
              productName: prodName,
              sku,
              serialNumber: s.serialNumber,
            });
          });
      } else {
        list.push({
          productName: prodName,
          sku,
          serialNumber: "",
        });
      }
    });

    return list;
  }, [currentSelectedOrder]);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    setSelectedSerial("");
    if (!orderId) return;

    const ord = customerOrders.find((o) => String(o.id) === String(orderId));
    if (ord) {
      let pickedProdName = ord.items?.[0]?.variant?.product?.name || "Cỗ máy cao cấp";
      let pickedSerial = "";
      for (const it of ord.items || []) {
        const activeSerial = (it.serials || []).find((s) => !isReturnedOrInactiveSerial(s));
        if (activeSerial?.serialNumber) {
          pickedProdName = it.variant?.product?.name || pickedProdName;
          pickedSerial = activeSerial.serialNumber;
          break;
        }
      }
      if (pickedSerial) {
        setSelectedSerial(pickedSerial);
        setWatchInfo(`Đơn #${ord.orderCode} - ${pickedProdName} (SN: ${pickedSerial})`);
      } else {
        setWatchInfo(`Đơn #${ord.orderCode} - ${pickedProdName}`);
      }
    }
  };

  const handleSelectSerial = (serialVal: string) => {
    setSelectedSerial(serialVal);
    if (!serialVal || !currentSelectedOrder) return;
    const match = availableSerialsInOrder.find((s) => s.serialNumber === serialVal);
    const prodName = match?.productName || "Cỗ máy cao cấp";
    setWatchInfo(`Đơn #${currentSelectedOrder.orderCode} - ${prodName} (SN: ${serialVal})`);
  };

  useEffect(() => {
    if (initialType === "service") {
      setBookingType("service");
    } else if (initialType === "return") {
      setBookingType("return");
    } else if (initialType === "warranty") {
      setBookingType("warranty");
    }
    if (initialSerial || initialWatch) {
      const parts = [initialWatch, initialSerial ? `SN: ${initialSerial}` : ""].filter(Boolean);
      if (parts.length > 0) setWatchInfo(parts.join(" - "));
    }
  }, [initialType, initialSerial, initialWatch]);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        setLoading(true);
        const res = await apiClient.get("/services");
        const data = res.data?.data;
        if (Array.isArray(data) && data.length > 0) {
          const activeOnly = data.filter((s: DbServiceItem) => s.isActive !== false);
          setServices(activeOnly);
          setBookingServiceId(activeOnly[0]?.id || "");
        } else {
          setServices([]);
        }
      } catch (err) {
        console.error("Lỗi khi tải bảng giá dịch vụ:", err);
        setServices([]);
      } finally {
        setLoading(false);
      }
    };

    fetchServices();
  }, []);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || !preferredDate) {
      showToast("Vui lòng điền đầy đủ Họ tên, Số điện thoại và Ngày hẹn.");
      return;
    }
    const cleanPhone = normalizeVietnamPhone(customerPhone);
    if (!isValidVietnamPhone(cleanPhone)) {
      showToast("Số điện thoại không hợp lệ. Quý khách vui lòng nhập 10 chữ số di động thật của Việt Nam (ví dụ: 0918888888).");
      return;
    }
    try {
      setSubmitting(true);
      const matchedSerialObj = availableSerialsInOrder.find(
        (s) => s.serialNumber === selectedSerial
      );
      await apiClient.post("/services/bookings", {
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
        serviceId: bookingType === "service" ? (bookingServiceId ? Number(bookingServiceId) : undefined) : undefined,
        serialNumberId: matchedSerialObj?.id ? Number(matchedSerialObj.id) : undefined,
        watchInfo:
          watchInfo ||
          (bookingType === "warranty"
            ? "Đồng hồ bảo hành chính hãng"
            : bookingType === "return"
            ? "Cỗ máy yêu cầu tiếp nhận đổi trả"
            : "Kiệt tác đồng hồ cao cấp"),
        preferredDate,
        locationType: "salon",
        timeSlot,
        salonBranch: "Showroom BRU_WATCH",
        note:
          (bookingType === "warranty"
            ? "[Đặt Lịch Bảo Hành] "
            : bookingType === "return"
            ? "[Đặt Lịch Đổi Trả Sản Phẩm] "
            : "") + (note.trim() || ""),
      });
      watchAudio.chime();
      setIsSubmitted(true);
      showToast(
        bookingType === "warranty"
          ? "Đã ghi nhận lịch hẹn bảo hành chính hãng thành công!"
          : bookingType === "return"
          ? "Đã ghi nhận lịch hẹn tiếp nhận đổi trả sản phẩm thành công!"
          : "Đã ghi nhận lịch hẹn gói dịch vụ kỹ thuật thành công!"
      );
    } catch (err: any) {
      showToast(err.response?.data?.message || "Không thể đặt lịch hẹn. Vui lòng thử lại sau.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatPriceVND = (price: string | number) => {
    const num = typeof price === "number" ? price : parseFloat(price);
    return `${new Intl.NumberFormat("vi-VN").format(num)} ₫`;
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-8 max-w-7xl mx-auto">
      {/* Banner */}
      <div className="text-center max-w-3xl mx-auto mb-12">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#006039]/20 border border-[#006039]/40 text-[#d4af37] mb-3 shadow-lg">
          <FontAwesomeIcon icon={faWrench} className="w-6 h-6" />
        </div>
        <span className="text-[10px] font-mono tracking-[0.3em] uppercase text-[#d4af37] block">
          BRU_WATCH ATELIER • GENÈVE STANDARDS
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-normal text-foreground mt-1">
          Dịch Vụ Kỹ Thuật & Bảo Dưỡng Đồng Hồ
        </h1>
        <p className="text-xs text-muted-foreground mt-2 font-light leading-relaxed">
          Được thực hiện trực tiếp bởi các Master Watchmaker với trang thiết bị đo đạc điện tử, buồng thử áp suất chân không và linh kiện chuẩn xác.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-16">
        {/* Left Column: Services Catalog (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-serif text-lg font-normal text-foreground">
              Bảng Giá Niêm Yết Dịch Vụ Chính Hãng
            </h3>
            <span className="text-xs font-mono text-muted-foreground">
              {services.length} Dịch Vụ Hệ Thống
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-[#d4af37] font-mono text-xs flex items-center justify-center gap-2">
              <FontAwesomeIcon icon={faSpinner} className="w-4 h-4 animate-spin" />
              <span>Đang tải bảng giá dịch vụ từ hệ thống...</span>
            </div>
          ) : services.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white/95 dark:bg-[#0b1510]/90 border border-black/[0.06] dark:border-white/[0.08] shadow-md text-center">
              <FontAwesomeIcon icon={faCircleInfo} className="w-8 h-8 text-muted-foreground mb-3" />
              <p className="text-sm text-foreground">Hiện chưa có gói dịch vụ nào được công bố.</p>
              <p className="text-xs text-muted-foreground mt-1">Quý khách vui lòng liên hệ trực tiếp hotline để được hỗ trợ.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {services.map((srv) => {
                const meta = SERVICE_TYPE_LABELS[srv.serviceType] || {
                  category: "Kỹ Thuật",
                  description: "Dịch vụ kỹ thuật tiêu chuẩn thực hiện bởi đội ngũ thợ đồng hồ giàu kinh nghiệm.",
                  vipBenefit: "Cam kết chuẩn quy trình xuất xưởng",
                };
                const timeText =
                  srv.estimatedDays <= 1
                    ? "Lấy Ngay Trong Ngày"
                    : `${srv.estimatedDays} Ngày Làm Việc`;

                return (
                  <div
                    key={srv.id}
                    className="p-5 sm:p-6 rounded-3xl bg-white/95 dark:bg-[#0b1510]/90 border border-black/[0.06] dark:border-white/[0.08] hover:border-[#d4af37]/50 transition-all shadow-[0_8px_24px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.65)] group"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase text-[#d4af37] px-2 py-0.5 rounded-md bg-[#d4af37]/10 border border-[#d4af37]/20">
                            {meta.category}
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                            <FontAwesomeIcon icon={faClock} className="w-2.5 h-2.5" />
                            <span>{timeText}</span>
                          </span>
                        </div>

                        <h4 className="font-serif text-base font-medium text-foreground mt-2">
                          {srv.name}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed font-light">
                          {meta.description}
                        </p>

                        <div className="mt-3 flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/25 w-fit">
                          <FontAwesomeIcon icon={faCrown} className="w-2.5 h-2.5 text-[#9a741e] dark:text-[#d4af37]" />
                          <span>{meta.vipBenefit}</span>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 pt-2 sm:pt-0">
                        <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                          Chi Phí Niêm Yết
                        </span>
                        <span className="font-serif text-base sm:text-lg font-bold text-[#9a741e] dark:text-[#d4af37]">
                          {formatPriceVND(srv.basePrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            watchAudio.click();
                            setBookingType("service");
                            setBookingServiceId(srv.id);
                            const formElem = document.getElementById("booking-form");
                            if (formElem) formElem.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="mt-2 block w-full sm:w-auto px-4 py-1.5 rounded-lg bg-[#f5f1e8] dark:bg-white/[0.06] border border-[#d4af37]/30 hover:bg-[#d4af37] hover:text-black text-xs font-mono text-foreground transition-colors cursor-pointer text-center"
                        >
                          Chọn Đặt Lịch
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Service Booking Form (5 cols) */}
        <div className="lg:col-span-5" id="booking-form">
          <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-[#0b1510]/95 border border-[#d4af37]/30 shadow-[0_16px_40px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_44px_-8px_rgba(0,0,0,0.75)] space-y-5 sticky top-28">
            <div className="flex items-center gap-3 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="w-9 h-9 rounded-xl bg-[#006039]/20 text-emerald-400 border border-[#006039]/40 flex items-center justify-center">
                <FontAwesomeIcon icon={faCalendarCheck} className="w-4 h-4 text-[#d4af37]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-normal text-foreground">
                  Đặt Lịch Tiếp Nhận Cỗ Máy
                </h3>
                <span className="text-xs text-muted-foreground font-light">
                  Phục vụ tại Trung tâm hoặc tiếp nhận tận nơi
                </span>
              </div>
            </div>

            {isSubmitted ? (
              <div className="py-12 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-3xl">
                  <FontAwesomeIcon icon={faCircleCheck} />
                </div>
                <h4 className="font-serif text-xl text-foreground">
                  Lịch Hẹn Đã Được Tiếp Nhận
                </h4>
                <p className="text-xs text-muted-foreground font-light max-w-xs mx-auto leading-relaxed">
                  Chuyên viên kỹ thuật BRU_WATCH sẽ liên hệ trực tiếp qua số điện thoại của Quý khách để xác nhận cỗ máy và sắp xếp lịch tiếp đón chu đáo.
                </p>
                <button
                  type="button"
                  onClick={() => setIsSubmitted(false)}
                  className="px-6 py-2.5 rounded-full bg-[#d4af37] text-black text-xs font-mono font-semibold uppercase cursor-pointer"
                >
                  Đặt Thêm Lịch Hẹn Khác
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="space-y-4">
                {/* Switch Mode: Đặt Lịch Bảo Hành vs Gói Dịch Vụ vs Đặt Lịch Đổi Trả */}
                <div className="grid grid-cols-3 p-1 rounded-2xl bg-[#f3efe6] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      watchAudio.tick();
                      setBookingType("warranty");
                    }}
                    className={`py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-mono font-medium sm:font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      bookingType === "warranty"
                        ? "bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-md border border-emerald-400/30"
                        : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white"
                    }`}
                  >
                    <FontAwesomeIcon icon={faShieldHalved} className="text-xs shrink-0" />
                    <span className="truncate">Bảo Hành</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      watchAudio.tick();
                      setBookingType("service");
                    }}
                    className={`py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-mono font-medium sm:font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      bookingType === "service"
                        ? "bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md border border-[#d4af37]/40"
                        : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white"
                    }`}
                  >
                    <FontAwesomeIcon icon={faWrench} className="text-xs shrink-0" />
                    <span className="truncate">Gói Dịch Vụ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      watchAudio.tick();
                      setBookingType("return");
                    }}
                    className={`py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-mono font-medium sm:font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      bookingType === "return"
                        ? "bg-gradient-to-r from-sky-600 to-indigo-700 text-white shadow-md border border-sky-400/30"
                        : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white"
                    }`}
                  >
                    <FontAwesomeIcon icon={faRotateLeft} className="text-xs shrink-0" />
                    <span className="truncate">Đổi Trả Máy</span>
                  </button>
                </div>

                {/* Chế độ Bảo Hành: Banner thông báo quyền lợi (Không cần chọn gói dịch vụ) */}
                {bookingType === "warranty" && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 animate-in fade-in">
                    <FontAwesomeIcon icon={faShieldHalved} className="text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 shrink-0" />
                    <div>
                      <span className="font-semibold block text-emerald-900 dark:text-emerald-200">
                        Bảo Hành Chính Hãng (Không Tính Phí)
                      </span>
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300/80 leading-relaxed block mt-0.5">
                        Áp dụng bảo dưỡng & căn chỉnh kỹ thuật miễn phí theo thẻ bảo hành điện tử hoặc sổ bảo hành cỗ máy.
                      </span>
                    </div>
                  </div>
                )}

                {/* Chế độ Đổi Trả Sản Phẩm: Banner hướng dẫn thẩm định đổi trả */}
                {bookingType === "return" && (
                  <div className="space-y-3 animate-in fade-in">
                    <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25 flex items-start gap-2.5 text-xs text-sky-800 dark:text-sky-300">
                      <FontAwesomeIcon icon={faRotateLeft} className="text-sky-600 dark:text-sky-400 text-sm mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold block text-sky-900 dark:text-sky-200">
                          Tiếp Nhận Đổi Trả Sản Phẩm Tại Salon
                        </span>
                        <span className="text-[11px] text-sky-700 dark:text-sky-300/80 leading-relaxed block mt-0.5">
                          Áp dụng kiểm định ngoại quan, thẩm định điều kiện đổi mẫu mới hoặc hoàn tiền theo chính sách đổi trả của BRU_WATCH.
                        </span>
                      </div>
                    </div>

                    {/* Hộp chọn Đơn Hàng & Số Serial (Tùy chọn giúp nạp nhanh) */}
                    <div className="p-3.5 rounded-2xl bg-[#f7f4ec] dark:bg-[#08100c] border border-[#d4af37]/35 space-y-2.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-black/[0.06] dark:border-white/[0.06]">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#9a761c] dark:text-[#d4af37] font-semibold">
                          <FontAwesomeIcon icon={faReceipt} className="text-xs" />
                          <span>Chọn Nhanh Từ Đơn Hàng Đã Mua (Tùy Chọn)</span>
                        </div>
                        {loadingOrders && (
                          <span className="text-[10px] text-[#5a665e] dark:text-stone-400 font-mono flex items-center gap-1">
                            <FontAwesomeIcon icon={faSpinner} className="animate-spin text-[10px]" />
                            Đang tải đơn...
                          </span>
                        )}
                      </div>

                      {user ? (
                        customerOrders.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* Dropdown 1: Chọn đơn hàng */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-mono uppercase text-[#5a665e] dark:text-stone-300 flex items-center justify-between">
                                <span>1. Đơn Hàng Cần Đổi</span>
                                <span className="text-[#5a665e]/70 dark:text-stone-500 font-normal">Tùy chọn</span>
                              </label>
                              <select
                                value={selectedOrderId}
                                onChange={(e) => handleSelectOrder(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#030704] border border-[#d4af37]/40 text-[#16201a] dark:text-[#f3e3be] text-xs font-mono focus:outline-none focus:border-[#d4af37] cursor-pointer"
                              >
                                <option value="">-- Bấm chọn đơn hàng --</option>
                                {customerOrders.map((ord) => {
                                  const activeCount = (ord.items || []).reduce((sum, it) => {
                                    if (Array.isArray(it.serials) && it.serials.length > 0) {
                                      return sum + it.serials.filter((s) => !isReturnedOrInactiveSerial(s)).length;
                                    }
                                    return sum + (it.quantity || 1);
                                  }, 0);
                                  return (
                                    <option key={ord.id} value={ord.id} className="bg-white dark:bg-[#0c1610] text-[#16201a] dark:text-[#f3e3be]">
                                      #{ord.orderCode} ({new Date(ord.createdAt).toLocaleDateString("vi-VN")} - {activeCount} cỗ máy)
                                    </option>
                                  );
                                })}
                              </select>
                            </div>

                            {/* Dropdown 2: Chọn cỗ máy / Serial trong đơn */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-mono uppercase text-[#5a665e] dark:text-stone-300 flex items-center justify-between">
                                <span>2. Cỗ Máy / Serial</span>
                                {availableSerialsInOrder.length > 0 && (
                                  <span className="text-[9px] text-emerald-700 dark:text-emerald-400 font-mono">
                                    {availableSerialsInOrder.length} cỗ máy
                                  </span>
                                )}
                              </label>
                              <select
                                disabled={!selectedOrderId}
                                value={selectedSerial}
                                onChange={(e) => handleSelectSerial(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#030704] border border-[#d4af37]/40 text-[#16201a] dark:text-[#f3e3be] text-xs font-mono focus:outline-none focus:border-[#d4af37] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <option value="">
                                  {selectedOrderId ? "-- Chọn cỗ máy trong đơn --" : "-- Hãy chọn đơn trước --"}
                                </option>
                                {availableSerialsInOrder.map((s, idx) => (
                                  <option key={idx} value={s.serialNumber} className="bg-white dark:bg-[#0c1610] text-[#16201a] dark:text-[#f3e3be]">
                                    {s.serialNumber ? `${s.serialNumber} • ${s.productName}` : s.productName}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#5a665e] dark:text-stone-400 font-light">
                            Tài khoản chưa có đơn hàng nào trên web. Quý khách vui lòng nhập mã đơn hoặc serial trực tiếp bên dưới.
                          </div>
                        )
                      ) : (
                        <div className="text-[11px] text-[#5a665e] dark:text-stone-400 font-light flex items-center justify-between">
                          <span>Quý khách có thể tự do nhập thông tin cỗ máy bên dưới.</span>
                          <button
                            type="button"
                            onClick={() => openAuthModal("login")}
                            className="text-[11px] text-[#9a761c] dark:text-[#d4af37] underline hover:text-[#16201a] dark:hover:text-white font-mono cursor-pointer"
                          >
                            Đăng nhập để chọn nhanh
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Chế độ Dịch Vụ Có Phí: Hiển thị chọn gói dịch vụ */}
                {bookingType === "service" && (
                  <div className="space-y-1.5 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-mono uppercase text-muted-foreground">
                        Gói Dịch Vụ Cần Thực Hiện
                      </label>
                      <span className="text-[10px] text-[#9a761c] dark:text-[#d4af37] font-mono">Bảng giá niêm yết</span>
                    </div>
                    <select
                      value={bookingServiceId}
                      onChange={(e) => setBookingServiceId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background dark:bg-[#070e0a] border border-[#d4af37]/40 text-[#16201a] dark:text-[#f3e3be] text-xs font-mono focus:outline-none focus:border-[#d4af37] cursor-pointer"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id} className="bg-white dark:bg-[#0c1610] text-[#16201a] dark:text-[#f3e3be]">
                          {s.name} - {formatPriceVND(s.basePrice)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Thông tin khách hàng */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground">
                      Họ Tên Quý Khách
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="ví dụ: Nguyễn Văn A"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] text-xs text-foreground focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground">
                      Số Điện Thoại
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="0908 123 456"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] text-xs text-foreground focus:outline-none focus:border-[#d4af37] font-mono"
                    />
                  </div>
                </div>

                {/* Thông tin cỗ máy */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase text-muted-foreground flex items-center justify-between">
                    <span>
                      {bookingType === "warranty"
                        ? "Thông Tin Cỗ Máy & Số Serial Bảo Hành"
                        : bookingType === "return"
                        ? "Cỗ Máy / Serial Tiếp Nhận (Tự do nhập hoặc chọn từ đơn trên)"
                        : "Thương Hiệu & Mẫu Cỗ Máy (hoặc Serial nếu có)"}
                    </span>
                    {bookingType === "return" && watchInfo && (
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-normal">
                        ✓ Đã xác nhận thông tin
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      bookingType === "warranty"
                        ? "ví dụ: Cartier Ballon Bleu 33mm - SN-CAR-BB33-101"
                        : bookingType === "return"
                        ? "ví dụ: Đơn #ORD-2026-8889 - Rolex Datejust 36mm (SN-ROL-DJ36)"
                        : "ví dụ: Rolex Submariner / Omega Speedmaster..."
                    }
                    value={watchInfo}
                    onChange={(e) => setWatchInfo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] text-xs text-foreground focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Ngày Hẹn & Khung Giờ Hẹn (Cân đối hoàn hảo 2 cột) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  {/* Ngày Hẹn Tiếp Nhận */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground flex items-center gap-1.5 h-5">
                      <FontAwesomeIcon icon={faCalendarDays} className="text-[#d4af37]" />
                      <span>Ngày Hẹn Tiếp Nhận</span>
                      <span className="text-rose-400">*</span>
                    </label>
                    <input
                      ref={dateInputRef}
                      type="date"
                      required
                      min={minDate || undefined}
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch {}
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] focus:border-[#d4af37] text-xs text-foreground focus:outline-none font-mono cursor-pointer dark:[color-scheme:dark] transition-colors"
                    />
                  </div>

                  {/* Khung Giờ Hẹn (Khách tự do nhập) */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono uppercase text-muted-foreground flex items-center gap-1.5 h-5">
                      <FontAwesomeIcon icon={faClock} className="text-[#d4af37]" />
                      <span>Khung Giờ Hẹn Mong Muốn</span>
                    </label>
                    <input
                      type="text"
                      placeholder="ví dụ: 10:30 Sáng, 14:00, 16h30..."
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] focus:border-[#d4af37] text-xs text-foreground focus:outline-none font-mono transition-colors"
                    />
                  </div>
                </div>

                {/* Ghi Chú Yêu Cầu Kỹ Thuật / Đổi Trả */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono uppercase text-muted-foreground flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faCommentDots} className="text-[#d4af37]" />
                    <span>
                      {bookingType === "return"
                        ? "Lý Do & Yêu Cầu Đổi Trả (Tùy chọn)"
                        : "Ghi Chú Yêu Cầu / Tình Trạng Máy (Tùy chọn)"}
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder={
                      bookingType === "warranty"
                        ? "ví dụ: Cần kiểm tra sai số, máy hấp hơi nước, căn chỉnh theo bảo hành..."
                        : bookingType === "return"
                        ? "ví dụ: Muốn đổi sang mẫu mặt số xanh, máy chưa qua sử dụng còn nguyên seal hộp sổ thẻ..."
                        : "ví dụ: Máy bị đứng kim, cần thay pin lấy liền, đánh bóng xước vành..."
                    }
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#faf8f4] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] text-xs text-foreground focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Nút Submit */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] text-black font-mono text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/20 hover:scale-101 active:scale-99 transition-all cursor-pointer mt-2 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang Gửi Lịch Hẹn...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faCalendarCheck} className="w-3.5 h-3.5" />
                      <span>
                        {bookingType === "warranty"
                          ? "Xác Nhận Đặt Lịch Bảo Hành"
                          : bookingType === "return"
                          ? "Xác Nhận Đặt Lịch Đổi Trả"
                          : "Xác Nhận Đặt Gói Dịch Vụ"}
                      </span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ServicesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-[#d4af37] text-xs font-mono">
          Đang tải thông tin dịch vụ & lịch hẹn...
        </div>
      }
    >
      <ServicesContent />
    </Suspense>
  );
}

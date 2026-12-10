"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AccountNav from "@/components/AccountNav";
import { useAuth } from "@/context/AuthContext";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faCircleCheck,
  faClock,
  faBarcode,
  faRotateRight,
  faPrint,
  faGem,
  faBolt,
  faCheck,
  faAward,
  faCrown,
  faWater,
  faCircleExclamation,
  faWrench,
  faMagnifyingGlass,
  faCalendarCheck,
  faReceipt,
  faHourglassHalf,
  faCircleXmark,
  faPhone,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import apiClient from "@/lib/axios";

interface WarrantyItem {
  id: number;
  cardCode: string;
  warrantyCode?: string;
  orderId?: number;
  userId: number;
  serialNumberId: number;
  status: "pending_activation" | "active" | "expired" | "void";
  startDate: string | null;
  ngayHetBaoHanh: string | null;
  endDate?: string | null;
  activatedAt: string | null;
  terms: string | null;
  serialNumber?: {
    id: number;
    serialNumber: string;
    variant?: {
      id: number;
      sku: string;
      color?: string;
      material?: string;
      mauMatSo?: string;
      mauDayDeo?: string;
      mauNieng?: string;
      product?: {
        id: number;
        name: string;
        slug?: string;
        imageUrl?: string;
        warrantyMonths?: number;
        chatLieuKinh?: string;
        khaNangChongNuoc?: string;
      };
    };
  };
}

interface ServiceTicketItemData {
  id: number;
  serviceId?: number | null;
  serviceName: string;
  itemType: "warranty" | "paid_service";
  price: number | string;
  warrantyCoverage: number | string;
  finalAmount: number | string;
  technicianNote?: string | null;
}

interface ServiceTicketData {
  id: number;
  ticketCode: string;
  customerId?: number | null;
  customerName: string;
  customerPhone: string;
  serialNumberId?: number | null;
  warrantyId?: number | null;
  isExternalWatch: boolean;
  externalBrand?: string | null;
  externalModel?: string | null;
  externalSerial?: string | null;
  visualConditionDescription?: string | null;
  assignedTechnicianId?: number | null;
  status: "received" | "repairing" | "ready_for_pickup" | "completed" | "cancelled" | string;
  totalCost: number | string;
  warrantyCoverageAmount: number | string;
  finalAmount: number | string;
  paymentStatus: "unpaid" | "paid";
  receivedDate: string;
  appointmentDate?: string | null;
  deliveredDate?: string | null;
  note?: string | null;
  items?: ServiceTicketItemData[];
  technician?: {
    id: number;
    name: string;
    staffCode?: string;
  } | null;
  serialNumber?: {
    id: number;
    serialNumber: string;
    variant?: {
      id: number;
      sku: string;
      product?: {
        id: number;
        name: string;
      };
    };
  } | null;
}

const formatDate = (dateStr: string | null | undefined) => {
  if (!dateStr) return "Chưa xác định";
  try {
    const [datePart] = dateStr.split("T");
    if (!datePart) return dateStr;
    const [year, month, day] = datePart.split("-");
    if (day && month && year) return `${day}/${month}/${year}`;
    return dateStr;
  } catch {
    return dateStr;
  }
};

const formatCurrency = (val: number | string | null | undefined) => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat("vi-VN").format(num) + " ₫";
};

function WarrantiesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab") === "tickets" ? "tickets" : "warranties";
  const [activeTab, setActiveTab] = useState<"warranties" | "tickets">(initialTabParam);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "tickets" || tabParam === "warranties") {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  // State Thẻ bảo hành
  const [warranties, setWarranties] = useState<WarrantyItem[]>([]);
  const [loadingWarranties, setLoadingWarranties] = useState<boolean>(true);
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // State Phiếu sửa chữa & bảo dưỡng
  const [tickets, setTickets] = useState<ServiceTicketData[]>([]);
  const [loadingTickets, setLoadingTickets] = useState<boolean>(true);
  const [ticketSearch, setTicketSearch] = useState<string>("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>("all");

  const fetchWarranties = async () => {
    try {
      setLoadingWarranties(true);
      const res = await apiClient.get("/warranties/my-warranties");
      const data = res.data?.data || [];
      setWarranties(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Lỗi khi tải thẻ bảo hành điện tử:", err);
      setWarranties([]);
    } finally {
      setLoadingWarranties(false);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoadingTickets(true);
      const res = await apiClient.get("/service-tickets");
      const data = res.data?.data || [];
      setTickets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Lỗi khi tải phiếu dịch vụ sửa chữa:", err);
      setTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  };

  const refreshAll = () => {
    watchAudio.ratchet();
    fetchWarranties();
    fetchTickets();
  };

  useEffect(() => {
    if (user) {
      fetchWarranties();
      fetchTickets();
    }
  }, [user]);

  // Kích hoạt thẻ bảo hành điện tử online
  const handleActivateWarranty = async (warrantyId: number, serialNumberStr: string) => {
    try {
      setActivatingId(warrantyId);
      await apiClient.put(`/warranties/${warrantyId}/activate`);
      try {
        watchAudio.ratchet();
      } catch {}

      setSuccessBanner(
        `Chúc mừng Quý Khách! Thẻ bảo hành điện tử cho kiệt tác #${serialNumberStr} đã được kích hoạt thành công và có hiệu lực ngay bây giờ.`
      );

      setWarranties((prev) =>
        prev.map((w) =>
          w.id === warrantyId
            ? {
                ...w,
                status: "active",
                activatedAt: new Date().toISOString(),
              }
            : w
        )
      );
    } catch (err: any) {
      alert(err.response?.data?.message || "Không thể kích hoạt thẻ bảo hành. Vui lòng thử lại sau.");
    } finally {
      setActivatingId(null);
    }
  };

  // Lọc phiếu dịch vụ theo text và trạng thái
  const filteredTickets = tickets.filter((t) => {
    if (ticketStatusFilter !== "all" && t.status !== ticketStatusFilter) {
      return false;
    }
    if (ticketSearch.trim()) {
      const q = ticketSearch.trim().toLowerCase();
      const code = (t.ticketCode || "").toLowerCase();
      const phone = (t.customerPhone || "").toLowerCase();
      const serial = (
        t.isExternalWatch
          ? t.externalSerial || ""
          : t.serialNumber?.serialNumber || ""
      ).toLowerCase();
      const watch = (
        t.isExternalWatch
          ? `${t.externalBrand || ""} ${t.externalModel || ""}`
          : t.serialNumber?.variant?.product?.name || ""
      ).toLowerCase();

      return (
        code.includes(q) ||
        phone.includes(q) ||
        serial.includes(q) ||
        watch.includes(q)
      );
    }
    return true;
  });

  const pendingCount = warranties.filter((w) => w.status === "pending_activation").length;
  const activeCount = warranties.filter((w) => w.status === "active").length;

  const ticketsProcessingCount = tickets.filter(
    (t) => t.status === "received" || t.status === "repairing" || t.status === "ready_for_pickup"
  ).length;
  const ticketsCompletedCount = tickets.filter((t) => t.status === "completed").length;

  // Tính trạng thái từng bước cho Stepper 4 giai đoạn: received -> repairing -> ready_for_pickup -> completed
  const getStageStatus = (ticketStatus: string, stepNum: number) => {
    if (ticketStatus === "cancelled") return "cancelled";
    const stageMap: Record<string, number> = {
      received: 1,
      repairing: 2,
      ready_for_pickup: 3,
      completed: 4,
    };
    const currentStep = stageMap[ticketStatus] || 1;
    if (currentStep > stepNum) return "done";
    if (currentStep === stepNum) return "active";
    return "pending";
  };

  return (
    <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#040806] text-[#16201a] dark:text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <AccountNav />

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 sm:p-7 rounded-3xl bg-gradient-to-r from-[#faf8f3] via-[#f4efe4] to-[#ece6d8] dark:from-[#0b1610] dark:via-[#08100c] dark:to-[#040806] border border-[#d4af37]/25 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#d4af37]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

          <div className="flex items-center gap-4 relative z-10">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#d4af37]/20 via-[#d4af37]/10 to-transparent border border-[#d4af37]/40 flex items-center justify-center text-[#9a761c] dark:text-[#d4af37] text-2xl shadow-lg shadow-[#d4af37]/10">
              <FontAwesomeIcon icon={faShieldHalved} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-[#9a761c] dark:text-[#d4af37]">
                  E-Warranty & Repair Vault
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono">
                  Bảo Mật Blockchain 256-bit
                </span>
              </div>
              <h1 className="font-serif text-xl sm:text-2xl text-[#16201a] dark:text-white font-normal mt-0.5">
                Bảo Hành Điện Tử & Tiến Trình Kỹ Thuật
              </h1>
              <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-0.5">
                Quản lý thẻ bảo hành chính hãng và theo dõi chi tiết tiến trình tiếp nhận sửa chữa, bảo dưỡng đồng hồ của Quý Khách.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 relative z-10 shrink-0">
            <button
              onClick={refreshAll}
              disabled={loadingWarranties || loadingTickets}
              className="px-4 py-2.5 rounded-xl bg-[#f3efe6] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.08] text-xs text-[#3a463f] dark:text-stone-300 hover:text-[#d4af37] flex items-center gap-2 transition-all cursor-pointer"
            >
              <FontAwesomeIcon
                icon={faRotateRight}
                className={loadingWarranties || loadingTickets ? "fa-spin" : ""}
              />
              <span>Cập Nhật Dữ Liệu</span>
            </button>
          </div>
        </div>

        {/* Success Banner Alert */}
        {successBanner && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-[#f7f4ec] dark:from-emerald-950/80 dark:to-black/80 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
            <div className="flex items-center gap-2.5">
              <FontAwesomeIcon icon={faCircleCheck} className="text-emerald-700 dark:text-emerald-400 text-base shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              onClick={() => setSuccessBanner(null)}
              className="text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white px-2 py-1 text-xs cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Tab Switcher: Thẻ Bảo Hành vs Tiến Trình Sửa Chữa */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#f7f4ec] dark:bg-black/60 border border-black/[0.08] dark:border-white/[0.08] backdrop-blur-md">
          <button
            onClick={() => {
              watchAudio.ratchet();
              setActiveTab("warranties");
            }}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-300 flex items-center justify-center gap-2.5 cursor-pointer ${
              activeTab === "warranties"
                ? "bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-lg shadow-[#d4af37]/25 font-bold"
                : "text-stone-400 hover:text-white hover:bg-white/[0.04]"
            }`}
          >
            <FontAwesomeIcon icon={faAward} />
            <span>Sổ Thẻ Bảo Hành Điện Tử</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                activeTab === "warranties"
                  ? "bg-black/30 text-black font-bold"
                  : "bg-white/[0.08] text-stone-300"
              }`}
            >
              {warranties.length}
            </span>
          </button>

          <button
            onClick={() => {
              watchAudio.ratchet();
              setActiveTab("tickets");
            }}
            className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-300 flex items-center justify-center gap-2.5 cursor-pointer ${
              activeTab === "tickets"
                ? "bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-lg shadow-[#d4af37]/25 font-bold"
                : "text-stone-400 hover:text-white hover:bg-white/[0.04]"
            }`}
          >
            <FontAwesomeIcon icon={faWrench} />
            <span>Tiến Trình Sửa Chữa & Bảo Dưỡng</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                activeTab === "tickets"
                  ? "bg-black/30 text-black font-bold"
                  : "bg-white/[0.08] text-stone-300"
              }`}
            >
              {tickets.length}
            </span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: SỔ THẺ BẢO HÀNH ĐIỆN TỬ                                            */}
        {/* ========================================================================= */}
        {activeTab === "warranties" && (
          <div className="space-y-6">
            {/* Quick Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faAward} />
                </div>
                <div>
                  <p className="text-[11px] text-[#5a665e] dark:text-stone-400">Tổng Kiệt Tác Sở Hữu</p>
                  <p className="text-xl font-bold font-mono text-[#16201a] dark:text-white">{warranties.length}</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-emerald-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faCircleCheck} />
                </div>
                <div>
                  <p className="text-[11px] text-[#5a665e] dark:text-stone-400">Thẻ Đang Có Hiệu Lực</p>
                  <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">{activeCount}</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-amber-500/30 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faClock} />
                </div>
                <div>
                  <p className="text-[11px] text-amber-700 dark:text-amber-200">Thẻ Chờ Quý Khách Kích Hoạt</p>
                  <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">{pendingCount}</p>
                </div>
              </div>
            </div>

            {/* Main Warranty Cards Display */}
            {loadingWarranties ? (
              <div className="p-16 text-center text-[#5a665e] dark:text-stone-400 flex flex-col items-center justify-center gap-3">
                <FontAwesomeIcon icon={faRotateRight} className="fa-spin text-3xl text-[#9a761c] dark:text-[#d4af37]" />
                <p className="text-xs uppercase tracking-widest text-[#9a761c] dark:text-[#d4af37]">
                  Đang truy xuất thẻ bảo hành điện tử...
                </p>
              </div>
            ) : warranties.length === 0 ? (
              <div className="p-16 rounded-3xl bg-[#f3efe6]/80 dark:bg-black/40 border border-dashed border-black/[0.08] dark:border-white/[0.08] text-center flex flex-col items-center justify-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] text-[#5a665e]/80 dark:text-stone-500 flex items-center justify-center text-2xl">
                  <FontAwesomeIcon icon={faShieldHalved} />
                </div>
                <div className="max-w-md">
                  <h3 className="font-serif text-lg text-[#16201a] dark:text-white font-normal">
                    Quý Khách Chưa Có Thẻ Bảo Hành Nào
                  </h3>
                  <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-1">
                    Khi Quý Khách mua đồng hồ tại quầy showroom hoặc trực tuyến, thẻ bảo hành điện tử gắn liền với mã số Seri sẽ tự động xuất hiện tại đây.
                  </p>
                </div>
                <Link
                  href="/products"
                  className="mt-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-wider shadow-lg shadow-[#d4af37]/20 transition-all hover:scale-105"
                >
                  Khám Phá Bộ Sưu Tập Đồng Hồ
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {warranties.map((w) => {
                  const serial = w.serialNumber;
                  const variant = serial?.variant;
                  const product = variant?.product;
                  const isPending = w.status === "pending_activation";
                  const isActive = w.status === "active";
                  const isVoid = w.status === "void";
                  const months = product?.warrantyMonths || 24;
                  const variantLabel = [variant?.mauMatSo, variant?.mauDayDeo, variant?.mauNieng]
                    .filter(Boolean)
                    .join(" • ") || variant?.color || variant?.material || "Bản Tiêu Chuẩn";
                  const displayCardCode = w.cardCode || w.warrantyCode || "Đang cập nhật";
                  const displayExpiry = w.ngayHetBaoHanh || w.endDate;

                  return (
                    <div
                      key={w.id}
                      className={`rounded-3xl border transition-all duration-300 relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between shadow-2xl ${
                        isVoid
                          ? "bg-gradient-to-br from-[#f6f5f2] via-[#efede8] to-[#e7e4dc] dark:from-[#121316] dark:via-[#0d0e11] dark:to-[#07080a] border-stone-400/40 dark:border-stone-600/30 opacity-90"
                          : isPending
                          ? "bg-gradient-to-br from-[#fcf8ee] via-[#f7f1e1] to-[#efe7d2] dark:from-[#121008] dark:via-[#0c0d0a] dark:to-[#050705] border-amber-500/40 shadow-amber-950/20"
                          : "bg-gradient-to-br from-[#f5f8f5] via-[#eef3ef] to-[#e5ece7] dark:from-[#0c1611] dark:via-[#09110d] dark:to-[#040806] border-[#d4af37]/35 shadow-emerald-950/20"
                      }`}
                    >
                      {/* Luxury Watermark Emblem */}
                      <div className="absolute top-2 right-2 text-white/[0.02] text-9xl pointer-events-none font-serif select-none">
                        BRU
                      </div>

                      {/* Card Header */}
                      <div>
                        <div className="flex items-start justify-between gap-3 border-b border-black/[0.08] dark:border-white/[0.08] pb-4">
                          <div>
                            <div className="flex items-center gap-1.5 text-[10px] text-[#9a761c] dark:text-[#d4af37] font-mono tracking-widest uppercase">
                              <FontAwesomeIcon icon={faCrown} />
                              <span>{isVoid ? "Revoked Warranty Certificate" : "Official Warranty Certificate"}</span>
                            </div>
                            <h3 className="font-serif text-lg sm:text-xl text-[#16201a] dark:text-white font-normal mt-1 leading-snug">
                              {product?.name || "Kiệt Tác Đồng Hồ Cơ Khí"}
                            </h3>
                            <p className="text-xs text-[#5a665e] dark:text-stone-400 mt-0.5">
                              {variantLabel} • SKU:{" "}
                              <span className="font-mono text-[#3a463f] dark:text-stone-300">{variant?.sku}</span>
                            </p>
                          </div>

                          {/* Status Badge */}
                          <div>
                            {isVoid && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-stone-700/40 text-[#3a463f] dark:text-stone-300 border border-stone-500/40">
                                <FontAwesomeIcon icon={faRotateRight} className="text-xs" />
                                Đã Thu Hồi Do Đổi / Trả
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 animate-pulse">
                                <FontAwesomeIcon icon={faClock} className="text-xs" />
                                Chờ Kích Hoạt (Active)
                              </span>
                            )}
                            {isActive && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                <FontAwesomeIcon icon={faCircleCheck} className="text-xs" />
                                Đang Có Hiệu Lực
                              </span>
                            )}
                            {w.status === "expired" && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-stone-700 text-[#3a463f] dark:text-stone-300 border border-stone-600">
                                Hết Hạn Bảo Hành
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Certificate Details Grid */}
                        <div className="my-5 grid grid-cols-2 gap-4 text-xs">
                          {/* Serial Number */}
                          <div className="p-3 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.08] dark:border-white/[0.08] space-y-1">
                            <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider flex items-center gap-1">
                              <FontAwesomeIcon icon={faBarcode} className={isVoid ? "text-stone-400" : "text-[#d4af37]"} />
                              Số Seri Khắc Đáy:
                            </span>
                            <div className={`font-mono font-bold text-sm sm:text-base tracking-wider break-all select-all ${isVoid ? "text-stone-300" : "text-[#d4af37]"}`}>
                              {serial?.serialNumber || "Chưa cấp số"}
                            </div>
                          </div>

                          {/* Warranty Code */}
                          <div className="p-3 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.08] dark:border-white/[0.08] space-y-1">
                            <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider flex items-center gap-1">
                              <FontAwesomeIcon icon={faAward} className={isVoid ? "text-stone-400" : "text-[#d4af37]"} />
                              Mã Thẻ Bảo Hành:
                            </span>
                            <div className="font-mono font-semibold text-xs sm:text-sm text-[#16201a] dark:text-stone-200 tracking-wider break-all select-all">
                              {displayCardCode}
                            </div>
                          </div>

                          {/* Thời Hạn */}
                          <div className="p-3 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.08] dark:border-white/[0.08] space-y-1">
                            <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider flex items-center gap-1">
                              <FontAwesomeIcon icon={faGem} className={isVoid ? "text-stone-400" : "text-[#d4af37]"} />
                              Thời Hạn Bảo Hành:
                            </span>
                            <div className="font-medium text-[#16201a] dark:text-white">
                              {months} Tháng ({Math.round(months / 12)} Năm)
                            </div>
                          </div>

                          {/* Hiệu Lực Đến */}
                          <div className="p-3 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.08] dark:border-white/[0.08] space-y-1">
                            <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider flex items-center gap-1">
                              <FontAwesomeIcon icon={faClock} className={isVoid ? "text-stone-400" : "text-[#d4af37]"} />
                              {isVoid ? "Trạng Thái Thẻ:" : "Hạn Bảo Hành Đến:"}
                            </span>
                            <div className={`font-mono font-medium ${isVoid ? "text-amber-400/90" : "text-stone-200"}`}>
                              {isVoid ? "Đã thu hồi (Đổi cỗ máy mới)" : formatDate(displayExpiry)}
                            </div>
                          </div>
                        </div>

                        {/* Features & Privileges */}
                        <div className="p-3 rounded-2xl bg-[#f7f4ec] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.05] text-[11px] text-[#3a463f] dark:text-stone-300 space-y-1.5">
                          <div className="font-semibold text-[#16201a] dark:text-stone-200 flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#9a761c] dark:text-[#d4af37]">
                            <FontAwesomeIcon icon={faCheck} />
                            Đặc Quyền Bảo Hành Haute Horlogerie:
                          </div>
                          <p className="text-[#5a665e] dark:text-stone-400 text-[11px]">
                            • Kính: {product?.chatLieuKinh || "Sapphire nguyên khối chống lóa"} • Chống nước: {product?.khaNangChongNuoc || "10 ATM (100m)"}
                          </p>
                          <p className="text-[#5a665e] dark:text-stone-400 text-[11px]">
                            • Miễn phí lau dầu & căn chỉnh độ chính xác sai số máy cơ khí định kỳ toàn quốc.
                          </p>
                        </div>
                      </div>

                      {/* Card Action Area */}
                      <div className="mt-5 pt-4 border-t border-black/[0.08] dark:border-white/[0.08]">
                        {isVoid ? (
                          <div className="p-3 rounded-xl bg-stone-800/40 border border-stone-700/50 text-xs text-[#3a463f] dark:text-stone-300 flex items-center justify-between">
                            <span className="flex items-center gap-2">
                              <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>Cỗ máy này đã được thu hồi và đổi sang sản phẩm khác tại boutique.</span>
                            </span>
                            <span className="text-[10px] font-mono text-[#5a665e] dark:text-stone-400 px-2 py-0.5 rounded bg-[#f3efe6]/80 dark:bg-black/40">
                              Đã vô hiệu
                            </span>
                          </div>
                        ) : isPending ? (
                          <div className="space-y-3">
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-200/90 flex items-start gap-2">
                              <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                              <span>
                                Đồng hồ của Quý Khách đã sẵn sàng. Vui lòng bấm nút <b>KÍCH HOẠT</b> bên dưới để xác nhận quyền sở hữu và kích hoạt chế độ bảo hành điện tử chính hãng từ ngày hôm nay!
                              </span>
                            </div>

                            <button
                              onClick={() => handleActivateWarranty(w.id, serial?.serialNumber || "")}
                              disabled={activatingId === w.id}
                              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#d4af37] via-[#e5c558] to-[#b8952b] text-black font-bold text-xs uppercase tracking-wider shadow-lg shadow-[#d4af37]/25 hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <FontAwesomeIcon icon={faBolt} className="text-sm" />
                              {activatingId === w.id
                                ? "Đang Kích Hoạt Thẻ Bảo Hành..."
                                : "KÍCH HOẠT THẺ BẢO HÀNH (ACTIVE NGAY)"}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <div className="text-[11px] text-[#5a665e] dark:text-stone-400">
                              {w.activatedAt ? (
                                <span>Đã kích hoạt: <b className="text-emerald-700 dark:text-emerald-400 font-mono">{formatDate(w.activatedAt)}</b></span>
                              ) : (
                                <span>Hiệu lực từ: <b className="text-[#3a463f] dark:text-stone-300 font-mono">{formatDate(w.startDate)}</b></span>
                              )}
                            </div>

                            <button
                              onClick={() => window.print()}
                              className="px-4 py-2 rounded-xl bg-[#f3efe6] dark:bg-white/[0.05] hover:bg-white/[0.1] text-[#16201a] dark:text-stone-200 hover:text-[#16201a] dark:hover:text-white border border-black/[0.08] dark:border-white/[0.08] text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <FontAwesomeIcon icon={faPrint} />
                              <span>In Thẻ / Giấy Chứng Nhận</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: TIẾN TRÌNH SỬA CHỮA & BẢO DƯỠNG (4 GIAI ĐOẠN TIÊU CHUẨN)            */}
        {/* ========================================================================= */}
        {activeTab === "tickets" && (
          <div className="space-y-6">
            {/* Quick Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a761c] dark:text-[#d4af37] flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faReceipt} />
                </div>
                <div>
                  <p className="text-[11px] text-[#5a665e] dark:text-stone-400">Tổng Số Phiếu Đã Lập</p>
                  <p className="text-xl font-bold font-mono text-[#16201a] dark:text-white">{tickets.length}</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-amber-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faHourglassHalf} />
                </div>
                <div>
                  <p className="text-[11px] text-amber-700 dark:text-amber-200">Đang Tiến Hành Xử Lý</p>
                  <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">{ticketsProcessingCount}</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-emerald-500/20 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faCircleCheck} />
                </div>
                <div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-200">Khách Hàng Đã Nhận Máy</p>
                  <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">{ticketsCompletedCount}</p>
                </div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.08] dark:border-white/[0.08]">
              {/* Search Box */}
              <div className="relative flex-1">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5a665e]/80 dark:text-stone-500 text-xs"
                />
                <input
                  type="text"
                  placeholder="Tra cứu theo mã phiếu (DV-...), số điện thoại hoặc số seri..."
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.08] dark:border-white/[0.08] text-xs text-[#16201a] dark:text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]/50"
                />
              </div>

              {/* Status Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                {[
                  { key: "all", label: "Tất Cả" },
                  { key: "received", label: "1. Tiếp Nhận" },
                  { key: "repairing", label: "2. Đang Sửa" },
                  { key: "ready_for_pickup", label: "3. Sẵn Sàng Trả" },
                  { key: "completed", label: "4. Đã Nhận Máy" },
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setTicketStatusFilter(item.key)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      ticketStatusFilter === item.key
                        ? "bg-[#d4af37]/20 border border-[#d4af37]/50 text-[#d4af37] font-semibold"
                        : "bg-white/[0.02] border border-white/[0.06] text-stone-400 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tickets Listing */}
            {loadingTickets ? (
              <div className="p-16 text-center text-[#5a665e] dark:text-stone-400 flex flex-col items-center justify-center gap-3">
                <FontAwesomeIcon icon={faRotateRight} className="fa-spin text-3xl text-[#9a761c] dark:text-[#d4af37]" />
                <p className="text-xs uppercase tracking-widest text-[#9a761c] dark:text-[#d4af37]">
                  Đang truy xuất tiến trình sửa chữa & bảo dưỡng...
                </p>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="p-16 rounded-3xl bg-[#f3efe6]/80 dark:bg-black/40 border border-dashed border-black/[0.08] dark:border-white/[0.08] text-center flex flex-col items-center justify-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#f7f4ec] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06] text-[#5a665e]/80 dark:text-stone-500 flex items-center justify-center text-2xl">
                  <FontAwesomeIcon icon={faWrench} />
                </div>
                <div className="max-w-md">
                  <h3 className="font-serif text-lg text-[#16201a] dark:text-white font-normal">
                    {ticketSearch || ticketStatusFilter !== "all"
                      ? "Không Tìm Thấy Phiếu Phù Hợp"
                      : "Quý Khách Chưa Có Phiếu Tiếp Nhận Nào"}
                  </h3>
                  <p className="text-xs text-[#5a665e] dark:text-stone-400 font-light mt-1">
                    {ticketSearch || ticketStatusFilter !== "all"
                      ? "Vui lòng thử lại với từ khóa khác hoặc đặt lại bộ lọc trạng thái."
                      : "Khi Quý Khách mang đồng hồ đến tiếp nhận tại Salon hoặc gửi bảo dưỡng định kỳ, tiến trình 4 giai đoạn sẽ tự động cập nhật trực tiếp tại đây."}
                  </p>
                </div>
                <Link
                  href="/services"
                  className="mt-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black font-semibold text-xs uppercase tracking-wider shadow-lg shadow-[#d4af37]/20 transition-all hover:scale-105"
                >
                  Đặt Lịch Bảo Dưỡng VIP Salon
                </Link>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredTickets.map((ticket) => {
                  const isExternal = ticket.isExternalWatch;
                  const watchName = isExternal
                    ? `${ticket.externalBrand || "Đồng Hồ"} ${ticket.externalModel || ""}`
                    : ticket.serialNumber?.variant?.product?.name || "Đồng Hồ Chính Hãng";
                  const serialText = isExternal
                    ? ticket.externalSerial || "Không có số seri"
                    : ticket.serialNumber?.serialNumber || "Chưa cấp seri";

                  const isCancelled = ticket.status === "cancelled";
                  const step1Status = getStageStatus(ticket.status, 1);
                  const step2Status = getStageStatus(ticket.status, 2);
                  const step3Status = getStageStatus(ticket.status, 3);
                  const step4Status = getStageStatus(ticket.status, 4);

                  return (
                    <div
                      key={ticket.id}
                      className="p-6 sm:p-7 rounded-3xl bg-gradient-to-br from-[#0c130f] via-[#080d0a] to-[#040806] border border-black/[0.08] dark:border-white/[0.08] hover:border-[#d4af37]/40 transition-all duration-300 shadow-2xl space-y-6"
                    >
                      {/* Ticket Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] dark:border-white/[0.08] pb-5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm sm:text-base font-bold text-[#9a761c] dark:text-[#d4af37] tracking-wider">
                              #{ticket.ticketCode}
                            </span>
                            <span className="text-[#5a665e]/80 dark:text-stone-500">•</span>
                            <span className="text-xs text-[#5a665e] dark:text-stone-400">
                              Tiếp nhận: <b className="text-[#3a463f] dark:text-stone-300 font-mono">{formatDate(ticket.receivedDate)}</b>
                            </span>
                            {ticket.appointmentDate && (
                              <>
                                <span className="text-[#5a665e]/80 dark:text-stone-500 hidden sm:inline">•</span>
                                <span className="text-xs text-[#5a665e] dark:text-stone-400 hidden sm:inline">
                                  Hẹn trả: <b className="text-[#9a761c] dark:text-[#d4af37] font-mono">{formatDate(ticket.appointmentDate)}</b>
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-serif text-lg sm:text-xl text-[#16201a] dark:text-white font-normal mt-1">
                            {watchName}
                          </h3>
                          <p className="text-xs text-[#5a665e] dark:text-stone-400 mt-0.5 font-mono">
                            Số Seri: <span className="text-[#9a761c] dark:text-[#d4af37] font-semibold">{serialText}</span>
                            {isExternal && (
                              <span className="ml-2 px-2 py-0.5 rounded bg-[#f3efe6] dark:bg-white/[0.05] text-[10px] text-[#5a665e] dark:text-stone-400 font-sans">
                                Máy khách gửi ngoài
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Status Badge */}
                        <div className="shrink-0">
                          {ticket.status === "received" && (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-purple-500/15 border border-purple-500/40 text-purple-300">
                              <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
                              1. Đã Tiếp Nhận Máy
                            </span>
                          )}
                          {ticket.status === "repairing" && (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 animate-pulse">
                              <span className="w-2 h-2 rounded-full bg-amber-400" />
                              2. Đang Sửa Chữa / Bảo Dưỡng
                            </span>
                          )}
                          {ticket.status === "ready_for_pickup" && (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-500/15 border border-sky-500/40 text-sky-300 animate-pulse">
                              <span className="w-2 h-2 rounded-full bg-sky-400" />
                              3. Sẵn Sàng Trả Máy (Quầy Thu Ngân)
                            </span>
                          )}
                          {ticket.status === "completed" && (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                              <FontAwesomeIcon icon={faCircleCheck} className="text-xs" />
                              4. Khách Hàng Đã Nhận Máy
                            </span>
                          )}
                          {ticket.status === "cancelled" && (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300">
                              <FontAwesomeIcon icon={faCircleXmark} className="text-xs" />
                              Đã Hủy Phiếu
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 4-STAGE INTERACTIVE PROGRESS STEPPER */}
                      {!isCancelled ? (
                        <div className="p-5 rounded-2xl bg-[#f7f4ec] dark:bg-black/50 border border-black/[0.06] dark:border-white/[0.06] space-y-4">
                          <div className="flex items-center justify-between text-xs text-[#5a665e] dark:text-stone-400">
                            <span className="uppercase font-mono text-[10px] tracking-wider text-[#9a761c] dark:text-[#d4af37] font-bold">
                              Tiến Trình Kỹ Thuật 4 Giai Đoạn Tiêu Chuẩn
                            </span>
                            {ticket.technician?.name && (
                              <span className="text-[11px] text-[#3a463f] dark:text-stone-300">
                                Chuyên viên: <b className="text-[#16201a] dark:text-white">{ticket.technician.name}</b>
                                {ticket.technician.staffCode ? ` (${ticket.technician.staffCode})` : ""}
                              </span>
                            )}
                          </div>

                          <div className="relative pt-2 pb-1">
                            {/* Connector Line Step 1 to Step 2 */}
                            <div className="absolute top-6 left-[12.5%] right-[62.5%] h-0.5 -translate-y-1/2 z-0">
                              <div
                                className={`w-full h-full transition-all duration-500 ${
                                  step2Status === "done" || step2Status === "active"
                                    ? "bg-gradient-to-r from-emerald-500 to-[#d4af37]"
                                    : "bg-white/[0.08]"
                                }`}
                              />
                            </div>

                            {/* Connector Line Step 2 to Step 3 */}
                            <div className="absolute top-6 left-[37.5%] right-[37.5%] h-0.5 -translate-y-1/2 z-0">
                              <div
                                className={`w-full h-full transition-all duration-500 ${
                                  step3Status === "done" || step3Status === "active"
                                    ? "bg-gradient-to-r from-[#d4af37] to-sky-400"
                                    : "bg-white/[0.08]"
                                }`}
                              />
                            </div>

                            {/* Connector Line Step 3 to Step 4 */}
                            <div className="absolute top-6 left-[62.5%] right-[12.5%] h-0.5 -translate-y-1/2 z-0">
                              <div
                                className={`w-full h-full transition-all duration-500 ${
                                  step4Status === "done" || step4Status === "active"
                                    ? "bg-gradient-to-r from-sky-400 to-emerald-500"
                                    : "bg-white/[0.08]"
                                }`}
                              />
                            </div>

                            {/* 4 Step Nodes */}
                            <div className="grid grid-cols-4 relative z-10 text-center">
                              {/* Step 1: Tiếp Nhận */}
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                    step1Status === "done"
                                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400"
                                      : step1Status === "active"
                                      ? "bg-gradient-to-br from-[#d4af37] to-[#b8952b] text-black shadow-lg shadow-[#d4af37]/30 ring-4 ring-[#d4af37]/25 animate-pulse"
                                      : "bg-white/[0.05] border border-white/10 text-stone-500"
                                  }`}
                                >
                                  {step1Status === "done" ? (
                                    <FontAwesomeIcon icon={faCheck} className="text-sm" />
                                  ) : (
                                    <FontAwesomeIcon icon={faClock} className="text-sm" />
                                  )}
                                </div>
                                <span
                                  className={`mt-2 text-xs font-semibold ${
                                    step1Status === "active"
                                      ? "text-[#d4af37]"
                                      : step1Status === "done"
                                      ? "text-emerald-400"
                                      : "text-stone-500"
                                  }`}
                                >
                                  1. Tiếp Nhận Máy
                                </span>
                                <span className="text-[10px] text-[#5a665e] dark:text-stone-400 max-w-[130px] hidden sm:block mt-0.5">
                                  Kiểm tra ngoại quan & chỉ định thợ
                                </span>
                              </div>

                              {/* Step 2: Sửa Chữa / Bảo Dưỡng */}
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                    step2Status === "done"
                                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400"
                                      : step2Status === "active"
                                      ? "bg-gradient-to-br from-[#d4af37] to-[#b8952b] text-black shadow-lg shadow-[#d4af37]/30 ring-4 ring-[#d4af37]/25 animate-pulse"
                                      : "bg-white/[0.05] border border-white/10 text-stone-500"
                                  }`}
                                >
                                  {step2Status === "done" ? (
                                    <FontAwesomeIcon icon={faCheck} className="text-sm" />
                                  ) : (
                                    <FontAwesomeIcon icon={faWrench} className="text-sm" />
                                  )}
                                </div>
                                <span
                                  className={`mt-2 text-xs font-semibold ${
                                    step2Status === "active"
                                      ? "text-[#d4af37]"
                                      : step2Status === "done"
                                      ? "text-emerald-400"
                                      : "text-stone-500"
                                  }`}
                                >
                                  2. Đang Sửa Chữa & Bảo Dưỡng
                                </span>
                                <span className="text-[10px] text-[#5a665e] dark:text-stone-400 max-w-[130px] hidden sm:block mt-0.5">
                                  Căn chỉnh sai số, lau dầu hoặc thay linh kiện
                                </span>
                              </div>

                              {/* Step 3: Sẵn Sàng Trả Máy */}
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                    step3Status === "done"
                                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-400"
                                      : step3Status === "active"
                                      ? "bg-gradient-to-br from-sky-400 to-sky-600 text-black shadow-lg shadow-sky-500/30 ring-4 ring-sky-400/25 animate-pulse"
                                      : "bg-white/[0.05] border border-white/10 text-stone-500"
                                  }`}
                                >
                                  {step3Status === "done" ? (
                                    <FontAwesomeIcon icon={faCheck} className="text-sm" />
                                  ) : (
                                    <FontAwesomeIcon icon={faStore} className="text-sm" />
                                  )}
                                </div>
                                <span
                                  className={`mt-2 text-xs font-semibold ${
                                    step3Status === "active"
                                      ? "text-sky-400 font-bold"
                                      : step3Status === "done"
                                      ? "text-emerald-400"
                                      : "text-stone-500"
                                  }`}
                                >
                                  3. Sẵn Sàng Trả Máy
                                </span>
                                <span className="text-[10px] text-[#5a665e] dark:text-stone-400 max-w-[130px] hidden sm:block mt-0.5">
                                  Đã test sai số, bàn giao ra quầy thu ngân
                                </span>
                              </div>

                              {/* Step 4: Khách Hàng Đã Nhận Máy */}
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                    step4Status === "done" || step4Status === "active"
                                      ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-400"
                                      : "bg-white/[0.05] border border-white/10 text-stone-500"
                                  }`}
                                >
                                  {step4Status === "done" || step4Status === "active" ? (
                                    <FontAwesomeIcon icon={faCircleCheck} className="text-sm" />
                                  ) : (
                                    <FontAwesomeIcon icon={faCrown} className="text-sm" />
                                  )}
                                </div>
                                <span
                                  className={`mt-2 text-xs font-semibold ${
                                    step4Status === "done" || step4Status === "active"
                                      ? "text-emerald-400"
                                      : "text-stone-500"
                                  }`}
                                >
                                  4. Khách Hàng Đã Nhận Máy
                                </span>
                                <span className="text-[10px] text-[#5a665e] dark:text-stone-400 max-w-[130px] hidden sm:block mt-0.5">
                                  Kiểm tra cùng khách, thanh toán & trao máy
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5">
                          <FontAwesomeIcon icon={faCircleExclamation} className="text-base text-rose-600 dark:text-rose-400" />
                          <span>
                            Phiếu dịch vụ kỹ thuật này đã được hủy. Nếu Quý Khách có bất kỳ thắc mắc nào, vui lòng liên hệ trực tiếp Hotline BRU_WATCH để được hỗ trợ.
                          </span>
                        </div>
                      )}

                      {/* Diagnostic & Intake Condition Details */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="p-3.5 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] space-y-1">
                          <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider">
                            Tình Trạng Tiếp Nhận Ban Đầu:
                          </span>
                          <p className="text-[#3a463f] dark:text-stone-300 font-light text-xs">
                            {ticket.visualConditionDescription || "Tiếp nhận máy kiểm tra định kỳ, ngoại quan bình thường."}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] space-y-1">
                          <span className="text-[10px] uppercase font-bold text-[#5a665e] dark:text-stone-400 tracking-wider">
                            Ghi Chú Kỹ Thuật / Bàn Giao:
                          </span>
                          <p className="text-[#3a463f] dark:text-stone-300 font-light text-xs">
                            {ticket.note || "Đang xử lý theo quy chuẩn phòng Lab Haute Horlogerie."}
                          </p>
                        </div>
                      </div>

                      {/* Items & Financial Settlement Breakdown */}
                      <div className="rounded-2xl bg-[#f3efe6]/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.06] overflow-hidden">
                        <div className="p-3.5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#16201a] dark:text-white uppercase text-[10px] tracking-wider text-[#9a761c] dark:text-[#d4af37]">
                            Bảng Kê Hạng Mục Dịch Vụ
                          </span>
                          <span className="text-[11px] text-[#5a665e] dark:text-stone-400 font-mono">
                            {ticket.items?.length || 0} Hạng Mục
                          </span>
                        </div>

                        <div className="divide-y divide-white/[0.04]">
                          {ticket.items?.map((item, idx) => {
                            const isWarrantyItem = item.itemType === "warranty";
                            return (
                              <div
                                key={item.id || idx}
                                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-[#16201a] dark:text-white">{item.serviceName}</span>
                                    {isWarrantyItem ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                                        🛡️ Hãng Bảo Hành (0₫)
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-700/50 border border-stone-600/40 text-[#3a463f] dark:text-stone-300">
                                        🔧 Dịch Vụ Có Phí
                                      </span>
                                    )}
                                  </div>
                                  {item.technicianNote && (
                                    <p className="text-[11px] text-[#5a665e] dark:text-stone-400 italic">
                                      Ghi chú thợ: {item.technicianNote}
                                    </p>
                                  )}
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="font-mono text-[#5a665e] dark:text-stone-400 text-xs line-through">
                                    {isWarrantyItem ? formatCurrency(item.price) : ""}
                                  </div>
                                  <div className="font-mono font-bold text-[#16201a] dark:text-white text-xs sm:text-sm">
                                    {isWarrantyItem ? "0 ₫" : formatCurrency(item.finalAmount)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Financial Totals Footer */}
                        <div className="p-4 bg-[#f7f4ec] dark:bg-black/60 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div className="space-y-1">
                            <div className="text-[#5a665e] dark:text-stone-400 text-[11px]">
                              Tổng chi phí niêm yết:{" "}
                              <span className="font-mono text-[#3a463f] dark:text-stone-300">{formatCurrency(ticket.totalCost)}</span>
                            </div>
                            <div className="text-emerald-700 dark:text-emerald-400 text-[11px]">
                              Hãng bảo hành chi trả:{" "}
                              <span className="font-mono font-semibold">
                                - {formatCurrency(ticket.warrantyCoverageAmount)}
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-[11px] text-[#5a665e] dark:text-stone-400 uppercase tracking-wider">
                              Số Tiền Quý Khách Thực Trả:
                            </div>
                            <div className="text-lg font-bold font-mono text-[#9a761c] dark:text-[#d4af37]">
                              {formatCurrency(ticket.finalAmount)}
                            </div>
                            <div className="mt-1">
                              {Number(ticket.finalAmount) === 0 ? (
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                  Miễn Phí 100% Theo Chính Sách Bảo Hành
                                </span>
                              ) : ticket.paymentStatus === "paid" ? (
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                  ✓ Đã Thanh Toán Hoàn Tất
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                  Chưa Thanh Toán (Thanh toán tại quầy khi nhận máy)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function WarrantiesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen pt-32 pb-16 px-4 text-center text-xs font-mono text-[#9a761c] dark:text-[#d4af37]">
          Đang tải hồ sơ bảo hành & dịch vụ...
        </div>
      }
    >
      <WarrantiesContent />
    </Suspense>
  );
}

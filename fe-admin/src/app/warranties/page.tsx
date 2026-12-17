'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/layout/AdminShell';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { useActiveShiftGuard } from '@/hooks/useActiveShiftGuard';
import ShiftGuardBanner from '@/components/common/ShiftGuardBanner';
import PosVnpayModal from '@/components/pos/PosVnpayModal';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faShieldHalved,
  faWrench,
  faCircleCheck,
  faCircleXmark,
  faClock,
  faPlus,
  faRotateRight,
  faMagnifyingGlass,
  faPenToSquare,
  faXmark,
  faSpinner,
  faCheck,
  faCalendarDays,
  faTag,
  faCoins,
  faUser,
  faHashtag,
  faFileLines,
  faPhone,
  faSliders,
  faMoneyBillWave,
  faCircleExclamation,
  faBuildingColumns,
  faCreditCard,
  faTrash,
  faReceipt,
  faPrint,
  faArrowsRotate,
  faFilter,
  faUserTie,
  faCircleDot,
  faBarcode,
  faArrowRight,
  faBolt,
  faCashRegister,
  faRightLeft,
  faRotateLeft,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { hasPermission } from '@/utils/permissions';

// --- INTERFACES ---
interface ServiceTicketItemData {
  id?: number;
  ticketId?: number;
  serviceId?: number | null;
  serviceName: string;
  itemType: 'warranty' | 'paid_service';
  price: number;
  warrantyCoverage: number;
  finalAmount: number;
  technicianNote?: string | null;
  service?: {
    id: number;
    name: string;
    serviceType: string;
    basePrice: number | string;
  } | null;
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
  visualConditionImages?: string[] | null;
  assignedTechnicianId?: number | null;
  status: 'received' | 'repairing' | 'ready_for_pickup' | 'completed' | 'cancelled' | string;
  totalCost: number;
  warrantyCoverageAmount: number;
  finalAmount: number;
  paymentStatus: 'unpaid' | 'paid';
  paymentMethod?: 'cash' | 'bank' | 'card' | null;
  paidAt?: string | null;
  cashierShiftId?: number | null;
  cashierAdminId?: number | null;
  receivedDate: string;
  appointmentDate?: string | null;
  deliveredDate?: string | null;
  note?: string | null;
  items?: ServiceTicketItemData[];
  customer?: { id: number; name: string; phone?: string; email?: string } | null;
  technician?: { id: number; name: string; staffCode: string } | null;
  cashierAdmin?: { id: number; name: string; staffCode: string } | null;
  serialNumber?: {
    id: number;
    serialNumber: string;
    variant?: {
      product?: { name: string };
    };
  } | null;
  warranty?: {
    id: number;
    cardCode: string;
    ngayHetBaoHanh: string;
    status: string;
  } | null;
  shift?: {
    id: number;
    status: string;
  } | null;
}

interface WatchServiceItem {
  id: number;
  name: string;
  serviceType: string;
  basePrice: number | string;
  estimatedDays: number;
  isActive: boolean;
  isWarrantyEligible: boolean;
}

interface ServiceBookingItem {
  id: number;
  userId?: number | null;
  customerName: string;
  customerPhone: string;
  serviceId?: number | null;
  watchInfo?: string | null;
  serialNumberId?: number | null;
  preferredDate: string;
  timeSlot?: string | null;
  locationType: string;
  salonBranch?: string | null;
  status: string;
  note?: string | null;
  createdAt: string;
  service?: {
    id: number;
    name: string;
    basePrice: number | string;
  };
}

interface StaffMember {
  id: number;
  name: string;
  staffCode: string;
  position: string;
  role: string;
}

export default function WarrantiesPage() {
  const { admin } = useAdminAuth();
  const canManage = hasPermission(admin, 'WARRANTIES_MANAGE');
  // Phân quyền thu tiền: Chỉ Thu Ngân (sales, cashier) hoặc Quản lý/Admin (manager, admin). Kỹ thuật viên (technician) tuyệt đối KHÔNG có quyền.
  const canCollectMoney =
    admin?.role === 'admin' ||
    admin?.position === 'manager' ||
    admin?.position === 'sales' ||
    admin?.position === 'cashier';
  const isTechnician = admin?.position === 'technician';
  const { isShiftReady, shiftBlockReason, refreshShift } = useActiveShiftGuard(canCollectMoney);

  const [activeTab, setActiveTab] = useState<'tickets' | 'lookup' | 'bookings' | 'services'>('tickets');
  const [loading, setLoading] = useState<boolean>(true);

  // Filters for Tickets
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ticketTypeFilter, setTicketTypeFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');

  // --- SERIAL WARRANTY QUICK LOOKUP TAB STATE ---
  const [lookupInput, setLookupInput] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupResults, setLookupResults] = useState<any[]>([]);
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [hasSearchedLookup, setHasSearchedLookup] = useState<boolean>(false);

  // --- SERIAL VALIDATION INSIDE CREATE TICKET MODAL ---
  const [modalSerialInput, setModalSerialInput] = useState<string>('');
  const [modalSerialChecking, setModalSerialChecking] = useState<boolean>(false);
  const [modalSerialInfo, setModalSerialInfo] = useState<any | null>(null);

  // Data State
  const [tickets, setTickets] = useState<ServiceTicketData[]>([]);
  const [services, setServices] = useState<WatchServiceItem[]>([]);
  const [bookings, setBookings] = useState<ServiceBookingItem[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);

  // Toast
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // --- MODAL: CREATE TICKET ---
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [submittingTicket, setSubmittingTicket] = useState<boolean>(false);
  const [intakeBookingId, setIntakeBookingId] = useState<number | null>(null);
  const [ticketForm, setTicketForm] = useState({
    customerName: '',
    customerPhone: '',
    isExternalWatch: false,
    serialNumberId: '',
    externalBrand: '',
    externalModel: '',
    externalSerial: '',
    visualConditionDescription: '',
    assignedTechnicianId: admin ? String(admin.id) : '',
    appointmentDate: '',
    note: '',
    items: [
      {
        serviceId: '',
        serviceName: '',
        itemType: 'paid_service' as 'warranty' | 'paid_service',
        price: 0,
        warrantyCoverage: 0,
        finalAmount: 0,
        technicianNote: '',
      },
    ],
  });

  // --- MODAL: PAY TICKET ---
  const [payingTicket, setPayingTicket] = useState<ServiceTicketData | null>(null);
  const [payMethod, setPayMethod] = useState<'cash' | 'bank' | 'card' | 'split'>('cash');
  const [paySplitCash, setPaySplitCash] = useState<string>('');
  const [paySplitBank, setPaySplitBank] = useState<string>('');
  const [payNote, setPayNote] = useState<string>('');
  const [payCompleteAndDeliver, setPayCompleteAndDeliver] = useState<boolean>(true);
  const [submittingPay, setSubmittingPay] = useState<boolean>(false);


  // --- MODAL: UPDATE STATUS ---
  const [updatingTicket, setUpdatingTicket] = useState<ServiceTicketData | null>(null);
  const [statusForm, setStatusForm] = useState({
    status: 'repairing',
    assignedTechnicianId: '',
    appointmentDate: '',
    note: '',
  });
  const [submittingStatus, setSubmittingStatus] = useState<boolean>(false);

  // --- MODAL: TICKET DETAIL ---
  const [detailTicket, setDetailTicket] = useState<ServiceTicketData | null>(null);

  // --- MODAL: CREATE/EDIT SERVICE ITEM ---
  const [editingService, setEditingService] = useState<WatchServiceItem | null>(null);
  const [serviceForm, setServiceForm] = useState({
    name: '',
    serviceType: 'service',
    basePrice: '',
    estimatedDays: '1',
    isActive: true,
    isWarrantyEligible: false,
  });
  const [savingService, setSavingService] = useState<boolean>(false);

  // Fetch Data
  const fetchData = async () => {
    try {
      setLoading(true);
      const canViewStaff = hasPermission(admin, 'STAFF_MANAGE');
      const [ticketsRes, servicesRes, bookingsRes, staffRes] = await Promise.allSettled([
        apiClient.get('/service-tickets'),
        apiClient.get('/services?all=true'),
        apiClient.get('/services/bookings'),
        canViewStaff
          ? apiClient.get('/admin/staff')
          : Promise.resolve({ data: { success: true, data: [] } }),
      ]);

      if (ticketsRes.status === 'fulfilled' && ticketsRes.value.data?.success) {
        setTickets(ticketsRes.value.data.data || []);
      }
      if (servicesRes.status === 'fulfilled' && servicesRes.value.data?.success) {
        setServices(servicesRes.value.data.data || []);
      }
      if (bookingsRes.status === 'fulfilled' && bookingsRes.value.data?.success) {
        setBookings(bookingsRes.value.data.data || []);
      }
      if (staffRes.status === 'fulfilled' && staffRes.value.data?.success) {
        setStaffList(staffRes.value.data.data || []);
      }
    } catch {
      showToast('error', 'Chưa thể tải dữ liệu dịch vụ & bảo hành.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const paymentParam = params.get('paymentStatus');
      if (tabParam === 'tickets' || tabParam === 'lookup' || tabParam === 'bookings' || tabParam === 'services') {
        setActiveTab(tabParam as any);
      }
      if (paymentParam === 'unpaid' || paymentParam === 'paid') {
        setPaymentStatusFilter(paymentParam);
      }
    }
  }, []);

  useRealtimeSync(['warranties', 'services', 'shifts'], () => {
    fetchData();
  }, { debounceMs: 400 });

  useEffect(() => {
    if (admin?.id && !ticketForm.assignedTechnicianId) {
      setTicketForm((prev) => ({
        ...prev,
        assignedTechnicianId: String(admin.id),
      }));
    }
  }, [admin]);

  // Formatters
  const formatVND = (amount: number | string | null | undefined) => {
    const num = Number(amount || 0);
    return num.toLocaleString('vi-VN') + ' ₫';
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'received':
        return { label: '1. Mới Tiếp Nhận Máy', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30' };
      case 'repairing':
      case 'in_progress':
      case 'inspecting':
        return { label: '2. Đang Sửa Chữa / Bảo Dưỡng', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' };
      case 'ready_for_pickup':
        return { label: '3. Chờ Khách Lấy (Két Quầy Thu Ngân)', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' };
      case 'completed':
        return { label: '4. Đã Bàn Giao Khách', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' };
      case 'cancelled':
        return { label: 'Đã Hủy Phiếu', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30' };
      default:
        return { label: status, cls: 'bg-stone-500/15 text-slate-600 dark:text-stone-400 border-stone-500/30' };
    }
  };

  // Filtered Tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const codeMatch = t.ticketCode.toLowerCase().includes(q);
        const nameMatch = t.customerName.toLowerCase().includes(q);
        const phoneMatch = t.customerPhone.toLowerCase().includes(q);
        const brandMatch = t.externalBrand?.toLowerCase().includes(q);
        const modelMatch = t.externalModel?.toLowerCase().includes(q);
        const serialMatch = t.serialNumber?.serialNumber?.toLowerCase().includes(q) || t.externalSerial?.toLowerCase().includes(q);
        if (!codeMatch && !nameMatch && !phoneMatch && !brandMatch && !modelMatch && !serialMatch) {
          return false;
        }
      }

      // Status
      if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }

      // Payment Status
      if (paymentStatusFilter !== 'all' && t.paymentStatus !== paymentStatusFilter) {
        return false;
      }

      // Ticket Type
      if (ticketTypeFilter !== 'all') {
        const hasWarranty = Number(t.warrantyCoverageAmount) > 0;
        const hasPaid = Number(t.finalAmount) > 0;
        if (ticketTypeFilter === 'warranty_only' && (hasPaid || !hasWarranty)) return false;
        if (ticketTypeFilter === 'paid_only' && (hasWarranty || !hasPaid)) return false;
        if (ticketTypeFilter === 'mixed' && (!hasWarranty || !hasPaid)) return false;
      }

      return true;
    });
  }, [tickets, search, statusFilter, paymentStatusFilter, ticketTypeFilter]);

  // Statistics KPIs
  const stats = useMemo(() => {
    const totalProcessing = tickets.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length;
    const readyPickup = tickets.filter((t) => t.status === 'ready_for_pickup').length;
    const unpaidCount = tickets.filter((t) => t.paymentStatus === 'unpaid' && t.status !== 'cancelled').length;
    const totalRevenue = tickets
      .filter((t) => t.paymentStatus === 'paid')
      .reduce((sum, t) => sum + Number(t.finalAmount || 0), 0);

    const unpaidTicketsCount = tickets.filter(
      (t) => t.paymentStatus === 'unpaid' && Number(t.finalAmount) > 0 && t.status !== 'cancelled'
    ).length;
    const receivedTicketsCount = tickets.filter((t) => t.status === 'received').length;
    const repairingTicketsCount = tickets.filter(
      (t) => t.status === 'repairing' || t.status === 'in_progress' || t.status === 'inspecting'
    ).length;
    const completedTicketsCount = tickets.filter((t) => t.status === 'completed').length;

    return {
      totalProcessing,
      readyPickup,
      unpaidCount,
      totalRevenue,
      unpaidTicketsCount,
      receivedTicketsCount,
      repairingTicketsCount,
      completedTicketsCount,
    };
  }, [tickets]);

  // --- ITEM BUILDER HANDLERS ---
  const handleAddItem = () => {
    const isW = isModalWatchUnderWarranty;
    setTicketForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          serviceId: '',
          serviceName: '',
          itemType: isW ? 'warranty' : 'paid_service',
          price: 0,
          warrantyCoverage: 0,
          finalAmount: 0,
          technicianNote: isW ? 'Ưu tiên bảo hành chính hãng miễn phí' : '',
        },
      ],
    }));
  };

  const handleRemoveItem = (index: number) => {
    if (ticketForm.items.length <= 1) return;
    setTicketForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  // Xác định cỗ máy trong modal có còn bảo hành chính hãng hợp lệ không
  const isModalWatchUnderWarranty = useMemo(() => {
    if (ticketForm.isExternalWatch) return false;
    if (!modalSerialInfo) return false;
    const expiry = new Date(modalSerialInfo.ngayHetBaoHanh);
    const isNotExpired = expiry >= new Date();
    const isActive = modalSerialInfo.status === 'active' || modalSerialInfo.status === 'pending_activation';
    return isNotExpired && isActive;
  }, [ticketForm.isExternalWatch, modalSerialInfo]);

  const handleToggleExternalWatch = (isExternal: boolean) => {
    setTicketForm((prev) => {
      const nextItems = prev.items.map((it) => {
        if (isExternal && it.itemType === 'warranty') {
          return {
            ...it,
            itemType: 'paid_service' as const,
            warrantyCoverage: 0,
            finalAmount: it.price,
          };
        }
        return it;
      });
      return {
        ...prev,
        isExternalWatch: isExternal,
        items: nextItems,
      };
    });
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    setTicketForm((prev) => {
      const nextItems = [...prev.items];
      const item = { ...nextItems[index], [field]: value };

      if (field === 'serviceId') {
        const selectedSvc = services.find((s) => String(s.id) === String(value));
        if (selectedSvc) {
          item.serviceName = selectedSvc.name;
          item.price = Number(selectedSvc.basePrice) || 0;

          // RÀNG BUỘC KỸ THUẬT: Chỉ áp dụng Bảo hành miễn phí khi: Cỗ máy còn hạn BH VÀ Dịch vụ cho phép bảo hành (isWarrantyEligible = true)
          const isEligible = Boolean(selectedSvc.isWarrantyEligible);
          if (isModalWatchUnderWarranty && isEligible) {
            item.itemType = 'warranty';
            item.warrantyCoverage = item.price;
            item.finalAmount = 0;
            item.technicianNote = 'Bảo hành chính hãng miễn phí (0₫)';
          } else {
            // Máy ngoài, hết hạn bảo hành, HOẶC Dịch vụ bắt buộc có phí (không được bảo hành miễn phí)
            item.itemType = 'paid_service';
            item.warrantyCoverage = 0;
            item.finalAmount = item.price;
            item.technicianNote = isModalWatchUnderWarranty && !isEligible
              ? 'Dịch vụ bắt buộc có phí theo quy định hãng (Không áp dụng bảo hành miễn phí)'
              : 'Tính phí dịch vụ theo bảng giá niêm yết';
          }
        }
      }

      if (field === 'itemType') {
        const selectedSvc = services.find((s) => String(s.id) === String(item.serviceId));
        const isEligible = selectedSvc ? Boolean(selectedSvc.isWarrantyEligible) : true;

        if (value === 'warranty') {
          if (!isModalWatchUnderWarranty || !isEligible) {
            showToast(
              'error',
              !isModalWatchUnderWarranty
                ? 'Cỗ máy chưa xác thực hoặc không còn hạn bảo hành, không thể chọn bảo hành miễn phí.'
                : 'Dịch vụ này bắt buộc có phí theo quy định hãng, không thuộc danh mục bảo hành miễn phí.'
            );
            item.itemType = 'paid_service';
            item.warrantyCoverage = 0;
            item.finalAmount = item.price;
          } else {
            item.itemType = 'warranty';
            item.warrantyCoverage = item.price;
            item.finalAmount = 0;
            item.technicianNote = 'Bảo hành chính hãng miễn phí (0₫)';
          }
        } else {
          item.itemType = 'paid_service';
          item.warrantyCoverage = 0;
          item.finalAmount = item.price;
        }
      }

      if (field === 'price') {
        const p = Number(value) || 0;
        item.price = p;
        if (item.itemType === 'warranty') {
          item.warrantyCoverage = p;
          item.finalAmount = 0;
        } else {
          item.warrantyCoverage = 0;
          item.finalAmount = p;
        }
      }

      nextItems[index] = item;
      return { ...prev, items: nextItems };
    });
  };

  // Calculation for ticket form summary
  const formCalculations = useMemo(() => {
    let totalCost = 0;
    let warrantyCoverage = 0;
    let finalAmount = 0;
    for (const it of ticketForm.items) {
      totalCost += Number(it.price) || 0;
      warrantyCoverage += Number(it.warrantyCoverage) || 0;
      finalAmount += Number(it.finalAmount) || 0;
    }
    return { totalCost, warrantyCoverage, finalAmount };
  }, [ticketForm.items]);

  // --- HANDLER TRA CỨU BẢO HÀNH THEO SERIAL CHO NHÂN VIÊN ---
  const handleLookupWarranty = async (queryToSearch?: string) => {
    const q = (queryToSearch || lookupInput).trim();
    if (!q) {
      showToast('error', 'Vui lòng nhập số Serial cỗ máy, Mã thẻ bảo hành hoặc Số điện thoại.');
      return;
    }
    try {
      setLookupLoading(true);
      setHasSearchedLookup(true);
      const res = await apiClient.get(`/warranties/check/${encodeURIComponent(q)}`);
      if (res.data?.success) {
        const raw = res.data.data;
        const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
        setLookupResults(list);
        if (list.length === 0) {
          showToast('error', `Không tìm thấy thông tin bảo hành cho mã/serial '${q}'.`);
        }
      }
    } catch (err: any) {
      setLookupResults([]);
      showToast('error', err.response?.data?.message || 'Không tìm thấy thông tin bảo hành.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleActivateWarranty = async (warrantyId: number) => {
    try {
      setActivatingId(warrantyId);
      const res = await apiClient.put(`/warranties/${warrantyId}/activate`);
      if (res.data?.success) {
        showToast('success', res.data.message || 'Kích hoạt thẻ bảo hành chính hãng thành công!');
        setLookupResults((prev: any[]) =>
          prev.map((item) =>
            item.id === warrantyId
              ? {
                ...item,
                status: 'active',
                activatedAt: new Date().toISOString(),
              }
              : item
          )
        );
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể kích hoạt thẻ bảo hành.');
    } finally {
      setActivatingId(null);
    }
  };

  const handleStartIntakeFromLookup = (w: any) => {
    const now = new Date();
    const expiryDate = new Date(w.ngayHetBaoHanh);
    const isVoid = w.status === 'void';
    const isValid = !isVoid && (w.status === 'active' || w.status === 'pending_activation') && expiryDate >= now;

    setTicketForm({
      customerName: w.user?.name || '',
      customerPhone: w.user?.phone || '',
      isExternalWatch: false,
      serialNumberId: String(w.serialNumberId || w.serialNumber?.id || ''),
      externalBrand: '',
      externalModel: '',
      externalSerial: '',
      visualConditionDescription: '',
      assignedTechnicianId: admin ? String(admin.id) : '',
      appointmentDate: '',
      note: `Tiếp nhận từ kết quả tra cứu Thẻ #${w.cardCode} (Seri: ${w.serialNumber?.serialNumber || ''})`,
      items: [
        {
          serviceId: '',
          serviceName: isValid ? 'Bảo dưỡng định kỳ / Xử lý sự cố máy' : 'Gói kỹ thuật tổng quát',
          itemType: isValid ? 'warranty' : 'paid_service',
          price: 0,
          warrantyCoverage: 0,
          finalAmount: 0,
          technicianNote: isVoid
            ? 'Thẻ bảo hành đã bị thu hồi (void), tính phí dịch vụ'
            : isValid
              ? 'Áp dụng bảo hành chính hãng miễn phí'
              : 'Hết hạn bảo hành, tính phí dịch vụ',
        },
      ],
    });

    setModalSerialInput(w.serialNumber?.serialNumber || '');
    setModalSerialInfo(w);
    setIntakeBookingId(null);
    setShowCreateModal(true);
  };

  // --- HANDLER LẤY NHANH THÔNG TIN LỊCH HẸN SALON ĐỂ TẠO PHIẾU TIẾP NHẬN ---
  const handleStartIntakeFromBooking = async (b: ServiceBookingItem) => {
    setIntakeBookingId(b.id);

    // 1. Phân tích chuỗi watchInfo để bóc tách số Serial nếu có (VD: "OMEGA SPEEDMASTER - SN: SN-OMG-MOON-102")
    let extractedSerial = '';
    if (b.watchInfo) {
      const match = b.watchInfo.match(/SN:\s*([A-Za-z0-9\-_]+)/i);
      if (match) {
        extractedSerial = match[1].trim();
      }
    }

    // 2. Tra cứu thẻ bảo hành cỗ máy tự động nếu có số Serial
    let foundWarranty: any = null;
    const serialToQuery = extractedSerial || (b.serialNumberId ? String(b.serialNumberId) : '');
    if (serialToQuery) {
      try {
        const res = await apiClient.get(`/warranties/check/${encodeURIComponent(serialToQuery)}`);
        if (res.data?.success) {
          const list = Array.isArray(res.data.data) ? res.data.data : [res.data.data];
          if (list.length > 0) {
            foundWarranty = list[0];
          }
        }
      } catch {
        // bỏ qua nếu cỗ máy mua ngoài không có trong hệ thống bảo hành
      }
    }

    const now = new Date();
    const isWarrantyValid = foundWarranty
      ? new Date(foundWarranty.ngayHetBaoHanh) >= now && (foundWarranty.status === 'active' || foundWarranty.status === 'pending_activation')
      : false;

    // Tìm gói dịch vụ mà khách đã đặt trước
    const matchedService = services.find((s) => Number(s.id) === Number(b.serviceId));
    const servicePrice = matchedService ? Number(matchedService.basePrice) || 0 : 0;
    const canBeWarranty = isWarrantyValid; // Ưu tiên hàng đầu cho khách có bảo hành hợp lệ tại salon

    // Bóc tách tên hiệu đồng hồ nếu là máy ngoài
    let externalBrand = '';
    let externalModel = '';
    if (!foundWarranty && b.watchInfo) {
      const parts = b.watchInfo.split('- SN:');
      const modelPart = parts[0].trim();
      const firstWord = modelPart.split(' ')[0] || '';
      externalBrand = firstWord;
      externalModel = modelPart;
    }

    // Định dạng ngày hẹn trả máy dự kiến
    let apptDateStr = '';
    if (b.preferredDate) {
      try {
        apptDateStr = new Date(b.preferredDate).toISOString().split('T')[0];
      } catch {
        apptDateStr = '';
      }
    }

    setTicketForm({
      customerName: b.customerName || '',
      customerPhone: b.customerPhone || '',
      isExternalWatch: !foundWarranty,
      serialNumberId: foundWarranty ? String(foundWarranty.serialNumberId || foundWarranty.serialNumber?.id || '') : '',
      externalBrand,
      externalModel,
      externalSerial: extractedSerial || '',
      visualConditionDescription: '',
      assignedTechnicianId: admin ? String(admin.id) : '',
      appointmentDate: apptDateStr,
      note: `Tiếp nhận từ Lịch Hẹn VIP Salon #${b.id} (${formatDate(b.preferredDate)} lúc ${b.timeSlot || 'Chưa định giờ'}) - ${b.note || ''}`.trim(),
      items: [
        {
          serviceId: matchedService ? String(matchedService.id) : '',
          serviceName: matchedService ? matchedService.name : (b.service?.name || 'Bảo dưỡng định kỳ salon'),
          itemType: canBeWarranty ? 'warranty' : 'paid_service',
          price: servicePrice,
          warrantyCoverage: canBeWarranty ? servicePrice : 0,
          finalAmount: canBeWarranty ? 0 : servicePrice,
          technicianNote: canBeWarranty
            ? 'Đủ điều kiện bảo hành miễn phí theo gói VIP Salon'
            : matchedService && !matchedService.isWarrantyEligible
              ? 'Phụ kiện/Dịch vụ bắt buộc thu phí theo chính sách hãng'
              : 'Hạng mục dịch vụ tính phí',
        },
      ],
    });

    const serialToDisplay = extractedSerial || (foundWarranty?.serialNumber?.serialNumber || '');
    setModalSerialInput(serialToDisplay);
    setModalSerialInfo(foundWarranty);
    setShowCreateModal(true);

    showToast('success', `Đã lấy nhanh thông tin khách hàng ${b.customerName}! Vui lòng kiểm tra và hoàn tất phiếu.`);
  };

  const handleCheckSerialInModal = async () => {
    if (!modalSerialInput.trim()) {
      showToast('error', 'Vui lòng nhập số Serial cần kiểm tra.');
      return;
    }
    try {
      setModalSerialChecking(true);
      const res = await apiClient.get(`/warranties/check/${encodeURIComponent(modalSerialInput.trim())}`);
      if (res.data?.success) {
        const raw = res.data.data;
        const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
        if (list.length > 0) {
          const w = list[0];
          setModalSerialInfo(w);
          const expiry = new Date(w.ngayHetBaoHanh);
          const isUnderWarranty = expiry >= new Date() && (w.status === 'active' || w.status === 'pending_activation');
          setTicketForm((prev) => {
            const adjustedItems = prev.items.map((it) => {
              const svc = services.find((s) => String(s.id) === String(it.serviceId));
              const canBeWarranty = isUnderWarranty && (!svc || svc.isWarrantyEligible);
              if (!canBeWarranty && it.itemType === 'warranty') {
                return {
                  ...it,
                  itemType: 'paid_service' as const,
                  warrantyCoverage: 0,
                  finalAmount: it.price,
                };
              }
              return it;
            });
            return {
              ...prev,
              serialNumberId: String(w.serialNumberId || w.serialNumber?.id || ''),
              customerName: prev.customerName || w.user?.name || '',
              customerPhone: prev.customerPhone || w.user?.phone || '',
              items: adjustedItems,
            };
          });
          showToast('success', `Đã xác thực cỗ máy: ${w.serialNumber?.variant?.product?.name || 'Đồng hồ'}`);
        } else {
          setModalSerialInfo(null);
          setTicketForm((prev) => ({
            ...prev,
            items: prev.items.map((it) =>
              it.itemType === 'warranty'
                ? { ...it, itemType: 'paid_service' as const, warrantyCoverage: 0, finalAmount: it.price }
                : it
            ),
          }));
          showToast('error', `Không tìm thấy Serial '${modalSerialInput.trim()}' trong kho bảo hành.`);
        }
      }
    } catch {
      setModalSerialInfo(null);
      showToast('error', 'Lỗi khi kiểm tra số Serial.');
    } finally {
      setModalSerialChecking(false);
    }
  };

  // Submit Create Ticket
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketForm.customerName.trim() || !ticketForm.customerPhone.trim()) {
      showToast('error', 'Vui lòng nhập đầy đủ tên và số điện thoại khách hàng.');
      return;
    }

    try {
      setSubmittingTicket(true);
      const res = await apiClient.post('/service-tickets', {
        customerName: ticketForm.customerName,
        customerPhone: ticketForm.customerPhone,
        isExternalWatch: ticketForm.isExternalWatch,
        serialNumberId: ticketForm.serialNumberId ? Number(ticketForm.serialNumberId) : null,
        externalBrand: ticketForm.externalBrand,
        externalModel: ticketForm.externalModel,
        externalSerial: ticketForm.externalSerial,
        visualConditionDescription: ticketForm.visualConditionDescription,
        assignedTechnicianId: isTechnician
          ? Number(admin?.id)
          : ticketForm.assignedTechnicianId
            ? Number(ticketForm.assignedTechnicianId)
            : admin?.id
              ? Number(admin.id)
              : null,
        appointmentDate: ticketForm.appointmentDate || null,
        note: ticketForm.note,
        items: ticketForm.items.map((it) => ({
          serviceId: it.serviceId ? Number(it.serviceId) : null,
          serviceName: it.serviceName || 'Hạng mục kỹ thuật',
          itemType: it.itemType,
          price: it.price,
          warrantyCoverage: it.warrantyCoverage,
          finalAmount: it.finalAmount,
          technicianNote: it.technicianNote,
        })),
      });

      if (res.data?.success) {
        const createdTicket = res.data.data;
        setShowCreateModal(false);

        // Nếu tạo từ lịch hẹn Salon, tự động cập nhật trạng thái lịch hẹn sang đã tiếp đón
        if (intakeBookingId) {
          try {
            await apiClient.put(`/services/bookings/${intakeBookingId}/status`, { status: 'completed' });
          } catch {
            // không làm gián đoạn luồng hoàn tất phiếu
          }
          setIntakeBookingId(null);
        }

        // Reset form
        setTicketForm({
          customerName: '',
          customerPhone: '',
          isExternalWatch: false,
          serialNumberId: '',
          externalBrand: '',
          externalModel: '',
          externalSerial: '',
          visualConditionDescription: '',
          assignedTechnicianId: admin ? String(admin.id) : '',
          appointmentDate: '',
          note: '',
          items: [
            {
              serviceId: '',
              serviceName: '',
              itemType: 'paid_service',
              price: 0,
              warrantyCoverage: 0,
              finalAmount: 0,
              technicianNote: '',
            },
          ],
        });
        await fetchData();

        showToast(
          'success',
          `Đã lập phiếu tiếp nhận #${createdTicket?.ticketCode || ''} thành công! Cỗ máy tự động chuyển sang trạng thái [Đang sửa chữa] trong phòng lab.`
        );
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi lập phiếu tiếp nhận.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  // Submit Pay Ticket
  const [vnpayModalData, setVnpayModalData] = useState<{
    isOpen: boolean;
    amount: number;
    paymentUrl: string;
    txnRef: string;
    title: string;
    subtitle?: string;
    cashNum: number;
    bankNum: number;
  } | null>(null);

  const executePayTicket = async (vnpayTxnRef?: string) => {
    if (!payingTicket) return;
    const cashNum = Number(paySplitCash || 0);
    const bankNum = Number(paySplitBank || 0);
    setSubmittingPay(true);
    try {
      const res = await apiClient.post(`/service-tickets/${payingTicket.id}/pay`, {
        paymentMethod: payMethod,
        ...(payMethod === 'split' ? { splitCashAmount: cashNum, splitBankAmount: bankNum } : {}),
        note: payNote,
        completeAndDeliver: payCompleteAndDeliver,
        ...(vnpayTxnRef ? { vnpayTxnRef } : {}),
      });

      if (res.data?.success) {
        showToast(
          'success',
          payCompleteAndDeliver
            ? 'Quyết toán & bàn giao máy thành công! Dòng tiền đã được ghi nhận vào ca trực thu ngân.'
            : 'Đã thu tiền thành công! Dòng tiền đã ghi nhận vào ca trực thu ngân (tiến trình kỹ thuật được giữ nguyên để thợ tiếp tục xử lý).'
        );
        setPayingTicket(null);
        setPayNote('');
        setVnpayModalData(null);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không thể thanh toán phiếu dịch vụ.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handlePayTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingTicket) return;

    // Ràng buộc nghiêm ngặt: Kỹ thuật viên không có quyền thu tiền
    if (!canCollectMoney) {
      showToast(
        'error',
        'Kỹ thuật viên không có quyền thu tiền. Thao tác này bắt buộc do Thu Ngân hoặc Quản Lý/Admin thực hiện.'
      );
      setPayingTicket(null);
      return;
    }

    const finalAmt = Number(payingTicket.finalAmount || 0);
    const cashNum = Number(paySplitCash || 0);
    const bankNum = Number(paySplitBank || 0);
    if (finalAmt > 0 && payMethod === 'split') {
      if (!Number.isFinite(cashNum) || !Number.isFinite(bankNum) || cashNum < 0 || bankNum < 0) {
        showToast('error', 'Số tiền mặt và chuyển khoản phải là số >= 0.');
        return;
      }
      if (Math.abs(cashNum + bankNum - finalAmt) > 100) {
        showToast('error', `Tổng tiền mặt + chuyển khoản phải bằng đúng ${formatVND(finalAmt)}.`);
        return;
      }
    }

    const vnpAmount =
      finalAmt > 0
        ? payMethod === 'bank'
          ? finalAmt
          : payMethod === 'split' && bankNum > 0
          ? bankNum
          : 0
        : 0;

    if (vnpAmount > 0) {
      try {
        setSubmittingPay(true);
        const vnpRes = await apiClient.post('/payment/vnpay/create-url', {
          targetType: 'service_ticket',
          targetId: payingTicket.id,
          amount: vnpAmount,
          orderInfo: `Thanh toan dich vu ${payingTicket.ticketCode || payingTicket.id}`,
        });
        const paymentUrl = vnpRes.data?.data?.paymentUrl || '';
        const txnRef = vnpRes.data?.data?.txnRef || '';
        setVnpayModalData({
          isOpen: true,
          amount: vnpAmount,
          paymentUrl,
          txnRef,
          title: `Thanh Toán VNPay — Phiếu Dịch Vụ #${payingTicket.ticketCode}`,
          subtitle:
            payMethod === 'split'
              ? `Hỗn hợp: Tiền mặt ${formatVND(cashNum)} + VNPay ${formatVND(vnpAmount)}`
              : `Khách hàng: ${payingTicket.customerName}`,
          cashNum,
          bankNum,
        });
      } catch (err: any) {
        showToast('error', err.response?.data?.message || 'Không thể khởi tạo cổng thanh toán VNPay.');
      } finally {
        setSubmittingPay(false);
      }
      return;
    }

    await executePayTicket();
  };

  // Submit Status Update
  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updatingTicket) return;

    try {
      setSubmittingStatus(true);
      const res = await apiClient.put(`/service-tickets/${updatingTicket.id}/status`, {
        status: statusForm.status,
        assignedTechnicianId: statusForm.assignedTechnicianId ? Number(statusForm.assignedTechnicianId) : undefined,
        appointmentDate: statusForm.appointmentDate || undefined,
        note: statusForm.note || undefined,
      });

      if (res.data?.success) {
        showToast('success', 'Cập nhật tiến trình kỹ thuật thành công!');
        setUpdatingTicket(null);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi cập nhật tiến trình.');
    } finally {
      setSubmittingStatus(false);
    }
  };

  return (
    <AdminShell>
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border text-xs font-medium transition-all ${toast.type === 'success'
            ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
            : 'bg-rose-950/90 text-rose-300 border-rose-500/40'
            }`}
        >
          <FontAwesomeIcon icon={toast.type === 'success' ? faCircleCheck : faCircleExclamation} />
          <span>{toast.message}</span>
        </div>
      )}

      <div className="space-y-6 max-w-7xl mx-auto pb-16">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-stone-400 text-xs uppercase tracking-wider mb-1">
              <FontAwesomeIcon icon={faWrench} className="text-[#9a741e] dark:text-[#d4af37]" />
              <span>Workshop & After-Sales Service</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif text-slate-900 dark:text-white tracking-wide">
              Trung Tâm Dịch Vụ Kỹ Thuật & Bảo Hành
            </h1>
            <p className="text-xs text-slate-600 dark:text-stone-400 mt-1">
              Hệ thống quản lý tiếp nhận đồng hồ, chẩn đoán kỹ thuật, đối soát dòng tiền và bảo hành chính hãng
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchData}
              disabled={loading}
              className="p-2.5 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] transition-all cursor-pointer"
              title="Làm mới dữ liệu"
            >
              <FontAwesomeIcon icon={faRotateRight} className={loading ? 'animate-spin' : ''} />
            </button>

            {canManage && (
              <button
                onClick={() => {
                  setTicketForm((prev) => ({
                    ...prev,
                    assignedTechnicianId: admin ? String(admin.id) : prev.assignedTechnicianId,
                  }));
                  setShowCreateModal(true);
                }}
                className="px-4 py-2.5 bg-gradient-to-r from-[#d4af37] via-[#c69f2e] to-[#b38f28] hover:from-[#e5bd3d] hover:to-[#c69f2e] text-black font-semibold text-xs rounded-xl flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Lập Phiếu Tiếp Nhận Mới</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Thẻ KPI Chỉ Số Nhanh */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="luxury-card p-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-1">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase text-[11px] font-medium tracking-wider">Đang Xử Lý & Sửa Chữa</span>
              <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center border border-purple-500/25">
                <FontAwesomeIcon icon={faWrench} className="text-xs" />
              </div>
            </div>
            <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white">{stats.totalProcessing}</div>
            <span className="text-[10px] text-slate-500 dark:text-stone-500">Cỗ máy đang tại workshop</span>
          </div>

          <div className="luxury-card p-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-1">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase text-[11px] font-medium tracking-wider">Sẵn Sàng Trả Máy</span>
              <div className="w-7 h-7 rounded-lg bg-[#d4af37]/10 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center border border-[#d4af37]/25">
                <FontAwesomeIcon icon={faCheck} className="text-xs" />
              </div>
            </div>
            <div className="text-2xl font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">{stats.readyPickup}</div>
            <span className="text-[10px] text-slate-500 dark:text-stone-500">Đã QC đạt chuẩn, chờ khách</span>
          </div>

          <div className="luxury-card p-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-1">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase text-[11px] font-medium tracking-wider">Chờ Thu Tiền Tại Quầy</span>
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center border border-amber-500/25">
                <FontAwesomeIcon icon={faMoneyBillWave} className="text-xs" />
              </div>
            </div>
            <div className="text-2xl font-mono font-bold text-amber-700 dark:text-amber-400">{stats.unpaidCount}</div>
            <span className="text-[10px] text-slate-500 dark:text-stone-500">Phiếu chưa quyết toán</span>
          </div>

          <div className="luxury-card p-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#08100c] space-y-1">
            <div className="flex items-center justify-between text-slate-600 dark:text-stone-400 text-xs">
              <span className="uppercase text-[11px] font-medium tracking-wider">Doanh Thu Dịch Vụ</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/25">
                <FontAwesomeIcon icon={faCoins} className="text-xs" />
              </div>
            </div>
            <div className="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatVND(stats.totalRevenue)}</div>
            <span className="text-[10px] text-slate-500 dark:text-stone-500">Đã thu thực tế qua ca trực</span>
          </div>
        </div>

        {/* Thanh Điều Hướng Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTab('tickets')}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'tickets'
                ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] text-black shadow-md'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faFileLines} />
              <span>Phiếu Dịch Vụ Tiếp Nhận ({tickets.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('lookup')}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'lookup'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-md border border-emerald-400/30'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faBarcode} />
              <span>Tra Cứu Bảo Hành Theo Serial</span>
            </button>

            <button
              onClick={() => setActiveTab('bookings')}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'bookings'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-700 text-white shadow-md border border-blue-400/30'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faCalendarDays} />
              <span>Lịch Hẹn VIP Salon ({bookings.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('services')}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'services'
                ? 'bg-gradient-to-r from-purple-600 to-purple-800 text-white shadow-md border border-purple-400/30'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faTag} />
              <span>Bảng Giá Kỹ Thuật ({services.length})</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            TAB: TRA CỨU BẢO HÀNH THEO SERIAL (QUICK SERIAL LOOKUP TOOL)
        ========================================================================= */}
        {activeTab === 'lookup' && (
          <div className="space-y-5">
            {/* Thanh Tìm Kiếm Serial Độc Lập */}
            <div className="luxury-card p-6 rounded-2xl bg-[#08120c] border border-emerald-500/20 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.08] pb-4">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <FontAwesomeIcon icon={faBarcode} className="text-emerald-700 dark:text-emerald-400 text-base" />
                    <span>Tra Cứu Nhanh Bảo Hành Điện Tử & Lịch Sử Cỗ Máy</span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-stone-400 mt-1">
                    Dành cho Admin, Thu Ngân (Sale) và Kỹ Thuật Viên: Tra cứu nhanh theo số Serial nắp đáy, mã thẻ bảo hành hoặc SĐT khách.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-stone-400">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-semibold">
                    Live Check Database
                  </span>
                </div>
              </div>

              {/* Form Tìm Kiếm */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <FontAwesomeIcon
                    icon={faMagnifyingGlass}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Nhập số Serial nắp đáy (VD: OME-882991), Mã thẻ bảo hành hoặc SĐT khách..."
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleLookupWarranty();
                      }
                    }}
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-black/60 border border-emerald-500/30 rounded-xl text-white font-mono text-xs placeholder-stone-500 focus:outline-none focus:border-emerald-400 transition-all shadow-inner"
                  />
                </div>
                <button
                  onClick={() => handleLookupWarranty()}
                  disabled={lookupLoading}
                  className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 disabled:opacity-50 text-slate-900 dark:text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg whitespace-nowrap"
                >
                  {lookupLoading ? (
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                  ) : (
                    <FontAwesomeIcon icon={faMagnifyingGlass} />
                  )}
                  <span>Tra Cứu Ngay</span>
                </button>
              </div>

              {/* Gợi Ý Nhanh */}
              <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-stone-400 flex-wrap">
                <span className="text-slate-600 dark:text-stone-300 font-semibold">Mẹo tìm kiếm:</span>
                <span className="px-2 py-0.5 rounded bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300">
                  1. Số Serial vỏ máy dập mặt sau
                </span>
                <span className="px-2 py-0.5 rounded bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300">
                  2. Mã thẻ bảo hành VIP (CARD-...)
                </span>
                <span className="px-2 py-0.5 rounded bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300">
                  3. Số điện thoại đặt hàng của khách
                </span>
              </div>
            </div>

            {/* Trạng Thái Đang Tải */}
            {lookupLoading && (
              <div className="luxury-card p-12 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] text-center space-y-3">
                <FontAwesomeIcon icon={faSpinner} className="animate-spin text-3xl text-emerald-700 dark:text-emerald-400" />
                <p className="text-xs text-slate-600 dark:text-stone-400">Đang truy xuất hồ sơ bảo hành từ hệ thống...</p>
              </div>
            )}

            {/* Kết Quả Tra Cứu */}
            {!lookupLoading && hasSearchedLookup && (
              <div className="space-y-4">
                {lookupResults.length === 0 ? (
                  <div className="luxury-card p-8 rounded-2xl bg-white dark:bg-[#08100c] border border-amber-500/20 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto text-xl border border-amber-500/20">
                      <FontAwesomeIcon icon={faCircleExclamation} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Không tìm thấy thông tin bảo hành</h4>
                      <p className="text-xs text-slate-600 dark:text-stone-400 max-w-md mx-auto mt-1">
                        Không có cỗ máy nào khớp với từ khóa &quot;{lookupInput}&quot;. Nếu đây là đồng hồ khách mua bên ngoài mang tới sửa chữa, quý khách có thể chọn lập phiếu đồng hồ ngoài.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setTicketForm({
                          customerName: '',
                          customerPhone: '',
                          isExternalWatch: true,
                          serialNumberId: '',
                          externalBrand: '',
                          externalModel: '',
                          externalSerial: lookupInput,
                          visualConditionDescription: '',
                          assignedTechnicianId: admin ? String(admin.id) : '',
                          appointmentDate: '',
                          note: 'Khách mang đồng hồ ngoài tới sửa/bảo dưỡng',
                          items: [
                            {
                              serviceId: '',
                              serviceName: 'Dịch vụ kỹ thuật',
                              itemType: 'paid_service',
                              price: 0,
                              warrantyCoverage: 0,
                              finalAmount: 0,
                              technicianNote: 'Đồng hồ ngoài, tính phí theo bảng giá',
                            },
                          ],
                        });
                        setShowCreateModal(true);
                      }}
                      className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-all"
                    >
                      <FontAwesomeIcon icon={faPlus} />
                      <span>Lập Phiếu Tiếp Nhận Cho Đồng Hồ Ngoài</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-stone-400">
                      <span>Tìm thấy <strong>{lookupResults.length}</strong> kết quả bảo hành phù hợp:</span>
                    </div>

                    {lookupResults.map((w: any) => {
                      const expiryDate = new Date(w.ngayHetBaoHanh);
                      const now = new Date();
                      const isVoid = w.status === 'void';
                      const isExpired = !isVoid && (expiryDate < now || w.status === 'expired');
                      const isPending = !isVoid && w.status === 'pending_activation';
                      const diffTime = Math.abs(expiryDate.getTime() - now.getTime());
                      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                      return (
                        <div
                          key={w.id}
                          className={`luxury-card p-5 rounded-2xl border transition-all ${isVoid
                            ? 'bg-[#121316] border-stone-600/40 shadow-lg'
                            : isExpired
                              ? 'bg-[#150d0d] border-amber-500/30 shadow-lg shadow-amber-950/20'
                              : isPending
                                ? 'bg-[#131109] border-amber-500/35 shadow-lg shadow-amber-950/20'
                                : 'bg-[#08150f] border-emerald-500/30 shadow-lg shadow-emerald-950/20'
                            } space-y-4`}
                        >
                          {/* Header Thẻ: Trạng Thái Bảo Hành & Số Ngày */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.08] pb-3">
                            <div className="flex items-center gap-3">
                              <span
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${isVoid
                                  ? 'bg-stone-700/40 text-stone-300 border-stone-500/40'
                                  : isExpired
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                    : isPending
                                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                  }`}
                              >
                                <FontAwesomeIcon icon={isVoid ? faRotateLeft : isExpired ? faCircleExclamation : isPending ? faClock : faCircleCheck} />
                                <span>
                                  {isVoid
                                    ? 'ĐÃ THU HỒI DO ĐỔI / TRẢ HÀNG'
                                    : isExpired
                                      ? 'ĐÃ HẾT HẠN BẢO HÀNH CHÍNH HÃNG'
                                      : isPending
                                        ? 'CHỜ KÍCH HOẠT BẢO HÀNH ĐIỆN TỬ'
                                        : 'CÒN HIỆU LỰC BẢO HÀNH CHÍNH HÃNG'}
                                </span>
                              </span>
                              <span className="text-xs text-slate-600 dark:text-stone-300">
                                {isVoid ? (
                                  <>
                                    Thẻ bảo hành đã bị vô hiệu hóa do đơn đổi/trả trước đó - Áp dụng dịch vụ tính phí
                                  </>
                                ) : isExpired ? (
                                  <>
                                    Đã hết hạn cách đây <strong className="text-amber-700 dark:text-amber-400">{diffDays} ngày</strong> ({' '}
                                    <span className="font-mono text-slate-900 dark:text-white">{formatDate(w.ngayHetBaoHanh)}</span>) - Chuyển sang dịch vụ tính phí
                                  </>
                                ) : isPending ? (
                                  <>
                                    Thời hạn: <strong className="text-amber-700 dark:text-amber-300">{w.policy?.durationMonths || 24} tháng</strong> (Hết hạn:{' '}
                                    <span className="font-mono text-slate-900 dark:text-white">{formatDate(w.ngayHetBaoHanh)}</span>)
                                  </>
                                ) : (
                                  <>
                                    Còn <strong className="text-emerald-700 dark:text-emerald-400">{diffDays} ngày</strong> (Hết hạn:{' '}
                                    <span className="font-mono text-slate-900 dark:text-white">{formatDate(w.ngayHetBaoHanh)}</span>)
                                  </>
                                )}
                              </span>
                            </div>

                            <div className="text-xs font-mono text-slate-600 dark:text-stone-400">
                              Mã Thẻ BH Điện Tử: <span className="text-[#9a741e] dark:text-[#d4af37] font-bold">{w.cardCode}</span>
                            </div>
                          </div>

                          {/* 3 Cột Chi Tiết: Cỗ Máy, Chính Sách, Chủ Sở Hữu */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            {/* Cột 1: Thông Tin Cỗ Máy & Serial */}
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-2">
                              <span className="text-[10px] uppercase font-bold tracking-wider text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5">
                                <FontAwesomeIcon icon={faBarcode} />
                                <span>Cỗ Máy & Định Danh</span>
                              </span>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {w.serialNumber?.variant?.product?.name || 'Đồng hồ cao cấp'}
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Thương hiệu: <span className="text-slate-900 dark:text-white font-medium">{w.serialNumber?.variant?.product?.brand?.name || 'Chính hãng'}</span>
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Mã SKU: <span className="font-mono text-slate-600 dark:text-stone-300">{w.serialNumber?.variant?.sku || 'N/A'}</span>
                              </div>
                              <div className="pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                                <span className="text-[10px] text-slate-600 dark:text-stone-400 block mb-0.5">Số Serial Vỏ Máy:</span>
                                <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-500/20 inline-block">
                                  {w.serialNumber?.serialNumber || 'Chưa cập nhật'}
                                </span>
                              </div>
                            </div>

                            {/* Cột 2: Gói Bảo Hành & Thời Gian */}
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-2">
                              <span className="text-[10px] uppercase font-bold tracking-wider text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5">
                                <FontAwesomeIcon icon={faShieldHalved} />
                                <span>Gói Bảo Hành</span>
                              </span>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {w.policy?.name || 'Gói Bảo Hành Tiêu Chuẩn'}
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Thời hạn: <span className="text-slate-900 dark:text-white font-medium">{w.policy?.durationMonths || 24} tháng</span>
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Ngày kích hoạt:{' '}
                                {w.activatedAt ? (
                                  <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">{formatDate(w.activatedAt)}</span>
                                ) : isPending ? (
                                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                                    <span className="text-amber-700 dark:text-amber-400 font-medium">Chờ kích hoạt</span>
                                    <span className="text-slate-600 dark:text-stone-400 text-[10px] font-mono">(Tạo: {formatDate(w.startDate)})</span>
                                    <button
                                      type="button"
                                      onClick={() => handleActivateWarranty(w.id)}
                                      disabled={activatingId === w.id}
                                      className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all cursor-pointer inline-flex items-center gap-1"
                                      title="Kích hoạt thẻ bảo hành chính hãng ngay tại quầy cho khách"
                                    >
                                      {activatingId === w.id ? (
                                        <FontAwesomeIcon icon={faSpinner} className="animate-spin text-[9px]" />
                                      ) : (
                                        <FontAwesomeIcon icon={faBolt} className="text-[9px]" />
                                      )}
                                      <span>Kích hoạt ngay</span>
                                    </button>
                                  </span>
                                ) : (
                                  <span className="font-mono text-slate-600 dark:text-stone-300">{formatDate(w.startDate)}</span>
                                )}
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Ngày hết hạn: <span className="font-mono text-slate-600 dark:text-stone-300">{formatDate(w.ngayHetBaoHanh)}</span>
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[10px] italic">
                                {w.policy?.terms || 'Bảo dưỡng máy, chống nước định kỳ miễn phí'}
                              </div>
                            </div>

                            {/* Cột 3: Chủ Sở Hữu */}
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-2">
                              <span className="text-[10px] uppercase font-bold tracking-wider text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5">
                                <FontAwesomeIcon icon={faUser} />
                                <span>Chủ Sở Hữu</span>
                              </span>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {w.user?.name || 'Khách vãng lai'}
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px] flex items-center gap-1.5">
                                <FontAwesomeIcon icon={faPhone} className="text-slate-500 dark:text-stone-500" />
                                <span className="font-mono text-slate-900 dark:text-white">{w.user?.phone || 'Chưa cập nhật'}</span>
                              </div>
                              <div className="text-slate-600 dark:text-stone-400 text-[11px]">
                                Email: <span className="text-slate-600 dark:text-stone-300">{w.user?.email || 'N/A'}</span>
                              </div>
                            </div>
                          </div>

                          {/* Hành Động Nhanh: 1-Click Lập Phiếu Tiếp Nhận */}
                          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                            <div className="text-[11px] text-slate-600 dark:text-stone-400">
                              {isVoid ? (
                                <span className="text-rose-700 dark:text-rose-400 font-medium">
                                  ⚠ Thẻ bảo hành này đã bị thu hồi (void) sau đổi/trả hàng. Mọi hạng mục tiếp nhận sẽ tính phí dịch vụ.
                                </span>
                              ) : isExpired ? (
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  ℹ Đồng hồ đã hết hạn bảo hành. Khi lập phiếu, các hạng mục sẽ được chuyển sang dạng dịch vụ tính phí.
                                </span>
                              ) : isPending ? (
                                <span className="text-amber-700 dark:text-amber-300 font-medium">
                                  ℹ Thẻ bảo hành đang chờ kích hoạt. Bạn có thể bấm &quot;Kích hoạt ngay&quot; ở trên hoặc lập phiếu tiếp nhận theo chính sách.
                                </span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  ✓ Chiếc đồng hồ này đủ điều kiện tiếp nhận bảo dưỡng / sửa chữa 0đ cho các hạng mục bảo hành.
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => handleStartIntakeFromLookup(w)}
                              className={`px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all shadow-md whitespace-nowrap ${!isExpired && !isVoid
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white'
                                : 'bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c04b] hover:to-[#c49a32] text-black'
                                }`}
                            >
                              <span>Lập Phiếu Tiếp Nhận Cho Chiếc Này</span>
                              <FontAwesomeIcon icon={faArrowRight} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 1: PHIẾU DỊCH VỤ TIẾP NHẬN (UNIFIED TICKETS)
        ========================================================================= */}
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            {/* Thanh Phím Tắt Lọc Nhanh Hàng Đợi Thu Ngân & Tiến Trình */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPaymentStatusFilter('all');
                  setTicketTypeFilter('all');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === 'all' && paymentStatusFilter === 'all'
                    ? 'bg-[#d4af37] text-black shadow-md font-bold'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                Tất Cả Phiếu ({tickets.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPaymentStatusFilter('unpaid');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
                  paymentStatusFilter === 'unpaid'
                    ? 'bg-amber-500 text-black font-bold shadow-lg shadow-amber-950/40 ring-2 ring-amber-400'
                    : stats.unpaidTicketsCount > 0
                    ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 animate-pulse'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                <FontAwesomeIcon icon={faCashRegister} />
                <span>
                  {canCollectMoney ? 'Hàng Đợi Chờ Thu Ngân' : 'Đã Chuyển Sang Thu Ngân'}
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-50 dark:bg-black/40 font-bold text-amber-700 dark:text-amber-300">
                  {stats.unpaidTicketsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('received');
                  setPaymentStatusFilter('all');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === 'received' && paymentStatusFilter === 'all'
                    ? 'bg-purple-600 text-white shadow-md font-bold'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                1. Tiếp Nhận Máy ({stats.receivedTicketsCount})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('repairing');
                  setPaymentStatusFilter('all');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === 'repairing' && paymentStatusFilter === 'all'
                    ? 'bg-amber-600 text-white shadow-md font-bold'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                2. Đang Sửa Chữa ({stats.repairingTicketsCount})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ready_for_pickup');
                  setPaymentStatusFilter('all');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === 'ready_for_pickup' && paymentStatusFilter === 'all'
                    ? 'bg-sky-600 text-white shadow-md font-bold'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                3. Chờ Khách Lấy (Quầy Thu Ngân) ({stats.readyPickup})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('completed');
                  setPaymentStatusFilter('all');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  statusFilter === 'completed' && paymentStatusFilter === 'all'
                    ? 'bg-emerald-600 text-white shadow-md font-bold'
                    : 'bg-white dark:bg-[#08100c] border border-white/[0.08] text-stone-300 hover:bg-white/[0.05]'
                }`}
              >
                4. Đã Bàn Giao ({stats.completedTicketsCount})
              </button>
            </div>

            {/* Toolbar Bộ Lọc Đa Chiều */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#08100c] border border-slate-200 dark:border-white/[0.08] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {/* Search */}
                <div className="relative">
                  <FontAwesomeIcon
                    icon={faMagnifyingGlass}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Tìm mã phiếu, khách, SĐT, số serial..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Status Filter */}
                <div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="all">Tất cả tiến trình (4 giai đoạn)</option>
                    <option value="received">1. Mới tiếp nhận máy</option>
                    <option value="repairing">2. Đang sửa chữa / bảo dưỡng</option>
                    <option value="ready_for_pickup">3. Sẵn sàng trả máy (Quầy thu ngân)</option>
                    <option value="completed">4. Đã bàn giao khách</option>
                    <option value="cancelled">Đã hủy phiếu</option>
                  </select>
                </div>

                {/* Ticket Type Filter */}
                <div>
                  <select
                    value={ticketTypeFilter}
                    onChange={(e) => setTicketTypeFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="all">Tất cả loại phiếu</option>
                    <option value="warranty_only">🛡️ Chỉ Bảo Hành (0 ₫)</option>
                    <option value="paid_only">🔧 Chỉ Dịch Vụ Có Phí</option>
                    <option value="mixed">⚡ Đơn Kết Hợp (Cả BH & Dịch Vụ)</option>
                  </select>
                </div>

                {/* Payment Status Filter */}
                <div>
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="all">Tất cả trạng thái tiền</option>
                    <option value="unpaid">Chưa thanh toán</option>
                    <option value="paid">Đã thanh toán xong</option>
                  </select>
                </div>
              </div>

              {/* Counter & Clear Button */}
              {(search || statusFilter !== 'all' || ticketTypeFilter !== 'all' || paymentStatusFilter !== 'all') && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/[0.04] text-[11px]">
                  <span className="text-slate-600 dark:text-stone-400">
                    Tìm thấy <strong className="text-[#9a741e] dark:text-[#d4af37]">{filteredTickets.length}</strong> / {tickets.length} phiếu
                  </span>
                  <button
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                      setTicketTypeFilter('all');
                      setPaymentStatusFilter('all');
                    }}
                    className="text-[#9a741e] dark:text-[#d4af37] hover:underline flex items-center gap-1.5 cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faArrowsRotate} className="text-[10px]" />
                    <span>Đặt lại bộ lọc</span>
                  </button>
                </div>
              )}
            </div>

            {/* Bảng Danh Sách Phiếu Tiếp Nhận */}
            <div className="luxury-card rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#08100c] shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3.5 px-4 whitespace-nowrap">Mã Phiếu & Ngày</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Khách Hàng</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Cỗ Máy Đồng Hồ</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Các Hạng Mục Kỹ Thuật</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-right">Chi Phí Khách Trả</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-center">Tiến Trình</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-center">Thanh Toán</th>
                      <th className="py-3.5 px-4 whitespace-nowrap text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {loading ? (
                      <tr>
                        <td colSpan={8} className="text-center py-12 text-slate-600 dark:text-stone-400">
                          <FontAwesomeIcon icon={faSpinner} className="animate-spin text-xl text-[#9a741e] dark:text-[#d4af37] mb-2 block mx-auto" />
                          Đang tải danh sách phiếu dịch vụ...
                        </td>
                      </tr>
                    ) : filteredTickets.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-12 text-slate-500 dark:text-stone-500">
                          {tickets.length === 0
                            ? 'Chưa có phiếu tiếp nhận kỹ thuật nào trong hệ thống.'
                            : 'Không tìm thấy phiếu nào phù hợp với bộ lọc.'}
                        </td>
                      </tr>
                    ) : (
                      filteredTickets.map((t) => {
                        const statusBadge = getStatusBadge(t.status);
                        const isMixed = Number(t.warrantyCoverageAmount) > 0 && Number(t.finalAmount) > 0;
                        const isWarrantyOnly = Number(t.finalAmount) === 0 && Number(t.warrantyCoverageAmount) > 0;

                        return (
                          <tr key={t.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                            {/* Mã & Ngày */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-bold text-sm text-[#9a741e] dark:text-[#d4af37] font-mono">{t.ticketCode}</div>
                              <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono mt-0.5">
                                Nhận: {formatDate(t.receivedDate)}
                              </div>
                              {t.appointmentDate && (
                                <div className="text-[10px] text-sky-400/80 font-mono">
                                  Hẹn: {formatDate(t.appointmentDate)}
                                </div>
                              )}
                            </td>

                            {/* Khách hàng */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-semibold text-slate-900 dark:text-stone-200">{t.customerName}</div>
                              <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono flex items-center gap-1 mt-0.5">
                                <FontAwesomeIcon icon={faPhone} className="text-[9px]" />
                                <span>{t.customerPhone}</span>
                              </div>
                            </td>

                            {/* Cỗ máy */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {t.isExternalWatch ? (
                                <div>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 mr-1">
                                    Máy Ngoài
                                  </span>
                                  <span className="font-medium text-slate-900 dark:text-stone-200">
                                    {t.externalBrand} {t.externalModel}
                                  </span>
                                  {t.externalSerial && (
                                    <div className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">SN: {t.externalSerial}</div>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 mr-1">
                                    Mua Tại Shop
                                  </span>
                                  <span className="font-medium text-slate-900 dark:text-stone-200">
                                    {t.serialNumber?.variant?.product?.name || 'Đồng hồ chính hãng'}
                                  </span>
                                  <div className="text-[10px] text-[#9a741e] dark:text-[#d4af37] font-mono">
                                    SN: {t.serialNumber?.serialNumber}
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* Các Hạng Mục */}
                            <td className="py-3.5 px-4">
                              <div className="space-y-1 max-w-xs">
                                {t.items && t.items.length > 0 ? (
                                  t.items.slice(0, 2).map((it, idx) => (
                                    <div key={idx} className="flex items-center gap-1.5 text-[11px] truncate">
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${it.itemType === 'warranty' ? 'bg-[#d4af37]' : 'bg-sky-400'
                                          }`}
                                      />
                                      <span className="truncate text-slate-600 dark:text-stone-300">{it.serviceName}</span>
                                      <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono shrink-0">
                                        ({it.itemType === 'warranty' ? 'BH 0đ' : formatVND(it.finalAmount)})
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <span className="text-slate-500 dark:text-stone-500 italic">Chưa có hạng mục</span>
                                )}
                                {t.items && t.items.length > 2 && (
                                  <div className="text-[10px] text-slate-600 dark:text-stone-400">+{t.items.length - 2} hạng mục khác...</div>
                                )}
                              </div>
                            </td>

                            {/* Chi Phí Khách Trả */}
                            <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono">
                              <div className="font-bold text-sm text-[#9a741e] dark:text-[#d4af37]">{formatVND(t.finalAmount)}</div>
                              {Number(t.warrantyCoverageAmount) > 0 && (
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                                  Hãng BH: {formatVND(t.warrantyCoverageAmount)}
                                </div>
                              )}
                              {isMixed && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                                  Đơn Kết Hợp
                                </span>
                              )}
                              {isWarrantyOnly && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                                  Bảo Hành 100%
                                </span>
                              )}
                            </td>

                            {/* Tiến Trình */}
                            <td className="py-3.5 px-4 whitespace-nowrap text-center">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium border ${statusBadge.cls}`}
                              >
                                {statusBadge.label}
                              </span>
                              {t.technician && (
                                <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono mt-1">
                                  Thợ: {t.technician.name}
                                </div>
                              )}
                            </td>

                            {/* Thanh Toán */}
                            <td className="py-3.5 px-4 whitespace-nowrap text-center">
                              {t.paymentStatus === 'paid' ? (
                                <div className="space-y-0.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                    <FontAwesomeIcon icon={faCheck} className="text-[9px]" />
                                    Đã Thanh Toán
                                  </span>
                                  {t.paymentMethod && (
                                    <div className="text-[10px] text-slate-600 dark:text-stone-400 capitalize">
                                      {t.paymentMethod === 'cash'
                                        ? 'Tiền mặt'
                                        : t.paymentMethod === 'bank'
                                          ? 'Chuyển khoản'
                                          : 'Quẹt thẻ'}
                                    </div>
                                  )}
                                </div>
                              ) : Number(t.finalAmount) === 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                  <FontAwesomeIcon icon={faShieldHalved} className="text-[9px]" />
                                  Miễn Phí (0₫)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  <FontAwesomeIcon icon={faClock} className="text-[9px]" />
                                  {canCollectMoney ? 'Chờ Thu Tiền' : 'Đã Chuyển Thu Ngân'}
                                </span>
                              )}
                            </td>

                            {/* Thao Tác */}
                            <td className="py-3.5 px-4 whitespace-nowrap text-right space-x-1.5">
                              {/* Nút Xem Chi Tiết */}
                              <button
                                onClick={() => setDetailTicket(t)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] text-[11px] transition-all cursor-pointer"
                                title="Xem chi tiết phiếu"
                              >
                                <FontAwesomeIcon icon={faReceipt} />
                              </button>

                              {/* Nút Cập Nhật Tiến Độ */}
                              {canManage && t.status !== 'completed' && t.status !== 'cancelled' && (
                                <button
                                  onClick={() => {
                                    setUpdatingTicket(t);
                                    setStatusForm({
                                      status: t.status,
                                      assignedTechnicianId: t.assignedTechnicianId ? String(t.assignedTechnicianId) : '',
                                      appointmentDate: t.appointmentDate ? t.appointmentDate.split('T')[0] : '',
                                      note: t.note || '',
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/25 text-[11px] transition-all cursor-pointer"
                                  title="Cập nhật tiến trình thợ"
                                >
                                  <FontAwesomeIcon icon={faPenToSquare} />
                                </button>
                              )}

                              {/* Nút Thu Tiền & Bàn Giao: Chỉ Thu Ngân (Sales/Cashier) hoặc Admin/Manager mới có quyền */}
                              {canCollectMoney && t.paymentStatus === 'unpaid' && t.status !== 'cancelled' ? (
                                t.status === 'ready_for_pickup' ? (
                                  <button
                                    onClick={() => {
                                      setPayingTicket(t);
                                      setPayMethod('cash');
                                      setPayNote('');
                                      setPayCompleteAndDeliver(true);
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-white font-semibold text-[11px] shadow-sm transition-all cursor-pointer inline-flex items-center gap-1 ${
                                      Number(t.finalAmount) === 0
                                        ? 'bg-sky-600 hover:bg-sky-500'
                                        : 'bg-emerald-600 hover:bg-emerald-500'
                                    }`}
                                    title={Number(t.finalAmount) === 0 ? 'Bàn giao cỗ máy bảo hành miễn phí (0₫)' : 'Thu tiền vào ca trực và trao cỗ máy cho khách'}
                                  >
                                    <FontAwesomeIcon icon={Number(t.finalAmount) === 0 ? faCheck : faMoneyBillWave} />
                                    <span>{Number(t.finalAmount) === 0 ? 'Bàn Giao Máy (0₫)' : 'Thu Tiền & Trao Máy'}</span>
                                  </button>
                                ) : (
                                  <span
                                    className="px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-medium bg-[#F3F0E9] dark:bg-white/[0.04] text-slate-600 dark:text-stone-400 border border-slate-200 dark:border-white/[0.08] whitespace-nowrap inline-flex items-center gap-1"
                                    title="Cỗ máy đang ở phòng kỹ thuật, chưa được thợ hoàn tất và bàn giao ra quầy thu ngân."
                                  >
                                    <FontAwesomeIcon icon={faClock} className="text-[9px]" />
                                    <span>{t.status === 'received' ? 'Chờ Thợ Kiểm Tra' : 'Thợ Đang Sửa Trong Lab'}</span>
                                  </span>
                                )
                              ) : isTechnician && t.paymentStatus === 'unpaid' && Number(t.finalAmount) > 0 && t.status !== 'cancelled' ? (
                                <span
                                  className="px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap inline-block"
                                  title="Phiếu này đang chờ Thu Ngân thu tiền. Kỹ thuật viên không có quyền thu tiền."
                                >
                                  {t.status === 'ready_for_pickup' ? 'Đã Giao Quầy Thu Ngân' : 'Chờ Thu Ngân Thu'}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: LỊCH HẸN VIP SALON (BOOKINGS)
        ========================================================================= */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="luxury-card rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#08100c] shadow-lg">
              <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <FontAwesomeIcon icon={faCalendarDays} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <span>Danh Sách Đặt Lịch Hẹn Bảo Dưỡng Từ Khách Hàng</span>
                </h3>
                <span className="text-xs font-mono text-slate-600 dark:text-stone-400">{bookings.length} cuộc hẹn</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Khách Hàng</th>
                      <th className="py-3 px-4 whitespace-nowrap">Số Điện Thoại</th>
                      <th className="py-3 px-4 whitespace-nowrap">Gói Dịch Vụ</th>
                      <th className="py-3 px-4 min-w-[140px]">Cỗ Máy Dự Kiến</th>
                      <th className="py-3 px-4 whitespace-nowrap">Ngày & Giờ Hẹn</th>
                      <th className="py-3 px-4 whitespace-nowrap">Địa Điểm</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Trạng Thái</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap sticky right-0 bg-white dark:bg-[#0c1611] shadow-[-12px_0_15px_-4px_rgba(0,0,0,0.8)] z-10 border-l border-slate-200 dark:border-white/[0.08]">
                        Thao Tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {bookings.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-10 text-slate-500 dark:text-stone-500">
                          Chưa có lịch hẹn nào từ khách hàng.
                        </td>
                      </tr>
                    ) : (
                      bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>{b.customerName}</span>
                              {b.status !== 'completed' && (
                                b.note?.includes('[Đặt Lịch Đổi Trả Sản Phẩm]') ? (
                                  <Link
                                    href={`/returns?orderSearch=${encodeURIComponent(b.watchInfo || '')}&bookingId=${b.id}&reason=${encodeURIComponent(b.note || '')}`}
                                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/40 hover:bg-sky-500 hover:text-slate-900 dark:hover:text-white transition-all inline-flex items-center gap-1 cursor-pointer"
                                    title="Chuyển sang lập phiếu đổi trả"
                                  >
                                    <FontAwesomeIcon icon={faRotateLeft} className="text-[9px]" /> Đổi Trả
                                  </Link>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleStartIntakeFromBooking(b)}
                                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/40 hover:bg-[#d4af37] hover:text-black transition-all inline-flex items-center gap-1 cursor-pointer"
                                    title="Lấy nhanh thông tin để lập phiếu tiếp nhận"
                                  >
                                    <FontAwesomeIcon icon={faBolt} className="text-[9px]" /> Lập Phiếu
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-stone-300 whitespace-nowrap">{b.customerPhone}</td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {b.note?.includes('[Đặt Lịch Đổi Trả Sản Phẩm]') ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                                <FontAwesomeIcon icon={faRotateLeft} className="text-[10px]" />
                                <span>Đổi Trả Sản Phẩm</span>
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400">{b.service?.name || 'Bảo dưỡng định kỳ'}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-stone-300">
                            <div className="font-medium text-slate-900 dark:text-white">{b.watchInfo || 'Chưa cung cấp'}</div>
                            {b.note && (
                              <div className="text-[11px] text-slate-600 dark:text-stone-400 font-light mt-0.5 line-clamp-1 italic max-w-xs" title={b.note}>
                                {b.note}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#9a741e] dark:text-[#d4af37] whitespace-nowrap">
                            {formatDate(b.preferredDate)} {b.timeSlot ? `(${b.timeSlot})` : ''}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-stone-400 whitespace-nowrap">
                            {b.locationType === 'home' ? 'Tại Nhà Khách' : b.salonBranch || 'Showroom'}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${b.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                : b.status === 'confirmed'
                                  ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                                  : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                              <span>
                                {b.status === 'completed'
                                  ? 'Đã Tiếp Đón'
                                  : b.status === 'confirmed'
                                    ? 'Đã Xác Nhận'
                                    : 'Chờ Tiếp Nhận'}
                              </span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap sticky right-0 bg-white dark:bg-[#08100c] shadow-[-12px_0_15px_-4px_rgba(0,0,0,0.8)] z-10 border-l border-slate-200 dark:border-white/[0.06]">
                            {b.status === 'completed' ? (
                              <span className="text-[11px] text-emerald-400/80 font-mono italic flex items-center justify-center gap-1">
                                <FontAwesomeIcon icon={faCheck} className="text-[10px]" />
                                <span>Đã lập phiếu</span>
                              </span>
                            ) : b.note?.includes('[Đặt Lịch Đổi Trả Sản Phẩm]') ? (
                              <Link
                                href={`/returns?orderSearch=${encodeURIComponent(b.watchInfo || '')}&bookingId=${b.id}&reason=${encodeURIComponent(b.note || '')}`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-sky-600 to-indigo-700 hover:from-sky-500 hover:to-indigo-600 text-slate-900 dark:text-white shadow-md hover:shadow-sky-500/20 transition-all cursor-pointer whitespace-nowrap"
                                title="Chuyển sang lập Phiếu Đổi Trả Sản Phẩm"
                              >
                                <FontAwesomeIcon icon={faRotateLeft} className="text-[11px]" />
                                <span>Lập Phiếu Đổi Trả</span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartIntakeFromBooking(b)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c04b] hover:to-[#c49a32] text-black shadow-md hover:shadow-[#d4af37]/20 transition-all cursor-pointer whitespace-nowrap"
                                title="Lấy nhanh thông tin khách hàng và cỗ máy để lập phiếu tiếp nhận"
                              >
                                <FontAwesomeIcon icon={faBolt} className="text-[11px]" />
                                <span>Tiếp Nhận & Lập Phiếu</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 3: BẢNG GIÁ DỊCH VỤ KỸ THUẬT (SERVICES)
        ========================================================================= */}
        {activeTab === 'services' && (
          <div className="space-y-4">
            <div className="luxury-card rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#08100c] shadow-lg">
              <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <FontAwesomeIcon icon={faTag} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span>Bảng Giá Niêm Yết Dịch Vụ Sửa Chữa & Bảo Dưỡng</span>
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Áp dụng cho việc tính phí khi lập phiếu tiếp nhận
                  </span>
                </div>
                <Link
                  href="/services"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#d4af37]/10 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 hover:bg-[#d4af37]/20 transition-all flex items-center gap-1.5"
                >
                  <FontAwesomeIcon icon={faWrench} />
                  <span>Quản Lý & Cập Nhật Giá Dịch Vụ</span>
                  <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Tên Gói Dịch Vụ</th>
                      <th className="py-3 px-4">Phân Loại Kỹ Thuật</th>
                      <th className="py-3 px-4 text-right">Đơn Giá Niêm Yết</th>
                      <th className="py-3 px-4 text-center">Thời Gian Dự Kiến</th>
                      <th className="py-3 px-4 text-center">Chính Sách Bảo Hành</th>
                      <th className="py-3 px-4 text-center">Trạng Thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {services.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{s.name}</td>
                        <td className="py-3 px-4 capitalize text-slate-600 dark:text-stone-400">{s.serviceType}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                          {formatVND(s.basePrice)}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-stone-300">{s.estimatedDays} ngày</td>
                        <td className="py-3 px-4 text-center">
                          {s.isWarrantyEligible ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                              Áp dụng BH Miễn Phí
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] text-slate-600 dark:text-stone-400 bg-[#F3F0E9] dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08]">
                              Luôn tính phí
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`w-2 h-2 rounded-full inline-block ${s.isActive ? 'bg-emerald-400' : 'bg-stone-500'
                              }`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 1: LẬP PHIẾU TIẾP NHẬN KỸ THUẬT MỚI (INTAKE WORKSHOP MODAL)
        ========================================================================= */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-3xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                    <FontAwesomeIcon icon={faWrench} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Lập Phiếu Tiếp Nhận Dịch Vụ Kỹ Thuật & Bảo Hành
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-stone-400">
                    Hỗ trợ đồng hồ mua tại shop hoặc đồng hồ ngoài, đa hạng mục kèm báo giá
                  </span>
                </div>
                <button onClick={() => setShowCreateModal(false)} className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white">
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleCreateTicket} className="space-y-4 text-xs">
                {/* Thanh Lấy Nhanh từ Lịch Hẹn VIP Salon nếu có cuộc hẹn chờ tiếp nhận */}
                {bookings.filter((b) => b.status !== 'completed').length > 0 && (
                  <div className="p-3 rounded-xl bg-gradient-to-r from-[#d4af37]/15 to-[#b38f28]/10 border border-[#d4af37]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center text-xs">
                        <FontAwesomeIcon icon={faBolt} />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-slate-900 dark:text-white block">
                          ⚡ Lấy nhanh thông tin từ Lịch Hẹn VIP Salon ({bookings.filter((b) => b.status !== 'completed').length} hẹn chờ tiếp nhận)
                        </span>
                        <span className="text-[10px] text-slate-600 dark:text-stone-400">
                          Chọn lịch hẹn để tự động điền khách hàng, cỗ máy, gói dịch vụ và ưu tiên bảo hành
                        </span>
                      </div>
                    </div>
                    <select
                      onChange={(e) => {
                        const bId = Number(e.target.value);
                        const b = bookings.find((item) => item.id === bId);
                        if (b) handleStartIntakeFromBooking(b);
                      }}
                      value={intakeBookingId || ''}
                      className="px-3 py-1.5 text-xs bg-black/80 border border-[#d4af37]/50 rounded-lg text-amber-700 dark:text-amber-300 font-medium focus:outline-none cursor-pointer"
                    >
                      <option value="">-- Chọn khách hẹn để nạp nhanh dữ liệu --</option>
                      {bookings
                        .filter((b) => b.status !== 'completed')
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.customerName} - {b.customerPhone} ({b.watchInfo?.slice(0, 28) || 'Salon'}...)
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {/* 1. Thông Tin Khách Hàng */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] font-bold flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faUser} />
                    <span>1. Thông Tin Khách Hàng</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-600 dark:text-stone-300 block mb-1">
                        Họ và Tên Khách Hàng <span className="text-rose-700 dark:text-rose-400">*</span>:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Nguyễn Văn Hoàng"
                        value={ticketForm.customerName}
                        onChange={(e) => setTicketForm({ ...ticketForm, customerName: e.target.value })}
                        className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                      />
                    </div>
                    <div>
                      <label className="text-slate-600 dark:text-stone-300 block mb-1">
                        Số Điện Thoại Liên Hệ <span className="text-rose-700 dark:text-rose-400">*</span>:
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="VD: 0987654321"
                        value={ticketForm.customerPhone}
                        onChange={(e) => setTicketForm({ ...ticketForm, customerPhone: e.target.value })}
                        className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Thông Tin Cỗ Máy Đồng Hồ */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] font-bold flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faShieldHalved} />
                      <span>2. Nguồn Gốc & Thông Tin Cỗ Máy</span>
                    </div>

                    {/* Switch Máy Shop vs Máy Ngoài */}
                    <div className="flex items-center gap-2 bg-[#F3F0E9] dark:bg-white/[0.04] p-1 rounded-lg border border-slate-200 dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => handleToggleExternalWatch(false)}
                        className={`px-2.5 py-1 rounded text-[10px] font-semibold transition-all ${!ticketForm.isExternalWatch ? 'bg-emerald-600 text-white shadow-sm' : 'text-stone-400'
                          }`}
                      >
                        Mua Tại Shop
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleExternalWatch(true)}
                        className={`px-2.5 py-1 rounded text-[10px] font-semibold transition-all ${ticketForm.isExternalWatch ? 'bg-purple-600 text-white shadow-sm' : 'text-stone-400'
                          }`}
                      >
                        Đồng Hồ Khách Mang Ngoài
                      </button>
                    </div>
                  </div>

                  {!ticketForm.isExternalWatch ? (
                    <div className="space-y-3">
                      <div>
                        <label className="text-slate-600 dark:text-stone-300 block mb-1">
                          Số Serial Khắc Trên Nắp Đáy (Hoặc Mã Thẻ Bảo Hành / SĐT Khách):
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Nhập số Serial cỗ máy (VD: OME-882991) hoặc Mã thẻ..."
                            value={modalSerialInput}
                            onChange={(e) => setModalSerialInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleCheckSerialInModal();
                              }
                            }}
                            className="flex-1 px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                          />
                          <button
                            type="button"
                            onClick={handleCheckSerialInModal}
                            disabled={modalSerialChecking}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap text-xs"
                          >
                            {modalSerialChecking ? (
                              <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                            ) : (
                              <FontAwesomeIcon icon={faShieldHalved} />
                            )}
                            <span>Kiểm Tra Seri</span>
                          </button>
                        </div>
                      </div>

                      {/* Thẻ Hiển Thị Kết Quả Xác Thực Cỗ Máy */}
                      {modalSerialInfo ? (
                        <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/30 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1.5">
                              <FontAwesomeIcon icon={faCircleCheck} />
                              Đã xác thực cỗ máy trong hệ thống (ID #{modalSerialInfo.serialNumberId || modalSerialInfo.serialNumber?.id})
                            </span>
                            {modalSerialInfo.status === 'void' ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40">
                                ⚠ Đã thu hồi (Void)
                              </span>
                            ) : modalSerialInfo.status === 'expired' || new Date(modalSerialInfo.ngayHetBaoHanh) < new Date() ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                ⚠️ Hết BH ngày {formatDate(modalSerialInfo.ngayHetBaoHanh)}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                                🛡️ Còn BH đến {formatDate(modalSerialInfo.ngayHetBaoHanh)}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-600 dark:text-stone-300">
                            <strong>Sản phẩm:</strong> {modalSerialInfo.serialNumber?.variant?.product?.name || 'Đồng hồ chính hãng'} ({modalSerialInfo.serialNumber?.variant?.sku || 'SKU N/A'})
                          </div>
                          <div className="text-slate-600 dark:text-stone-400 flex items-center gap-4 text-[11px] flex-wrap">
                            <span><strong>Serial nắp đáy:</strong> <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-bold">{modalSerialInfo.serialNumber?.serialNumber}</span></span>
                            <span><strong>Thẻ BH Điện Tử:</strong> <span className="font-mono text-slate-600 dark:text-stone-300">{modalSerialInfo.cardCode}</span></span>
                            <span><strong>Khách:</strong> {modalSerialInfo.user?.name} ({modalSerialInfo.user?.phone})</span>
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-600 dark:text-stone-400 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                          <span>Nhập số Serial và bấm &quot;Kiểm Tra Seri&quot; để hệ thống tự động nhận diện đồng hồ, kiểm tra bảo hành và điền thông tin khách.</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-slate-600 dark:text-stone-300 block mb-1">Thương Hiệu Ngoài:</label>
                        <input
                          type="text"
                          placeholder="VD: Rolex, Omega, Patek..."
                          value={ticketForm.externalBrand}
                          onChange={(e) => setTicketForm({ ...ticketForm, externalBrand: e.target.value })}
                          className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                        />
                      </div>
                      <div>
                        <label className="text-slate-600 dark:text-stone-300 block mb-1">Dòng Máy / Model:</label>
                        <input
                          type="text"
                          placeholder="VD: Submariner Date, Seamaster..."
                          value={ticketForm.externalModel}
                          onChange={(e) => setTicketForm({ ...ticketForm, externalModel: e.target.value })}
                          className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                        />
                      </div>
                      <div>
                        <label className="text-slate-600 dark:text-stone-300 block mb-1">Số Serial Dập Trên Vỏ Máy:</label>
                        <input
                          type="text"
                          placeholder="VD: RLX-882991"
                          value={ticketForm.externalSerial}
                          onChange={(e) => setTicketForm({ ...ticketForm, externalSerial: e.target.value })}
                          className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono focus:outline-none focus:border-[#d4af37]"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Mô Tả Hiện Trạng Ngoại Quan Lúc Nhận:</label>
                    <textarea
                      rows={2}
                      placeholder="Ghi rõ vết trầy viền bezel, xước mặt kính, tình trạng dây đeo lúc tiếp nhận để tránh tranh chấp..."
                      value={ticketForm.visualConditionDescription}
                      onChange={(e) => setTicketForm({ ...ticketForm, visualConditionDescription: e.target.value })}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>

                {/* 3. Bảng Kê Hạng Mục (Line Items Builder) */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] font-bold flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faTag} />
                      <span>3. Bảng Kê Hạng Mục Kỹ Thuật (Bảo Hành & Tính Phí)</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="px-2.5 py-1 bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <FontAwesomeIcon icon={faPlus} />
                      <span>Thêm Hạng Mục</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {ticketForm.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
                      >
                        {/* Chọn dịch vụ */}
                        <div className="sm:col-span-4">
                          <label className="text-slate-600 dark:text-stone-400 text-[10px] block mb-0.5">Tên Hạng Mục / Gói Dịch Vụ:</label>
                          <select
                            value={item.serviceId}
                            onChange={(e) => handleItemChange(idx, 'serviceId', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-stone-900 border border-slate-200 dark:border-white/[0.1] rounded text-slate-900 dark:text-white text-xs"
                          >
                            <option value="">-- Chọn dịch vụ có sẵn --</option>
                            {services.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({formatVND(s.basePrice)}) {!s.isWarrantyEligible ? '• [Có phí]' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Phân loại Bảo hành vs Tính phí */}
                        {(() => {
                          const selectedSvc = services.find((s) => String(s.id) === String(item.serviceId));
                          const isSvcEligible = selectedSvc ? Boolean(selectedSvc.isWarrantyEligible) : true;
                          const canBeWarranty = isModalWatchUnderWarranty && isSvcEligible;

                          return (
                            <div className="sm:col-span-3">
                              <div className="flex items-center justify-between mb-0.5">
                                <label className="text-slate-600 dark:text-stone-400 text-[10px] block">Phân Loại:</label>
                                {selectedSvc && !selectedSvc.isWarrantyEligible && (
                                  <span className="text-[9px] text-amber-700 dark:text-amber-400 font-semibold tracking-tight">
                                    Bắt buộc có phí
                                  </span>
                                )}
                              </div>
                              <select
                                value={item.itemType}
                                onChange={(e) => handleItemChange(idx, 'itemType', e.target.value)}
                                className={`w-full px-2.5 py-1.5 border rounded text-xs font-semibold ${item.itemType === 'warranty'
                                  ? 'bg-[#d4af37]/20 border-[#d4af37]/40 text-[#d4af37]'
                                  : 'bg-sky-950/40 border-sky-500/40 text-sky-700 dark:text-sky-300'
                                  }`}
                              >
                                <option value="paid_service">🔧 Dịch Vụ (Có Phí)</option>
                                <option
                                  value="warranty"
                                  disabled={!canBeWarranty}
                                  className={!canBeWarranty ? 'text-slate-500 dark:text-stone-500 bg-stone-900' : ''}
                                >
                                  🛡️ Bảo Hành (Miễn Phí 0₫) {!canBeWarranty ? (selectedSvc && !selectedSvc.isWarrantyEligible ? '(Không áp dụng BH)' : '(Không đủ điều kiện)') : ''}
                                </option>
                              </select>
                            </div>
                          );
                        })()}

                        {/* Đơn giá */}
                        <div className="sm:col-span-3">
                          <label className="text-slate-600 dark:text-stone-400 text-[10px] block mb-0.5">Đơn Giá Niêm Yết (₫):</label>
                          <input
                            type="number"
                            value={item.price}
                            onChange={(e) => handleItemChange(idx, 'price', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-stone-900 border border-slate-200 dark:border-white/[0.1] rounded text-slate-900 dark:text-white font-mono text-xs"
                          />
                        </div>

                        {/* Xóa dòng */}
                        <div className="sm:col-span-2 text-right pt-3 sm:pt-0">
                          {ticketForm.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1.5 text-slate-500 dark:text-stone-500 hover:text-rose-400 transition-colors"
                              title="Xóa hạng mục này"
                            >
                              <FontAwesomeIcon icon={faTrash} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Hộp Tổng Tiền Đối Soát Trực Quan */}
                  <div className="p-3 rounded-lg bg-[#006039]/15 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-slate-600 dark:text-stone-400">Tổng chi phí: </span>
                      <strong className="text-slate-900 dark:text-stone-200 font-mono">{formatVND(formCalculations.totalCost)}</strong>
                    </div>
                    <div>
                      <span className="text-emerald-700 dark:text-emerald-400">Hãng BH chi trả: </span>
                      <strong className="text-emerald-700 dark:text-emerald-400 font-mono">
                        - {formatVND(formCalculations.warrantyCoverage)}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-600 dark:text-stone-300 font-semibold">Khách Thực Trả: </span>
                      <strong className="text-base text-[#9a741e] dark:text-[#d4af37] font-mono font-bold">
                        {formatVND(formCalculations.finalAmount)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 4. Phân Công & Ngày Hẹn */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-slate-600 dark:text-stone-300 block">Kỹ Thuật Viên Tiếp Nhận:</label>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <FontAwesomeIcon icon={faCheck} className="text-[9px]" />
                        <span>Tự động nhận diện thợ</span>
                      </span>
                    </div>
                    {isTechnician ? (
                      <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-sm font-bold border border-emerald-500/30">
                            <FontAwesomeIcon icon={faUserTie} />
                          </div>
                          <div>
                            <div className="text-slate-900 dark:text-white text-xs font-bold flex items-center gap-1.5">
                              <span>★ {admin?.name}</span>
                              <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">({admin?.staffCode || 'TECH'})</span>
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-stone-400">
                              Kỹ thuật viên tiếp nhận (Tự động ghi nhận theo thợ đang lập phiếu)
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded font-mono flex items-center gap-1 border border-emerald-500/40 shrink-0">
                          <FontAwesomeIcon icon={faCheck} className="text-[9px]" /> Đã xác thực
                        </span>
                      </div>
                    ) : (
                      <select
                        value={ticketForm.assignedTechnicianId || (admin ? String(admin.id) : '')}
                        onChange={(e) => setTicketForm({ ...ticketForm, assignedTechnicianId: e.target.value })}
                        className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-medium focus:outline-none focus:border-[#d4af37]"
                      >
                        {admin && (
                          <option value={admin.id}>
                            ★ {admin.name} ({admin.staffCode || 'STAFF'}) - Người đang lập phiếu (Mặc định)
                          </option>
                        )}
                        {staffList
                          .filter((st) => String(st.id) !== String(admin?.id))
                          .map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name} ({st.staffCode}) - {st.position}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-stone-300 block mb-1">Ngày Hẹn Trả Máy Dự Kiến:</label>
                    <input
                      type="date"
                      value={ticketForm.appointmentDate}
                      onChange={(e) => setTicketForm({ ...ticketForm, appointmentDate: e.target.value })}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch { }
                      }}
                      style={{ colorScheme: 'dark' }}
                      className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white font-mono cursor-pointer [color-scheme:dark]"
                    />
                  </div>
                </div>

                {/* Nút Submit */}
                <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingTicket}
                    className="px-5 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg disabled:opacity-50 transition-all cursor-pointer flex items-center gap-2"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {submittingTicket ? 'Đang khởi tạo...' : 'Xác Nhận & In Biên Nhận'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: THU TIỀN VÀO CA TRỰC & BÀN GIAO MÁY (PAYMENT MODAL)
        ========================================================================= */}
        {payingTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faMoneyBillWave} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Quyết Toán Phiếu Dịch Vụ #{payingTicket.ticketCode}
                </h3>
                <button onClick={() => setPayingTicket(null)} className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white">
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handlePayTicket} className="space-y-4 text-xs">
                {/* Thông tin đơn */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.08] space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-stone-400">Khách hàng:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{payingTicket.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-stone-400">Cỗ máy:</span>
                    <span className="text-slate-900 dark:text-stone-200">
                      {payingTicket.isExternalWatch
                        ? `${payingTicket.externalBrand} ${payingTicket.externalModel}`
                        : payingTicket.serialNumber?.variant?.product?.name || 'Đồng hồ chính hãng'}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                    <span className="text-slate-600 dark:text-stone-400">Tổng chi phí niêm yết:</span>
                    <span className="font-mono text-slate-900 dark:text-stone-200">{formatVND(payingTicket.totalCost)}</span>
                  </div>
                  {Number(payingTicket.warrantyCoverageAmount) > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Bảo hành chính hãng chi trả:</span>
                      <span className="font-mono">- {formatVND(payingTicket.warrantyCoverageAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-white/[0.08] text-sm">
                    <span className="font-bold text-slate-900 dark:text-white">Số tiền thực tế cần thu:</span>
                    <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">{formatVND(payingTicket.finalAmount)}</span>
                  </div>
                </div>

                {/* Chọn phương thức thanh toán */}
                {Number(payingTicket.finalAmount) > 0 ? (
                  <div className="space-y-2">
                    <label className="text-slate-600 dark:text-stone-300 block font-medium">Hình thức thu tiền của khách:</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayMethod('cash')}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${payMethod === 'cash'
                          ? 'bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-sm'
                          : 'bg-slate-50 dark:bg-black/40 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <FontAwesomeIcon icon={faMoneyBillWave} className="block mx-auto mb-1 text-sm" />
                        <span className="text-[11px] block font-semibold">Tiền Mặt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPayMethod('bank')}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${payMethod === 'bank'
                          ? 'bg-sky-950/40 border-sky-500 text-sky-700 dark:text-sky-300 shadow-sm'
                          : 'bg-slate-50 dark:bg-black/40 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <FontAwesomeIcon icon={faBuildingColumns} className="block mx-auto mb-1 text-sm" />
                        <span className="text-[11px] block font-semibold">Chuyển Khoản</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPayMethod('card')}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${payMethod === 'card'
                          ? 'bg-purple-950/40 border-purple-500 text-purple-700 dark:text-purple-300 shadow-sm'
                          : 'bg-slate-50 dark:bg-black/40 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <FontAwesomeIcon icon={faCreditCard} className="block mx-auto mb-1 text-sm" />
                        <span className="text-[11px] block font-semibold">Quẹt Thẻ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPayMethod('split');
                          const total = Math.round(Number(payingTicket.finalAmount || 0));
                          const half = Math.floor(total / 2);
                          setPaySplitCash(String(half));
                          setPaySplitBank(String(total - half));
                        }}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${payMethod === 'split'
                          ? 'bg-amber-500/15 border-[#d4af37] text-[#9a741e] dark:text-[#d4af37] shadow-sm'
                          : 'bg-slate-50 dark:bg-black/40 border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <FontAwesomeIcon icon={faRightLeft} className="block mx-auto mb-1 text-sm" />
                        <span className="text-[11px] block font-semibold">TM + CK</span>
                      </button>
                    </div>

                    {payMethod === 'split' && (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-amber-500/5 border border-[#d4af37]/30">
                        <div>
                          <label className="text-[11px] text-slate-600 dark:text-stone-300 block mb-1">
                            Tiền mặt (₫):
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={paySplitCash}
                            onChange={(e) => {
                              const total = Math.round(Number(payingTicket.finalAmount || 0));
                              const cash = Math.max(0, Number(e.target.value) || 0);
                              setPaySplitCash(String(cash));
                              setPaySplitBank(String(Math.max(0, total - cash)));
                            }}
                            className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-[#d4af37]"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-600 dark:text-stone-300 block mb-1">
                            Chuyển khoản (₫):
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={paySplitBank}
                            onChange={(e) => {
                              const total = Math.round(Number(payingTicket.finalAmount || 0));
                              const bank = Math.max(0, Number(e.target.value) || 0);
                              setPaySplitBank(String(bank));
                              setPaySplitCash(String(Math.max(0, total - bank)));
                            }}
                            className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-sky-400"
                          />
                        </div>
                      </div>
                    )}

                    <div className="p-2.5 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/25 text-[11px] text-[#9a741e] dark:text-[#d4af37] flex items-center gap-2">
                      <FontAwesomeIcon icon={faCoins} className="text-xs shrink-0" />
                      <span>
                        Dòng tiền {formatVND(payingTicket.finalAmount)} sẽ được quyết toán và ghi nhận vào hệ thống thu ngân.
                      </span>
                    </div>

                    {!isShiftReady && (
                      <ShiftGuardBanner
                        shiftBlockReason={shiftBlockReason}
                        onRefresh={refreshShift}
                      />
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs">
                    Phiếu này được bảo hành miễn phí 100%. Bàn giao máy cho khách với số tiền 0 ₫ mà không cần thu tiền.
                  </div>
                )}

                {/* Tùy chọn bàn giao máy ngay hoặc chỉ thu tiền trước */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      Hoàn tất & Bàn giao máy cho khách
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-stone-400 font-light block">
                      {payCompleteAndDeliver
                        ? 'Chuyển tiến trình sang "4. Đã Bàn Giao Khách" & ghi nhận ngày bàn giao.'
                        : 'Khách thanh toán trước. Giữ nguyên tiến trình hiện tại để thợ tiếp tục xử lý.'}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={payCompleteAndDeliver}
                      onChange={(e) => setPayCompleteAndDeliver(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Ghi Chú Quyết Toán:</label>
                  <input
                    type="text"
                    placeholder="Ghi chú bàn giao phụ kiện, dặn dò bảo dưỡng..."
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setPayingTicket(null)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPay || (Number(payingTicket.finalAmount) > 0 && !isShiftReady)}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center gap-2"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {submittingPay
                      ? 'Đang quyết toán...'
                      : payCompleteAndDeliver
                      ? 'Xác Nhận Thu Tiền & Giao Máy'
                      : 'Xác Nhận Thu Tiền (Giữ Tiến Trình)'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}


        {/* =========================================================================
            MODAL 3: CẬP NHẬT TIẾN TRÌNH KỸ THUẬT (STATUS MODAL)
        ========================================================================= */}
        {updatingTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase flex items-center gap-2">
                  <FontAwesomeIcon icon={faPenToSquare} className="text-sky-400" />
                  Cập Nhật Tiến Trình #{updatingTicket.ticketCode}
                </h3>
                <button onClick={() => setUpdatingTicket(null)} className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white">
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Trạng Thái Tiến Trình Cỗ Máy:</label>
                  <select
                    value={statusForm.status}
                    onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white"
                  >
                    <option value="received">1. Mới tiếp nhận máy tại salon (received)</option>
                    <option value="repairing">2. Đang sửa chữa / bảo dưỡng (repairing)</option>
                    <option value="ready_for_pickup">3. Đã sửa xong & Bàn giao ra quầy thu ngân (ready_for_pickup)</option>
                    {canCollectMoney && (
                      <option value="completed">4. Đã bàn giao tận tay khách hàng (completed)</option>
                    )}
                    <option value="cancelled">Hủy phiếu / Khách từ chối (cancelled)</option>
                  </select>
                </div>

                {updatingTicket.technician && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-stone-400">Kỹ thuật viên phụ trách:</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faUserTie} className="text-[10px]" />
                      <span>{updatingTicket.technician.name} ({updatingTicket.technician.staffCode})</span>
                    </span>
                  </div>
                )}

                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1">Ghi Chú Kỹ Thuật:</label>
                  <textarea
                    rows={3}
                    placeholder="Ghi chú sai số máy đo được, linh kiện đã thay..."
                    value={statusForm.note}
                    onChange={(e) => setStatusForm({ ...statusForm, note: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] rounded-lg text-white"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setUpdatingTicket(null)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg text-slate-600 dark:text-stone-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingStatus}
                    className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-slate-900 dark:text-white font-semibold rounded-lg disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {submittingStatus ? 'Đang lưu...' : 'Lưu Thay Đổi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 4: XEM CHI TIẾT BIÊN NHẬN DỊCH VỤ (DETAIL MODAL)
        ========================================================================= */}
        {detailTicket && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-2xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faReceipt} className="text-[#9a741e] dark:text-[#d4af37]" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase">
                    Chi Tiết Biên Nhận #{detailTicket.ticketCode}
                  </h3>
                </div>
                <button onClick={() => setDetailTicket(null)} className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white">
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                {/* 2 cột tóm tắt */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06]">
                  <div className="space-y-1.5">
                    <span className="text-slate-600 dark:text-stone-400 uppercase text-[10px] tracking-wider block font-bold">
                      Thông Tin Khách Hàng
                    </span>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{detailTicket.customerName}</div>
                    <div className="font-mono text-slate-600 dark:text-stone-300">{detailTicket.customerPhone}</div>
                    <div className="text-[11px] text-slate-600 dark:text-stone-400">Ngày tiếp nhận: {formatDate(detailTicket.receivedDate)}</div>
                    {detailTicket.appointmentDate && (
                      <div className="text-[11px] text-sky-400">Hẹn trả máy: {formatDate(detailTicket.appointmentDate)}</div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-slate-600 dark:text-stone-400 uppercase text-[10px] tracking-wider block font-bold">
                      Thông Tin Cỗ Máy
                    </span>
                    <div className="text-sm font-semibold text-slate-900 dark:text-stone-200">
                      {detailTicket.isExternalWatch
                        ? `${detailTicket.externalBrand} ${detailTicket.externalModel}`
                        : detailTicket.serialNumber?.variant?.product?.name || 'Đồng hồ chính hãng'}
                    </div>
                    <div className="font-mono text-[#9a741e] dark:text-[#d4af37]">
                      Số Serial:{' '}
                      {detailTicket.isExternalWatch
                        ? detailTicket.externalSerial || 'Không rõ'
                        : detailTicket.serialNumber?.serialNumber}
                    </div>
                    {detailTicket.visualConditionDescription && (
                      <div className="text-[11px] text-slate-600 dark:text-stone-400">
                        Ngoại quan: {detailTicket.visualConditionDescription}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bảng Kê Chi Tiết Hạng Mục */}
                <div>
                  <span className="text-slate-600 dark:text-stone-400 uppercase text-[10px] tracking-wider block font-bold mb-2">
                    Bảng Kê Chi Tiết Công Việc & Linh Kiện
                  </span>
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/80 dark:bg-[#0c1611]/80 border-b border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-400 text-[10px] uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Hạng Mục Kỹ Thuật</th>
                          <th className="py-2.5 px-3">Phân Loại</th>
                          <th className="py-2.5 px-3 text-right">Đơn Giá</th>
                          <th className="py-2.5 px-3 text-right">Miễn Phí BH</th>
                          <th className="py-2.5 px-3 text-right">Thành Tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                        {detailTicket.items?.map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{it.serviceName}</td>
                            <td className="py-2.5 px-3">
                              {it.itemType === 'warranty' ? (
                                <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold">🛡️ Bảo Hành</span>
                              ) : (
                                <span className="text-sky-700 dark:text-sky-300">🔧 Dịch Vụ</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-stone-300">
                              {formatVND(it.price)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                              {Number(it.warrantyCoverage) > 0 ? `- ${formatVND(it.warrantyCoverage)}` : '0 ₫'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                              {formatVND(it.finalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Tổng Tiền */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.08] flex justify-between items-center text-xs">
                  <div>
                    <span className="text-slate-600 dark:text-stone-400">Trạng thái thanh toán: </span>
                    <strong
                      className={detailTicket.paymentStatus === 'paid' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}
                    >
                      {detailTicket.paymentStatus === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'}
                    </strong>
                    {detailTicket.paidAt && (
                      <span className="text-slate-500 dark:text-stone-500 font-mono text-[10px] ml-2">
                        ({new Date(detailTicket.paidAt).toLocaleTimeString('vi-VN')} {formatDate(detailTicket.paidAt)})
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600 dark:text-stone-400">Số tiền khách thanh toán: </span>
                    <strong className="text-base text-[#9a741e] dark:text-[#d4af37] font-mono font-bold ml-1">
                      {formatVND(detailTicket.finalAmount)}
                    </strong>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <FontAwesomeIcon icon={faPrint} />
                    <span>In Biên Nhận Tiếp Nhận (A4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTicket(null)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 rounded-xl text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {vnpayModalData && (
        <PosVnpayModal
          isOpen={vnpayModalData.isOpen}
          title={vnpayModalData.title}
          subtitle={vnpayModalData.subtitle}
          amount={vnpayModalData.amount}
          paymentUrl={vnpayModalData.paymentUrl}
          txnRef={vnpayModalData.txnRef}
          onSuccess={(txnRef) => executePayTicket(txnRef)}
          onClose={() => setVnpayModalData(null)}
        />
      )}
    </AdminShell>
  );
}

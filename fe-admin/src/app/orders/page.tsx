'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faReceipt,
  faPlus,
  faArrowRight,
  faDownload,
  faMagnifyingGlass,
  faUser,
  faUserPlus,
  faCheck,
  faCircleCheck,
  faClock,
  faTruckFast,
  faMoneyBillWave,
  faBuildingColumns,
  faCreditCard,
  faTicket,
  faCashRegister,
  faCoins,
  faXmark,
  faEye,
  faPrint,
  faArrowsRotate,
  faCrown,
  faPhone,
  faLocationDot,
  faEnvelope,
  faTrashCan,
  faFilter,
  faStore,
  faGlobe,
  faBarcode,
  faQrcode,
  faTriangleExclamation,
  faShieldHalved,
  faRotate,
  faBox,
  faTruck,
  faBan,
  faSpinner,
  faCheckDouble,
  faCircleXmark,
  faCircleExclamation,
  faPenToSquare,
  faLock,
  faWrench,
  faBoxArchive,
  faRotateLeft,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { hasPermission } from '@/utils/permissions';
import { isValidVietnamPhone, normalizeVietnamPhone } from '@/utils/phoneValidator';

// =========================================================================
// INTERFACES FOR REAL DATABASE MODELS
// =========================================================================

interface OrderItemData {
  id: number;
  variantId: number;
  giaSanPhamTaiLucDo: number;
  quantity: number;
  variant?: {
    id: number;
    sku?: string;
    price: number;
    color?: string;
    product?: {
      id: number;
      name: string;
      slug?: string;
      imageUrl?: string;
    };
  };
  serials?: Array<{
    id: number;
    serialNumber: string;
    status: string;
    location?: string;
    OrderItemSerial?: {
      id?: number;
      warehouseStaffId?: number | null;
      saleConfirmedReceived?: boolean;
      handoverToSaleAt?: string | null;
    };
  }>;
}

interface OrderVoucherData {
  id: number;
  discountAmount: number;
  voucher?: {
    id: number;
    code: string;
    discountType: string;
    discountValue: number;
    applicableChannel: string;
  };
}

interface PaymentTransactionData {
  id: number;
  amount: number;
  paymentMethod: string;
  transactionType: string;
  status: string;
}

interface RealOrder {
  id: number;
  orderCode: string;
  banOnlineHoacOffline: 'online' | 'offline';
  userId: number | null;
  saleStaffId: number | null;
  shiftId: number | null;
  tongTienBanDau: number;
  tongTienDonHang: number;
  paymentMethod: string;
  paymentStatus: 'paid' | 'unpaid' | 'partially_paid' | 'refunded';
  orderStatus: 'pending' | 'confirmed' | 'packing' | 'shipping' | 'completed' | 'cancelled' | 'returned';
  createdAt: string;
  user?: {
    id: number;
    name: string;
    phone?: string;
    email?: string;
    tier?: {
      id: number;
      name: string;
      minSpending?: number;
      discountPercent?: number;
    };
    totalSpending?: number;
  };
  address?: {
    id: number;
    receiverName?: string;
    phone?: string;
    address?: string;
  };
  shipment?: {
    id: number;
    tenHangGiao?: string;
    trackingCode?: string;
    shippingFee?: number;
    status?: string;
    note?: string;
  };
  items?: OrderItemData[];
  orderVouchers?: OrderVoucherData[];
  paymentTransactions?: PaymentTransactionData[];
  warranties?: Array<{
    id: number;
    cardCode: string;
    status: string;
    startDate?: string;
    ngayHetBaoHanh?: string;
    activatedAt?: string;
  }>;
  saleStaff?: {
    id: number;
    name: string;
    staffCode?: string;
  };
  shift?: {
    id: number;
    status: string;
    tienGiaoDauCa: number;
  };
}

interface ProductVariantItem {
  id: number;
  sku?: string;
  price: number;
  stock?: number;
  color?: string;
  material?: string;
}

interface ProductItem {
  id: number;
  name: string;
  slug?: string;
  basePrice: number;
  imageUrl?: string;
  variants?: ProductVariantItem[];
}

interface CustomerItem {
  id: number;
  name: string;
  phone?: string;
  email?: string;
  tier?: {
    id: number;
    name: string;
    discountPercent?: number;
  };
  totalSpending?: number;
}

interface SuggestedVoucher {
  id: number;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderValue?: number;
  applicableChannel: string;
}

interface CartItemRow {
  variantId: number;
  productName: string;
  variantDetail: string;
  price: number;
  quantity: number;
  serialId?: number;
  serialNumber?: string;
  handoverStatus?: 'none' | 'requested' | 'warehouse_delivered' | 'sale_confirmed' | 'rejected';
  handoverNote?: string;
  warehouseStaffName?: string;
}

const formatVND = (amount: number | string | null | undefined) => {
  if (amount === null || amount === undefined) return '0 ₫';
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return isNaN(num) ? '0 ₫' : `${num.toLocaleString('vi-VN')} ₫`;
};

const formatOrderDateTime = (dateStr: string | null | undefined) => {
  if (!dateStr) return '';
  try {
    const [datePart, timePart] = dateStr.split('T');
    if (!datePart) return dateStr;
    const [year, month, day] = datePart.split('-');
    const timeOnly = timePart ? timePart.split('.')[0] : '';
    if (day && month && year) {
      return `${timeOnly ? timeOnly + ' ' : ''}${day}/${month}/${year}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
};

export default function OrdersPage() {
  const { admin } = useAdminAuth();
  const canManageShipments = hasPermission(admin, 'SHIPMENTS_MANAGE');
  const canCreateOrder = hasPermission(admin, 'ORDERS_CREATE');

  // State: Orders List & Statistics
  const [orders, setOrders] = useState<RealOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<string>('ALL');
  const [filterChannel, setFilterChannel] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [todayStr, setTodayStr] = useState<string>('');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  // Cancel Modal State
  const [cancellingOrder, setCancellingOrder] = useState<RealOrder | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('Khách hàng đổi ý / Hủy theo yêu cầu');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState<boolean>(false);

  // Shipment Modal State
  const [shipmentOrder, setShipmentOrder] = useState<RealOrder | null>(null);
  const [shipmentCarrier, setShipmentCarrier] = useState<string>('Giao Hàng Nhanh (GHN Express)');
  const [shipmentTrackingCode, setShipmentTrackingCode] = useState<string>('');
  const [shipmentFee, setShipmentFee] = useState<number>(0);
  const [shipmentNote, setShipmentNote] = useState<string>('');
  const [isSubmittingShipment, setIsSubmittingShipment] = useState<boolean>(false);

  // Print Invoice State
  const [orderForPrint, setOrderForPrint] = useState<RealOrder | null>(null);

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Warehouse Packing & GHN Dispatch Modal State
  const [packingModalOrder, setPackingModalOrder] = useState<RealOrder | null>(null);
  const [selectedPackingSerials, setSelectedPackingSerials] = useState<{ [slotKey: string]: number }>({});
  const [variantAvailableSerials, setVariantAvailableSerials] = useState<{ [variantId: number]: any[] }>({});
  const [loadingPackingSerials, setLoadingPackingSerials] = useState<boolean>(false);
  const [isSubmittingPack, setIsSubmittingPack] = useState<boolean>(false);
  const [submittingSlotKey, setSubmittingSlotKey] = useState<string | null>(null);
  const [editingSlots, setEditingSlots] = useState<{ [slotKey: string]: boolean }>({});
  const [isFinalizingPack, setIsFinalizingPack] = useState<boolean>(false);
  const [isDispatchingGHN, setIsDispatchingGHN] = useState<boolean>(false);

  // State: View Order Detail Modal
  const [selectedOrderForView, setSelectedOrderForView] = useState<RealOrder | null>(null);

  // State: POS Create Order Modal
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const [activeShift, setActiveShift] = useState<any>(null);
  const [showNoShiftAlertModal, setShowNoShiftAlertModal] = useState<boolean>(false);
  const [shiftAlertReason, setShiftAlertReason] = useState<'no_shift' | 'pending_confirmation' | 'discrepancy'>('no_shift');
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);

  // POS State: Customer Selection
  const [customerSearchKeyword, setCustomerSearchKeyword] = useState<string>('');
  const [customerSearchResults, setCustomerSearchResults] = useState<CustomerItem[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerItem | null>(null);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState<boolean>(false);

  // POS State: Quick Create Customer Modal
  const [isQuickCustomerModalOpen, setIsQuickCustomerModalOpen] = useState<boolean>(false);
  const [quickName, setQuickName] = useState<string>('');
  const [quickPhone, setQuickPhone] = useState<string>('');
  const [quickEmail, setQuickEmail] = useState<string>('');
  const [quickAddress, setQuickAddress] = useState<string>('');
  const [quickCustomerSubmitting, setQuickCustomerSubmitting] = useState<boolean>(false);

  // POS State: Products & Cart Items
  const [availableProducts, setAvailableProducts] = useState<ProductItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [itemQuantity, setItemQuantity] = useState<number>(1);
  const [cartItems, setCartItems] = useState<CartItemRow[]>([]);
  const [posReturnedTracker, setPosReturnedTracker] = useState<
    Array<{ serialId: number; serialNumber: string; productName: string; returnedToWarehouse: boolean }>
  >([]);

  // POS State: Serial Selection & Live Verification
  const [availableSerialsForVariant, setAvailableSerialsForVariant] = useState<any[]>([]);
  const [selectedSerialId, setSelectedSerialId] = useState<string>('');
  const [loadingSerials, setLoadingSerials] = useState<boolean>(false);

  // POS State: Vouchers
  const [suggestedVouchers, setSuggestedVouchers] = useState<SuggestedVoucher[]>([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState<number | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // POS State: Payment & Split
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'split'>('cash');
  const [splitCashAmount, setSplitCashAmount] = useState<string>('');
  const [splitBankAmount, setSplitBankAmount] = useState<string>('');

  // POS State: VNPay Payment Waiting Modal & Polling
  const [posVnpayModalOpen, setPosVnpayModalOpen] = useState<boolean>(false);
  const [posPendingOrder, setPosPendingOrder] = useState<any>(null);
  const [posVnpayPaymentUrl, setPosVnpayPaymentUrl] = useState<string>('');
  const [posVnpayPaidInfo, setPosVnpayPaidInfo] = useState<any>(null);
  const [isCompletingPosOrder, setIsCompletingPosOrder] = useState<boolean>(false);

  // 1. Fetch Real Orders from Database
  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/orders', {
        params: { limit: 100 },
      });
      const data = res.data?.data || [];
      setOrders(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Lỗi tải danh sách đơn hàng:', err);
    } finally {
      setLoading(false);
    }
  };

  // 2. Fetch Active Shift
  const fetchActiveShift = async () => {
    try {
      const res = await apiClient.get('/shifts/current');
      const shiftObj = res.data?.data?.shift || (res.data?.data?.id ? res.data?.data : null);
      setActiveShift(shiftObj);
    } catch (err) {
      setActiveShift(null);
    }
  };

  // Guard mở POS: Bắt buộc phải có Ca Làm Việc đang mở và ĐÃ XÁC NHẬN TIỀN NHẬN CA (confirmed)
  const handleOpenPosModal = async () => {
    try {
      const res = await apiClient.get('/shifts/current');
      const currentShift = res.data?.data?.shift || (res.data?.data?.id ? res.data?.data : null);
      setActiveShift(currentShift);

      if (!currentShift) {
        setShiftAlertReason('no_shift');
        setShowNoShiftAlertModal(true);
        return;
      }

      if (currentShift.openingCashStatus !== 'confirmed') {
        setShiftAlertReason(currentShift.openingCashStatus === 'discrepancy' ? 'discrepancy' : 'pending_confirmation');
        setShowNoShiftAlertModal(true);
        return;
      }

      setIsPosModalOpen(true);
    } catch (err) {
      setActiveShift(null);
      setShiftAlertReason('no_shift');
      setShowNoShiftAlertModal(true);
    }
  };

  // 3. Fetch Products for POS
  const fetchProducts = async () => {
    try {
      const res = await apiClient.get('/products', { params: { limit: 100 } });
      const data = res.data?.data || [];
      setAvailableProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Lỗi tải danh sách sản phẩm:', err);
    }
  };

  const toLocalDateStr = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  useEffect(() => {
    setTodayStr(toLocalDateStr(new Date()));
    fetchOrders();
    fetchActiveShift();
    fetchProducts();
  }, []);

  // Đồng bộ Realtime danh sách đơn hàng, ca trực & sản phẩm (không làm gián đoạn giỏ hàng POS / modal đang mở)
  useRealtimeSync(
    ['orders', 'inventory', 'shipments', 'shifts', 'returns'],
    (evt) => {
      if (['orders', 'shipments', 'returns'].includes(evt.topic)) {
        fetchOrders();
      }
      if (evt.topic === 'shifts') {
        fetchActiveShift();
      }
      if (evt.topic === 'inventory' || evt.topic === 'products') {
        fetchProducts();
      }
    },
    { debounceMs: 400 }
  );

  // Helper: Status Configs & Badges
  const getOrderStatusConfig = (status: string) => {
    switch (status) {
      case 'confirmed':
        return { label: 'Đã Duyệt Đơn', color: 'bg-sky-500/15 text-sky-400 border-sky-500/30' };
      case 'packing':
        return { label: 'Đang Đóng Gói', color: 'bg-purple-500/15 text-purple-400 border-purple-500/30' };
      case 'shipping':
        return { label: 'Đang Vận Chuyển', color: 'bg-blue-500/15 text-blue-400 border-blue-500/30' };
      case 'completed':
        return { label: 'Bàn Giao Hoàn Tất', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' };
      case 'cancelled':
        return { label: 'Đã Hủy Đơn', color: 'bg-red-500/15 text-red-400 border-red-500/30' };
      case 'returned':
        return { label: 'Đổi Trả Hàng', color: 'bg-orange-500/15 text-orange-400 border-orange-500/30' };
      default: // pending
        return { label: 'Chờ Tiếp Nhận', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' };
    }
  };

  const getPaymentStatusConfig = (status: string) => {
    switch (status) {
      case 'paid':
        return { label: 'Đã Thu Đủ Tiền', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' };
      case 'partially_paid':
        return { label: 'Thu Thiếu Một Phần', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' };
      case 'refunded':
        return { label: 'Đã Hoàn Tiền', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30' };
      default: // unpaid
        return { label: 'Chưa Thanh Toán', color: 'bg-stone-500/15 text-slate-600 dark:text-stone-300 border-stone-500/30' };
    }
  };

  const renderPaymentMethodBadge = (method: string) => {
    switch (method) {
      case 'cash':
        return (
          <span className="text-[#9a741e] dark:text-[#d4af37] font-mono text-[11px] inline-flex items-center gap-1">
            <FontAwesomeIcon icon={faMoneyBillWave} className="text-[10px]" />
            Tiền Mặt Két
          </span>
        );
      case 'vnpay':
        return (
          <span className="text-emerald-700 dark:text-emerald-400 font-mono text-[11px] inline-flex items-center gap-1 font-medium">
            <FontAwesomeIcon icon={faCreditCard} className="text-[10px]" />
            Cổng VNPay
          </span>
        );
      case 'bank_transfer':
        return (
          <span className="text-sky-400 font-mono text-[11px] inline-flex items-center gap-1">
            <FontAwesomeIcon icon={faBuildingColumns} className="text-[10px]" />
            Chuyển Khoản Ngân Hàng
          </span>
        );
      case 'cod':
        return (
          <span className="text-amber-700 dark:text-amber-400 font-mono text-[11px] inline-flex items-center gap-1">
            <FontAwesomeIcon icon={faTruck} className="text-[10px]" />
            COD Khi Nhận Hàng
          </span>
        );
      case 'credit_card':
        return (
          <span className="text-indigo-400 font-mono text-[11px] inline-flex items-center gap-1">
            <FontAwesomeIcon icon={faCreditCard} className="text-[10px]" />
            Thẻ Quốc Tế
          </span>
        );
      case 'mixed':
        return (
          <span className="text-purple-400 font-mono text-[11px] inline-flex items-center gap-1">
            <FontAwesomeIcon icon={faCoins} className="text-[10px]" />
            Hỗn Hợp (Split)
          </span>
        );
      default:
        return (
          <span className="text-slate-600 dark:text-stone-400 font-mono text-[11px] uppercase">
            {method}
          </span>
        );
    }
  };

  // Cập nhật trạng thái đơn hàng (orderStatus & tùy chọn paymentStatus)
  const handleUpdateOrderStatus = async (orderId: number, newOrderStatus: string, newPaymentStatus?: string) => {
    if ((newOrderStatus === 'packing' || newOrderStatus === 'shipping') && !canManageShipments) {
      alert('Thu ngân không có thẩm quyền đóng gói hoặc xuất vận chuyển. Khâu này do Bộ phận Kho phụ trách.');
      return;
    }
    setUpdatingOrderId(orderId);
    try {
      const payload: any = { orderStatus: newOrderStatus };
      if (newPaymentStatus) {
        payload.paymentStatus = newPaymentStatus;
      }
      const res = await apiClient.put(`/orders/${orderId}/status`, payload);
      if (res.data?.success) {
        const updated = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
        if (selectedOrderForView && selectedOrderForView.id === orderId) {
          setSelectedOrderForView((prev) => (prev ? { ...prev, ...updated } : null));
        }
        showToast(`✓ Đã chuyển trạng thái đơn #${orderId} sang "${getOrderStatusConfig(newOrderStatus).label}"`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái đơn hàng');
      if (err.response?.status === 404) {
        fetchOrders();
      }
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Cập nhật trạng thái thanh toán (paymentStatus)
  const handleUpdatePaymentStatus = async (orderId: number, newPaymentStatus: string) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await apiClient.put(`/orders/${orderId}/status`, { paymentStatus: newPaymentStatus });
      if (res.data?.success) {
        const updated = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
        if (selectedOrderForView && selectedOrderForView.id === orderId) {
          setSelectedOrderForView((prev) => (prev ? { ...prev, ...updated } : null));
        }
        showToast(`✓ Đã cập nhật thanh toán đơn #${orderId} sang "${getPaymentStatusConfig(newPaymentStatus).label}"`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái thanh toán');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Hủy đơn hàng kèm lý do
  const handleConfirmCancelOrder = async () => {
    if (!cancellingOrder) return;
    setIsSubmittingCancel(true);
    try {
      const res = await apiClient.post(`/orders/${cancellingOrder.id}/cancel`, {
        reason: cancelReason || 'Hủy theo yêu cầu của quản lý',
      });
      if (res.data?.success) {
        setOrders((prev) => prev.map((o) => (o.id === cancellingOrder.id ? { ...o, orderStatus: 'cancelled' } : o)));
        if (selectedOrderForView && selectedOrderForView.id === cancellingOrder.id) {
          setSelectedOrderForView((prev) => (prev ? { ...prev, orderStatus: 'cancelled' } : null));
        }
        setCancellingOrder(null);
        showToast(`✓ Đã hủy đơn hàng #${cancellingOrder.orderCode}`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi hủy đơn hàng');
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // Mở modal tạo/cập nhật vận đơn GHN
  const handleOpenShipmentModal = (order: RealOrder) => {
    if (!canManageShipments) {
      alert('Thu ngân không có quyền tạo hoặc cập nhật vận đơn GHN.');
      return;
    }
    setShipmentOrder(order);
    setShipmentCarrier(order.shipment?.tenHangGiao || 'Giao Hàng Nhanh (GHN Express)');
    setShipmentTrackingCode(order.shipment?.trackingCode || `GHN-LUX-${order.id}-${Math.floor(1000 + Math.random() * 9000)}`);
    setShipmentFee(Number(order.shipment?.shippingFee || 0));
    setShipmentNote(order.shipment?.note || 'Đồng hồ cao cấp kẹp chì bảo hiểm 100%');
  };

  // Lưu thông tin vận đơn
  const handleSaveShipment = async () => {
    if (!shipmentOrder) return;
    if (!shipmentTrackingCode.trim()) {
      alert('Vui lòng nhập mã vận đơn.');
      return;
    }
    setIsSubmittingShipment(true);
    try {
      const res = await apiClient.put(`/orders/${shipmentOrder.id}/shipment`, {
        tenHangGiao: shipmentCarrier,
        trackingCode: shipmentTrackingCode.trim(),
        shippingFee: shipmentFee,
        status: 'ready_to_pick',
        note: shipmentNote,
      });

      if (res.data?.success) {
        const shipmentData = res.data.data;
        let newStatus = shipmentOrder.orderStatus;
        if (shipmentOrder.orderStatus === 'pending' || shipmentOrder.orderStatus === 'confirmed' || shipmentOrder.orderStatus === 'packing') {
          newStatus = 'shipping';
        }
        setOrders((prev) =>
          prev.map((o) =>
            o.id === shipmentOrder.id
              ? { ...o, shipment: shipmentData, orderStatus: newStatus }
              : o
          )
        );
        if (selectedOrderForView && selectedOrderForView.id === shipmentOrder.id) {
          setSelectedOrderForView((prev) =>
            prev ? { ...prev, shipment: shipmentData, orderStatus: newStatus } : null
          );
        }
        setShipmentOrder(null);
        showToast(`✓ Đã lưu vận đơn ${shipmentTrackingCode.trim()} thành công!`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu thông tin vận đơn');
    } finally {
      setIsSubmittingShipment(false);
    }
  };

  // In hóa đơn
  const handlePrint = (order: RealOrder) => {
    setOrderForPrint(order);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  // Mở modal xem toàn bộ thông tin chi tiết đơn hàng (bao gồm toàn bộ sản phẩm và số Seri)
  const handleViewOrderDetail = async (order: RealOrder) => {
    setSelectedOrderForView(order);
    try {
      const res = await apiClient.get(`/orders/${order.id}`);
      if (res.data?.success && res.data?.data) {
        setSelectedOrderForView(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết đơn hàng:', err);
    }
  };

  // Mở modal Đóng gói Seri & Xuất GHN cho kho
  const handleOpenPackingModal = async (order: RealOrder) => {
    if (!canManageShipments) {
      alert('Thu ngân không có quyền đóng gói đơn hàng. Chức năng này do Bộ phận Kho phụ trách.');
      return;
    }
    setPackingModalOrder(order);
    setLoadingPackingSerials(true);
    setEditingSlots({});
    setSubmittingSlotKey(null);
    const initialSerials: { [slotKey: string]: number } = {};
    const serialsMap: { [variantId: number]: any[] } = {};

    try {
      for (const item of order.items || []) {
        const qty = item.quantity || 1;
        for (let slotIndex = 0; slotIndex < qty; slotIndex++) {
          const slotKey = `${item.id}_${slotIndex}`;
          if (item.serials && item.serials[slotIndex]) {
            initialSerials[slotKey] = item.serials[slotIndex].id;
          }
        }
        if (!serialsMap[item.variantId]) {
          const res = await apiClient.get(`/serials/available-by-variant/${item.variantId}`);
          serialsMap[item.variantId] = res.data?.data || [];
        }
      }
      setSelectedPackingSerials(initialSerials);
      setVariantAvailableSerials(serialsMap);
    } catch (err) {
      console.error('Lỗi khi tải danh sách Serial cho đơn hàng:', err);
    } finally {
      setLoadingPackingSerials(false);
    }
  };

  // Xác nhận đối chiếu số Seri cho 1 chiếc máy đơn lẻ
  const handleConfirmSinglePiece = async (item: OrderItemData, slotIndex: number, currentSerialId: number | null) => {
    if (!packingModalOrder) return;
    const slotKey = `${item.id}_${slotIndex}`;
    const selectedSerialId = selectedPackingSerials[slotKey] || currentSerialId;

    if (!selectedSerialId) {
      alert(`Vui lòng chọn số Seri cho Chiếc #${slotIndex + 1} trước khi bấm xác nhận.`);
      return;
    }

    // Kiểm tra không được chọn trùng với slot khác
    const duplicateSlot = Object.entries(selectedPackingSerials).find(
      ([k, v]) => k !== slotKey && Number(v) === Number(selectedSerialId)
    );
    if (duplicateSlot) {
      alert('Mã số Serial này đã được gán cho một chiếc khác trong đơn hàng. Mỗi cỗ máy bắt buộc phải có 1 mã số Serial riêng biệt!');
      return;
    }

    setSubmittingSlotKey(slotKey);
    try {
      const res = await apiClient.post(`/orders/${packingModalOrder.id}/confirm-single-serial`, {
        orderItemId: item.id,
        serialId: Number(selectedSerialId),
        oldSerialId: currentSerialId && Number(currentSerialId) !== Number(selectedSerialId) ? currentSerialId : undefined,
      });

      if (res.data?.success) {
        const updated = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === packingModalOrder.id ? { ...o, ...updated } : o)));
        setPackingModalOrder(updated);

        // Đóng chế độ sửa của slot này
        setEditingSlots((prev) => ({ ...prev, [slotKey]: false }));

        // Cập nhật lại initialSerials từ updated order
        const reloadedSerials: { [k: string]: number } = {};
        for (const it of updated.items || []) {
          const qty = it.quantity || 1;
          for (let sIdx = 0; sIdx < qty; sIdx++) {
            const k = `${it.id}_${sIdx}`;
            if (it.serials && it.serials[sIdx]) {
              reloadedSerials[k] = it.serials[sIdx].id;
            }
          }
        }
        setSelectedPackingSerials(reloadedSerials);

        if (selectedOrderForView && selectedOrderForView.id === packingModalOrder.id) {
          setSelectedOrderForView(updated);
        }
        showToast(`✓ Đã xác nhận chuẩn nắp lưng Chiếc #${slotIndex + 1}!`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xác nhận số Seri cho cỗ máy này');
    } finally {
      setSubmittingSlotKey(null);
    }
  };

  // Xác nhận tổng kết niêm phong toàn bộ đơn hàng trước khi đẩy sang GHN
  const handleFinalizePacking = async () => {
    if (!packingModalOrder) return;

    const totalOrderUnits = packingModalOrder.items?.reduce((acc, itm) => acc + (itm.quantity || 1), 0) || 0;
    let confirmedCount = 0;
    for (const itm of packingModalOrder.items || []) {
      for (const s of itm.serials || []) {
        if (s.status === 'sold' || (s as any).OrderItemSerial?.saleConfirmedReceived) {
          confirmedCount++;
        }
      }
    }

    if (confirmedCount < totalOrderUnits) {
      alert(`Đơn hàng yêu cầu ${totalOrderUnits} cỗ máy nhưng hiện mới chỉ đối chiếu xong ${confirmedCount}/${totalOrderUnits} chiếc. Vui lòng bấm "Xác Nhận" cho từng chiếc trước khi tổng kết.`);
      return;
    }

    setIsFinalizingPack(true);
    try {
      const res = await apiClient.post(`/orders/${packingModalOrder.id}/finalize-packing`);
      if (res.data?.success) {
        const updated = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === packingModalOrder.id ? { ...o, ...updated } : o)));
        setPackingModalOrder(updated);
        if (selectedOrderForView && selectedOrderForView.id === packingModalOrder.id) {
          setSelectedOrderForView(updated);
        }
        showToast(`✓ Hoàn tất tổng kết niêm phong ${confirmedCount}/${totalOrderUnits} cỗ máy đơn #${packingModalOrder.orderCode}!`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tổng kết niêm phong đơn hàng');
    } finally {
      setIsFinalizingPack(false);
    }
  };

  // Xuất đơn sang GHN Express 1-chạm (tự động đẩy thông tin địa chỉ & COD)
  const handleDispatchGHN = async (orderId: number) => {
    if (!canManageShipments) {
      alert('Thu ngân không có quyền xuất đơn sang GHN Express. Chức năng này do Bộ phận Kho phụ trách.');
      return;
    }
    setIsDispatchingGHN(true);
    try {
      const res = await apiClient.post(`/orders/${orderId}/dispatch-ghn`);
      if (res.data?.success) {
        const { order: updated, trackingCode } = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
        if (selectedOrderForView && selectedOrderForView.id === orderId) {
          setSelectedOrderForView(updated);
        }
        setPackingModalOrder(null);
        showToast(`🚀 Đã xuất đơn sang GHN Express! Mã vận đơn: ${trackingCode}`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xuất đơn sang GHN');
    } finally {
      setIsDispatchingGHN(false);
    }
  };

  // Customer search with debounce or manual trigger
  const handleSearchCustomers = async (keyword: string) => {
    setCustomerSearchKeyword(keyword);
    if (!keyword.trim()) {
      setCustomerSearchResults([]);
      return;
    }
    setIsSearchingCustomer(true);
    try {
      const res = await apiClient.get('/users/search', {
        params: { q: keyword.trim() },
      });
      setCustomerSearchResults(res.data?.data || []);
    } catch (err) {
      setCustomerSearchResults([]);
    } finally {
      setIsSearchingCustomer(false);
    }
  };

  // Quick Create Customer & Auto-select for Order
  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) {
      alert('Vui lòng nhập họ và tên khách hàng.');
      return;
    }
    if (!quickPhone.trim()) {
      alert('Vui lòng nhập số điện thoại khách hàng (được dùng làm mật khẩu đăng nhập mặc định).');
      return;
    }
    const cleanPhone = normalizeVietnamPhone(quickPhone);
    if (!isValidVietnamPhone(cleanPhone)) {
      alert('Số điện thoại không hợp lệ. Vui lòng nhập đúng 10 chữ số di động thật của Việt Nam (ví dụ: 0918888888).');
      return;
    }
    setQuickCustomerSubmitting(true);
    try {
      const res = await apiClient.post('/users/quick-create', {
        name: quickName.trim(),
        phone: cleanPhone,
        email: quickEmail.trim() || undefined,
        address: quickAddress.trim() || undefined,
      });

      const user = res.data?.data;
      if (user) {
        // TỰ ĐỘNG GÁN TÀI KHOẢN NÀY VÀO ĐƠN HÀNG ĐANG LẬP
        setSelectedCustomer(user);
        setIsQuickCustomerModalOpen(false);
        setQuickName('');
        setQuickPhone('');
        setQuickEmail('');
        setQuickAddress('');
        setCustomerSearchKeyword('');
        setCustomerSearchResults([]);
        alert(`✓ Đã tạo và chọn khách hàng: ${user.name} (${user.phone})!\nMật khẩu đăng nhập mặc định: ${user.phone}`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo nhanh khách hàng');
    } finally {
      setQuickCustomerSubmitting(false);
    }
  };

  // Tự động tải danh sách số Serial khả dụng khi chọn biến thể đồng hồ
  useEffect(() => {
    if (!selectedVariantId) {
      setAvailableSerialsForVariant([]);
      setSelectedSerialId('');
      return;
    }
    const fetchSerials = async () => {
      setLoadingSerials(true);
      try {
        const res = await apiClient.get(`/serials/available-by-variant/${selectedVariantId}`);
        const data = res.data?.data || [];
        setAvailableSerialsForVariant(data);
        if (data.length > 0) {
          setSelectedSerialId(String(data[0].id));
        } else {
          setSelectedSerialId('');
        }
      } catch (err) {
        console.error('Lỗi tải danh sách Serial:', err);
        setAvailableSerialsForVariant([]);
        setSelectedSerialId('');
      } finally {
        setLoadingSerials(false);
      }
    };
    fetchSerials();
  }, [selectedVariantId]);

  // Add Item to Cart (Kèm mã số Seri được chọn thủ công)
  const handleAddToCart = () => {
    if (!selectedProductId || !selectedVariantId) {
      alert('Vui lòng chọn mẫu đồng hồ và phiên bản.');
      return;
    }

    if (!selectedSerialId) {
      alert('Vui lòng chọn mã số Serial cụ thể của chiếc đồng hồ cần bán.');
      return;
    }

    if (cartItems.some((item) => item.serialId === Number(selectedSerialId))) {
      alert('Mã số Serial này đã được thêm vào đơn hàng.');
      return;
    }

    const prod = availableProducts.find((p) => String(p.id) === String(selectedProductId));
    const variant = prod?.variants?.find((v) => String(v.id) === String(selectedVariantId));
    const chosenSerial = availableSerialsForVariant.find((s) => String(s.id) === String(selectedSerialId));

    if (!prod || !variant || !chosenSerial) {
      alert('Thông tin sản phẩm hoặc số Serial không hợp lệ.');
      return;
    }

    const variantDetail = [variant.color, variant.material, variant.sku].filter(Boolean).join(' - ') || 'Bản Tiêu Chuẩn';
    const price = Number(variant.price || prod.basePrice || 0);

    setCartItems([
      ...cartItems,
      {
        variantId: variant.id,
        productName: prod.name,
        variantDetail,
        price,
        quantity: 1, // Mỗi chiếc đồng hồ gắn với 1 số Seri độc bản
        serialId: chosenSerial.id,
        serialNumber: chosenSerial.serialNumber,
        handoverStatus: chosenSerial.location === 'showroom' && chosenSerial.warehouseConfirmedAt ? 'warehouse_delivered' : 'none',
      },
    ]);

    // Bỏ chọn serial vừa thêm để tránh trùng
    setSelectedSerialId('');
  };

  // 1. Thu ngân quầy POS bấm "Yêu cầu kho đem hàng ra"
  const handleRequestWarehouseHandover = async (itemIdx: number) => {
    const item = cartItems[itemIdx];
    if (!item.serialId) return;
    try {
      await apiClient.post('/serials/pos-request-handover', { serialId: item.serialId });
      const updated = [...cartItems];
      updated[itemIdx].handoverStatus = 'requested';
      setCartItems(updated);
      alert(`✓ Đã gửi yêu cầu nhân viên kho đem đồng hồ Seri ${item.serialNumber} ra quầy!`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi gửi yêu cầu kho');
    }
  };

  // 2. Thu ngân bấm "Kiểm tra kho đã đưa ra chưa"
  const handleCheckWarehouseDeliveryStatus = async (itemIdx: number) => {
    const item = cartItems[itemIdx];
    if (!item.serialId) return;
    try {
      const res = await apiClient.get(`/serials/status/${item.serialId}`);
      const s = res.data?.data;
      if (s?.warehouseConfirmedAt && s?.location === 'showroom') {
        const updated = [...cartItems];
        updated[itemIdx].handoverStatus = 'warehouse_delivered';
        updated[itemIdx].warehouseStaffName = s?.warehouseStaff?.name;
        setCartItems(updated);
        alert(`📦 Kho đã mang đồng hồ ra quầy! Thu ngân vui lòng kiểm tra xem phải đúng số Seri #${item.serialNumber} chưa.`);
      } else {
        alert(`⏳ Kho đang chuẩn bị đồng hồ Seri ${item.serialNumber}. Nhân viên kho chưa bấm xác nhận đem ra. Vui lòng đợi trong giây lát...`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi kiểm tra trạng thái máy');
    }
  };

  // Tự động kiểm tra trạng thái bàn giao & thu hồi từ Kho mỗi 2.5 giây
  useEffect(() => {
    const hasRequested = cartItems.some((it) => it.handoverStatus === 'requested' && it.serialId);
    const hasPendingReturn = posReturnedTracker.some((r) => !r.returnedToWarehouse);
    if (!hasRequested && !hasPendingReturn) return;

    const intervalId = setInterval(async () => {
      if (hasRequested) {
        let hasChange = false;
        const nextCart = [...cartItems];

        for (let i = 0; i < nextCart.length; i++) {
          const it = nextCart[i];
          if (it.handoverStatus === 'requested' && it.serialId) {
            try {
              const res = await apiClient.get(`/serials/status/${it.serialId}`);
              const s = res.data?.data;
              if (s?.warehouseConfirmedAt && s?.location === 'showroom') {
                nextCart[i] = {
                  ...it,
                  handoverStatus: 'warehouse_delivered',
                  warehouseStaffName: s?.warehouseStaff?.name,
                };
                hasChange = true;
              }
            } catch (e) {
              // silent fail
            }
          }
        }

        if (hasChange) {
          setCartItems(nextCart);
        }
      }

      if (hasPendingReturn) {
        let retChange = false;
        const nextReturns = [...posReturnedTracker];
        for (let i = 0; i < nextReturns.length; i++) {
          const r = nextReturns[i];
          if (!r.returnedToWarehouse) {
            try {
              const res = await apiClient.get(`/serials/status/${r.serialId}`);
              const s = res.data?.data;
              if (s?.status === 'available' && s?.location === 'warehouse') {
                nextReturns[i] = { ...r, returnedToWarehouse: true };
                retChange = true;
              }
            } catch {
              // silent fail
            }
          }
        }
        if (retChange) {
          setPosReturnedTracker(nextReturns);
        }
      }
    }, 2500);

    return () => clearInterval(intervalId);
  }, [cartItems, posReturnedTracker]);

  // 3. Thu ngân kiểm tra thực tế: Nếu chưa đúng thì Báo sai, nếu đúng thì Confirm nhận đúng Seri
  const handleConfirmSerialMatch = async (itemIdx: number, isMatched: boolean) => {
    const item = cartItems[itemIdx];
    if (!item.serialId) return;

    let rejectReason = '';
    if (!isMatched) {
      const reason = window.prompt(`Nhập lý do báo sai Seri cho đồng hồ ${item.serialNumber}:`, 'Mã nắp lưng máy không khớp');
      if (reason === null) return;
      rejectReason = reason;
    }

    try {
      await apiClient.post('/serials/pos-sale-confirm', {
        serialId: item.serialId,
        isMatched,
        rejectReason,
      });

      const updated = [...cartItems];
      if (isMatched) {
        updated[itemIdx].handoverStatus = 'sale_confirmed';
        setCartItems(updated);
        alert(`✓ Đã xác nhận đúng số Seri #${item.serialNumber}! Khách xem ưng ý có thể tiến hành thanh toán.`);
      } else {
        updated[itemIdx].handoverStatus = 'rejected';
        setCartItems(updated);
        alert(`❌ Đã báo sai số Seri. Đồng hồ đã được hoàn về kho để nhân viên kho kiểm tra lại.`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xác nhận đối soát Seri');
    }
  };

  const handleRemoveFromCart = async (index: number) => {
    const item = cartItems[index];
    setCartItems(cartItems.filter((_, i) => i !== index));

    if (item?.serialId && item.handoverStatus && item.handoverStatus !== 'none' && item.handoverStatus !== 'rejected') {
      try {
        const res = await apiClient.post('/serials/pos-request-return', {
          serialId: item.serialId,
          reason: 'Khách đổi mẫu khác tại quầy POS',
        });
        if (res.data?.data?.requiresWarehouseConfirm) {
          setPosReturnedTracker((prev) => [
            {
              serialId: item.serialId!,
              serialNumber: item.serialNumber || `#${item.serialId}`,
              productName: item.productName,
              returnedToWarehouse: false,
            },
            ...prev.filter((r) => r.serialId !== item.serialId),
          ]);
        }
      } catch (err: any) {
        alert(err.response?.data?.message || 'Không thể gửi yêu cầu thu hồi Serial về kho');
      }
    }
  };

  // Calculate totals
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const [posTierInfo, setPosTierInfo] = useState<{ name: string; discountPercent: number } | null>(null);

  const tierDiscountPercent = posTierInfo?.discountPercent || 0;
  const tierDiscountAmount = tierDiscountPercent > 0 ? Math.round((subtotal * tierDiscountPercent) / 100) : 0;
  const amountAfterTier = Math.max(0, subtotal - tierDiscountAmount);

  // Auto-suggest Vouchers when customer or subtotal changes
  useEffect(() => {
    if (subtotal > 0) {
      apiClient
        .post('/vouchers/pos/suggest', {
          phone: selectedCustomer?.phone || '',
          subtotal,
        })
        .then((res) => {
          const vouchers: SuggestedVoucher[] = res.data?.data?.availableVouchers || res.data?.data?.eligibleVouchers || [];
          setSuggestedVouchers(vouchers);
          const customerTier = res.data?.data?.customer?.tier;
          const nextTierDiscountPct = Number(customerTier?.discountPercent || 0);
          if (customerTier && nextTierDiscountPct > 0) {
            setPosTierInfo({ name: customerTier.name, discountPercent: nextTierDiscountPct });
          } else {
            setPosTierInfo(null);
          }
          const nextTierAmt = nextTierDiscountPct > 0 ? Math.round((subtotal * nextTierDiscountPct) / 100) : 0;
          const nextAfterTier = Math.max(0, subtotal - nextTierAmt);
          if (selectedVoucherId) {
            const matched = vouchers.find((v) => v.id === selectedVoucherId);
            if (!matched || subtotal < Number(matched.minOrderValue || 0)) {
              setSelectedVoucherId(null);
              setDiscountAmount(0);
            } else {
              let disc = 0;
              if (matched.discountType === 'percent') {
                disc = (nextAfterTier * Number(matched.discountValue)) / 100;
                if (matched.maxDiscountAmount && Number(matched.maxDiscountAmount) > 0) {
                  disc = Math.min(disc, Number(matched.maxDiscountAmount));
                }
              } else {
                disc = Math.min(nextAfterTier, Number(matched.discountValue));
              }
              setDiscountAmount(Math.round(disc));
            }
          }
        })
        .catch(() => {
          setSuggestedVouchers([]);
          setSelectedVoucherId(null);
          setDiscountAmount(0);
          setPosTierInfo(null);
        });
    } else {
      setSuggestedVouchers([]);
      setSelectedVoucherId(null);
      setDiscountAmount(0);
      setPosTierInfo(null);
    }
  }, [selectedCustomer, subtotal, selectedVoucherId]);

  // Handle voucher selection
  const handleSelectVoucher = (v: SuggestedVoucher) => {
    if (selectedVoucherId === v.id) {
      setSelectedVoucherId(null);
      setDiscountAmount(0);
      return;
    }
    setSelectedVoucherId(v.id);
    let disc = 0;
    if (v.discountType === 'percent') {
      disc = (amountAfterTier * Number(v.discountValue)) / 100;
      if (v.maxDiscountAmount && Number(v.maxDiscountAmount) > 0) {
        disc = Math.min(disc, Number(v.maxDiscountAmount));
      }
    } else {
      disc = Math.min(amountAfterTier, Number(v.discountValue));
    }
    setDiscountAmount(Math.round(disc));
  };

  const finalTotal = Math.max(0, amountAfterTier - discountAmount);

  // Update split payment default values when total changes
  useEffect(() => {
    if (paymentMethod === 'split') {
      setSplitCashAmount(String(Math.floor(finalTotal / 2)));
      setSplitBankAmount(String(finalTotal - Math.floor(finalTotal / 2)));
    }
  }, [paymentMethod, finalTotal]);

  // Polling check VNPay Payment Status during POS waiting modal
  useEffect(() => {
    let timer: any = null;
    if (posVnpayModalOpen && posPendingOrder && !posVnpayPaidInfo) {
      timer = setInterval(async () => {
        try {
          const res = await apiClient.get(`/orders/${posPendingOrder.id}`);
          const ord = res.data?.data;
          if (
            ord &&
            (ord.paymentStatus === 'paid' ||
              (ord.paymentStatus === 'partially_paid' &&
                Array.isArray(ord.paymentTransactions) &&
                ord.paymentTransactions.some((t: any) => t.paymentMethod === 'vnpay')))
          ) {
            const tx =
              (ord.paymentTransactions && ord.paymentTransactions.find((t: any) => t.paymentMethod === 'vnpay')) ||
              (ord.paymentTransactions && ord.paymentTransactions[0]) || {
              referenceCode: `VNP_${Date.now()}`,
              amount: ord.tongTienDonHang,
              paymentMethod: 'vnpay',
              createdAt: new Date().toLocaleTimeString('vi-VN') + ' ' + new Date().toLocaleDateString('vi-VN'),
            };
            setPosVnpayPaidInfo(tx);
            showToast('🎉 Đã nhận được giao dịch chuyển khoản VNPay thành công!');
          }
        } catch (pollErr) {
          // ignore transient polling error
        }
      }, 2500);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [posVnpayModalOpen, posPendingOrder, posVnpayPaidInfo]);

  // Handle finalize POS Order after VNPay is confirmed paid
  const handleFinalizePosVnpayOrder = async () => {
    if (!posPendingOrder) return;
    setIsCompletingPosOrder(true);
    try {
      await handleUpdateOrderStatus(posPendingOrder.id, 'completed', 'paid');
      setPosVnpayModalOpen(false);
      setIsPosModalOpen(false);
      setCartItems([]);
      setSelectedCustomer(null);
      setSelectedVoucherId(null);
      setDiscountAmount(0);
      await fetchOrders();
      await fetchActiveShift();
      handlePrint(posPendingOrder);
      showToast('✓ Đã hoàn tất xuất đơn hàng POS và mở phiếu in hóa đơn!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi hoàn tất đơn hàng POS');
    } finally {
      setIsCompletingPosOrder(false);
    }
  };

  // Dev Test helper: Simulate VNPay payment success for POS
  const handleSimulatePosVnpaySuccess = async () => {
    if (!posPendingOrder) return;
    try {
      await apiClient.put(`/orders/${posPendingOrder.id}/status`, { paymentStatus: 'paid' });
      const vnpAmount = paymentMethod === 'split' ? Number(splitBankAmount) : finalTotal;
      setPosVnpayPaidInfo({
        referenceCode: `VNP_POS_${Date.now()}`,
        amount: vnpAmount,
        paymentMethod: 'vnpay',
        createdAt: new Date().toLocaleTimeString('vi-VN') + ' ' + new Date().toLocaleDateString('vi-VN'),
      });
      showToast('⚡ [DEV TEST] Đã giả lập thanh toán VNPay thành công!');
    } catch (err: any) {
      alert('Lỗi giả lập thanh toán: ' + (err.response?.data?.message || err.message));
    }
  };

  // Handle Submit Order
  const handleSubmitPOSOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) {
      alert('Không thể thanh toán: Hiện tại không có ca làm việc nào đang mở. Vui lòng mở ca trước.');
      setIsPosModalOpen(false);
      setShiftAlertReason('no_shift');
      setShowNoShiftAlertModal(true);
      return;
    }

    if (activeShift.openingCashStatus !== 'confirmed') {
      const msg = activeShift.openingCashStatus === 'discrepancy'
        ? 'Ca trực đang phát sinh lệch quỹ đầu ca chờ Quản lý phê duyệt giải trình.'
        : 'Ca trực chưa được xác nhận số tiền đếm được khi nhận ca.';
      alert(`Không thể thanh toán: ${msg} Vui lòng xác nhận quỹ két tại trang Ca Làm Việc trước.`);
      setIsPosModalOpen(false);
      setShiftAlertReason(activeShift.openingCashStatus === 'discrepancy' ? 'discrepancy' : 'pending_confirmation');
      setShowNoShiftAlertModal(true);
      return;
    }

    if (!selectedCustomer) {
      alert('Vui lòng chọn hoặc bấm Tạo Nhanh tài khoản khách hàng trước khi tạo đơn.');
      return;
    }

    if (cartItems.length === 0) {
      alert('Đơn hàng phải có ít nhất một đồng hồ.');
      return;
    }

    // 1. Kiểm tra đối soát số Seri thực tế trước khi nhận tiền
    const unverifiedItems = cartItems.filter(
      (item) => item.serialId && item.handoverStatus !== 'sale_confirmed'
    );
    if (unverifiedItems.length > 0) {
      alert(
        `Chưa thể thanh toán! Có ${unverifiedItems.length} sản phẩm chưa được kiểm tra xác nhận đúng số Seri thực tế.\n\nVui lòng yêu cầu kho đưa máy ra và Thu ngân bấm 'Xác nhận đúng Seri' sau khi đối chiếu nắp lưng máy.`
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const itemsPayload = cartItems.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
        price: item.price,
        serialIds: item.serialId ? [item.serialId] : [],
      }));

      const isVnpayOnline =
        finalTotal > 0 &&
        (paymentMethod === 'bank_transfer' ||
          (paymentMethod === 'split' && Number(splitBankAmount || 0) > 0));
      const vnpAmount =
        paymentMethod === 'bank_transfer'
          ? finalTotal
          : paymentMethod === 'split'
          ? Number(splitBankAmount || 0)
          : 0;

      let paymentsPayload = undefined;
      if (paymentMethod === 'split') {
        const cashPart = Number(splitCashAmount || 0);
        const bankPart = Number(splitBankAmount || 0);
        if (!Number.isFinite(cashPart) || !Number.isFinite(bankPart) || cashPart <= 0 || bankPart <= 0) {
          alert('Khi chọn thanh toán hỗn hợp, cả Tiền mặt và Chuyển khoản đều phải lớn hơn 0đ.');
          setSubmittingOrder(false);
          return;
        }
        if (cashPart + bankPart !== finalTotal) {
          alert(
            `Tổng tiền mặt (${formatVND(cashPart)}) + Chuyển khoản (${formatVND(bankPart)}) phải bằng tổng đơn (${formatVND(finalTotal)})`
          );
          setSubmittingOrder(false);
          return;
        }
        paymentsPayload = [
          { method: 'cash', amount: cashPart, note: 'Thu tiền mặt tại quầy' },
          { method: 'bank_transfer', amount: bankPart, note: 'Khách chuyển khoản ngân hàng tại quầy' },
        ];
      } else {
        paymentsPayload = [
          {
            method: paymentMethod,
            amount: finalTotal,
            note:
              paymentMethod === 'cash'
                ? 'Thu tiền mặt két'
                : 'Khách chuyển khoản ngân hàng tại quầy',
          },
        ];
      }

      // Tạo đơn hàng offline
      const res = await apiClient.post('/orders', {
        userId: selectedCustomer.id,
        receiverName: selectedCustomer.name,
        receiverPhone: selectedCustomer.phone || '',
        shippingAddress: 'Showroom BRU_WATCH - Số 119 Cao Xuân Dục, Phường Phú Định, Quận 8, TP.HCM',
        banOnlineHoacOffline: 'offline',
        items: itemsPayload,
        voucherId: selectedVoucherId || undefined,
        paymentMethod: paymentMethod === 'split' ? 'mixed' : paymentMethod,
        payments: paymentsPayload,
        shiftId: activeShift ? activeShift.id : undefined,
        orderStatus: isVnpayOnline ? 'pending' : 'completed',
        paymentStatus: isVnpayOnline ? 'unpaid' : 'paid',
      });

      const createdOrder = res.data?.data;

      // Nếu có phần thanh toán VNPay: Mở Modal thanh toán VNPay tại quầy & chờ khách trả tiền
      if (isVnpayOnline && createdOrder) {
        let paymentUrl = '';
        try {
          const vnpRes = await apiClient.post('/payment/vnpay/create-url', {
            orderId: createdOrder.id,
            amount: vnpAmount,
            bankCode: '',
            orderInfo: `Thanh toan POS don hang ${createdOrder.orderCode || createdOrder.id}`,
          });
          paymentUrl = vnpRes.data?.data?.paymentUrl || '';
        } catch (vnpErr: any) {
          console.warn('[POS VNPay URL Error]', vnpErr?.message);
          alert(vnpErr?.response?.data?.message || 'Không thể tạo liên kết VNPay Sandbox. Vui lòng kiểm tra server Backend.');
        }

        setPosPendingOrder(createdOrder);
        setPosVnpayPaymentUrl(paymentUrl);
        setPosVnpayPaidInfo(null);
        setPosVnpayModalOpen(true);
      } else {
        // Thanh toán tại quầy thành công ngay lập tức (Tiền mặt / Chuyển khoản / Hỗn hợp)
        const methodSummary =
          paymentMethod === 'cash'
            ? `Tiền mặt (${formatVND(finalTotal)}) đã ghi nhận vào két ca trực #${activeShift?.id}.`
            : paymentMethod === 'bank_transfer'
            ? `Chuyển khoản ngân hàng (${formatVND(finalTotal)}) đã được ghi nhận hoàn tất.`
            : `Hỗn hợp (Tiền mặt ${formatVND(Number(splitCashAmount || 0))} + Chuyển khoản ${formatVND(Number(splitBankAmount || 0))}) đã được ghi nhận vào ca #${activeShift?.id}.`;

        alert(
          `✓ ĐÃ THANH TOÁN VÀ XUẤT ĐƠN HÀNG TẠI QUẦY THÀNH CÔNG!\n\n` +
          `• Khách hàng: ${selectedCustomer.name} (${selectedCustomer.phone || 'SĐT'})\n` +
          `• ${methodSummary}\n` +
          `• Thẻ bảo hành điện tử chính hãng đã ĐƯỢC CẤP (CHỜ KÍCH HOẠT) cho tài khoản khách hàng.`
        );
        setIsPosModalOpen(false);
        setCartItems([]);
        setPosReturnedTracker([]);
        setSelectedCustomer(null);
        setSelectedVoucherId(null);
        setDiscountAmount(0);
        await fetchOrders();
        await fetchActiveShift();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo đơn hàng');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Filter Orders for Display
  const filteredOrders = orders.filter((ord) => {
    if (filterStatus !== 'ALL' && ord.orderStatus !== filterStatus) return false;
    if (filterPaymentStatus !== 'ALL' && ord.paymentStatus !== filterPaymentStatus) return false;
    if (filterChannel !== 'ALL' && ord.banOnlineHoacOffline !== filterChannel) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const codeMatch = ord.orderCode?.toLowerCase().includes(q);
      const custMatch = ord.user?.name?.toLowerCase().includes(q);
      const phoneMatch = ord.user?.phone?.includes(q);
      const trackingMatch = ord.shipment?.trackingCode?.toLowerCase().includes(q);
      if (!codeMatch && !custMatch && !phoneMatch && !trackingMatch) return false;
    }
    return true;
  });

  // Calculate Real Today Statistics (local timezone)
  const todayOrders = orders.filter((o) => {
    if (!todayStr || !o.createdAt) return false;
    return toLocalDateStr(new Date(o.createdAt)) === todayStr;
  });
  const todayRevenue = todayOrders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + Number(o.tongTienDonHang || 0), 0);

  return (
    <AdminShell
      title="Sổ Cái Quản Lý Đơn Hàng & POS Bán Lẻ"
      subtitle="Theo dõi toàn bộ đơn hàng thực tế tại boutique, đối soát dòng tiền két & bán hàng trực tiếp"
    >
      <div className="space-y-6">
        {/* =========================================================================
            HEADER ACTIONS & REAL TIME METRICS
        ========================================================================= */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-black/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 flex items-center justify-center">
              <FontAwesomeIcon icon={faReceipt} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 dark:text-stone-400">Doanh thu thanh toán hôm nay:</span>
                <span className="text-sm font-semibold text-[#9a741e] dark:text-[#d4af37] font-mono">
                  {formatVND(todayRevenue)}
                </span>
              </div>
              <span className="text-[11px] text-slate-600 dark:text-stone-400 font-light">
                {todayOrders.length} đơn phát sinh hôm nay • {orders.length} đơn trên toàn hệ thống
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {/* Live shift indicator badge (Chỉ hiển thị cho người có quyền bán hàng/trực ca) */}
            {canCreateOrder && (
              activeShift ? (
                activeShift.openingCashStatus === 'confirmed' ? (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                    <FontAwesomeIcon icon={faCashRegister} className="text-emerald-700 dark:text-emerald-400 text-[11px]" />
                    <span>Ca trực #{activeShift.id}: {activeShift.cashier?.name || 'Đang mở'}</span>
                  </span>
                ) : (
                  <Link
                    href="/shifts"
                    className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25 transition-all animate-pulse cursor-pointer"
                    title="Bấm để vào trang Ca trực đếm và xác nhận tiền nhận ca"
                  >
                    <FontAwesomeIcon icon={faTriangleExclamation} className="text-amber-700 dark:text-amber-400 text-[11px]" />
                    <span>Ca #{activeShift.id}: {activeShift.openingCashStatus === 'discrepancy' ? 'Lệch quỹ chờ duyệt' : 'Chờ xác nhận tiền nhận ca'}</span>
                  </Link>
                )
              ) : (
                <Link
                  href="/shifts"
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-medium bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 hover:bg-rose-500/20 transition-all cursor-pointer"
                  title="Chưa có ca làm việc, bấm để mở ca mới"
                >
                  <FontAwesomeIcon icon={faTriangleExclamation} className="text-rose-700 dark:text-rose-400 text-[11px]" />
                  <span>Chưa có ca làm việc</span>
                </Link>
              )
            )}

            <button
              onClick={() => {
                fetchOrders();
                fetchActiveShift();
              }}
              disabled={loading}
              className="px-3 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-xs text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.08] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <FontAwesomeIcon icon={faArrowsRotate} className={loading ? 'animate-spin' : ''} />
              Cập Nhật
            </button>

            {/* Nút Lập đơn POS chỉ hiển thị cho Thu ngân & Quản lý */}
            {canCreateOrder && (
              <>
                <Link
                  href="/warranties?tab=tickets&paymentStatus=unpaid"
                  className="px-3.5 py-2 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  title="Xem danh sách phiếu dịch vụ kỹ thuật thợ chuyển sang chờ thu tiền"
                >
                  <FontAwesomeIcon icon={faMoneyBillWave} />
                  <span>Thu Tiền Dịch Vụ Sửa Chữa</span>
                </Link>

                <button
                  onClick={handleOpenPosModal}
                  className="px-4 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer whitespace-nowrap"
                >
                  <FontAwesomeIcon icon={faPlus} />
                  Lập Đơn Mới Tại Quầy (POS)
                </button>
              </>
            )}
          </div>
        </div>

        {/* =========================================================================
            BẢNG DANH SÁCH ĐƠN HÀNG THỰC TẾ (REAL ORDERS TABLE)
        ========================================================================= */}
        <div className="luxury-card rounded-xl border border-slate-200 dark:border-white/[0.06] overflow-hidden bg-slate-50 dark:bg-black/40">
          {/* Header Controls & Filters */}
          <div className="p-4 border-b border-slate-200 dark:border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
                Sổ Cái Giao Dịch Đơn Hàng Thực Tế
              </h3>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Tìm mã đơn, tên, SĐT..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-48 sm:w-56 px-3 py-1.5 pl-8 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                />
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-stone-500 text-[11px]"
                />
              </div>

              {/* Order Status Tabs */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-black/40 p-1 rounded-lg border border-slate-200 dark:border-white/[0.06] text-[11px] overflow-x-auto max-w-full">
                {[
                  { id: 'ALL', label: 'Tất Cả Đơn' },
                  { id: 'pending', label: 'Chờ Xử Lý' },
                  { id: 'confirmed', label: 'Đã Duyệt' },
                  { id: 'packing', label: 'Đóng Gói' },
                  { id: 'shipping', label: 'Vận Chuyển' },
                  { id: 'completed', label: 'Hoàn Tất' },
                  { id: 'cancelled', label: 'Đã Hủy' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setFilterStatus(t.id)}
                    className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap ${
                      filterStatus === t.id
                        ? 'bg-[#d4af37] text-black font-semibold'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Payment Status Tabs */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-black/40 p-1 rounded-lg border border-slate-200 dark:border-white/[0.06] text-[11px] overflow-x-auto max-w-full">
                {[
                  { id: 'ALL', label: 'Tiền: Tất Cả' },
                  { id: 'paid', label: 'Đã Thu Đủ' },
                  { id: 'unpaid', label: 'Chưa Thu' },
                  { id: 'partially_paid', label: 'Thu Thiếu' },
                  { id: 'refunded', label: 'Hoàn Tiền' },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setFilterPaymentStatus(p.id)}
                    className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                      filterPaymentStatus === p.id
                        ? 'bg-amber-600/90 text-white font-medium'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Channel Tabs */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-black/40 p-1 rounded-lg border border-slate-200 dark:border-white/[0.06] text-[11px]">
                {[
                  { id: 'ALL', label: 'Toàn Kênh' },
                  { id: 'offline', label: 'Quầy POS' },
                  { id: 'online', label: 'Online' },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setFilterChannel(c.id)}
                    className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                      filterChannel === c.id
                        ? 'bg-emerald-600 text-white font-medium'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F0E9] dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/[0.06] text-slate-600 dark:text-stone-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Mã Đơn & Giờ Tạo</th>
                  <th className="py-3 px-4 whitespace-nowrap">Khách Hàng & VIP</th>
                  <th className="py-3 px-4 whitespace-nowrap">Đồng Hồ Đặt Mua</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kênh & Vận Chuyển</th>
                  <th className="py-3 px-4 whitespace-nowrap">Thanh Toán</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tổng Đơn Hàng</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng Thái</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Thao Tác Quản Lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-slate-500 dark:text-stone-500 whitespace-nowrap">
                      Đang tải danh sách đơn hàng thực tế...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-500 dark:text-stone-500 whitespace-nowrap">
                      <div className="space-y-3">
                        <div className="w-12 h-12 rounded-full bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.06] flex items-center justify-center mx-auto text-slate-600 dark:text-stone-400">
                          <FontAwesomeIcon icon={faReceipt} className="text-xl" />
                        </div>
                        <p className="text-slate-600 dark:text-stone-400 text-xs font-light">
                          Chưa có đơn hàng nào trong hệ thống.
                        </p>
                        <button
                          onClick={handleOpenPosModal}
                          className="px-4 py-1.5 bg-[#d4af37] text-black font-semibold rounded text-xs inline-flex items-center gap-1.5 hover:bg-[#c29f2f] cursor-pointer"
                        >
                          <FontAwesomeIcon icon={faPlus} />
                          Lập Đơn Đầu Tiên Tại Quầy
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const firstItem = order.items && order.items[0];
                    const itemCount = order.items?.length || 0;
                    return (
                      <tr key={order.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                        {/* Order Code & Date */}
                        <td className="py-3 px-4 whitespace-nowrap font-mono">
                          <button
                            type="button"
                            onClick={() => handleViewOrderDetail(order)}
                            className="text-[#9a741e] dark:text-[#d4af37] font-semibold hover:underline text-left cursor-pointer flex items-center gap-1.5"
                            title="Bấm để xem chi tiết đầy đủ thông tin & số Seri"
                          >
                            <span>{order.orderCode}</span>
                            <FontAwesomeIcon icon={faEye} className="text-[10px] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white" />
                          </button>
                          <div className="text-[10px] text-slate-600 dark:text-stone-400">
                            {formatOrderDateTime(order.createdAt)}
                          </div>
                        </td>

                        {/* Customer */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {order.user ? (
                            <div>
                              <div className="text-slate-900 dark:text-white font-medium flex items-center gap-1.5">
                                {order.user.name}
                                {order.user.tier && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                                    {order.user.tier.name}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                                {order.user.phone || order.user.email || 'Khách vãng lai'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-600 dark:text-stone-400 italic">Khách vãng lai tại quầy</span>
                          )}
                        </td>

                        {/* Toàn bộ danh sách sản phẩm & số Seri trong đơn */}
                        <td className="py-3 px-4">
                          <div className="space-y-2 min-w-[220px] max-w-sm">
                            {order.items && order.items.length > 0 ? (
                              order.items.map((it, itIdx) => (
                                <div key={it.id || itIdx} className="py-1 border-b border-slate-200 dark:border-white/[0.04] last:border-b-0">
                                  <div className="text-slate-900 dark:text-stone-200 font-medium text-xs flex items-center justify-between gap-2">
                                    <span className="truncate">{it.variant?.product?.name || `Sản phẩm #${it.variantId}`}</span>
                                    <span className="text-[#9a741e] dark:text-[#d4af37] font-mono text-[11px] font-bold shrink-0">x{it.quantity}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-600 dark:text-stone-400">
                                    {it.variant?.color || it.variant?.sku || 'Bản Tiêu Chuẩn'}
                                  </div>
                                  {/* Hiển thị toàn bộ số Seri máy của sản phẩm này */}
                                  {it.serials && it.serials.length > 0 && (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {it.serials.map((s: any) => (
                                        <span
                                          key={s.id}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-mono border ${
                                            s.status === 'sold'
                                              ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
                                              : 'bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                          }`}
                                          title={s.status === 'sold' ? 'Đã niêm phong xuất kho' : 'Seri hệ thống chỉ định (Giữ chỗ FIFO)'}
                                        >
                                          <FontAwesomeIcon icon={faBarcode} className="text-[8px] text-[#9a741e] dark:text-[#d4af37]" />
                                          {s.status === 'sold' ? '✓ ' : '🎯 '}#{s.serialNumber}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))
                            ) : (
                              <span className="text-slate-600 dark:text-stone-400 italic text-xs">Chưa có sản phẩm</span>
                            )}
                          </div>
                        </td>

                        {/* Channel & Shift */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {order.banOnlineHoacOffline === 'offline' ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                                <FontAwesomeIcon icon={faStore} className="text-[9px]" />
                                Quầy POS
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-sky-500/10 text-sky-400 border border-sky-500/20 inline-flex items-center gap-1">
                                <FontAwesomeIcon icon={faGlobe} className="text-[9px]" />
                                Online Web
                              </span>
                            )}
                            {order.shiftId && (
                              <span className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                                (Ca #{order.shiftId})
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Payment Method & Status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5">
                              {renderPaymentMethodBadge(order.paymentMethod)}
                            </div>
                            <div>
                              {(() => {
                                const payCfg = getPaymentStatusConfig(order.paymentStatus);
                                return (
                                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono border ${payCfg.color}`}>
                                    {payCfg.label}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </td>

                        {/* Total Amount */}
                        <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-slate-900 dark:text-white">
                          {formatVND(order.tongTienDonHang)}
                          {order.orderVouchers && order.orderVouchers.length > 0 && (
                            <div className="text-[9px] text-emerald-700 dark:text-emerald-400 font-normal">
                              (Đã giảm {formatVND(order.orderVouchers[0].discountAmount)})
                            </div>
                          )}
                        </td>

                        {/* Order Status Badge */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {(() => {
                            const statusCfg = getOrderStatusConfig(order.orderStatus);
                            return (
                              <span className={`inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium border ${statusCfg.color}`}>
                                <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5" />
                                {statusCfg.label}
                              </span>
                            );
                          })()}
                        </td>

                        {/* Action View & Quick Operations */}
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Quick Next Lifecycle Action */}
                            {order.orderStatus === 'pending' && admin?.position !== 'warehouse' && (
                              (() => {
                                const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(order.paymentMethod);
                                const isUnpaidPrepaid = isPrepaid && order.paymentStatus !== 'paid';

                                if (isUnpaidPrepaid) {
                                  return (
                                    <span
                                      className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px] font-mono inline-flex items-center gap-1.5 cursor-not-allowed select-none"
                                      title="Đơn hàng thanh toán trực tuyến nhưng khách chưa thanh toán hoặc đã hủy giao dịch. Tuyệt đối không duyệt xuất kho trước khi thanh toán thành công."
                                    >
                                      <FontAwesomeIcon icon={faLock} className="text-[10px]" />
                                      <span>Chờ Khách Trả Tiền</span>
                                    </span>
                                  );
                                }

                                return (
                                  <button
                                    onClick={() => handleUpdateOrderStatus(order.id, 'confirmed')}
                                    disabled={updatingOrderId === order.id}
                                    className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 border border-sky-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                    title="Duyệt đơn hàng trực tuyến này"
                                  >
                                    <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faCheck} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                    <span>Duyệt Đơn</span>
                                  </button>
                                );
                              })()
                            )}

                            {order.orderStatus === 'confirmed' && canManageShipments && (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'packing')}
                                disabled={updatingOrderId === order.id}
                                className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-400 border border-purple-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Chuyển sang khâu đóng gói niêm phong kẹp chì (Dành cho Thủ kho)"
                              >
                                <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faBox} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                <span>Đóng Gói</span>
                              </button>
                            )}

                            {order.orderStatus === 'packing' && canManageShipments && (
                              <button
                                onClick={() => handleOpenPackingModal(order)}
                                className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Đóng gói niêm phong số Seri và xuất sang bưu cục GHN Express (Dành cho Thủ kho)"
                              >
                                <FontAwesomeIcon icon={faBox} />
                                <span>Đóng Gói & Xuất GHN</span>
                              </button>
                            )}

                            {order.orderStatus === 'shipping' && admin?.position !== 'warehouse' && (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'completed', 'paid')}
                                disabled={updatingOrderId === order.id}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Xác nhận khách đã nhận kiệt tác & tự động kích hoạt bảo hành online"
                              >
                                <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faCheckDouble} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                <span>Hoàn Tất & Bảo Hành</span>
                              </button>
                            )}

                            {/* Collect money quick action if unpaid (Ẩn với Thủ kho) */}
                            {(order.paymentStatus === 'unpaid' || order.paymentStatus === 'partially_paid') && order.orderStatus !== 'cancelled' && admin?.position !== 'warehouse' && (
                              <button
                                onClick={() => handleUpdatePaymentStatus(order.id, 'paid')}
                                disabled={updatingOrderId === order.id}
                                className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer"
                                title="Xác nhận đã thu đủ tiền"
                              >
                                <FontAwesomeIcon icon={faMoneyBillWave} />
                              </button>
                            )}

                            {/* Shipment modal trigger for online orders (Chỉ Thủ kho & Quản lý) */}
                            {order.banOnlineHoacOffline === 'online' && canManageShipments && (
                              <button
                                onClick={() => handleOpenShipmentModal(order)}
                                className="p-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-sky-400 border border-slate-200 dark:border-white/[0.08] transition-colors cursor-pointer"
                                title="Cập nhật Vận đơn GHN Express"
                              >
                                <FontAwesomeIcon icon={faTruckFast} />
                              </button>
                            )}

                            {/* Print Invoice button */}
                            <button
                              onClick={() => handlePrint(order)}
                              className="p-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-amber-700 dark:text-amber-400 border border-slate-200 dark:border-white/[0.08] transition-colors cursor-pointer"
                              title="In Hóa Đơn & Biên Bản Bàn Giao"
                            >
                              <FontAwesomeIcon icon={faPrint} />
                            </button>

                            {/* View Detail button */}
                            <button
                              onClick={() => handleViewOrderDetail(order)}
                              className="p-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/[0.08] transition-colors cursor-pointer"
                              title="Xem Chi Tiết & Tiến Trình"
                            >
                              <FontAwesomeIcon icon={faEye} />
                            </button>

                            {/* Cancel button */}
                            {order.orderStatus !== 'completed' && order.orderStatus !== 'cancelled' && (
                              <button
                                onClick={() => setCancellingOrder(order)}
                                className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-colors cursor-pointer"
                                title="Hủy Đơn Hàng"
                              >
                                <FontAwesomeIcon icon={faBan} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* =========================================================================
            MODAL CẢNH BÁO: CHƯA CÓ CA LÀM VIỆC HOẶC CHƯA XÁC NHẬN TIỀN ĐẦU CA
        ========================================================================= */}
        {showNoShiftAlertModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-amber-500/30 bg-[#0c130e] text-slate-900 dark:text-stone-200 shadow-2xl space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0 text-lg">
                  <FontAwesomeIcon icon={shiftAlertReason === 'no_shift' ? faCashRegister : faTriangleExclamation} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    {shiftAlertReason === 'pending_confirmation'
                      ? 'Ca Trực Chưa Xác Nhận Tiền Nhận Ca'
                      : shiftAlertReason === 'discrepancy'
                      ? 'Ca Trực Đang Chờ Xử Lý Lệch Quỹ'
                      : 'Chưa Có Ca Làm Việc Nào Đang Mở'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-stone-300 mt-1.5 leading-relaxed">
                    {shiftAlertReason === 'pending_confirmation' ? (
                      <>
                        Ca làm việc <strong className="text-amber-700 dark:text-amber-300">#{activeShift?.id}</strong> do Thu ngân <strong className="text-slate-900 dark:text-white">{activeShift?.cashier?.name || 'nhân viên'}</strong> tiếp nhận đang ở trạng thái <strong className="text-amber-700 dark:text-amber-300">chờ đếm tiền</strong>. Quy định kế toán bắt buộc Thu ngân phải kiểm đếm và bấm <strong className="text-emerald-700 dark:text-emerald-400">&quot;Xác Nhận Đã Nhận Đủ Tiền&quot;</strong> trước khi thực hiện lập đơn bán lẻ tại quầy.
                      </>
                    ) : shiftAlertReason === 'discrepancy' ? (
                      <>
                        Ca làm việc <strong className="text-amber-700 dark:text-amber-300">#{activeShift?.id}</strong> phát sinh chênh lệch tiền mặt khi nhận bàn giao két và đang chờ Quản lý phê duyệt giải trình. Hệ thống tạm khóa chức năng bán hàng POS để đảm bảo an toàn tài chính.
                      </>
                    ) : (
                      <>
                        Để đảm bảo tính chính xác cho quỹ két boutique, đối soát tiền mặt và chuyển khoản ngân hàng, nhân viên thu ngân bắt buộc phải <strong className="text-amber-700 dark:text-amber-300">Mở Ca & Xác Nhận Tiền Đầu Ca</strong> trước khi lập đơn bán lẻ tại quầy.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-stone-400 space-y-1">
                <p className="flex items-center gap-2 text-slate-600 dark:text-stone-300 font-medium">
                  <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-700 dark:text-amber-400" />
                  Quy định kiểm soát doanh thu POS:
                </p>
                <p>• Mọi đơn bán tại Showroom phải được hạch toán vào mã ca làm việc đã xác nhận quỹ.</p>
                <p>• Tránh thất thoát tiền bạc và đảm bảo đối soát ăn khớp 100% khi bàn giao két.</p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowNoShiftAlertModal(false)}
                  className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Để Sau
                </button>
                <Link
                  href="/shifts"
                  onClick={() => setShowNoShiftAlertModal(false)}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-[#d4af37] hover:from-amber-500 hover:to-amber-400 text-black font-semibold text-xs flex items-center gap-2 shadow-lg shadow-amber-950/40 transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faArrowRight} />
                  <span>
                    {shiftAlertReason === 'pending_confirmation'
                      ? 'Đến Trang Xác Nhận Tiền Đầu Ca'
                      : shiftAlertReason === 'discrepancy'
                      ? 'Đến Trang Xử Lý Lệch Quỹ'
                      : 'Đến Trang Mở Ca Làm Việc'}
                  </span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 1: POS - TẠO ĐƠN HÀNG BÁN LẺ TẠI QUẦY
        ========================================================================= */}
        {isPosModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-4xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[92vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#00844e]/20 text-[#00844e] border border-[#00844e]/30 flex items-center justify-center">
                    <FontAwesomeIcon icon={faStore} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase">
                      Lập Đơn Hàng Mới Tại Quầy (POS Checkout)
                    </h3>
                    <span className="text-[11px] text-slate-600 dark:text-stone-400">
                      Bán lẻ đồng hồ trực tiếp, tra cứu khách VIP, tự động gợi ý Voucher & liên thông két ca trực
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsPosModalOpen(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleSubmitPOSOrder} className="space-y-5 text-xs">
                {/* 1. KHỐI KHÁCH HÀNG & NÚT TẠO NHANH */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-600 dark:text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                      <FontAwesomeIcon icon={faUser} className="text-[#9a741e] dark:text-[#d4af37]" />
                      Khách Hàng Mua Sắm:
                    </label>

                    {/* NÚT TẠO NHANH TÀI KHOẢN USER THEO YÊU CẦU */}
                    <button
                      type="button"
                      onClick={() => setIsQuickCustomerModalOpen(true)}
                      className="px-3 py-1.5 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold text-xs rounded-lg flex items-center gap-1.5 shadow transition-all"
                    >
                      <FontAwesomeIcon icon={faUserPlus} />
                      + Tạo Nhanh Tài Khoản Khách Hàng
                    </button>
                  </div>

                  {/* Customer display when selected */}
                  {selectedCustomer ? (
                    <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white text-sm">
                            {selectedCustomer.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                            {selectedCustomer.tier?.name || 'Thành viên Mới'}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-slate-600 dark:text-stone-400 text-[11px] font-mono">
                          <span>SĐT: <strong className="text-slate-900 dark:text-stone-200">{selectedCustomer.phone || 'Chưa có'}</strong></span>
                          <span>•</span>
                          <span>Email: <strong className="text-slate-900 dark:text-stone-200">{selectedCustomer.email || 'Chưa có'}</strong></span>
                          <span>•</span>
                          <span>Đã tích lũy: <strong className="text-[#9a741e] dark:text-[#d4af37]">{formatVND(selectedCustomer.totalSpending)}</strong></span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(null)}
                        className="px-2.5 py-1 rounded bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 border border-slate-200 dark:border-white/[0.1]"
                      >
                        Đổi Khách Hàng
                      </button>
                    </div>
                  ) : (
                    /* Search input */
                    <div className="space-y-2">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Nhập Số điện thoại hoặc Tên để tra cứu khách quen..."
                          value={customerSearchKeyword}
                          onChange={(e) => handleSearchCustomers(e.target.value)}
                          className="w-full px-3 py-2 pl-8 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                        />
                        <FontAwesomeIcon
                          icon={faMagnifyingGlass}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-stone-500"
                        />
                      </div>

                      {/* Dropdown search suggestions */}
                      {customerSearchResults.length > 0 && (
                        <div className="p-2 rounded-lg bg-black/90 border border-slate-200 dark:border-white/[0.1] max-h-48 overflow-y-auto space-y-1">
                          {customerSearchResults.map((cust) => (
                            <div
                              key={cust.id}
                              onClick={() => {
                                setSelectedCustomer(cust);
                                setCustomerSearchResults([]);
                                setCustomerSearchKeyword('');
                              }}
                              className="p-2 rounded hover:bg-slate-100 dark:hover:bg-white/[0.05] cursor-pointer flex items-center justify-between text-slate-600 dark:text-stone-300 transition-colors"
                            >
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-white">{cust.name}</span>
                                <span className="ml-2 font-mono text-[11px] text-slate-600 dark:text-stone-400">({cust.phone || cust.email})</span>
                              </div>
                              <span className="text-[#9a741e] dark:text-[#d4af37] text-[10px] font-medium">
                                {cust.tier?.name || 'Member'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. KHỐI CHỌN ĐỒNG HỒ TỪ KHO THỰC TẾ & CHỌN MÃ SERI THỦ CÔNG */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-3">
                  <label className="text-slate-600 dark:text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                    <FontAwesomeIcon icon={faStore} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Chọn Mẫu Đồng Hồ & Mã Số Seri Xuất Bán:
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    {/* Select Product */}
                    <div className="sm:col-span-4">
                      <label className="text-[10px] text-slate-600 dark:text-stone-400 block mb-1">Mẫu Đồng Hồ:</label>
                      <select
                        value={selectedProductId}
                        onChange={(e) => {
                          setSelectedProductId(e.target.value);
                          setSelectedVariantId('');
                          setSelectedSerialId('');
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                      >
                        <option value="">-- Chọn Mẫu Đồng Hồ --</option>
                        {availableProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatVND(p.basePrice)})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Select Variant */}
                    <div className="sm:col-span-4">
                      <label className="text-[10px] text-slate-600 dark:text-stone-400 block mb-1">Phiên Bản / Mặt Số:</label>
                      <select
                        value={selectedVariantId}
                        onChange={(e) => {
                          setSelectedVariantId(e.target.value);
                          setSelectedSerialId('');
                        }}
                        disabled={!selectedProductId}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37] disabled:opacity-40"
                      >
                        <option value="">-- Chọn Phiên Bản --</option>
                        {availableProducts
                          .find((p) => String(p.id) === String(selectedProductId))
                          ?.variants?.map((v: any) => {
                            const condTag = v.conditionGrade
                              ? ` [Hàng Cũ ${v.conditionGrade}]`
                              : v.parentVariantId
                              ? ' [Hàng Đổi Trả]'
                              : '';
                            return (
                              <option key={v.id} value={v.id}>
                                {v.color || v.sku || 'Bản Tiêu Chuẩn'}{condTag} - {formatVND(v.price)}
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    {/* Select Serial Number manually */}
                    <div className="sm:col-span-4">
                      <label className="text-[10px] text-slate-600 dark:text-stone-400 mb-1 flex items-center justify-between">
                        <span>Mã Số Seri Đáy Máy (Khả dụng):</span>
                        {loadingSerials && <span className="text-[#9a741e] dark:text-[#d4af37] animate-pulse">Đang tải...</span>}
                      </label>
                      <select
                        value={selectedSerialId}
                        onChange={(e) => setSelectedSerialId(e.target.value)}
                        disabled={!selectedVariantId || loadingSerials || availableSerialsForVariant.length === 0}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37] disabled:opacity-40"
                      >
                        <option value="">
                          {loadingSerials
                            ? '-- Đang tải Serial kho... --'
                            : availableSerialsForVariant.length === 0
                            ? '-- Hết hàng (Không có Serial) --'
                            : '-- Chọn Mã Số Seri Thủ Công --'}
                        </option>
                        {availableSerialsForVariant.map((s) => {
                          const selectedProd = availableProducts.find((p) => String(p.id) === String(selectedProductId));
                          const selectedVar: any = selectedProd?.variants?.find((v: any) => String(v.id) === String(selectedVariantId));
                          const condText = selectedVar?.conditionGrade
                            ? `Hàng Cũ ${selectedVar.conditionGrade}`
                            : s.itemCondition === 'like_new'
                            ? 'Like New 99%'
                            : s.itemCondition === 'pre_owned' || selectedVar?.parentVariantId
                            ? 'Hàng Đổi Trả'
                            : 'Mới 100%';
                          return (
                            <option key={s.id} value={s.id}>
                              {s.serialNumber} • {condText} ({s.location === 'showroom' ? 'Showroom' : 'Kho Vault'})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Add to Cart button */}
                    <div className="sm:col-span-12 flex justify-end">
                      <button
                        type="button"
                        onClick={handleAddToCart}
                        disabled={!selectedSerialId}
                        className="px-4 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-xs shadow-md"
                      >
                        <FontAwesomeIcon icon={faPlus} />
                        Thêm Chiếc Này Vào Đơn
                      </button>
                    </div>
                  </div>

                  {/* Cart Items List with Serial Verification Flow */}
                  {cartItems.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-3">
                      <div className="text-[11px] text-slate-600 dark:text-stone-400 uppercase tracking-wider font-semibold flex items-center justify-between">
                        <span>Danh Sách Đồng Hồ & Quy Trình Bàn Giao Seri ({cartItems.length}):</span>
                        <span className="text-[10px] text-[#9a741e] dark:text-[#d4af37]">Yêu cầu kho ➔ Xác nhận Seri ➔ Khách ưng thanh toán</span>
                      </div>

                      <div className="space-y-2.5">
                        {cartItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3 bg-slate-50 dark:bg-black/50 rounded-xl border border-slate-200 dark:border-white/[0.07] text-slate-600 dark:text-stone-300 space-y-2.5 shadow-sm"
                          >
                            <div className="flex items-start justify-between">
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white text-sm">{item.productName}</div>
                                <div className="text-[11px] text-slate-600 dark:text-stone-400">
                                  {item.variantDetail} • Đơn giá:{' '}
                                  <span className="font-mono text-[#9a741e] dark:text-[#d4af37]">{formatVND(item.price)}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] text-sm">
                                  {formatVND(item.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFromCart(idx)}
                                  className="text-red-400 hover:text-red-300 p-1 text-xs"
                                  title="Xóa đồng hồ này khỏi đơn"
                                >
                                  <FontAwesomeIcon icon={faTrashCan} />
                                </button>
                              </div>
                            </div>

                            {/* Quy trình kiểm tra & bàn giao số Seri tại quầy */}
                            <div className="p-3 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.08] text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-200 dark:border-white/[0.06]">
                                <div className="flex items-center gap-2">
                                  <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                                  <span className="text-slate-600 dark:text-stone-400 text-[11px]">Mã Số Seri:</span>
                                  <span className="font-mono font-bold text-slate-900 dark:text-white bg-white/[0.1] px-2 py-0.5 rounded text-[11px] tracking-wider">
                                    {item.serialNumber}
                                  </span>
                                </div>

                                <div>
                                  {item.handoverStatus === 'none' && (
                                    <span className="px-2 py-0.5 rounded bg-stone-800 text-slate-600 dark:text-stone-300 text-[10px]">
                                      Chưa yêu cầu kho
                                    </span>
                                  )}
                                  {item.handoverStatus === 'requested' && (
                                    <span className="px-2 py-0.5 rounded bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] animate-pulse">
                                      ⏳ Chờ kho mang ra quầy
                                    </span>
                                  )}
                                  {item.handoverStatus === 'warehouse_delivered' && (
                                    <span className="px-2 py-0.5 rounded bg-blue-950/70 text-blue-300 border border-blue-500/30 text-[10px]">
                                      📦 Kho đã mang ra - Chờ kiểm tra
                                    </span>
                                  )}
                                  {item.handoverStatus === 'sale_confirmed' && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold flex items-center gap-1">
                                      <FontAwesomeIcon icon={faCircleCheck} />
                                      ✓ Khớp đúng Seri 100%
                                    </span>
                                  )}
                                  {item.handoverStatus === 'rejected' && (
                                    <span className="px-2 py-0.5 rounded bg-red-950/70 text-red-300 border border-red-500/30 text-[10px]">
                                      ❌ Đã báo sai Seri (Đã hoàn kho)
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Action Buttons theo quy trình */}
                              {item.handoverStatus === 'none' && (
                                <button
                                  type="button"
                                  onClick={() => handleRequestWarehouseHandover(idx)}
                                  className="w-full py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-700 dark:text-amber-300 rounded font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <FontAwesomeIcon icon={faTruckFast} />
                                  Yêu Cầu Kho Đem Hàng Ra Quầy
                                </button>
                              )}

                              {item.handoverStatus === 'requested' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-950/20 border border-amber-500/30">
                                  <div className="flex items-center gap-2 text-[11px] text-amber-200/90">
                                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                                    <span>Đã phát lệnh tới Kho. Nhân viên kho đang lấy đồng hồ ra quầy... (Tự động nhận diện)</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleCheckWarehouseDeliveryStatus(idx)}
                                    className="px-2.5 py-1 bg-[#F3F0E9] dark:bg-white/[0.08] hover:bg-white/[0.15] text-slate-900 dark:text-stone-200 rounded text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                                  >
                                    <FontAwesomeIcon icon={faRotate} />
                                    <span>Kiểm Tra Kho Đã Đưa Ra Chưa</span>
                                  </button>
                                </div>
                              )}

                              {item.handoverStatus === 'warehouse_delivered' && (
                                <div className="space-y-2.5 p-3 rounded-lg bg-emerald-950/25 border border-emerald-500/40 shadow-sm shadow-emerald-500/10">
                                  <p className="text-[11px] text-slate-900 dark:text-stone-200 flex items-center gap-1.5">
                                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ Kho đã đem máy ra quầy</span>
                                    {item.warehouseStaffName && <span className="text-slate-600 dark:text-stone-400 font-light">({item.warehouseStaffName})</span>}:
                                    <span>Vui lòng đối soát thực tế xem nắp lưng máy có đúng số Seri</span>
                                    <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-bold">{item.serialNumber}</span>?
                                  </p>
                                  <div className="flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmSerialMatch(idx, false)}
                                      className="flex-1 py-2 bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                      <FontAwesomeIcon icon={faXmark} />
                                      <span>Sai Seri (Báo Kho Đổi Lại)</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmSerialMatch(idx, true)}
                                      className="flex-1 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-slate-900 dark:text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                                    >
                                      <FontAwesomeIcon icon={faCheck} />
                                      <span>✓ Xác Nhận Nhận Đúng Seri Từ Kho</span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {item.handoverStatus === 'sale_confirmed' && (
                                <div className="text-[11px] text-emerald-300/90 flex items-center gap-1.5">
                                  <FontAwesomeIcon icon={faShieldHalved} className="text-[#9a741e] dark:text-[#d4af37]" />
                                  Đã kiểm tra khớp đúng Seri. Cho khách xem, nếu khách ưng ý thì tiến hành thanh toán để kích hoạt thẻ bảo hành điện tử.
                                </div>
                              )}

                              {item.handoverStatus === 'rejected' && (
                                <div className="text-[11px] text-red-300">
                                  Đồng hồ này đã được hoàn trả về kho kiểm tra lại. Vui lòng bấm xóa và chọn mã Seri khác.
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {posReturnedTracker.length > 0 && (
                    <div className="mt-3 p-3 rounded-xl bg-rose-950/15 border border-rose-500/30 space-y-2">
                      <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between">
                        <span>Theo Dõi Trả Lại Máy Không Mua Về Kho ({posReturnedTracker.length}):</span>
                        <span className="text-[10px] font-normal text-slate-500 dark:text-stone-400">
                          Tự động cập nhật khi Kho xác nhận
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {posReturnedTracker.map((ret) => (
                          <div
                            key={ret.serialId}
                            className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06]"
                          >
                            <div className="truncate">
                              <span className="font-mono font-bold text-slate-900 dark:text-white mr-2">
                                {ret.serialNumber}
                              </span>
                              <span className="text-slate-600 dark:text-stone-400">{ret.productName}</span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                ret.returnedToWarehouse
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                                  : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 animate-pulse'
                              }`}
                            >
                              {ret.returnedToWarehouse
                                ? '✓ Kho đã nhận & cất kho'
                                : '⏳ Chờ Kho xác nhận cất kho'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. TỰ ĐỘNG GỢI Ý VOUCHER CHO KHÁCH (AUTO-SUGGEST OFFLINE VOUCHER) */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-2.5">
                    <label className="text-slate-600 dark:text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                      <FontAwesomeIcon icon={faTicket} className="text-[#9a741e] dark:text-[#d4af37]" />
                      Ưu Đãi & Mã Giảm Giá Offline (Auto-Suggest):
                    </label>

                    {suggestedVouchers.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {suggestedVouchers.map((v) => {
                          const isSelected = selectedVoucherId === v.id;
                          return (
                            <div
                              key={v.id}
                              onClick={() => handleSelectVoucher(v)}
                              className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between ${
                                isSelected
                                  ? 'bg-[#d4af37]/10 border-[#d4af37] text-white'
                                  : 'bg-slate-50 dark:bg-black/50 border-white/[0.08] text-stone-400 hover:border-white/[0.2]'
                              }`}
                            >
                              <div>
                                <div className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5">
                                  {v.code}
                                  {isSelected && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-600 dark:text-stone-300">
                                  Giảm{' '}
                                  {v.discountType === 'percent'
                                    ? `${v.discountValue}%`
                                    : formatVND(v.discountValue)}
                                  {v.minOrderValue ? ` (Đơn từ ${formatVND(v.minOrderValue)})` : ''}
                                </div>
                              </div>

                              <button
                                type="button"
                                className={`px-2 py-1 rounded text-[10px] font-semibold ${
                                  isSelected
                                    ? 'bg-[#d4af37] text-black'
                                    : 'bg-white/[0.05] text-stone-300'
                                }`}
                              >
                                {isSelected ? 'Đã Áp Dụng' : 'Chọn Mã'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-slate-500 dark:text-stone-500 italic block">
                        Không có voucher offline nào phù hợp với tổng tiền hoặc hạng của khách hiện tại.
                      </span>
                    )}
                  </div>
                )}

                {/* 4. THANH TOÁN & ĐỐI SOÁT CA TRỰC KÉT SẮT */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-600 dark:text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                        <FontAwesomeIcon icon={faCoins} className="text-[#9a741e] dark:text-[#d4af37]" />
                        Hình Thức Thanh Toán & Đối Soát Két:
                      </label>

                      {activeShift ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                          <FontAwesomeIcon icon={faCashRegister} />
                          Két ca trực #{activeShift.id} ({activeShift.cashier?.name || 'Đang mở'})
                        </span>
                      ) : (
                        <span className="text-[11px] text-red-400 font-mono bg-red-950/20 px-2 py-0.5 rounded border border-red-500/30 flex items-center gap-1">
                          <FontAwesomeIcon icon={faTriangleExclamation} />
                          Chưa có ca mở - Bắt buộc mở ca trước khi thanh toán
                        </span>
                      )}
                    </div>

                    {/* Method Radio Pills */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cash')}
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all cursor-pointer ${
                          paymentMethod === 'cash'
                            ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37]'
                            : 'bg-slate-50 dark:bg-black/50 border-white/[0.08] text-stone-400 hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faMoneyBillWave} className="block mx-auto mb-1 text-sm" />
                        Tiền Mặt Két (100%)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all cursor-pointer ${
                          paymentMethod === 'bank_transfer'
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-50 dark:bg-black/50 border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faBuildingColumns} className="block mx-auto mb-1 text-sm" />
                        Chuyển Khoản (100%)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('split')}
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all cursor-pointer ${
                          paymentMethod === 'split'
                            ? 'bg-purple-500/20 border-purple-400 text-purple-700 dark:text-purple-300'
                            : 'bg-slate-50 dark:bg-black/50 border-white/[0.08] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faCoins} className="block mx-auto mb-1 text-sm" />
                        Hỗn Hợp (Tiền Mặt + CK)
                      </button>
                    </div>

                    {/* Split Payment Inputs */}
                    {paymentMethod === 'split' && (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-white dark:bg-black/60 border border-purple-500/30">
                        <div>
                          <label className="text-slate-600 dark:text-stone-300 block mb-1">
                            Tiền Mặt Vào Két (đ):
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={splitCashAmount}
                            onChange={(e) => {
                              const cash = Math.max(0, Number(e.target.value) || 0);
                              setSplitCashAmount(String(cash));
                              setSplitBankAmount(String(Math.max(0, finalTotal - cash)));
                            }}
                            className="w-full px-3 py-1.5 rounded bg-slate-50 dark:bg-black border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#d4af37]"
                          />
                        </div>

                        <div>
                          <label className="text-slate-600 dark:text-stone-300 block mb-1">
                            Chuyển Khoản Ngân Hàng (đ):
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={splitBankAmount}
                            onChange={(e) => {
                              const bank = Math.max(0, Number(e.target.value) || 0);
                              setSplitBankAmount(String(bank));
                              setSplitCashAmount(String(Math.max(0, finalTotal - bank)));
                            }}
                            className="w-full px-3 py-1.5 rounded bg-slate-50 dark:bg-black border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-mono focus:outline-none focus:border-emerald-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. TỔNG KẾT VÀ NÚT CHỐT ĐƠN */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-white dark:bg-black/60 border border-[#d4af37]/30 space-y-2">
                    <div className="flex justify-between text-slate-600 dark:text-stone-400">
                      <span>Tổng tiền hàng tạm tính:</span>
                      <span className="font-mono text-slate-900 dark:text-white">{formatVND(subtotal)}</span>
                    </div>

                    {tierDiscountAmount > 0 && posTierInfo && (
                      <div className="flex justify-between text-[#9a741e] dark:text-[#d4af37]">
                        <span>Ưu đãi hạng {posTierInfo.name} (-{posTierInfo.discountPercent}%):</span>
                        <span className="font-mono font-semibold">-{formatVND(tierDiscountAmount)}</span>
                      </div>
                    )}

                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                        <span>Chiết khấu mã giảm giá:</span>
                        <span className="font-mono font-semibold">-{formatVND(discountAmount)}</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex justify-between items-center text-sm">
                      <span className="text-slate-900 dark:text-white font-semibold uppercase">Tổng Thanh Toán Thực Tế:</span>
                      <span className="text-xl font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                        {formatVND(finalTotal)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Cảnh báo nếu chưa có ca làm việc hoặc ca chưa xác nhận tiền */}
                {(!activeShift || activeShift.openingCashStatus !== 'confirmed') && (
                  <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/30 text-xs text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <FontAwesomeIcon icon={faTriangleExclamation} className="text-red-400 shrink-0 text-sm" />
                      <span>
                        {!activeShift
                          ? 'Chưa có Ca Làm Việc nào đang mở. Bắt buộc phải mở ca để hạch toán vào quỹ két trước khi thanh toán.'
                          : activeShift.openingCashStatus === 'discrepancy'
                          ? `Ca trực #${activeShift.id} đang phát sinh lệch quỹ đầu ca chờ Quản lý duyệt. Không thể thanh toán.`
                          : `Ca trực #${activeShift.id} chưa được xác nhận số tiền đếm được khi nhận ca. Vui lòng xác nhận tiền quỹ két trước.`}
                      </span>
                    </div>
                    <Link
                      href="/shifts"
                      onClick={() => setIsPosModalOpen(false)}
                      className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/40 rounded text-xs shrink-0 flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
                    >
                      <span>{!activeShift ? 'Mở Ca Ngay' : 'Xác Nhận Tiền Ngay'}</span>
                      <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                    </Link>
                  </div>
                )}

                {/* Cảnh báo nếu còn đồng hồ chưa được thu ngân kiểm đúng Seri */}
                {cartItems.length > 0 && cartItems.some((item) => item.handoverStatus !== 'sale_confirmed') && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2.5">
                    <FontAwesomeIcon icon={faTriangleExclamation} className="text-amber-700 dark:text-amber-400 shrink-0 text-sm" />
                    <span>
                      Cần bấm <b>&quot;Yêu Cầu Kho Đem Hàng Ra&quot;</b> và <b>&quot;Xác Nhận Đúng Seri&quot;</b> cho toàn bộ đồng hồ trong giỏ trước khi nhận tiền thanh toán.
                    </span>
                  </div>
                )}

                {/* Submit Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setIsPosModalOpen(false)}
                    className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 rounded-lg text-xs cursor-pointer"
                  >
                    Đóng
                  </button>

                  <button
                    type="submit"
                    disabled={
                      submittingOrder ||
                      !activeShift ||
                      activeShift.openingCashStatus !== 'confirmed' ||
                      cartItems.length === 0 ||
                      cartItems.some((item) => item.handoverStatus !== 'sale_confirmed')
                    }
                    className="px-6 py-2.5 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-bold text-xs rounded-lg flex items-center gap-2 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <FontAwesomeIcon icon={submittingOrder ? faSpinner : faCheck} className={submittingOrder ? 'animate-spin' : ''} />
                    <span>
                      {submittingOrder
                        ? 'Đang Khởi Tạo...'
                        : paymentMethod === 'cash'
                        ? 'Thu Tiền Mặt & Xuất Hóa Đơn'
                        : paymentMethod === 'bank_transfer'
                        ? 'Xác Nhận Chuyển Khoản & Xuất Hóa Đơn'
                        : 'Xác Nhận Thu Hỗn Hợp & Xuất Hóa Đơn'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: TẠO NHANH TÀI KHOẢN KHÁCH HÀNG (QUICK CREATE CUSTOMER)
        ========================================================================= */}
        {isQuickCustomerModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center">
                    <FontAwesomeIcon icon={faUserPlus} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                      Tạo Nhanh Khách Hàng Tại Quầy
                    </h4>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400">
                      Chỉ cần Tên và Số điện thoại • Mật khẩu mặc định là Số điện thoại
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsQuickCustomerModalOpen(false)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleQuickCreateCustomer} className="space-y-4 text-xs">
                {/* Name */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">
                    Họ và Tên Khách Hàng <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Nguyễn Văn Hoàng"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">
                    Số Điện Thoại <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="VD: 0988 123 456"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Notice về mật khẩu và thẻ bảo hành */}
                <div className="p-3 rounded-lg bg-[#d4af37]/10 border border-[#b38f28]/25 dark:border-[#d4af37]/20 text-[11px] text-[#9a741e] dark:text-[#d4af37] space-y-1">
                  <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
                    <FontAwesomeIcon icon={faShieldHalved} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span>Tài Khoản & Kích Hoạt Bảo Hành Online:</span>
                  </div>
                  <p className="text-slate-600 dark:text-stone-300">
                    Mật khẩu đăng nhập mặc định của khách là chính <b>Số điện thoại</b> này.
                  </p>
                  <p className="text-slate-600 dark:text-stone-400 text-[10px]">
                    Sau khi thanh toán, thẻ bảo hành điện tử sẽ được gán vào tài khoản này. Khách hàng đăng nhập website bằng SĐT để bấm Kích Hoạt Bảo Hành.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setIsQuickCustomerModalOpen(false)}
                    className="px-3 py-1.5 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 rounded text-xs"
                  >
                    Hủy
                  </button>

                  <button
                    type="submit"
                    disabled={quickCustomerSubmitting}
                    className="px-4 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-semibold rounded-lg text-xs flex items-center gap-1.5 shadow transition-all"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {quickCustomerSubmitting ? 'Đang Lưu...' : 'Lưu & Chọn Khách Hàng Này'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 3: XEM CHI TIẾT HÓA ĐƠN & ĐIỀU PHỐI ĐƠN HÀNG (VIEW & MANAGE ORDER)
        ========================================================================= */}
        {selectedOrderForView && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-3xl p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 flex items-center justify-center text-lg">
                    <FontAwesomeIcon icon={faReceipt} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide uppercase">
                        Hóa Đơn & Điều Phối: {selectedOrderForView.orderCode}
                      </h3>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        selectedOrderForView.banOnlineHoacOffline === 'online'
                          ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      }`}>
                        <FontAwesomeIcon
                          icon={selectedOrderForView.banOnlineHoacOffline === 'online' ? faGlobe : faStore}
                          className="mr-1"
                        />
                        {selectedOrderForView.banOnlineHoacOffline === 'online' ? 'Website Online' : 'Quầy Showroom'}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-600 dark:text-stone-400 font-mono">
                      Khởi tạo lúc: {formatOrderDateTime(selectedOrderForView.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrint(selectedOrderForView)}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/40 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    title="In hóa đơn biên nhận A4"
                  >
                    <FontAwesomeIcon icon={faPrint} />
                    <span>In Hóa Đơn</span>
                  </button>
                  <button
                    onClick={() => setSelectedOrderForView(null)}
                    className="p-1.5 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <FontAwesomeIcon icon={faXmark} />
                  </button>
                </div>
              </div>

              {/* INTERACTIVE LIFECYCLE STEPPER */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.07] space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-600 dark:text-stone-300">
                  <span className="flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faRotate} className="text-[#9a741e] dark:text-[#d4af37]" />
                    Tiến Trình Xử Lý Đơn Hàng (Lifecycle Stepper):
                  </span>
                  <span className={`px-2.5 py-0.5 rounded text-[10px] font-mono border ${getOrderStatusConfig(selectedOrderForView.orderStatus).color}`}>
                    Trạng thái: {getOrderStatusConfig(selectedOrderForView.orderStatus).label}
                  </span>
                </div>

                {/* 5-step visual stepper */}
                {selectedOrderForView.orderStatus === 'cancelled' ? (
                  <div className="p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-xs text-red-300 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FontAwesomeIcon icon={faBan} className="text-red-400 text-sm" />
                      <span>Đơn hàng này <b>ĐÃ ĐƯỢC HỦY</b>. Toàn bộ voucher và giữ chỗ kho đã được hoàn trả.</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-5 gap-2 text-center text-[10px]">
                      {[
                        { key: 'pending', label: '1. Chờ Duyệt', icon: faClock },
                        { key: 'confirmed', label: '2. Đã Duyệt', icon: faCheck },
                        { key: 'packing', label: '3. Đóng Gói', icon: faBox },
                        { key: 'shipping', label: '4. Vận Chuyển', icon: faTruck },
                        { key: 'completed', label: '5. Hoàn Tất', icon: faCheckDouble },
                      ].map((step, sIdx) => {
                        const stepOrder = ['pending', 'confirmed', 'packing', 'shipping', 'completed'];
                        const currentIdx = stepOrder.indexOf(selectedOrderForView.orderStatus);
                        const isPast = currentIdx >= sIdx;
                        const isCurrent = selectedOrderForView.orderStatus === step.key;
                        return (
                          <div
                            key={step.key}
                            className={`p-2 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                              isCurrent
                                ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37] font-bold shadow-md'
                                : isPast
                                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400'
                                : 'bg-slate-50 dark:bg-black/40 border-white/[0.05] text-stone-500'
                            }`}
                          >
                            <FontAwesomeIcon icon={step.icon} className={isCurrent ? 'text-sm animate-pulse' : 'text-xs'} />
                            <span>{step.label}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Quick status transition actions inside modal */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.06] text-xs">
                      <span className="text-slate-600 dark:text-stone-400 text-[11px]">Chuyển nhanh trạng thái tiếp theo:</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedOrderForView.orderStatus === 'pending' && admin?.position !== 'warehouse' && (
                          (() => {
                            const isPrepaid = ['vnpay', 'credit_card', 'bank_transfer'].includes(selectedOrderForView.paymentMethod);
                            const isUnpaidPrepaid = isPrepaid && selectedOrderForView.paymentStatus !== 'paid';

                            if (isUnpaidPrepaid) {
                              return (
                                <div
                                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-mono text-xs flex items-center gap-1.5 cursor-not-allowed select-none"
                                  title="Đơn hàng thanh toán trực tuyến nhưng khách chưa hoàn tất trả tiền hoặc đã hủy giao dịch. Tuyệt đối không duyệt xuất kho."
                                >
                                  <FontAwesomeIcon icon={faLock} className="text-xs" />
                                  <span>Chờ Khách Thanh Toán ({selectedOrderForView.paymentMethod === 'vnpay' ? 'VNPay' : selectedOrderForView.paymentMethod})</span>
                                </div>
                              );
                            }

                            return (
                              <button
                                type="button"
                                disabled={updatingOrderId === selectedOrderForView.id}
                                onClick={() => handleUpdateOrderStatus(selectedOrderForView.id, 'confirmed')}
                                className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-700 dark:text-sky-300 border border-sky-500/40 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <FontAwesomeIcon icon={faCheck} />
                                Duyệt Tiếp Nhận Đơn
                              </button>
                            );
                          })()
                        )}

                        {selectedOrderForView.orderStatus === 'confirmed' && canManageShipments && (
                          <button
                            type="button"
                            disabled={updatingOrderId === selectedOrderForView.id}
                            onClick={() => handleUpdateOrderStatus(selectedOrderForView.id, 'packing')}
                            className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-700 dark:text-purple-300 border border-purple-500/40 font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <FontAwesomeIcon icon={faBox} />
                            Bắt Đầu Đóng Gói Niêm Phong
                          </button>
                        )}

                        {(selectedOrderForView.orderStatus === 'confirmed' || selectedOrderForView.orderStatus === 'packing') && canManageShipments && (
                          <button
                            type="button"
                            onClick={() => handleOpenShipmentModal(selectedOrderForView)}
                            className="px-3 py-1.5 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <FontAwesomeIcon icon={faTruckFast} />
                            Bàn Giao GHN Express
                          </button>
                        )}

                        {selectedOrderForView.orderStatus === 'shipping' && (
                          <button
                            type="button"
                            disabled={updatingOrderId === selectedOrderForView.id}
                            onClick={() => handleUpdateOrderStatus(selectedOrderForView.id, 'completed', 'paid')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow transition-colors"
                          >
                            <FontAwesomeIcon icon={faCheckDouble} />
                            Bàn Giao Hoàn Tất & Thu Đủ
                          </button>
                        )}

                        {selectedOrderForView.orderStatus !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => setCancellingOrder(selectedOrderForView)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/50 text-red-300 border border-red-500/30 text-xs flex items-center gap-1 transition-colors"
                          >
                            <FontAwesomeIcon icon={faBan} />
                            Hủy Đơn Hàng
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* PAYMENT RECONCILIATION BAR */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.07] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FontAwesomeIcon icon={faCoins} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span className="text-slate-600 dark:text-stone-300 font-semibold uppercase text-xs">
                      Đối Soát & Trạng Thái Thanh Toán:
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${getPaymentStatusConfig(selectedOrderForView.paymentStatus).color}`}>
                      {getPaymentStatusConfig(selectedOrderForView.paymentStatus).label}
                    </span>
                  </div>

                  {/* Payment update actions */}
                  <div className="flex items-center gap-2">
                    {selectedOrderForView.paymentStatus !== 'paid' ? (
                      <button
                        type="button"
                        disabled={updatingOrderId === selectedOrderForView.id}
                        onClick={() => handleUpdatePaymentStatus(selectedOrderForView.id, 'paid')}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1 shadow transition-colors"
                      >
                        <FontAwesomeIcon icon={faCheck} />
                        Xác Nhận Đã Thu Đủ Tiền
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingOrderId === selectedOrderForView.id}
                        onClick={() => {
                          if (window.confirm(`Xác nhận hoàn tiền cho đơn hàng #${selectedOrderForView.orderCode}?`)) {
                            handleUpdatePaymentStatus(selectedOrderForView.id, 'refunded');
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-xs transition-colors"
                      >
                        <FontAwesomeIcon icon={faRotate} className="mr-1" />
                        Đánh Dấu Hoàn Tiền (Refund)
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 dark:text-stone-400 flex flex-wrap items-center gap-4 pt-1 font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    Phương thức: {renderPaymentMethodBadge(selectedOrderForView.paymentMethod)}
                  </span>
                  <span>•</span>
                  <span>Tổng tiền: <strong className="text-[#9a741e] dark:text-[#d4af37] font-bold">{formatVND(selectedOrderForView.tongTienDonHang)}</strong></span>
                  {selectedOrderForView.shiftId && (
                    <>
                      <span>•</span>
                      <span className="text-emerald-700 dark:text-emerald-400">Ca đối soát két: #{selectedOrderForView.shiftId}</span>
                    </>
                  )}
                </div>
              </div>

              {/* LOGISTICS & DELIVERY CARD (GHN EXPRESS) */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.07] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-slate-600 dark:text-stone-300 font-semibold uppercase text-xs flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faTruckFast} className="text-emerald-700 dark:text-emerald-400" />
                    Vận Chuyển & Điều Phối Bưu Cục (GHN Express):
                  </div>

                  {canManageShipments && (
                    <button
                      type="button"
                      onClick={() => handleOpenShipmentModal(selectedOrderForView)}
                      className="px-2.5 py-1 rounded bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-900 dark:text-stone-200 border border-slate-200 dark:border-white/[0.1] text-[11px] flex items-center gap-1 transition-colors"
                    >
                      <FontAwesomeIcon icon={faPenToSquare} className="text-[#9a741e] dark:text-[#d4af37]" />
                      {selectedOrderForView.shipment ? 'Cập Nhật Vận Đơn' : 'Tạo Vận Đơn GHN'}
                    </button>
                  )}
                </div>

                {selectedOrderForView.shipment ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-3 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.05] space-y-1">
                      <div className="text-slate-600 dark:text-stone-400 text-[11px]">Hãng vận chuyển:</div>
                      <div className="text-slate-900 dark:text-white font-medium flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faTruck} className="text-[#9a741e] dark:text-[#d4af37]" />
                        {selectedOrderForView.shipment.tenHangGiao || 'Giao Hàng Nhanh (GHN Express)'}
                      </div>
                      <div className="text-slate-600 dark:text-stone-400 text-[11px] pt-1">Mã vận đơn bưu cục:</div>
                      <div className="font-mono text-[#9a741e] dark:text-[#d4af37] font-bold tracking-wider">
                        {selectedOrderForView.shipment.trackingCode || 'Chưa tạo'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.05] space-y-1">
                      <div className="text-slate-600 dark:text-stone-400 text-[11px]">Cước phí vận chuyển:</div>
                      <div className="font-mono text-slate-900 dark:text-stone-200">
                        {formatVND(selectedOrderForView.shipment.shippingFee || 0)}
                      </div>
                      <div className="text-slate-600 dark:text-stone-400 text-[11px] pt-1">Ghi chú an ninh & niêm phong:</div>
                      <div className="text-slate-600 dark:text-stone-300 italic text-[11px]">
                        {selectedOrderForView.shipment.note || 'Kẹp chì bảo mật 100%'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-black/40 border border-dashed border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-stone-400 flex items-center justify-between">
                    <span>Đơn hàng chưa được gắn mã vận đơn giao nhận.</span>
                    {canManageShipments ? (
                      <button
                        type="button"
                        onClick={() => handleOpenShipmentModal(selectedOrderForView)}
                        className="px-2.5 py-1 rounded bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] hover:bg-[#d4af37]/30 text-xs font-semibold transition-colors"
                      >
                        Bàn Giao GHN Express Ngay
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500 dark:text-stone-500 italic">Chờ Bộ phận Kho xử lý</span>
                    )}
                  </div>
                )}
              </div>

              {/* CUSTOMER & RECIPIENT INFO */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] space-y-2 text-xs">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faUser} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Thông Tin Khách Hàng & Nơi Nhận:
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-600 dark:text-stone-300">
                      <span>Tên khách hàng:</span>
                      <strong className="text-slate-900 dark:text-white">{selectedOrderForView.user?.name || 'Khách Vãng Lai Showroom'}</strong>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-stone-300">
                      <span>Số điện thoại:</span>
                      <span className="font-mono text-slate-900 dark:text-stone-200">{selectedOrderForView.user?.phone || 'Chưa cung cấp'}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-stone-300">
                      <span>Email:</span>
                      <span className="font-mono text-slate-900 dark:text-stone-200">{selectedOrderForView.user?.email || 'Chưa cung cấp'}</span>
                    </div>
                    {selectedOrderForView.user?.tier && (
                      <div className="flex justify-between text-slate-600 dark:text-stone-300">
                        <span>Hạng thẻ hội viên:</span>
                        <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold flex items-center gap-1">
                          <FontAwesomeIcon icon={faCrown} />
                          {selectedOrderForView.user.tier.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-white/[0.08] sm:pl-3">
                    <div className="text-slate-600 dark:text-stone-400 text-[11px]">Người nhận hàng:</div>
                    <div className="text-slate-900 dark:text-white font-medium">
                      {selectedOrderForView.address?.receiverName || selectedOrderForView.user?.name || 'Nhận trực tiếp tại showroom'}
                    </div>
                    <div className="text-slate-600 dark:text-stone-400 text-[11px] pt-1">Địa chỉ giao hàng:</div>
                    <div className="text-slate-900 dark:text-stone-200">
                      {selectedOrderForView.address?.address || 'Showroom Tràng Tiền Plaza, Hà Nội'}
                    </div>
                  </div>
                </div>
              </div>

              {/* ORDER ITEMS LIST */}
              <div className="space-y-2 text-xs">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faStore} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Danh Sách Kiệt Tác Trong Đơn ({selectedOrderForView.items?.length || 0}):
                </div>
                <div className="divide-y divide-slate-200 dark:divide-white/[0.04] rounded-xl border border-slate-200 dark:border-white/[0.06] overflow-hidden bg-slate-50 dark:bg-black/40">
                  {selectedOrderForView.items?.map((item) => {
                    const qty = item.quantity || 1;
                    return (
                      <div key={item.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white text-sm">
                              {item.variant?.product?.name || `Biến thể #${item.variantId}`}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                              {item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'} • Đơn giá:{' '}
                              <span className="font-mono text-[#9a741e] dark:text-[#d4af37]">
                                {formatVND(item.giaSanPhamTaiLucDo)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono text-slate-600 dark:text-stone-300 text-xs">SL: <strong className="text-[#9a741e] dark:text-[#d4af37]">x{qty}</strong></span>
                            <div className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] text-sm mt-0.5">
                              {formatVND(item.giaSanPhamTaiLucDo * qty)}
                            </div>
                          </div>
                        </div>

                        {/* Danh sách toàn bộ số Seri cho từng chiếc máy trong sản phẩm này */}
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.04] space-y-1.5">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-stone-400 block font-semibold">
                            Mã số Seri niêm phong ({qty} chiếc cỗ máy):
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {Array.from({ length: qty }).map((_, sIdx) => {
                              const s = item.serials?.[sIdx];
                              const isSold = s?.status === 'sold' || Boolean((s as any)?.OrderItemSerial?.saleConfirmedReceived);
                              return (
                                <div
                                  key={s?.id || sIdx}
                                  className={`p-2 rounded-lg border flex items-center justify-between text-[11px] font-mono ${
                                    isSold
                                      ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                                      : s
                                      ? 'bg-purple-950/30 border-purple-500/30 text-purple-700 dark:text-purple-300'
                                      : 'bg-white/[0.02] border-white/[0.06] text-stone-400'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.2 rounded bg-[#F3F0E9] dark:bg-white/[0.08] text-slate-600 dark:text-stone-300 text-[10px] font-semibold">
                                      #{sIdx + 1}
                                    </span>
                                    {s ? (
                                      <span className="font-bold">#{s.serialNumber}</span>
                                    ) : (
                                      <span className="italic text-slate-500 dark:text-stone-500">Chưa gán số Seri</span>
                                    )}
                                  </div>
                                  {s && (
                                    <span className="text-[10px] text-slate-600 dark:text-stone-400">
                                      {isSold ? '✓ Đã niêm phong' : '🎯 Chỉ định'} ({s.location === 'showroom' ? 'Showroom' : 'Kho Vault'})
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FINANCIAL SUMMARY */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.08] space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-stone-400">
                  <span>Tổng tiền sản phẩm ban đầu:</span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    {formatVND(selectedOrderForView.tongTienBanDau)}
                  </span>
                </div>

                {selectedOrderForView.orderVouchers && selectedOrderForView.orderVouchers.length > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>
                      Voucher ưu đãi ({selectedOrderForView.orderVouchers[0].voucher?.code}):
                    </span>
                    <span className="font-mono font-semibold">
                      -{formatVND(selectedOrderForView.orderVouchers[0].discountAmount)}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex justify-between items-center text-sm">
                  <span className="text-slate-900 dark:text-white font-bold uppercase">TỔNG TIỀN THỰC THU:</span>
                  <span className="text-xl font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                    {formatVND(selectedOrderForView.tongTienDonHang)}
                  </span>
                </div>
              </div>

              {/* MODAL BOTTOM CONTROLS */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrint(selectedOrderForView)}
                    className="px-4 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-bold rounded-lg text-xs flex items-center gap-2 shadow-md transition-all"
                  >
                    <FontAwesomeIcon icon={faPrint} />
                    In Phiếu Biên Nhận & Hóa Đơn A4
                  </button>

                  {selectedOrderForView.orderStatus === 'completed' && (
                    <Link
                      href={`/returns`}
                      className="px-4 py-2 bg-gradient-to-r from-amber-600/30 to-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30 font-semibold rounded-lg text-xs flex items-center gap-2 transition"
                    >
                      <FontAwesomeIcon icon={faRotateLeft} />
                      Yêu Cầu Đổi / Trả Hàng
                    </Link>
                  )}
                </div>

                <button
                  onClick={() => setSelectedOrderForView(null)}
                  className="px-4 py-2 bg-[#F3F0E9] dark:bg-white/[0.08] hover:bg-white/[0.15] text-slate-900 dark:text-white rounded-lg text-xs transition-colors"
                >
                  Đóng Cửa Sổ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 4: HỦY ĐƠN HÀNG KÈM LÝ DO CHI TIẾT (CANCEL ORDER MODAL)
        ========================================================================= */}
        {cancellingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-red-500/30 bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-2 text-red-400">
                  <FontAwesomeIcon icon={faBan} className="text-lg" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
                    Xác Nhận Hủy Đơn: {cancellingOrder.orderCode}
                  </h4>
                </div>
                <button
                  onClick={() => setCancellingOrder(null)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-red-950/30 border border-red-500/20 text-xs text-red-200/90 space-y-1">
                <p className="font-semibold text-red-300">⚠️ Lưu ý an toàn hệ thống:</p>
                <p className="text-[11px] text-slate-600 dark:text-stone-300">
                  Khi xác nhận hủy đơn, lượt sử dụng mã giảm giá voucher (nếu có) sẽ tự động được hoàn trả, các số Serial đồng hồ giữ chỗ sẽ được mở khóa lại cho khách hàng khác.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <label className="text-slate-600 dark:text-stone-300 block font-medium">Lý do hủy đơn hàng:</label>
                <div className="space-y-2">
                  {[
                    'Khách hàng đổi ý / Hủy theo yêu cầu',
                    'Sản phẩm tạm thời hết hàng trong kho',
                    'Sai sót thông tin người nhận / không liên lạc được',
                    'Trùng lặp đơn hàng',
                    'Khác (nhập chi tiết bên dưới)',
                  ].map((r) => (
                    <label
                      key={r}
                      className="flex items-center gap-2 p-2 rounded bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] hover:border-white/[0.15] cursor-pointer text-slate-600 dark:text-stone-300"
                    >
                      <input
                        type="radio"
                        name="cancel_reason"
                        checked={cancelReason === r}
                        onChange={() => setCancelReason(r)}
                        className="accent-[#d4af37]"
                      />
                      <span className="text-[11px]">{r}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <textarea
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Ghi chú thêm nguyên nhân hủy đơn..."
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white text-xs placeholder-stone-500 focus:outline-none focus:border-red-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setCancellingOrder(null)}
                  className="px-3 py-1.5 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 rounded text-xs"
                >
                  Bỏ Qua
                </button>

                <button
                  type="button"
                  disabled={isSubmittingCancel}
                  onClick={handleConfirmCancelOrder}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow transition-all disabled:opacity-40"
                >
                  <FontAwesomeIcon icon={isSubmittingCancel ? faSpinner : faBan} className={isSubmittingCancel ? 'animate-spin' : ''} />
                  {isSubmittingCancel ? 'Đang Hủy Đơn...' : 'Xác Nhận Hủy Đơn Hàng'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 5: TẠO / CẬP NHẬT VẬN ĐƠN GHN EXPRESS (SHIPMENT MODAL)
        ========================================================================= */}
        {shipmentOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                    <FontAwesomeIcon icon={faTruckFast} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                      Vận Đơn & Giao Hàng: {shipmentOrder.orderCode}
                    </h4>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400">
                      Điều phối bưu cục GHN Express hoặc giao hỏa tốc an ninh
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setShipmentOrder(null)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                {/* Carrier */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">Hãng vận chuyển:</label>
                  <select
                    value={shipmentCarrier}
                    onChange={(e) => setShipmentCarrier(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="Giao Hàng Nhanh (GHN Express)">Giao Hàng Nhanh (GHN Express)</option>
                    <option value="Viettel Post - Chuyển Phát Nhanh">Viettel Post - Chuyển Phát Nhanh</option>
                    <option value="Brinks Security - Hỏa Tốc Showroom">Brinks Security - Hỏa Tốc Showroom</option>
                  </select>
                </div>

                {/* Tracking Code */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">
                    Mã Vận Đơn Bưu Cục <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    value={shipmentTrackingCode}
                    onChange={(e) => setShipmentTrackingCode(e.target.value)}
                    placeholder="VD: GHN-LUX-2026-8899"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Shipping Fee */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">Cước Phí Vận Chuyển (₫):</label>
                  <input
                    type="number"
                    value={shipmentFee}
                    onChange={(e) => setShipmentFee(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-slate-500 dark:text-stone-500 mt-0.5 block">
                    Đồng hồ xa xỉ trên website mặc định được miễn cước bảo hiểm 100%.
                  </span>
                </div>

                {/* Note */}
                <div>
                  <label className="text-slate-600 dark:text-stone-300 block mb-1 font-medium">Ghi chú điều phối an ninh:</label>
                  <input
                    type="text"
                    value={shipmentNote}
                    onChange={(e) => setShipmentNote(e.target.value)}
                    placeholder="VD: Hộp nguyên seal kẹp chì, khách kiểm tra đồng hồ trước khi nhận"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-black/60 border border-slate-200 dark:border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShipmentOrder(null)}
                  className="px-3 py-1.5 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 rounded text-xs"
                >
                  Hủy
                </button>

                <button
                  type="button"
                  disabled={isSubmittingShipment}
                  onClick={handleSaveShipment}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow transition-all disabled:opacity-40"
                >
                  <FontAwesomeIcon icon={isSubmittingShipment ? faSpinner : faCheck} className={isSubmittingShipment ? 'animate-spin' : ''} />
                  {isSubmittingShipment ? 'Đang Lưu...' : 'Lưu & Cập Nhật Vận Đơn'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 6: KHO ĐÓNG GÓI NIÊM PHONG SỐ SERI & XUẤT GHN (WAREHOUSE PACK MODAL)
        ========================================================================= */}
        {packingModalOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
            <div className="luxury-card w-full max-w-2xl p-6 rounded-2xl border border-purple-500/30 bg-[#0c130e] space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 flex items-center justify-center text-lg">
                    <FontAwesomeIcon icon={faBox} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Quy Trình Kho Đóng Gói & Xuất GHN: #{packingModalOrder.orderCode}
                    </h4>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400">
                      Gắp số Seri máy từ kho Vault ➔ Xác nhận đóng gói ➔ Xuất sang bưu cục GHN
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setPackingModalOrder(null)}
                  className="p-1 text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {/* Thông tin người nhận hàng */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faLocationDot} className="text-[#9a741e] dark:text-[#d4af37]" />
                  Thông Tin Địa Chỉ Nhận Hàng (Tự Động Đẩy Sang GHN):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-stone-300 pt-1">
                  <div>
                    <span>Người nhận: </span>
                    <strong className="text-slate-900 dark:text-white">
                      {packingModalOrder.address?.receiverName || packingModalOrder.user?.name || 'Khách Hàng'}
                    </strong>
                  </div>
                  <div>
                    <span>Số điện thoại: </span>
                    <strong className="font-mono text-slate-900 dark:text-stone-200">
                      {packingModalOrder.address?.phone || packingModalOrder.user?.phone || '0964694715'}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span>Địa chỉ phát hàng: </span>
                    <span className="text-slate-900 dark:text-stone-200">
                      {packingModalOrder.address?.address || 'Showroom Tràng Tiền Plaza, Hà Nội'}
                    </span>
                  </div>
                  <div className="sm:col-span-2 text-emerald-700 dark:text-emerald-400 font-mono text-[11px] pt-1">
                    Tiền thu hộ COD qua GHN:{' '}
                    <strong>
                      {packingModalOrder.paymentMethod === 'cod' && packingModalOrder.paymentStatus !== 'paid'
                        ? formatVND(packingModalOrder.tongTienDonHang) + ' (Thu tiền mặt khi phát)'
                        : packingModalOrder.paymentStatus === 'paid'
                        ? '0 ₫ (Khách đã thanh toán đủ tiền)'
                        : 'CHƯA THANH TOÁN (CẦN XÁC MINH)'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Danh sách đồng hồ cần gắp số Seri */}
              <div className="space-y-3 text-xs">
                {(() => {
                  const totalUnits = packingModalOrder.items?.reduce((acc, it) => acc + (it.quantity || 1), 0) || 0;
                  return (
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-stone-300 uppercase tracking-wider flex items-center justify-between">
                      <span>Kiểm Định & Chọn Mã Số Seri Máy ({totalUnits} chiếc cỗ máy trong đơn):</span>
                      {loadingPackingSerials && <span className="text-[#9a741e] dark:text-[#d4af37] animate-pulse">Đang tải số Seri khả dụng...</span>}
                    </div>
                  );
                })()}

                <div className="space-y-3">
                  {packingModalOrder.items?.map((item) => {
                    const qty = item.quantity || 1;
                    const availableList = variantAvailableSerials[item.variantId] || [];

                    return (
                      <div
                        key={item.id}
                        className="p-3.5 bg-white dark:bg-black/60 rounded-xl border border-slate-200 dark:border-white/[0.08] space-y-3"
                      >
                        {/* Header thông tin mẫu đồng hồ */}
                        <div className="flex items-start justify-between border-b border-slate-200 dark:border-white/[0.06] pb-2.5">
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white text-sm">
                              {item.variant?.product?.name || `Sản phẩm #${item.variantId}`}
                            </span>
                            <div className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                              {item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'} • Tổng số lượng: <strong className="text-[#9a741e] dark:text-[#d4af37] font-mono">x{qty} chiếc</strong>
                            </div>
                          </div>
                          <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold text-sm">
                            {formatVND(item.giaSanPhamTaiLucDo * qty)}
                          </span>
                        </div>

                        {/* Danh sách từng chiếc độc lập tương ứng với số lượng */}
                        <div className="space-y-2.5">
                          {Array.from({ length: qty }).map((_, slotIndex) => {
                            const slotKey = `${item.id}_${slotIndex}`;
                            const assignedSerial = item.serials && item.serials[slotIndex] ? item.serials[slotIndex] : null;
                            const isConfirmed = Boolean(
                              assignedSerial && (assignedSerial.status === 'sold' || assignedSerial.OrderItemSerial?.saleConfirmedReceived)
                            );
                            const isEditing = Boolean(editingSlots[slotKey]);
                            const isSubmitting = submittingSlotKey === slotKey;

                            const chosenId = selectedPackingSerials[slotKey] !== undefined
                              ? selectedPackingSerials[slotKey]
                              : (assignedSerial ? assignedSerial.id : '');

                            // Lọc các số serial đã được chọn ở các slot khác để tránh trùng lặp
                            const otherChosenIds = Object.entries(selectedPackingSerials)
                              .filter(([k, val]) => k !== slotKey && Boolean(val))
                              .map(([_, val]) => Number(val));

                            const filteredAvailable = availableList.filter(
                              (s) => !otherChosenIds.includes(s.id) || (assignedSerial && s.id === assignedSerial.id)
                            );

                            return (
                              <div
                                key={slotKey}
                                className={`p-3 rounded-xl border transition-all space-y-2.5 ${
                                  isConfirmed && !isEditing
                                    ? 'bg-emerald-950/20 border-emerald-500/30'
                                    : 'bg-white/[0.02] border-white/[0.08]'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                                      isConfirmed && !isEditing
                                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                        : 'bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/25'
                                    }`}>
                                      Chiếc #{slotIndex + 1} / {qty}
                                    </span>
                                    {assignedSerial && (
                                      <span className="text-[11px] text-slate-600 dark:text-stone-400 flex items-center gap-1 font-mono">
                                        Vị trí: <strong className="text-slate-600 dark:text-stone-300">{assignedSerial.location === 'showroom' ? 'Showroom' : 'Tủ Vault'}</strong>
                                      </span>
                                    )}
                                  </div>

                                  {isConfirmed && assignedSerial && !isEditing ? (
                                    <span className="px-2.5 py-0.5 rounded bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-500/50 font-mono text-[11px] font-bold flex items-center gap-1.5 shadow-sm">
                                      <FontAwesomeIcon icon={faCheck} className="text-emerald-700 dark:text-emerald-400 text-[10px]" />
                                      #{assignedSerial.serialNumber} (Đã đối chiếu chuẩn)
                                    </span>
                                  ) : assignedSerial ? (
                                    <span className="text-[11px] text-purple-700 dark:text-purple-300 bg-purple-950/40 border border-purple-500/30 px-2 py-0.5 rounded font-mono flex items-center gap-1">
                                      <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37] text-[10px]" />
                                      Hệ thống chỉ định: <strong>#{assignedSerial.serialNumber}</strong>
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                                      Chưa gán số Seri
                                    </span>
                                  )}
                                </div>

                                {/* Khối thao tác chọn & nút xác nhận riêng cho từng chiếc */}
                                {isConfirmed && assignedSerial && !isEditing ? (
                                  <div className="flex items-center justify-between pt-1.5 border-t border-emerald-500/20 text-xs">
                                    <span className="text-[11px] text-slate-600 dark:text-stone-400 flex items-center gap-1.5">
                                      <FontAwesomeIcon icon={faBarcode} className="text-emerald-700 dark:text-emerald-400 text-[10px]" />
                                      Nắp lưng cỗ máy: <strong className="text-slate-900 dark:text-white font-mono">#{assignedSerial.serialNumber}</strong> đã niêm phong
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingSlots((prev) => ({ ...prev, [slotKey]: true }))}
                                      className="px-2.5 py-1 rounded-md bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/[0.1] text-[11px] font-mono flex items-center gap-1.5 transition-all cursor-pointer"
                                    >
                                      <FontAwesomeIcon icon={faWrench} className="text-[#9a741e] dark:text-[#d4af37] text-[10px]" />
                                      <span>Đổi mã khác</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-white/[0.04]">
                                    <div className="flex items-center gap-2 flex-1">
                                      <label className="text-[11px] text-slate-600 dark:text-stone-300 flex items-center gap-1.5 shrink-0">
                                        <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                                        {assignedSerial ? 'Đối chiếu nắp lưng máy:' : 'Gắp mã số Seri kho:'}
                                      </label>

                                      <select
                                        value={chosenId}
                                        onChange={(e) =>
                                          setSelectedPackingSerials({
                                            ...selectedPackingSerials,
                                            [slotKey]: Number(e.target.value),
                                          })
                                        }
                                        disabled={loadingPackingSerials || isSubmitting}
                                        className="px-3 py-1.5 rounded-lg bg-black/80 border border-slate-200 dark:border-white/[0.15] text-white font-mono text-xs focus:outline-none focus:border-[#d4af37] flex-1 max-w-xs"
                                      >
                                        {assignedSerial && (
                                          <option value={assignedSerial.id}>
                                            ✓ Khớp Seri: #{assignedSerial.serialNumber}
                                          </option>
                                        )}
                                        {!assignedSerial && <option value="">-- Chọn Mã Số Seri Kho --</option>}
                                        {filteredAvailable
                                          .filter((s) => !assignedSerial || s.id !== assignedSerial.id)
                                          .map((s) => (
                                            <option key={s.id} value={s.id}>
                                              {assignedSerial ? 'Đổi sang: ' : ''}#{s.serialNumber} ({s.location === 'showroom' ? 'Showroom' : 'Kho Vault'})
                                            </option>
                                          ))}
                                      </select>
                                    </div>

                                    {/* NÚT XÁC NHẬN RIÊNG CHO TỪNG CHIẾC */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {isEditing && (
                                        <button
                                          type="button"
                                          onClick={() => setEditingSlots((prev) => ({ ...prev, [slotKey]: false }))}
                                          className="px-2.5 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-400 text-xs cursor-pointer"
                                        >
                                          Hủy
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={isSubmitting || !chosenId}
                                        onClick={() => handleConfirmSinglePiece(item, slotIndex, assignedSerial ? assignedSerial.id : null)}
                                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-950/40 transition-all cursor-pointer disabled:opacity-40"
                                      >
                                        <FontAwesomeIcon icon={isSubmitting ? faSpinner : faCheck} className={isSubmitting ? 'animate-spin' : ''} />
                                        <span>{isSubmitting ? 'Đang lưu...' : `✓ Xác Nhận Chiếc #${slotIndex + 1}`}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action buttons & Summary Confirmation Footer */}
              {(() => {
                const totalOrderUnits = packingModalOrder.items?.reduce((acc, itm) => acc + (itm.quantity || 1), 0) || 0;
                let confirmedCount = 0;
                for (const itm of packingModalOrder.items || []) {
                  const serials = itm.serials || [];
                  for (const s of serials) {
                    if (s.status === 'sold' || (s as any).OrderItemSerial?.saleConfirmedReceived) {
                      confirmedCount++;
                    }
                  }
                }
                const allSerialsConfirmed = totalOrderUnits > 0 && confirmedCount >= totalOrderUnits;
                const isCompletelyFinalized = (packingModalOrder.orderStatus === 'packing' || packingModalOrder.orderStatus === 'shipping' || packingModalOrder.orderStatus === 'completed') && allSerialsConfirmed;

                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPackingModalOrder(null)}
                        className="px-3 py-2 bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 rounded-lg text-xs cursor-pointer"
                      >
                        Đóng
                      </button>

                      {/* Thanh tiến độ xác nhận */}
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.06] text-xs font-mono">
                        <span className="text-slate-600 dark:text-stone-400">Tiến độ đối chiếu:</span>
                        <span className={`font-bold ${allSerialsConfirmed ? 'text-emerald-400' : 'text-[#d4af37]'}`}>
                          {confirmedCount} / {totalOrderUnits} chiếc
                        </span>
                        {allSerialsConfirmed && (
                          <FontAwesomeIcon icon={faCircleCheck} className="text-emerald-700 dark:text-emerald-400 text-xs" />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* NÚT TỔNG KẾT XÁC NHẬN TRƯỚC KHI ĐẨY SANG GHN */}
                      <button
                        type="button"
                        disabled={isFinalizingPack || !allSerialsConfirmed}
                        onClick={handleFinalizePacking}
                        className={`px-4 py-2 font-semibold rounded-lg text-xs flex items-center gap-1.5 shadow transition-all cursor-pointer ${
                          isCompletelyFinalized
                            ? 'bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                            : allSerialsConfirmed
                            ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-900/30 animate-pulse'
                            : 'bg-white/[0.03] text-stone-500 border border-white/[0.06] cursor-not-allowed'
                        }`}
                      >
                        <FontAwesomeIcon icon={isFinalizingPack ? faSpinner : faBoxArchive} className={isFinalizingPack ? 'animate-spin' : ''} />
                        {isFinalizingPack
                          ? 'Đang Khóa Tổng Kết...'
                          : isCompletelyFinalized
                          ? `✓ Đã Tổng Kết Niêm Phong (${confirmedCount}/${totalOrderUnits} Chiếc)`
                          : allSerialsConfirmed
                          ? `📦 1. Xác Nhận Tổng Kết Niêm Phong (${confirmedCount}/${totalOrderUnits} Chiếc)`
                          : `Chờ xác nhận đủ ${totalOrderUnits} chiếc (${confirmedCount}/${totalOrderUnits})`}
                      </button>

                      {/* CHỈ XUẤT HIỆN NÚT XUẤT SANG GHN KHI ĐÃ TỔNG KẾT NIÊM PHONG VÀ ĐỦ TẤT CẢ SERI */}
                      {allSerialsConfirmed && isCompletelyFinalized ? (
                        <button
                          type="button"
                          disabled={isDispatchingGHN}
                          onClick={() => handleDispatchGHN(packingModalOrder.id)}
                          className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-900 dark:text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-lg transition-all disabled:opacity-40 cursor-pointer animate-fadeIn"
                        >
                          <FontAwesomeIcon icon={isDispatchingGHN ? faSpinner : faTruckFast} className={isDispatchingGHN ? 'animate-spin' : ''} />
                          {isDispatchingGHN ? 'Đang Đẩy Sang GHN...' : '🚀 2. Xuất Sang GHN Express'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-950/40 px-3 py-2 rounded-lg border border-amber-500/30 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faLock} className="text-amber-700 dark:text-amber-400" />
                          Khóa GHN (Cần xác nhận từng chiếc & bấm Tổng Kết)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 7: CỔNG THANH TOÁN VNPAY TẠI QUẦY POS (SHOWROOM VNPAY GATEWAY)
        ========================================================================= */}
        {posVnpayModalOpen && posPendingOrder && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fadeIn">
            <div className={`luxury-card w-full max-w-lg p-6 rounded-3xl border transition-all duration-300 ${
              posVnpayPaidInfo
                ? 'border-emerald-500/60 bg-gradient-to-b from-[#0a1811] via-[#07100b] to-black shadow-2xl shadow-emerald-950/50'
                : 'border-emerald-500/30 bg-[#080d0a] shadow-2xl'
            } space-y-5 text-stone-200`}>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm border ${
                    posVnpayPaidInfo
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-[#d4af37]/20 text-[#d4af37] border-[#d4af37]/30'
                  }`}>
                    <FontAwesomeIcon icon={posVnpayPaidInfo ? faCircleCheck : faCreditCard} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Cổng Thanh Toán VNPay Tại Quầy
                    </h4>
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                      Mã Đơn: #{posPendingOrder.orderCode || posPendingOrder.id} • Khách: {posPendingOrder.receiverName || selectedCustomer?.name}
                    </span>
                  </div>
                </div>

                {!posVnpayPaidInfo && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Khách hàng chưa hoàn tất thanh toán. Bạn có chắc muốn đóng cửa sổ chờ này?')) {
                        setPosVnpayModalOpen(false);
                      }
                    }}
                    className="w-8 h-8 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faXmark} />
                  </button>
                )}
              </div>

              {/* Status Section */}
              {!posVnpayPaidInfo ? (
                /* CHƯA THANH TOÁN: ĐANG CHỜ KHÁCH QUÉT QR / QUẸT THẺ */
                <div className="space-y-4 text-center">
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-600 dark:text-stone-400 uppercase font-mono tracking-wider">Số tiền cần thanh toán</span>
                    <div className="text-2xl sm:text-3xl font-mono font-bold text-emerald-700 dark:text-emerald-400 tracking-tight">
                      {formatVND(paymentMethod === 'split' ? Number(splitBankAmount) : (posPendingOrder.tongTienDonHang || finalTotal))}
                    </div>
                    {paymentMethod === 'split' && (
                      <span className="text-[10px] text-purple-700 dark:text-purple-300 font-mono block">
                        (Phần VNPay trong đơn Split: {formatVND(Number(splitBankAmount))} • Tiền mặt két: {formatVND(Number(splitCashAmount))})
                      </span>
                    )}
                  </div>

                  {/* QR Code Container */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-black/60 border border-emerald-500/20 inline-block mx-auto shadow-inner">
                    {posVnpayPaymentUrl ? (
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(posVnpayPaymentUrl)}`}
                        alt="QR VNPay Showroom"
                        className="w-48 h-48 mx-auto rounded-lg bg-white p-2"
                      />
                    ) : (
                      <div className="w-48 h-48 flex items-center justify-center text-slate-500 dark:text-stone-500 font-mono text-xs">
                        <FontAwesomeIcon icon={faSpinner} className="animate-spin text-2xl mr-2" />
                        Đang tạo mã QR...
                      </div>
                    )}
                    <span className="text-[10px] text-slate-600 dark:text-stone-400 font-mono block mt-2">
                      Khách hàng mở App Ngân Hàng hoặc Ví VNPay để quét mã
                    </span>
                  </div>

                  {/* Waiting Indicator */}
                  <div className="flex items-center justify-center gap-2 text-xs font-mono text-amber-300/90 py-1.5 bg-amber-500/10 rounded-xl border border-amber-500/20">
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin text-xs text-amber-700 dark:text-amber-400" />
                    <span>Đang chờ tín hiệu giao dịch từ Cổng VNPay...</span>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
                    {posVnpayPaymentUrl && (
                      <button
                        type="button"
                        onClick={() => window.open(posVnpayPaymentUrl, '_blank')}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <FontAwesomeIcon icon={faCreditCard} />
                        <span>Mở Cổng VNPay (Màn Hình Khách)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSimulatePosVnpaySuccess}
                      className="w-full sm:w-auto px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      title="Giả lập thanh toán VNPay thành công để test luồng tại quầy"
                    >
                      <FontAwesomeIcon icon={faRotate} />
                      <span>⚡ [DEV TEST] Giả Lập Khách Đã Trả Tiền</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* ĐÃ THANH TOÁN THÀNH CÔNG: THÔNG BÁO CHI TIẾT & YÊU CẦU THU NGÂN HOÀN TẤT ĐƠN */
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/50 space-y-3 text-center">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto text-xl animate-bounce">
                      <FontAwesomeIcon icon={faCircleCheck} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wide">
                        ĐÃ NHẬN ĐƯỢC GIAO DỊCH CHUYỂN KHOẢN VNPAY!
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-stone-300 mt-0.5">
                        Hệ thống đã xác thực khớp lệnh thanh toán qua Cổng VNPay thành công.
                      </p>
                    </div>

                    {/* Transaction Details Card */}
                    <div className="p-3 rounded-xl bg-white dark:bg-black/60 border border-emerald-500/20 text-left font-mono text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-stone-400">Mã Giao Dịch:</span>
                        <strong className="text-slate-900 dark:text-white">{posVnpayPaidInfo.referenceCode}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-stone-400">Số Tiền Thực Nhận:</span>
                        <strong className="text-emerald-700 dark:text-emerald-400 font-bold">{formatVND(posVnpayPaidInfo.amount)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-stone-400">Cổng / Phương Thức:</span>
                        <span className="text-sky-700 dark:text-sky-300">Cổng VNPay Sandbox (VNPAY-QR / Thẻ)</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-stone-400">Thời Gian Ghi Nhận:</span>
                        <span className="text-slate-600 dark:text-stone-300">{posVnpayPaidInfo.createdAt || 'Vừa xong'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300/90 flex items-center gap-2">
                    <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-700 dark:text-amber-400 shrink-0 text-sm" />
                    <span>Thu ngân vui lòng bấm nút bên dưới để chốt đơn hàng vào ca trực, tự động kích hoạt bảo hành điện tử và in hóa đơn cho khách.</span>
                  </div>

                  {/* Primary Finalize Button */}
                  <button
                    type="button"
                    onClick={handleFinalizePosVnpayOrder}
                    disabled={isCompletingPosOrder}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-900 dark:text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-emerald-950/60 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <FontAwesomeIcon icon={isCompletingPosOrder ? faSpinner : faCheck} className={isCompletingPosOrder ? 'animate-spin' : ''} />
                    <span>{isCompletingPosOrder ? 'Đang Hoàn Tất...' : '✓ BẤM HOÀN TẤT ĐƠN HÀNG & IN HÓA ĐƠN'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            PRINTABLE INVOICE COMPONENT (CHỈ HIỂN THỊ KHI WINDOW.PRINT KÍCH HOẠT)
        ========================================================================= */}
        {orderForPrint && (
          <div id="printable-invoice" className="hidden print:block text-black bg-white p-8 max-w-3xl mx-auto">
            {/* Header */}
            <div className="border-b-2 border-black pb-4 mb-4 flex justify-between items-start">
              <div>
                <h1 className="text-2xl font-bold tracking-widest uppercase">BRU WATCH GENÈVE</h1>
                <p className="text-xs uppercase tracking-wider text-gray-600">Haute Horlogerie & Heritage Boutique</p>
                <p className="text-xs text-gray-700 mt-1">Showroom: Tầng 1, Tràng Tiền Plaza, Hoàn Kiếm, Hà Nội</p>
                <p className="text-xs text-gray-700">Hotline Giám Đốc An Ninh: 1900 8888 • www.bruwatch.vn</p>
              </div>
              <div className="text-right">
                <h2 className="text-xl font-bold uppercase">HÓA ĐƠN BÁN HÀNG</h2>
                <p className="text-xs font-mono font-bold mt-1">Mã đơn: #{orderForPrint.orderCode}</p>
                <p className="text-xs text-gray-600">Ngày lập: {formatOrderDateTime(orderForPrint.createdAt)}</p>
                <p className="text-xs text-gray-600">Kênh bán: {orderForPrint.banOnlineHoacOffline === 'online' ? 'Website Online' : 'Showroom Trực Tiếp'}</p>
              </div>
            </div>

            {/* Customer & Shipping Details */}
            <div className="grid grid-cols-2 gap-4 mb-4 text-xs border border-gray-300 p-3 rounded">
              <div>
                <h3 className="font-bold uppercase mb-1">Khách Hàng:</h3>
                <p>Họ tên: <strong>{orderForPrint.user?.name || 'Khách Vãng Lai'}</strong></p>
                <p>Số điện thoại: <strong>{orderForPrint.user?.phone || 'Chưa cung cấp'}</strong></p>
                <p>Hạng hội viên: <strong>{orderForPrint.user?.tier?.name || 'Member'}</strong></p>
              </div>
              <div>
                <h3 className="font-bold uppercase mb-1">Giao Nhận / Bàn Giao:</h3>
                <p>Người nhận: <strong>{orderForPrint.address?.receiverName || orderForPrint.user?.name || 'Khách nhận tại quầy'}</strong></p>
                <p>Địa chỉ: <strong>{orderForPrint.address?.address || 'Showroom Tràng Tiền Plaza'}</strong></p>
                <p>Vận đơn: <strong>{orderForPrint.shipment?.trackingCode || 'Bàn giao trực tiếp'}</strong></p>
              </div>
            </div>

            {/* Items Table */}
            <table className="w-full text-xs border-collapse border border-gray-300 mb-4">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-300 text-left">
                  <th className="p-2 border-r border-gray-300 w-10 text-center">STT</th>
                  <th className="p-2 border-r border-gray-300">Tên Kiệt Tác & Phiên Bản</th>
                  <th className="p-2 border-r border-gray-300 text-center w-16">SL</th>
                  <th className="p-2 border-r border-gray-300 text-right w-28">Đơn Giá</th>
                  <th className="p-2 text-right w-32">Thành Tiền</th>
                </tr>
              </thead>
              <tbody>
                {orderForPrint.items?.map((item, idx) => (
                  <tr key={item.id} className="border-b border-gray-200">
                    <td className="p-2 border-r border-gray-300 text-center font-mono">{idx + 1}</td>
                    <td className="p-2 border-r border-gray-300">
                      <div className="font-bold">{item.variant?.product?.name || `Sản phẩm #${item.variantId}`}</div>
                      <div className="text-[10px] text-gray-600">{item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'}</div>
                    </td>
                    <td className="p-2 border-r border-gray-300 text-center font-mono">{item.quantity}</td>
                    <td className="p-2 border-r border-gray-300 text-right font-mono">{formatVND(item.giaSanPhamTaiLucDo)}</td>
                    <td className="p-2 text-right font-mono font-bold">{formatVND(item.giaSanPhamTaiLucDo * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Financial Summary */}
            <div className="flex justify-end mb-6 text-xs">
              <div className="w-64 space-y-1 border border-gray-300 p-3 rounded">
                <div className="flex justify-between">
                  <span>Tổng tiền hàng:</span>
                  <span className="font-mono">{formatVND(orderForPrint.tongTienBanDau)}</span>
                </div>
                {orderForPrint.orderVouchers && orderForPrint.orderVouchers.length > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Voucher ({orderForPrint.orderVouchers[0].voucher?.code}):</span>
                    <span className="font-mono">-{formatVND(orderForPrint.orderVouchers[0].discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold border-t border-gray-300 pt-1 text-sm">
                  <span>TỔNG THỰC THU:</span>
                  <span className="font-mono">{formatVND(orderForPrint.tongTienDonHang)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-gray-600 pt-1">
                  <span>Thanh toán:</span>
                  <span className="uppercase font-semibold">{orderForPrint.paymentMethod} ({getPaymentStatusConfig(orderForPrint.paymentStatus).label})</span>
                </div>
              </div>
            </div>

            {/* Signatures & Policy */}
            <div className="border-t border-gray-300 pt-4 text-xs">
              <p className="italic text-[10px] text-gray-600 mb-6">
                * Toàn bộ kiệt tác đồng hồ được bảo hiểm 100% trong quá trình vận chuyển. Quý khách vui lòng giữ hóa đơn này cùng thẻ bảo hành điện tử để hưởng chế độ bảo dưỡng lau dầu chính hãng 5 năm tại BRU WATCH.
              </p>

              <div className="grid grid-cols-2 text-center text-xs">
                <div>
                  <p className="font-bold uppercase">KHÁCH HÀNG KÝ NHẬN</p>
                  <p className="text-[10px] text-gray-500 italic mt-1">(Ký và ghi rõ họ tên)</p>
                  <div className="h-16" />
                </div>
                <div>
                  <p className="font-bold uppercase">ĐẠI DIỆN BOUTIQUE / THU NGÂN</p>
                  <p className="text-[10px] text-gray-500 italic mt-1">(Ký, đóng dấu xác nhận)</p>
                  <div className="h-16" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            FLOATING TOAST NOTIFICATION
        ========================================================================= */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#0c130e] border border-[#d4af37]/50 text-slate-900 dark:text-stone-100 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-300">
            <div className="w-7 h-7 rounded-full bg-[#d4af37]/20 text-[#9a741e] dark:text-[#d4af37] flex items-center justify-center text-xs">
              <FontAwesomeIcon icon={faCheck} />
            </div>
            <span className="text-xs font-medium text-slate-900 dark:text-stone-200">{toastMessage}</span>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

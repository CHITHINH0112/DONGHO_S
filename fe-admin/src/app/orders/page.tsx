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
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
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
  const [selectedPackingSerials, setSelectedPackingSerials] = useState<{ [orderItemId: number]: number }>({});
  const [variantAvailableSerials, setVariantAvailableSerials] = useState<{ [variantId: number]: any[] }>({});
  const [loadingPackingSerials, setLoadingPackingSerials] = useState<boolean>(false);
  const [isSubmittingPack, setIsSubmittingPack] = useState<boolean>(false);
  const [isDispatchingGHN, setIsDispatchingGHN] = useState<boolean>(false);

  // State: View Order Detail Modal
  const [selectedOrderForView, setSelectedOrderForView] = useState<RealOrder | null>(null);

  // State: POS Create Order Modal
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const [activeShift, setActiveShift] = useState<any>(null);
  const [showNoShiftAlertModal, setShowNoShiftAlertModal] = useState<boolean>(false);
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
      const res = await apiClient.get('/shifts/active-shift');
      setActiveShift(res.data?.data?.shift || null);
    } catch (err) {
      setActiveShift(null);
    }
  };

  // Guard mở POS: Bắt buộc phải có Ca Làm Việc đang mở (activeShift)
  const handleOpenPosModal = async () => {
    try {
      const res = await apiClient.get('/shifts/active-shift');
      const currentShift = res.data?.data?.shift || null;
      setActiveShift(currentShift);
      if (!currentShift) {
        setShowNoShiftAlertModal(true);
        return;
      }
      setIsPosModalOpen(true);
    } catch (err) {
      setActiveShift(null);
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

  useEffect(() => {
    setTodayStr(new Date().toISOString().split('T')[0]);
    fetchOrders();
    fetchActiveShift();
    fetchProducts();
  }, []);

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
        return { label: 'Bàn Giao Hoàn Tất', color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'cancelled':
        return { label: 'Đã Hủy Đơn', color: 'bg-red-500/15 text-red-400 border-red-500/30' };
      case 'returned':
        return { label: 'Đổi Trả Hàng', color: 'bg-orange-500/15 text-orange-400 border-orange-500/30' };
      default: // pending
        return { label: 'Chờ Tiếp Nhận', color: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
    }
  };

  const getPaymentStatusConfig = (status: string) => {
    switch (status) {
      case 'paid':
        return { label: 'Đã Thu Đủ Tiền', color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'partially_paid':
        return { label: 'Thu Thiếu Một Phần', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'refunded':
        return { label: 'Đã Hoàn Tiền', color: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
      default: // unpaid
        return { label: 'Chưa Thanh Toán', color: 'bg-stone-500/15 text-stone-300 border-stone-500/30' };
    }
  };

  // Cập nhật trạng thái đơn hàng (orderStatus & tùy chọn paymentStatus)
  const handleUpdateOrderStatus = async (orderId: number, newOrderStatus: string, newPaymentStatus?: string) => {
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

  // Mở modal Đóng gói Seri & Xuất GHN cho kho
  const handleOpenPackingModal = async (order: RealOrder) => {
    setPackingModalOrder(order);
    setLoadingPackingSerials(true);
    const initialSerials: { [orderItemId: number]: number } = {};
    const serialsMap: { [variantId: number]: any[] } = {};

    try {
      for (const item of order.items || []) {
        if (item.serials && item.serials.length > 0) {
          initialSerials[item.id] = item.serials[0].id;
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

  // Xác nhận đóng gói đúng số Seri
  const handleConfirmPackSerials = async () => {
    if (!packingModalOrder) return;
    const itemSerials = Object.entries(selectedPackingSerials).map(([orderItemId, serialId]) => ({
      orderItemId: Number(orderItemId),
      serialId: Number(serialId),
    }));

    if (itemSerials.length === 0) {
      alert('Vui lòng chọn số Serial cho các mẫu đồng hồ trong đơn.');
      return;
    }

    setIsSubmittingPack(true);
    try {
      const res = await apiClient.post(`/orders/${packingModalOrder.id}/warehouse-pack`, { itemSerials });
      if (res.data?.success) {
        const updated = res.data.data;
        setOrders((prev) => prev.map((o) => (o.id === packingModalOrder.id ? { ...o, ...updated } : o)));
        setPackingModalOrder(updated);
        if (selectedOrderForView && selectedOrderForView.id === packingModalOrder.id) {
          setSelectedOrderForView(updated);
        }
        showToast(`✓ Kho đã xác nhận đóng gói đúng Seri đơn #${packingModalOrder.orderCode}!`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xác nhận đóng gói');
    } finally {
      setIsSubmittingPack(false);
    }
  };

  // Xuất đơn sang GHN Express 1-chạm (tự động đẩy thông tin địa chỉ & COD)
  const handleDispatchGHN = async (orderId: number) => {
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
      if (s?.location === 'showroom' || s?.warehouseConfirmedAt) {
        const updated = [...cartItems];
        updated[itemIdx].handoverStatus = 'warehouse_delivered';
        updated[itemIdx].warehouseStaffName = s?.warehouseStaff?.name;
        setCartItems(updated);
        alert(`📦 Kho đã mang đồng hồ ra quầy! Thu ngân vui lòng kiểm tra xem phải đúng số Seri #${item.serialNumber} chưa.`);
      } else {
        alert(`⏳ Kho đang chuẩn bị đồng hồ Seri ${item.serialNumber}. Vui lòng đợi trong giây lát...`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi kiểm tra trạng thái máy');
    }
  };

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

  const handleRemoveFromCart = (index: number) => {
    setCartItems(cartItems.filter((_, i) => i !== index));
  };

  // Calculate totals
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Auto-suggest Vouchers when customer or subtotal changes
  useEffect(() => {
    if (subtotal > 0) {
      apiClient
        .post('/vouchers/suggest-pos', {
          phone: selectedCustomer?.phone || '',
          subtotal,
        })
        .then((res) => {
          const vouchers = res.data?.data?.availableVouchers || [];
          setSuggestedVouchers(vouchers);
        })
        .catch(() => {
          setSuggestedVouchers([]);
        });
    } else {
      setSuggestedVouchers([]);
      setSelectedVoucherId(null);
      setDiscountAmount(0);
    }
  }, [selectedCustomer, subtotal]);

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
      disc = (subtotal * Number(v.discountValue)) / 100;
      if (v.maxDiscountAmount && Number(v.maxDiscountAmount) > 0) {
        disc = Math.min(disc, Number(v.maxDiscountAmount));
      }
    } else {
      disc = Math.min(subtotal, Number(v.discountValue));
    }
    setDiscountAmount(Math.round(disc));
  };

  const finalTotal = Math.max(0, subtotal - discountAmount);

  // Update split payment default values when total changes
  useEffect(() => {
    if (paymentMethod === 'split') {
      setSplitCashAmount(String(Math.floor(finalTotal / 2)));
      setSplitBankAmount(String(finalTotal - Math.floor(finalTotal / 2)));
    }
  }, [paymentMethod, finalTotal]);

  // Handle Submit Order
  const handleSubmitPOSOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) {
      alert('Không thể thanh toán: Hiện tại không có ca làm việc nào đang mở. Vui lòng mở ca trước.');
      setIsPosModalOpen(false);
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

      let paymentsPayload = undefined;
      if (paymentMethod === 'split') {
        const cashPart = Number(splitCashAmount) || 0;
        const bankPart = Number(splitBankAmount) || 0;
        if (cashPart + bankPart !== finalTotal) {
          alert(
            `Tổng tiền mặt (${formatVND(cashPart)}) + Chuyển khoản (${formatVND(bankPart)}) phải bằng tổng đơn (${formatVND(finalTotal)})`
          );
          setSubmittingOrder(false);
          return;
        }
        paymentsPayload = [
          { method: 'cash', amount: cashPart, note: 'Thu tiền mặt tại quầy' },
          { method: 'bank_transfer', amount: bankPart, note: 'Khách chuyển khoản VietQR' },
        ];
      } else {
        paymentsPayload = [
          {
            method: paymentMethod,
            amount: finalTotal,
            note: paymentMethod === 'cash' ? 'Thu tiền mặt két' : 'Chuyển khoản VietQR',
          },
        ];
      }

      await apiClient.post('/orders', {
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
        orderStatus: 'completed',
        paymentStatus: 'paid',
      });

      alert(
        `✓ ĐÃ THANH TOÁN VÀ XUẤT ĐƠN HÀNG THÀNH CÔNG!\n\n` +
        `• Khách hàng: ${selectedCustomer.name} (${selectedCustomer.phone || 'SĐT'})\n` +
        `• Tiền đã ghi nhận vào két ca trực hiện tại.\n` +
        `• Thẻ bảo hành điện tử chính hãng đã ĐƯỢC TỰ ĐỘNG KÍCH HOẠT (ACTIVE) NGAY LẬP TỨC cho tài khoản khách hàng.\n` +
        `• Khách hàng có thể tra cứu và quản lý thẻ bảo hành trên hệ thống ngay bây giờ.`
      );
      setIsPosModalOpen(false);
      setCartItems([]);
      setSelectedCustomer(null);
      setSelectedVoucherId(null);
      setDiscountAmount(0);
      await fetchOrders();
      await fetchActiveShift();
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

  // Calculate Real Today Statistics
  const todayOrders = orders.filter((o) => todayStr && o.createdAt && o.createdAt.startsWith(todayStr));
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
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-white/[0.06] bg-black/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/30 flex items-center justify-center">
              <FontAwesomeIcon icon={faReceipt} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-stone-400">Doanh thu thanh toán hôm nay:</span>
                <span className="text-sm font-semibold text-[#d4af37] font-mono">
                  {formatVND(todayRevenue)}
                </span>
              </div>
              <span className="text-[11px] text-stone-400 font-light">
                {todayOrders.length} đơn phát sinh hôm nay • {orders.length} đơn trên toàn hệ thống
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {/* Live shift indicator badge */}
            {activeShift ? (
              <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <FontAwesomeIcon icon={faCashRegister} className="text-emerald-400 text-[11px]" />
                <span>Ca trực #{activeShift.id}: {activeShift.cashier?.name || 'Đang mở'}</span>
              </span>
            ) : (
              <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-medium bg-amber-500/10 text-amber-300 border border-amber-500/20">
                <FontAwesomeIcon icon={faTriangleExclamation} className="text-amber-400 text-[11px]" />
                <span>Chưa có ca làm việc</span>
              </span>
            )}

            <button
              onClick={() => {
                fetchOrders();
                fetchActiveShift();
              }}
              disabled={loading}
              className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-stone-300 border border-white/[0.08] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <FontAwesomeIcon icon={faArrowsRotate} className={loading ? 'animate-spin' : ''} />
              Cập Nhật
            </button>

            <button
              onClick={handleOpenPosModal}
              className="px-4 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
            >
              <FontAwesomeIcon icon={faPlus} />
              Lập Đơn Mới Tại Quầy (POS)
            </button>
          </div>
        </div>

        {/* =========================================================================
            BẢNG DANH SÁCH ĐƠN HÀNG THỰC TẾ (REAL ORDERS TABLE)
        ========================================================================= */}
        <div className="luxury-card rounded-xl border border-white/[0.06] overflow-hidden bg-black/40">
          {/* Header Controls & Filters */}
          <div className="p-4 border-b border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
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
                  className="w-48 sm:w-56 px-3 py-1.5 pl-8 rounded-lg bg-white/[0.03] border border-white/[0.08] text-xs text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                />
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-500 text-[11px]"
                />
              </div>

              {/* Order Status Tabs */}
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/[0.06] text-[11px] overflow-x-auto max-w-full">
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
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/[0.06] text-[11px] overflow-x-auto max-w-full">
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
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/[0.06] text-[11px]">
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
              <thead className="bg-white/[0.03] border-b border-white/[0.06] text-stone-400 uppercase tracking-wider text-[10px]">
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
              <tbody className="divide-y divide-white/[0.04]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-stone-500 whitespace-nowrap">
                      Đang tải danh sách đơn hàng thực tế...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-stone-500 whitespace-nowrap">
                      <div className="space-y-3">
                        <div className="w-12 h-12 rounded-full bg-white/[0.03] border border-white/[0.06] flex items-center justify-center mx-auto text-stone-400">
                          <FontAwesomeIcon icon={faReceipt} className="text-xl" />
                        </div>
                        <p className="text-stone-400 text-xs font-light">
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
                      <tr key={order.id} className="hover:bg-white/[0.02] transition-colors">
                        {/* Order Code & Date */}
                        <td className="py-3 px-4 whitespace-nowrap font-mono">
                          <div className="text-[#d4af37] font-semibold">{order.orderCode}</div>
                          <div className="text-[10px] text-stone-400">
                            {formatOrderDateTime(order.createdAt)}
                          </div>
                        </td>

                        {/* Customer */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {order.user ? (
                            <div>
                              <div className="text-white font-medium flex items-center gap-1.5">
                                {order.user.name}
                                {order.user.tier && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/30">
                                    {order.user.tier.name}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-stone-400 font-mono">
                                {order.user.phone || order.user.email || 'Khách vãng lai'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-stone-400 italic">Khách vãng lai tại quầy</span>
                          )}
                        </td>

                        {/* Watch Item */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {firstItem?.variant?.product ? (
                            <div>
                              <div className="text-stone-200 max-w-xs truncate font-medium">
                                {firstItem.variant.product.name}
                              </div>
                              <div className="text-[10px] text-stone-400">
                                {firstItem.variant.color || firstItem.variant.sku || 'Bản Tiêu Chuẩn'}{' '}
                                {itemCount > 1 && (
                                  <span className="text-[#d4af37] font-semibold font-mono">
                                    (+{itemCount - 1} món khác)
                                  </span>
                                )}
                              </div>
                              {/* Số Seri máy được chỉ định / đã niêm phong */}
                              {firstItem?.serials && firstItem.serials.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {firstItem.serials.map((s: any) => (
                                    <span
                                      key={s.id}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                                        s.status === 'sold'
                                          ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
                                          : 'bg-purple-950/40 text-purple-300 border-purple-500/30'
                                      }`}
                                      title={s.status === 'sold' ? 'Đã niêm phong xuất kho' : 'Seri hệ thống chỉ định (Giữ chỗ FIFO)'}
                                    >
                                      <FontAwesomeIcon icon={faBarcode} className="text-[9px] text-[#d4af37]" />
                                      {s.status === 'sold' ? '✓ ' : '🎯 '}#{s.serialNumber}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-stone-400 italic">Đơn hàng {itemCount} sản phẩm</span>
                          )}
                        </td>

                        {/* Channel & Shift */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {order.banOnlineHoacOffline === 'offline' ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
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
                              <span className="text-[10px] text-stone-400 font-mono">
                                (Ca #{order.shiftId})
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Payment Method & Status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5">
                              {order.paymentMethod === 'cash' ? (
                                <span className="text-[#d4af37] font-mono text-[11px] inline-flex items-center gap-1">
                                  <FontAwesomeIcon icon={faMoneyBillWave} className="text-[10px]" />
                                  Tiền Mặt Két
                                </span>
                              ) : order.paymentMethod === 'bank_transfer' || order.paymentMethod === 'vnpay' ? (
                                <span className="text-sky-400 font-mono text-[11px] inline-flex items-center gap-1">
                                  <FontAwesomeIcon icon={faBuildingColumns} className="text-[10px]" />
                                  VietQR Ngân Hàng
                                </span>
                              ) : order.paymentMethod === 'mixed' ? (
                                <span className="text-purple-400 font-mono text-[11px] inline-flex items-center gap-1">
                                  <FontAwesomeIcon icon={faCoins} className="text-[10px]" />
                                  Hỗn Hợp (Split)
                                </span>
                              ) : (
                                <span className="text-stone-400 font-mono text-[11px] uppercase">
                                  {order.paymentMethod}
                                </span>
                              )}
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
                        <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-white">
                          {formatVND(order.tongTienDonHang)}
                          {order.orderVouchers && order.orderVouchers.length > 0 && (
                            <div className="text-[9px] text-emerald-400 font-normal">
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
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'confirmed')}
                                disabled={updatingOrderId === order.id}
                                className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 border border-sky-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Duyệt đơn hàng trực tuyến này"
                              >
                                <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faCheck} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                <span>Duyệt Đơn</span>
                              </button>
                            )}

                            {order.orderStatus === 'confirmed' && (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'packing')}
                                disabled={updatingOrderId === order.id}
                                className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-400 border border-purple-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Chuyển sang khâu đóng gói niêm phong kẹp chì"
                              >
                                <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faBox} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                <span>Đóng Gói</span>
                              </button>
                            )}

                            {order.orderStatus === 'packing' && (
                              <button
                                onClick={() => handleOpenPackingModal(order)}
                                className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Đóng gói niêm phong số Seri và xuất sang bưu cục GHN Express"
                              >
                                <FontAwesomeIcon icon={faBox} />
                                <span>Đóng Gói & Xuất GHN</span>
                              </button>
                            )}

                            {order.orderStatus === 'shipping' && (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'completed', 'paid')}
                                disabled={updatingOrderId === order.id}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                                title="Xác nhận khách đã nhận kiệt tác & tự động kích hoạt bảo hành online"
                              >
                                <FontAwesomeIcon icon={updatingOrderId === order.id ? faSpinner : faCheckDouble} className={updatingOrderId === order.id ? 'animate-spin' : ''} />
                                <span>Hoàn Tất & Bảo Hành</span>
                              </button>
                            )}

                            {/* Collect money quick action if unpaid */}
                            {(order.paymentStatus === 'unpaid' || order.paymentStatus === 'partially_paid') && order.orderStatus !== 'cancelled' && (
                              <button
                                onClick={() => handleUpdatePaymentStatus(order.id, 'paid')}
                                disabled={updatingOrderId === order.id}
                                className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer"
                                title="Xác nhận đã thu đủ tiền"
                              >
                                <FontAwesomeIcon icon={faMoneyBillWave} />
                              </button>
                            )}

                            {/* Shipment modal trigger for online orders */}
                            {order.banOnlineHoacOffline === 'online' && (
                              <button
                                onClick={() => handleOpenShipmentModal(order)}
                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-sky-400 border border-white/[0.08] transition-colors cursor-pointer"
                                title="Cập nhật Vận đơn GHN Express"
                              >
                                <FontAwesomeIcon icon={faTruckFast} />
                              </button>
                            )}

                            {/* Print Invoice button */}
                            <button
                              onClick={() => handlePrint(order)}
                              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-amber-400 border border-white/[0.08] transition-colors cursor-pointer"
                              title="In Hóa Đơn & Biên Bản Bàn Giao"
                            >
                              <FontAwesomeIcon icon={faPrint} />
                            </button>

                            {/* View Detail button */}
                            <button
                              onClick={() => setSelectedOrderForView(order)}
                              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 hover:text-white border border-white/[0.08] transition-colors cursor-pointer"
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
            MODAL CẢNH BÁO: CHƯA CÓ CA LÀM VIỆC ĐANG MỞ (SHIFT REQUIRED GUARD)
        ========================================================================= */}
        {showNoShiftAlertModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-amber-500/30 bg-[#0c130e] text-stone-200 shadow-2xl space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0 text-lg">
                  <FontAwesomeIcon icon={faCashRegister} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                    Chưa Có Ca Làm Việc Nào Đang Mở
                  </h3>
                  <p className="text-xs text-stone-300 mt-1.5 leading-relaxed">
                    Để đảm bảo tính chính xác cho quỹ két boutique, đối soát tiền mặt và chuyển khoản VietQR, nhân viên thu ngân bắt buộc phải <strong className="text-amber-300">Mở Ca & Xác Nhận Tiền Đầu Ca</strong> trước khi lập đơn bán lẻ tại quầy.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/[0.06] text-[11px] text-stone-400 space-y-1">
                <p className="flex items-center gap-2 text-stone-300 font-medium">
                  <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-400" />
                  Quy định kiểm soát doanh thu POS:
                </p>
                <p>• Mọi đơn bán tại Showroom phải được hạch toán vào mã ca làm việc cụ thể.</p>
                <p>• Tránh thất thoát và đảm bảo bàn giao tiền két ăn khớp khi chốt ca.</p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowNoShiftAlertModal(false)}
                  className="px-4 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Để Sau
                </button>
                <Link
                  href="/shifts"
                  onClick={() => setShowNoShiftAlertModal(false)}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-[#d4af37] hover:from-amber-500 hover:to-amber-400 text-black font-semibold text-xs flex items-center gap-2 shadow-lg shadow-amber-950/40 transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faArrowRight} />
                  <span>Đến Trang Mở Ca Làm Việc</span>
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
            <div className="luxury-card w-full max-w-4xl p-6 rounded-2xl border border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[92vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#00844e]/20 text-[#00844e] border border-[#00844e]/30 flex items-center justify-center">
                    <FontAwesomeIcon icon={faStore} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white tracking-wide uppercase">
                      Lập Đơn Hàng Mới Tại Quầy (POS Checkout)
                    </h3>
                    <span className="text-[11px] text-stone-400">
                      Bán lẻ đồng hồ trực tiếp, tra cứu khách VIP, tự động gợi ý Voucher & liên thông két ca trực
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsPosModalOpen(false)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleSubmitPOSOrder} className="space-y-5 text-xs">
                {/* 1. KHỐI KHÁCH HÀNG & NÚT TẠO NHANH */}
                <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                      <FontAwesomeIcon icon={faUser} className="text-[#d4af37]" />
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
                          <span className="font-semibold text-white text-sm">
                            {selectedCustomer.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/30">
                            {selectedCustomer.tier?.name || 'Thành viên Mới'}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-stone-400 text-[11px] font-mono">
                          <span>SĐT: <strong className="text-stone-200">{selectedCustomer.phone || 'Chưa có'}</strong></span>
                          <span>•</span>
                          <span>Email: <strong className="text-stone-200">{selectedCustomer.email || 'Chưa có'}</strong></span>
                          <span>•</span>
                          <span>Đã tích lũy: <strong className="text-[#d4af37]">{formatVND(selectedCustomer.totalSpending)}</strong></span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(null)}
                        className="px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 border border-white/[0.1]"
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
                          className="w-full px-3 py-2 pl-8 rounded-lg bg-black/60 border border-white/[0.1] text-white placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
                        />
                        <FontAwesomeIcon
                          icon={faMagnifyingGlass}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-500"
                        />
                      </div>

                      {/* Dropdown search suggestions */}
                      {customerSearchResults.length > 0 && (
                        <div className="p-2 rounded-lg bg-black/90 border border-white/[0.1] max-h-48 overflow-y-auto space-y-1">
                          {customerSearchResults.map((cust) => (
                            <div
                              key={cust.id}
                              onClick={() => {
                                setSelectedCustomer(cust);
                                setCustomerSearchResults([]);
                                setCustomerSearchKeyword('');
                              }}
                              className="p-2 rounded hover:bg-white/[0.05] cursor-pointer flex items-center justify-between text-stone-300 transition-colors"
                            >
                              <div>
                                <span className="font-semibold text-white">{cust.name}</span>
                                <span className="ml-2 font-mono text-[11px] text-stone-400">({cust.phone || cust.email})</span>
                              </div>
                              <span className="text-[#d4af37] text-[10px] font-medium">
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
                <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] space-y-3">
                  <label className="text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                    <FontAwesomeIcon icon={faStore} className="text-[#d4af37]" />
                    Chọn Mẫu Đồng Hồ & Mã Số Seri Xuất Bán:
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    {/* Select Product */}
                    <div className="sm:col-span-4">
                      <label className="text-[10px] text-stone-400 block mb-1">Mẫu Đồng Hồ:</label>
                      <select
                        value={selectedProductId}
                        onChange={(e) => {
                          setSelectedProductId(e.target.value);
                          setSelectedVariantId('');
                          setSelectedSerialId('');
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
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
                      <label className="text-[10px] text-stone-400 block mb-1">Phiên Bản / Mặt Số:</label>
                      <select
                        value={selectedVariantId}
                        onChange={(e) => {
                          setSelectedVariantId(e.target.value);
                          setSelectedSerialId('');
                        }}
                        disabled={!selectedProductId}
                        className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37] disabled:opacity-40"
                      >
                        <option value="">-- Chọn Phiên Bản --</option>
                        {availableProducts
                          .find((p) => String(p.id) === String(selectedProductId))
                          ?.variants?.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.color || v.sku || 'Bản Tiêu Chuẩn'} - {formatVND(v.price)}
                            </option>
                          ))}
                      </select>
                    </div>

                    {/* Select Serial Number manually */}
                    <div className="sm:col-span-4">
                      <label className="text-[10px] text-stone-400 mb-1 flex items-center justify-between">
                        <span>Mã Số Seri Đáy Máy (Khả dụng):</span>
                        {loadingSerials && <span className="text-[#d4af37] animate-pulse">Đang tải...</span>}
                      </label>
                      <select
                        value={selectedSerialId}
                        onChange={(e) => setSelectedSerialId(e.target.value)}
                        disabled={!selectedVariantId || loadingSerials || availableSerialsForVariant.length === 0}
                        className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37] disabled:opacity-40"
                      >
                        <option value="">
                          {loadingSerials
                            ? '-- Đang tải Serial kho... --'
                            : availableSerialsForVariant.length === 0
                            ? '-- Hết hàng (Không có Serial) --'
                            : '-- Chọn Mã Số Seri Thủ Công --'}
                        </option>
                        {availableSerialsForVariant.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.serialNumber} ({s.location === 'showroom' ? 'Showroom' : 'Kho Vault'})
                          </option>
                        ))}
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
                    <div className="pt-2 border-t border-white/[0.06] space-y-3">
                      <div className="text-[11px] text-stone-400 uppercase tracking-wider font-semibold flex items-center justify-between">
                        <span>Danh Sách Đồng Hồ & Quy Trình Bàn Giao Seri ({cartItems.length}):</span>
                        <span className="text-[10px] text-[#d4af37]">Yêu cầu kho ➔ Xác nhận Seri ➔ Khách ưng thanh toán</span>
                      </div>

                      <div className="space-y-2.5">
                        {cartItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3 bg-black/50 rounded-xl border border-white/[0.07] text-stone-300 space-y-2.5 shadow-sm"
                          >
                            <div className="flex items-start justify-between">
                              <div>
                                <div className="font-semibold text-white text-sm">{item.productName}</div>
                                <div className="text-[11px] text-stone-400">
                                  {item.variantDetail} • Đơn giá:{' '}
                                  <span className="font-mono text-[#d4af37]">{formatVND(item.price)}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="font-mono font-bold text-[#d4af37] text-sm">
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
                            <div className="p-3 rounded-lg bg-black/60 border border-white/[0.08] text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-white/[0.06]">
                                <div className="flex items-center gap-2">
                                  <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                                  <span className="text-stone-400 text-[11px]">Mã Số Seri:</span>
                                  <span className="font-mono font-bold text-white bg-white/[0.1] px-2 py-0.5 rounded text-[11px] tracking-wider">
                                    {item.serialNumber}
                                  </span>
                                </div>

                                <div>
                                  {item.handoverStatus === 'none' && (
                                    <span className="px-2 py-0.5 rounded bg-stone-800 text-stone-300 text-[10px]">
                                      Chưa yêu cầu kho
                                    </span>
                                  )}
                                  {item.handoverStatus === 'requested' && (
                                    <span className="px-2 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-500/30 text-[10px] animate-pulse">
                                      ⏳ Chờ kho mang ra quầy
                                    </span>
                                  )}
                                  {item.handoverStatus === 'warehouse_delivered' && (
                                    <span className="px-2 py-0.5 rounded bg-blue-950/70 text-blue-300 border border-blue-500/30 text-[10px]">
                                      📦 Kho đã mang ra - Chờ kiểm tra
                                    </span>
                                  )}
                                  {item.handoverStatus === 'sale_confirmed' && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold flex items-center gap-1">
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
                                  className="w-full py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 rounded font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <FontAwesomeIcon icon={faTruckFast} />
                                  Yêu Cầu Kho Đem Hàng Ra Quầy
                                </button>
                              )}

                              {item.handoverStatus === 'requested' && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-amber-200/80">
                                    Đã phát lệnh tới Kho. Nhân viên kho đang lấy đồng hồ ra quầy...
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCheckWarehouseDeliveryStatus(idx)}
                                    className="px-2.5 py-1 bg-white/[0.08] hover:bg-white/[0.15] text-stone-200 rounded text-[11px] flex items-center gap-1 transition-colors"
                                  >
                                    <FontAwesomeIcon icon={faRotate} />
                                    Kiểm Tra Kho Đã Đưa Ra Chưa
                                  </button>
                                </div>
                              )}

                              {item.handoverStatus === 'warehouse_delivered' && (
                                <div className="space-y-2">
                                  <p className="text-[11px] text-stone-300">
                                    🔍 <span className="text-white font-medium">Kho đã bàn giao máy:</span> Thu ngân vui lòng kiểm tra thực tế xem phải đúng số Seri{' '}
                                    <span className="font-mono text-[#d4af37] font-bold">{item.serialNumber}</span> chưa?
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmSerialMatch(idx, false)}
                                      className="flex-1 py-1.5 bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 rounded font-semibold text-xs transition-colors"
                                    >
                                      ❌ Báo Sai Seri (Hoàn Kho)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmSerialMatch(idx, true)}
                                      className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-semibold text-xs flex items-center justify-center gap-1.5 shadow transition-colors"
                                    >
                                      <FontAwesomeIcon icon={faCheck} />
                                      ✓ Xác Nhận Đúng Seri
                                    </button>
                                  </div>
                                </div>
                              )}

                              {item.handoverStatus === 'sale_confirmed' && (
                                <div className="text-[11px] text-emerald-300/90 flex items-center gap-1.5">
                                  <FontAwesomeIcon icon={faShieldHalved} className="text-[#d4af37]" />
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
                </div>

                {/* 3. TỰ ĐỘNG GỢI Ý VOUCHER CHO KHÁCH (AUTO-SUGGEST OFFLINE VOUCHER) */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] space-y-2.5">
                    <label className="text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                      <FontAwesomeIcon icon={faTicket} className="text-[#d4af37]" />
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
                                  : 'bg-black/50 border-white/[0.08] text-stone-400 hover:border-white/[0.2]'
                              }`}
                            >
                              <div>
                                <div className="font-mono font-bold text-[#d4af37] flex items-center gap-1.5">
                                  {v.code}
                                  {isSelected && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                  )}
                                </div>
                                <div className="text-[10px] text-stone-300">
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
                      <span className="text-stone-500 italic block">
                        Không có voucher offline nào phù hợp với tổng tiền hoặc hạng của khách hiện tại.
                      </span>
                    )}
                  </div>
                )}

                {/* 4. THANH TOÁN & ĐỐI SOÁT CA TRỰC KÉT SẮT */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-stone-300 font-semibold flex items-center gap-1.5 uppercase text-[11px]">
                        <FontAwesomeIcon icon={faCoins} className="text-[#d4af37]" />
                        Hình Thức Thanh Toán & Đối Soát Két:
                      </label>

                      {activeShift ? (
                        <span className="text-[11px] text-emerald-400 font-mono bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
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
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all ${
                          paymentMethod === 'cash'
                            ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37]'
                            : 'bg-black/50 border-white/[0.08] text-stone-400 hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faMoneyBillWave} className="block mx-auto mb-1 text-sm" />
                        Tiền Mặt Két (100%)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all ${
                          paymentMethod === 'bank_transfer'
                            ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                            : 'bg-black/50 border-white/[0.08] text-stone-400 hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faBuildingColumns} className="block mx-auto mb-1 text-sm" />
                        VietQR Ngân Hàng (100%)
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('split')}
                        className={`p-2.5 rounded-lg border text-center font-medium transition-all ${
                          paymentMethod === 'split'
                            ? 'bg-purple-500/20 border-purple-400 text-purple-300'
                            : 'bg-black/50 border-white/[0.08] text-stone-400 hover:text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={faCoins} className="block mx-auto mb-1 text-sm" />
                        Thanh Toán Hỗn Hợp (Split)
                      </button>
                    </div>

                    {/* Split Payment Inputs */}
                    {paymentMethod === 'split' && (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-black/60 border border-purple-500/30">
                        <div>
                          <label className="text-stone-300 block mb-1">
                            Tiền Mặt Vào Két (đ):
                          </label>
                          <input
                            type="number"
                            value={splitCashAmount}
                            onChange={(e) => {
                              const cash = Number(e.target.value) || 0;
                              setSplitCashAmount(e.target.value);
                              setSplitBankAmount(String(Math.max(0, finalTotal - cash)));
                            }}
                            className="w-full px-3 py-1.5 rounded bg-black border border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                          />
                        </div>

                        <div>
                          <label className="text-stone-300 block mb-1">
                            Chuyển Khoản Ngân Hàng (đ):
                          </label>
                          <input
                            type="number"
                            value={splitBankAmount}
                            onChange={(e) => {
                              const bank = Number(e.target.value) || 0;
                              setSplitBankAmount(e.target.value);
                              setSplitCashAmount(String(Math.max(0, finalTotal - bank)));
                            }}
                            className="w-full px-3 py-1.5 rounded bg-black border border-white/[0.1] text-white font-mono focus:outline-none focus:border-sky-400"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. TỔNG KẾT VÀ NÚT CHỐT ĐƠN */}
                {cartItems.length > 0 && (
                  <div className="p-4 rounded-xl bg-black/60 border border-[#d4af37]/30 space-y-2">
                    <div className="flex justify-between text-stone-400">
                      <span>Tổng tiền hàng tạm tính:</span>
                      <span className="font-mono text-white">{formatVND(subtotal)}</span>
                    </div>

                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Chiết khấu mã giảm giá:</span>
                        <span className="font-mono font-semibold">-{formatVND(discountAmount)}</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-white/[0.08] flex justify-between items-center text-sm">
                      <span className="text-white font-semibold uppercase">Tổng Thanh Toán Thực Tế:</span>
                      <span className="text-xl font-mono font-bold text-[#d4af37]">
                        {formatVND(finalTotal)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Cảnh báo nếu chưa có ca làm việc */}
                {!activeShift && (
                  <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/30 text-xs text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <FontAwesomeIcon icon={faTriangleExclamation} className="text-red-400 shrink-0 text-sm" />
                      <span>Chưa có Ca Làm Việc nào đang mở. Bắt buộc phải mở ca để hạch toán vào quỹ két trước khi thanh toán.</span>
                    </div>
                    <Link
                      href="/shifts"
                      onClick={() => setIsPosModalOpen(false)}
                      className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/40 rounded text-xs shrink-0 flex items-center gap-1.5 font-medium transition-colors"
                    >
                      <span>Mở Ca Ngay</span>
                      <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                    </Link>
                  </div>
                )}

                {/* Cảnh báo nếu còn đồng hồ chưa được thu ngân kiểm đúng Seri */}
                {cartItems.length > 0 && cartItems.some((item) => item.handoverStatus !== 'sale_confirmed') && (
                  <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2.5">
                    <FontAwesomeIcon icon={faTriangleExclamation} className="text-amber-400 shrink-0 text-sm" />
                    <span>
                      Cần bấm <b>&quot;Yêu Cầu Kho Đem Hàng Ra&quot;</b> và <b>&quot;Xác Nhận Đúng Seri&quot;</b> cho toàn bộ đồng hồ trong giỏ trước khi nhận tiền thanh toán.
                    </span>
                  </div>
                )}

                {/* Submit Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setIsPosModalOpen(false)}
                    className="px-4 py-2 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded-lg text-xs cursor-pointer"
                  >
                    Đóng
                  </button>

                  <button
                    type="submit"
                    disabled={
                      submittingOrder ||
                      !activeShift ||
                      cartItems.length === 0 ||
                      cartItems.some((item) => item.handoverStatus !== 'sale_confirmed')
                    }
                    className="px-6 py-2.5 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-bold text-xs rounded-lg flex items-center gap-2 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    {submittingOrder ? 'Đang Tạo Đơn...' : 'Khách Ưng Ý - Tiến Hành Thanh Toán'}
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
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#d4af37]/20 text-[#d4af37] flex items-center justify-center">
                    <FontAwesomeIcon icon={faUserPlus} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                      Tạo Nhanh Khách Hàng Tại Quầy
                    </h4>
                    <span className="text-[10px] text-stone-400">
                      Chỉ cần Tên và Số điện thoại • Mật khẩu mặc định là Số điện thoại
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsQuickCustomerModalOpen(false)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <form onSubmit={handleQuickCreateCustomer} className="space-y-4 text-xs">
                {/* Name */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">
                    Họ và Tên Khách Hàng <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Nguyễn Văn Hoàng"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">
                    Số Điện Thoại <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="VD: 0988 123 456"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Notice về mật khẩu và thẻ bảo hành */}
                <div className="p-3 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/20 text-[11px] text-[#d4af37] space-y-1">
                  <div className="font-semibold flex items-center gap-1.5 text-white">
                    <FontAwesomeIcon icon={faShieldHalved} className="text-[#d4af37]" />
                    <span>Tài Khoản & Kích Hoạt Bảo Hành Online:</span>
                  </div>
                  <p className="text-stone-300">
                    Mật khẩu đăng nhập mặc định của khách là chính <b>Số điện thoại</b> này.
                  </p>
                  <p className="text-stone-400 text-[10px]">
                    Sau khi thanh toán, thẻ bảo hành điện tử sẽ được gán vào tài khoản này. Khách hàng đăng nhập website bằng SĐT để bấm Kích Hoạt Bảo Hành.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setIsQuickCustomerModalOpen(false)}
                    className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded text-xs"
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
            <div className="luxury-card w-full max-w-3xl p-6 rounded-2xl border border-white/[0.1] bg-[#0c130e] space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 flex items-center justify-center text-lg">
                    <FontAwesomeIcon icon={faReceipt} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-white tracking-wide uppercase">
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
                    <span className="text-[11px] text-stone-400 font-mono">
                      Khởi tạo lúc: {formatOrderDateTime(selectedOrderForView.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrint(selectedOrderForView)}
                    className="px-3 py-1.5 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#d4af37] border border-[#d4af37]/40 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    title="In hóa đơn biên nhận A4"
                  >
                    <FontAwesomeIcon icon={faPrint} />
                    <span>In Hóa Đơn</span>
                  </button>
                  <button
                    onClick={() => setSelectedOrderForView(null)}
                    className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-white/[0.05] transition-colors"
                  >
                    <FontAwesomeIcon icon={faXmark} />
                  </button>
                </div>
              </div>

              {/* INTERACTIVE LIFECYCLE STEPPER */}
              <div className="p-4 rounded-xl bg-black/50 border border-white/[0.07] space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold uppercase text-stone-300">
                  <span className="flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faRotate} className="text-[#d4af37]" />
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
                                : 'bg-black/40 border-white/[0.05] text-stone-500'
                            }`}
                          >
                            <FontAwesomeIcon icon={step.icon} className={isCurrent ? 'text-sm animate-pulse' : 'text-xs'} />
                            <span>{step.label}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Quick status transition actions inside modal */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
                      <span className="text-stone-400 text-[11px]">Chuyển nhanh trạng thái tiếp theo:</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedOrderForView.orderStatus === 'pending' && admin?.position !== 'warehouse' && (
                          <button
                            type="button"
                            disabled={updatingOrderId === selectedOrderForView.id}
                            onClick={() => handleUpdateOrderStatus(selectedOrderForView.id, 'confirmed')}
                            className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <FontAwesomeIcon icon={faCheck} />
                            Duyệt Tiếp Nhận Đơn
                          </button>
                        )}

                        {selectedOrderForView.orderStatus === 'confirmed' && (
                          <button
                            type="button"
                            disabled={updatingOrderId === selectedOrderForView.id}
                            onClick={() => handleUpdateOrderStatus(selectedOrderForView.id, 'packing')}
                            className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <FontAwesomeIcon icon={faBox} />
                            Bắt Đầu Đóng Gói Niêm Phong
                          </button>
                        )}

                        {(selectedOrderForView.orderStatus === 'confirmed' || selectedOrderForView.orderStatus === 'packing') && (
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
              <div className="p-4 rounded-xl bg-black/40 border border-white/[0.07] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FontAwesomeIcon icon={faCoins} className="text-[#d4af37]" />
                    <span className="text-stone-300 font-semibold uppercase text-xs">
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
                        className="px-2.5 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-500/30 text-xs transition-colors"
                      >
                        <FontAwesomeIcon icon={faRotate} className="mr-1" />
                        Đánh Dấu Hoàn Tiền (Refund)
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-stone-400 flex flex-wrap items-center gap-4 pt-1 font-mono">
                  <span>Phương thức: <strong className="text-stone-200 uppercase">{selectedOrderForView.paymentMethod}</strong></span>
                  <span>•</span>
                  <span>Tổng tiền: <strong className="text-[#d4af37] font-bold">{formatVND(selectedOrderForView.tongTienDonHang)}</strong></span>
                  {selectedOrderForView.shiftId && (
                    <>
                      <span>•</span>
                      <span className="text-emerald-400">Ca đối soát két: #{selectedOrderForView.shiftId}</span>
                    </>
                  )}
                </div>
              </div>

              {/* LOGISTICS & DELIVERY CARD (GHN EXPRESS) */}
              <div className="p-4 rounded-xl bg-black/40 border border-white/[0.07] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-stone-300 font-semibold uppercase text-xs flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faTruckFast} className="text-emerald-400" />
                    Vận Chuyển & Điều Phối Bưu Cục (GHN Express):
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenShipmentModal(selectedOrderForView)}
                    className="px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-stone-200 border border-white/[0.1] text-[11px] flex items-center gap-1 transition-colors"
                  >
                    <FontAwesomeIcon icon={faPenToSquare} className="text-[#d4af37]" />
                    {selectedOrderForView.shipment ? 'Cập Nhật Vận Đơn' : 'Tạo Vận Đơn GHN'}
                  </button>
                </div>

                {selectedOrderForView.shipment ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-3 rounded-lg bg-black/60 border border-white/[0.05] space-y-1">
                      <div className="text-stone-400 text-[11px]">Hãng vận chuyển:</div>
                      <div className="text-white font-medium flex items-center gap-1.5">
                        <FontAwesomeIcon icon={faTruck} className="text-[#d4af37]" />
                        {selectedOrderForView.shipment.tenHangGiao || 'Giao Hàng Nhanh (GHN Express)'}
                      </div>
                      <div className="text-stone-400 text-[11px] pt-1">Mã vận đơn bưu cục:</div>
                      <div className="font-mono text-[#d4af37] font-bold tracking-wider">
                        {selectedOrderForView.shipment.trackingCode || 'Chưa tạo'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-black/60 border border-white/[0.05] space-y-1">
                      <div className="text-stone-400 text-[11px]">Cước phí vận chuyển:</div>
                      <div className="font-mono text-stone-200">
                        {formatVND(selectedOrderForView.shipment.shippingFee || 0)}
                      </div>
                      <div className="text-stone-400 text-[11px] pt-1">Ghi chú an ninh & niêm phong:</div>
                      <div className="text-stone-300 italic text-[11px]">
                        {selectedOrderForView.shipment.note || 'Kẹp chì bảo mật 100%'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-black/40 border border-dashed border-white/[0.1] text-xs text-stone-400 flex items-center justify-between">
                    <span>Đơn hàng chưa được gắn mã vận đơn giao nhận.</span>
                    <button
                      type="button"
                      onClick={() => handleOpenShipmentModal(selectedOrderForView)}
                      className="px-2.5 py-1 rounded bg-[#d4af37]/20 text-[#d4af37] hover:bg-[#d4af37]/30 text-xs font-semibold transition-colors"
                    >
                      Bàn Giao GHN Express Ngay
                    </button>
                  </div>
                )}
              </div>

              {/* CUSTOMER & RECIPIENT INFO */}
              <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] space-y-2 text-xs">
                <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faUser} className="text-[#d4af37]" />
                  Thông Tin Khách Hàng & Nơi Nhận:
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-stone-300">
                      <span>Tên khách hàng:</span>
                      <strong className="text-white">{selectedOrderForView.user?.name || 'Khách Vãng Lai Showroom'}</strong>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Số điện thoại:</span>
                      <span className="font-mono text-stone-200">{selectedOrderForView.user?.phone || 'Chưa cung cấp'}</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Email:</span>
                      <span className="font-mono text-stone-200">{selectedOrderForView.user?.email || 'Chưa cung cấp'}</span>
                    </div>
                    {selectedOrderForView.user?.tier && (
                      <div className="flex justify-between text-stone-300">
                        <span>Hạng thẻ hội viên:</span>
                        <span className="text-[#d4af37] font-semibold flex items-center gap-1">
                          <FontAwesomeIcon icon={faCrown} />
                          {selectedOrderForView.user.tier.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-white/[0.08] sm:pl-3">
                    <div className="text-stone-400 text-[11px]">Người nhận hàng:</div>
                    <div className="text-white font-medium">
                      {selectedOrderForView.address?.receiverName || selectedOrderForView.user?.name || 'Nhận trực tiếp tại showroom'}
                    </div>
                    <div className="text-stone-400 text-[11px] pt-1">Địa chỉ giao hàng:</div>
                    <div className="text-stone-200">
                      {selectedOrderForView.address?.address || 'Showroom Tràng Tiền Plaza, Hà Nội'}
                    </div>
                  </div>
                </div>
              </div>

              {/* ORDER ITEMS LIST */}
              <div className="space-y-2 text-xs">
                <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faStore} className="text-[#d4af37]" />
                  Danh Sách Kiệt Tác Trong Đơn ({selectedOrderForView.items?.length || 0}):
                </div>
                <div className="divide-y divide-white/[0.04] rounded-xl border border-white/[0.06] overflow-hidden bg-black/40">
                  {selectedOrderForView.items?.map((item) => (
                    <div key={item.id} className="p-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-white text-sm">
                          {item.variant?.product?.name || `Biến thể #${item.variantId}`}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'} • Đơn giá:{' '}
                          <span className="font-mono text-[#d4af37]">
                            {formatVND(item.giaSanPhamTaiLucDo)}
                          </span>
                        </div>
                        {/* Hiển thị số Seri máy */}
                        {item.serials && item.serials.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.serials.map((s: any) => (
                              <span
                                key={s.id}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border ${
                                  s.status === 'sold'
                                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
                                    : 'bg-purple-950/50 text-purple-300 border-purple-500/40'
                                }`}
                              >
                                <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                                {s.status === 'sold' ? '✓ Đã niêm phong: ' : '🎯 Seri chỉ định: '}#{s.serialNumber} ({s.location === 'showroom' ? 'Showroom' : 'Tủ Vault'})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-stone-300 text-xs">x{item.quantity}</span>
                        <div className="font-mono font-bold text-[#d4af37] text-sm">
                          {formatVND(item.giaSanPhamTaiLucDo * item.quantity)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* FINANCIAL SUMMARY */}
              <div className="p-4 rounded-xl bg-black/50 border border-white/[0.08] space-y-2 text-xs">
                <div className="flex justify-between text-stone-400">
                  <span>Tổng tiền sản phẩm ban đầu:</span>
                  <span className="font-mono text-white">
                    {formatVND(selectedOrderForView.tongTienBanDau)}
                  </span>
                </div>

                {selectedOrderForView.orderVouchers && selectedOrderForView.orderVouchers.length > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>
                      Voucher ưu đãi ({selectedOrderForView.orderVouchers[0].voucher?.code}):
                    </span>
                    <span className="font-mono font-semibold">
                      -{formatVND(selectedOrderForView.orderVouchers[0].discountAmount)}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-white/[0.08] flex justify-between items-center text-sm">
                  <span className="text-white font-bold uppercase">TỔNG TIỀN THỰC THU:</span>
                  <span className="text-xl font-mono font-bold text-[#d4af37]">
                    {formatVND(selectedOrderForView.tongTienDonHang)}
                  </span>
                </div>
              </div>

              {/* MODAL BOTTOM CONTROLS */}
              <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => handlePrint(selectedOrderForView)}
                  className="px-4 py-2 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-bold rounded-lg text-xs flex items-center gap-2 shadow-md transition-all"
                >
                  <FontAwesomeIcon icon={faPrint} />
                  In Phiếu Biên Nhận & Hóa Đơn A4
                </button>

                <button
                  onClick={() => setSelectedOrderForView(null)}
                  className="px-4 py-2 bg-white/[0.08] hover:bg-white/[0.15] text-white rounded-lg text-xs transition-colors"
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
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2 text-red-400">
                  <FontAwesomeIcon icon={faBan} className="text-lg" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                    Xác Nhận Hủy Đơn: {cancellingOrder.orderCode}
                  </h4>
                </div>
                <button
                  onClick={() => setCancellingOrder(null)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="p-3 rounded-lg bg-red-950/30 border border-red-500/20 text-xs text-red-200/90 space-y-1">
                <p className="font-semibold text-red-300">⚠️ Lưu ý an toàn hệ thống:</p>
                <p className="text-[11px] text-stone-300">
                  Khi xác nhận hủy đơn, lượt sử dụng mã giảm giá voucher (nếu có) sẽ tự động được hoàn trả, các số Serial đồng hồ giữ chỗ sẽ được mở khóa lại cho khách hàng khác.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <label className="text-stone-300 block font-medium">Lý do hủy đơn hàng:</label>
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
                      className="flex items-center gap-2 p-2 rounded bg-black/40 border border-white/[0.06] hover:border-white/[0.15] cursor-pointer text-stone-300"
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
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white text-xs placeholder-stone-500 focus:outline-none focus:border-red-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setCancellingOrder(null)}
                  className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded text-xs"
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
            <div className="luxury-card w-full max-w-md p-6 rounded-2xl border border-white/[0.1] bg-[#0c130e] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <FontAwesomeIcon icon={faTruckFast} />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                      Vận Đơn & Giao Hàng: {shipmentOrder.orderCode}
                    </h4>
                    <span className="text-[10px] text-stone-400">
                      Điều phối bưu cục GHN Express hoặc giao hỏa tốc an ninh
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setShipmentOrder(null)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                {/* Carrier */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">Hãng vận chuyển:</label>
                  <select
                    value={shipmentCarrier}
                    onChange={(e) => setShipmentCarrier(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="Giao Hàng Nhanh (GHN Express)">Giao Hàng Nhanh (GHN Express)</option>
                    <option value="Viettel Post - Chuyển Phát Nhanh">Viettel Post - Chuyển Phát Nhanh</option>
                    <option value="Brinks Security - Hỏa Tốc Showroom">Brinks Security - Hỏa Tốc Showroom</option>
                  </select>
                </div>

                {/* Tracking Code */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">
                    Mã Vận Đơn Bưu Cục <span className="text-red-400">*</span>:
                  </label>
                  <input
                    type="text"
                    required
                    value={shipmentTrackingCode}
                    onChange={(e) => setShipmentTrackingCode(e.target.value)}
                    placeholder="VD: GHN-LUX-2026-8899"
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Shipping Fee */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">Cước Phí Vận Chuyển (₫):</label>
                  <input
                    type="number"
                    value={shipmentFee}
                    onChange={(e) => setShipmentFee(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-stone-500 mt-0.5 block">
                    Đồng hồ xa xỉ trên website mặc định được miễn cước bảo hiểm 100%.
                  </span>
                </div>

                {/* Note */}
                <div>
                  <label className="text-stone-300 block mb-1 font-medium">Ghi chú điều phối an ninh:</label>
                  <input
                    type="text"
                    value={shipmentNote}
                    onChange={(e) => setShipmentNote(e.target.value)}
                    placeholder="VD: Hộp nguyên seal kẹp chì, khách kiểm tra đồng hồ trước khi nhận"
                    className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShipmentOrder(null)}
                  className="px-3 py-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded text-xs"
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
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 flex items-center justify-center text-lg">
                    <FontAwesomeIcon icon={faBox} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Quy Trình Kho Đóng Gói & Xuất GHN: #{packingModalOrder.orderCode}
                    </h4>
                    <span className="text-[10px] text-stone-400">
                      Gắp số Seri máy từ kho Vault ➔ Xác nhận đóng gói ➔ Xuất sang bưu cục GHN
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setPackingModalOrder(null)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {/* Thông tin người nhận hàng */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.06] space-y-1.5 text-xs">
                <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faLocationDot} className="text-[#d4af37]" />
                  Thông Tin Địa Chỉ Nhận Hàng (Tự Động Đẩy Sang GHN):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-300 pt-1">
                  <div>
                    <span>Người nhận: </span>
                    <strong className="text-white">
                      {packingModalOrder.address?.receiverName || packingModalOrder.user?.name || 'Khách Hàng'}
                    </strong>
                  </div>
                  <div>
                    <span>Số điện thoại: </span>
                    <strong className="font-mono text-stone-200">
                      {packingModalOrder.address?.phone || packingModalOrder.user?.phone || '0964694715'}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span>Địa chỉ phát hàng: </span>
                    <span className="text-stone-200">
                      {packingModalOrder.address?.address || 'Showroom Tràng Tiền Plaza, Hà Nội'}
                    </span>
                  </div>
                  <div className="sm:col-span-2 text-emerald-400 font-mono text-[11px] pt-1">
                    Tiền thu hộ COD qua GHN:{' '}
                    <strong>
                      {packingModalOrder.paymentMethod === 'cod' && packingModalOrder.paymentStatus !== 'paid'
                        ? formatVND(packingModalOrder.tongTienDonHang) + ' (Thu tiền mặt khi phát)'
                        : '0 ₫ (Khách đã thanh toán trực tuyến)'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Danh sách đồng hồ cần gắp số Seri */}
              <div className="space-y-3 text-xs">
                <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider flex items-center justify-between">
                  <span>Kiểm Định & Chọn Mã Số Seri Máy ({packingModalOrder.items?.length || 0}):</span>
                  {loadingPackingSerials && <span className="text-[#d4af37] animate-pulse">Đang tải số Seri khả dụng...</span>}
                </div>

                <div className="space-y-2.5">
                  {packingModalOrder.items?.map((item) => {
                    const availableList = variantAvailableSerials[item.variantId] || [];
                    const assignedSerial = item.serials && item.serials.length > 0 ? item.serials[0] : null;
                    const isConfirmed = assignedSerial && (assignedSerial.status === 'sold' || assignedSerial.OrderItemSerial?.saleConfirmedReceived);
                    const chosenId = selectedPackingSerials[item.id] || (assignedSerial ? assignedSerial.id : '');

                    return (
                      <div
                        key={item.id}
                        className="p-3.5 bg-black/60 rounded-xl border border-white/[0.08] space-y-2.5"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="font-semibold text-white">
                              {item.variant?.product?.name || `Sản phẩm #${item.variantId}`}
                            </span>
                            <div className="text-[11px] text-stone-400">
                              {item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'} • Số lượng: <strong className="text-stone-200 font-mono">x{item.quantity}</strong>
                            </div>
                          </div>
                          <span className="font-mono text-[#d4af37] font-semibold">
                            {formatVND(item.giaSanPhamTaiLucDo * item.quantity)}
                          </span>
                        </div>

                        {/* Nếu đã xác nhận đúng Seri */}
                        {isConfirmed ? (
                          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                            <span className="text-[11px] text-stone-300 flex items-center gap-1.5">
                              <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                              Số Seri Máy Niêm Phong:
                            </span>
                            <span className="px-3 py-1 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 font-mono text-xs font-bold flex items-center gap-1.5">
                              <FontAwesomeIcon icon={faCheck} className="text-emerald-400" />
                              #{assignedSerial.serialNumber} (Đã đối chiếu chuẩn)
                            </span>
                          </div>
                        ) : (
                          /* Chưa xác nhận: Hiển thị Seri chỉ định và đối chiếu */
                          <div className="pt-2 border-t border-white/[0.06] space-y-2">
                            {assignedSerial && (
                              <div className="flex items-center justify-between p-2 rounded-lg bg-purple-950/30 border border-purple-500/30 text-xs">
                                <div className="flex items-center gap-1.5 text-purple-300">
                                  <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                                  <span>🎯 Seri hệ thống chỉ định:</span>
                                  <strong className="font-mono text-white bg-purple-900/60 px-2 py-0.5 rounded border border-purple-500/40">
                                    #{assignedSerial.serialNumber}
                                  </strong>
                                </div>
                                <span className="text-[10px] text-stone-400">
                                  Vị trí: {assignedSerial.location === 'showroom' ? 'Showroom' : 'Tủ Vault'}
                                </span>
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <label className="text-[11px] text-stone-300 flex items-center gap-1.5 shrink-0">
                                <FontAwesomeIcon icon={faBarcode} className="text-[#d4af37]" />
                                {assignedSerial ? 'Thủ kho đối chiếu nắp lưng máy:' : 'Chọn mã số Seri máy:'}
                              </label>

                              <select
                                value={chosenId}
                                onChange={(e) =>
                                  setSelectedPackingSerials({
                                    ...selectedPackingSerials,
                                    [item.id]: Number(e.target.value),
                                  })
                                }
                                disabled={loadingPackingSerials}
                                className="px-3 py-1.5 rounded-lg bg-black/80 border border-white/[0.15] text-white font-mono text-xs focus:outline-none focus:border-[#d4af37] w-full sm:w-64"
                              >
                                {assignedSerial && (
                                  <option value={assignedSerial.id}>
                                    ✓ Khớp Seri: #{assignedSerial.serialNumber}
                                  </option>
                                )}
                                {!assignedSerial && <option value="">-- Chọn Mã Số Seri Kho --</option>}
                                {availableList.filter((s) => !assignedSerial || s.id !== assignedSerial.id).map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {assignedSerial ? 'Đổi sang: ' : ''}#{s.serialNumber} ({s.location === 'showroom' ? 'Showroom' : 'Kho Vault'})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setPackingModalOrder(null)}
                  className="px-3 py-2 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded-lg text-xs"
                >
                  Đóng
                </button>

                {/* Tính toán xem toàn bộ món hàng đã được xác nhận đúng Seri chưa */}
                {(() => {
                  const allItemsConfirmed = Boolean(
                    packingModalOrder.items &&
                    packingModalOrder.items.length > 0 &&
                    packingModalOrder.items.every((itm) => {
                      const serial = itm.serials && itm.serials.length > 0 ? itm.serials[0] : null;
                      return serial && (serial.status === 'sold' || serial.OrderItemSerial?.saleConfirmedReceived);
                    })
                  );

                  return (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSubmittingPack}
                        onClick={handleConfirmPackSerials}
                        className={`px-4 py-2 font-semibold rounded-lg text-xs flex items-center gap-1.5 shadow transition-all disabled:opacity-40 cursor-pointer ${
                          allItemsConfirmed
                            ? 'bg-purple-950/40 text-purple-300 border border-purple-500/30'
                            : 'bg-purple-600 hover:bg-purple-500 text-white'
                        }`}
                      >
                        <FontAwesomeIcon icon={isSubmittingPack ? faSpinner : faCheck} className={isSubmittingPack ? 'animate-spin' : ''} />
                        {isSubmittingPack ? 'Đang Lưu...' : allItemsConfirmed ? '✓ Đã Xác Nhận Seri (Bấm Để Cập Nhật Lại)' : '✓ 1. Xác Nhận Đã Chọn Đúng Seri'}
                      </button>

                      {/* CHỈ XUẤT HIỆN NÚT XUẤT SANG GHN KHI ĐÃ XÁC NHẬN ĐÚNG SERI */}
                      {allItemsConfirmed ? (
                        <button
                          type="button"
                          disabled={isDispatchingGHN}
                          onClick={() => handleDispatchGHN(packingModalOrder.id)}
                          className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-lg transition-all disabled:opacity-40 cursor-pointer animate-fadeIn"
                        >
                          <FontAwesomeIcon icon={isDispatchingGHN ? faSpinner : faTruckFast} className={isDispatchingGHN ? 'animate-spin' : ''} />
                          {isDispatchingGHN ? 'Đang Đẩy Sang GHN...' : '🚀 2. Xuất Sang GHN Express'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-300 bg-amber-950/40 px-3 py-2 rounded-lg border border-amber-500/30 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faLock} className="text-amber-400" />
                          Chờ kho bấm xác nhận Seri để mở khóa xuất GHN
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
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
          <div className="fixed bottom-6 right-6 z-50 bg-[#0c130e] border border-[#d4af37]/50 text-stone-100 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-300">
            <div className="w-7 h-7 rounded-full bg-[#d4af37]/20 text-[#d4af37] flex items-center justify-center text-xs">
              <FontAwesomeIcon icon={faCheck} />
            </div>
            <span className="text-xs font-medium text-stone-200">{toastMessage}</span>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

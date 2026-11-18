'use client';

import React, { useState, useEffect } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faReceipt,
  faPlus,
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
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';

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
  paymentStatus: 'paid' | 'unpaid' | 'refunded';
  orderStatus: 'pending' | 'shipping' | 'completed' | 'cancelled';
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
  items?: OrderItemData[];
  orderVouchers?: OrderVoucherData[];
  paymentTransactions?: PaymentTransactionData[];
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
  const [filterChannel, setFilterChannel] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [todayStr, setTodayStr] = useState<string>('');

  // State: View Order Detail Modal
  const [selectedOrderForView, setSelectedOrderForView] = useState<RealOrder | null>(null);

  // State: POS Create Order Modal
  const [isPosModalOpen, setIsPosModalOpen] = useState<boolean>(false);
  const [activeShift, setActiveShift] = useState<any>(null);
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
    setQuickCustomerSubmitting(true);
    try {
      const res = await apiClient.post('/users/quick-create', {
        name: quickName.trim(),
        phone: quickPhone.trim(),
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
        `• Thẻ bảo hành điện tử chính hãng đã được tạo tự động cho tài khoản khách hàng.\n` +
        `• Khách hàng có thể đăng nhập bằng SĐT để bấm "KÍCH HOẠT (ACTIVE)" thẻ bảo hành online.`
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
    if (filterChannel !== 'ALL' && ord.banOnlineHoacOffline !== filterChannel) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const codeMatch = ord.orderCode?.toLowerCase().includes(q);
      const custMatch = ord.user?.name?.toLowerCase().includes(q);
      const phoneMatch = ord.user?.phone?.includes(q);
      if (!codeMatch && !custMatch && !phoneMatch) return false;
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
            <button
              onClick={() => {
                fetchOrders();
                fetchActiveShift();
              }}
              disabled={loading}
              className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-stone-300 border border-white/[0.08] flex items-center justify-center gap-1.5 transition-colors"
            >
              <FontAwesomeIcon icon={faArrowsRotate} className={loading ? 'animate-spin' : ''} />
              Cập Nhật
            </button>

            <button
              onClick={() => {
                setIsPosModalOpen(true);
                fetchActiveShift();
              }}
              className="px-4 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-all"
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

              {/* Status Tabs */}
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-white/[0.06] text-[11px]">
                {[
                  { id: 'ALL', label: 'Tất Cả' },
                  { id: 'completed', label: 'Hoàn Tất' },
                  { id: 'pending', label: 'Chờ Xử Lý' },
                  { id: 'shipping', label: 'Vận Chuyển' },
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
                  <th className="py-3 px-4 whitespace-nowrap">Kênh & Ca Trực</th>
                  <th className="py-3 px-4 whitespace-nowrap">Thanh Toán</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tổng Đơn Hàng</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng Thái</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Chi Tiết</th>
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
                          onClick={() => setIsPosModalOpen(true)}
                          className="px-4 py-1.5 bg-[#d4af37] text-black font-semibold rounded text-xs inline-flex items-center gap-1.5 hover:bg-[#c29f2f]"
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

                        {/* Payment Method */}
                        <td className="py-3 px-4 whitespace-nowrap">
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

                        {/* Status Badge */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {order.orderStatus === 'completed' ? (
                            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5" />
                              Hoàn Tất
                            </span>
                          ) : order.orderStatus === 'shipping' ? (
                            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-sky-500/10 text-sky-400 border border-sky-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mr-1.5" />
                              Vận Chuyển
                            </span>
                          ) : order.orderStatus === 'cancelled' ? (
                            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-red-500/10 text-red-400 border border-red-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-400 mr-1.5" />
                              Đã Hủy
                            </span>
                          ) : (
                            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mr-1.5" />
                              Chờ Xử Lý
                            </span>
                          )}
                        </td>

                        {/* Action View */}
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <button
                            onClick={() => setSelectedOrderForView(order)}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 hover:text-white transition-colors"
                            title="Xem Hóa Đơn Chi Tiết"
                          >
                            <FontAwesomeIcon icon={faEye} />
                          </button>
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
                        <span className="text-[11px] text-amber-400 font-mono bg-amber-950/20 px-2 py-0.5 rounded border border-amber-500/20">
                          ⚠️ Chưa có ca mở - Tiền sẽ ghi nhận hệ thống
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
                    className="px-4 py-2 bg-white/[0.05] hover:bg-white/[0.1] text-stone-300 rounded-lg text-xs"
                  >
                    Đóng
                  </button>

                  <button
                    type="submit"
                    disabled={
                      submittingOrder ||
                      cartItems.length === 0 ||
                      cartItems.some((item) => item.handoverStatus !== 'sale_confirmed')
                    }
                    className="px-6 py-2.5 bg-[#d4af37] hover:bg-[#c29f2f] text-black font-bold text-xs rounded-lg flex items-center gap-2 shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition-all"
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
            MODAL 3: XEM CHI TIẾT HÓA ĐƠN ĐƠN HÀNG (VIEW ORDER INVOICE)
        ========================================================================= */}
        {selectedOrderForView && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="luxury-card w-full max-w-2xl p-6 rounded-2xl border border-white/[0.1] bg-[#0c130e] space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white tracking-wide uppercase flex items-center gap-2">
                    <FontAwesomeIcon icon={faReceipt} className="text-[#d4af37]" />
                    Hóa Đơn Chi Tiết: {selectedOrderForView.orderCode}
                  </h3>
                  <span className="text-[11px] text-stone-400 font-mono">
                    Ngày tạo: {formatOrderDateTime(selectedOrderForView.createdAt)}
                  </span>
                </div>

                <button
                  onClick={() => setSelectedOrderForView(null)}
                  className="p-1 text-stone-400 hover:text-white"
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {/* Order Content */}
              <div className="space-y-4 text-xs">
                {/* Customer Info */}
                <div className="p-3 rounded-lg bg-black/40 border border-white/[0.06] space-y-1">
                  <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider">
                    Thông Tin Khách Hàng:
                  </div>
                  <div className="flex justify-between text-stone-300">
                    <span>Họ tên:</span>
                    <strong className="text-white">{selectedOrderForView.user?.name || 'Khách vãng lai'}</strong>
                  </div>
                  <div className="flex justify-between text-stone-300">
                    <span>Số điện thoại:</span>
                    <span className="font-mono text-stone-200">{selectedOrderForView.user?.phone || 'Chưa cung cấp'}</span>
                  </div>
                  {selectedOrderForView.user?.tier && (
                    <div className="flex justify-between text-stone-300">
                      <span>Hạng thành viên:</span>
                      <span className="text-[#d4af37] font-semibold">{selectedOrderForView.user.tier.name}</span>
                    </div>
                  )}
                </div>

                {/* Order Items */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-stone-300 uppercase tracking-wider">
                    Danh Sách Sản Phẩm Mua:
                  </div>
                  <div className="divide-y divide-white/[0.04] rounded-lg border border-white/[0.06] overflow-hidden">
                    {selectedOrderForView.items?.map((item) => (
                      <div key={item.id} className="p-3 bg-black/40 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-white">
                            {item.variant?.product?.name || `Biến thể #${item.variantId}`}
                          </div>
                          <div className="text-[10px] text-stone-400">
                            {item.variant?.color || item.variant?.sku || 'Bản Tiêu Chuẩn'} • Đơn giá:{' '}
                            <span className="font-mono text-[#d4af37]">
                              {formatVND(item.giaSanPhamTaiLucDo)}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-stone-300">x{item.quantity}</span>
                          <div className="font-mono font-bold text-[#d4af37]">
                            {formatVND(item.giaSanPhamTaiLucDo * item.quantity)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Financial Breakdown */}
                <div className="p-3 rounded-lg bg-black/40 border border-white/[0.06] space-y-1.5">
                  <div className="flex justify-between text-stone-400">
                    <span>Tổng tiền ban đầu:</span>
                    <span className="font-mono text-white">
                      {formatVND(selectedOrderForView.tongTienBanDau)}
                    </span>
                  </div>

                  {selectedOrderForView.orderVouchers && selectedOrderForView.orderVouchers.length > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>
                        Voucher giảm giá ({selectedOrderForView.orderVouchers[0].voucher?.code}):
                      </span>
                      <span className="font-mono font-semibold">
                        -{formatVND(selectedOrderForView.orderVouchers[0].discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-white/[0.08] flex justify-between items-center text-sm">
                    <span className="text-white font-semibold">TỔNG TIỀN THỰC THU:</span>
                    <span className="text-lg font-mono font-bold text-[#d4af37]">
                      {formatVND(selectedOrderForView.tongTienDonHang)}
                    </span>
                  </div>

                  <div className="pt-1 text-[11px] text-stone-400 flex justify-between">
                    <span>Hình thức thanh toán:</span>
                    <span className="font-mono font-medium text-stone-200 uppercase">
                      {selectedOrderForView.paymentMethod}
                    </span>
                  </div>

                  {selectedOrderForView.shiftId && (
                    <div className="text-[11px] text-stone-400 flex justify-between">
                      <span>Ca thu ngân đối soát:</span>
                      <span className="font-mono text-emerald-400">Ca #{selectedOrderForView.shiftId}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-white/[0.08]">
                <button
                  onClick={() => setSelectedOrderForView(null)}
                  className="px-4 py-2 bg-white/[0.08] hover:bg-white/[0.15] text-white rounded-lg text-xs"
                >
                  Đóng Hóa Đơn
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/layout/AdminShell';
import apiClient from '@/lib/axios';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { useActiveShiftGuard } from '@/hooks/useActiveShiftGuard';
import ShiftGuardBanner from '@/components/common/ShiftGuardBanner';
import PosVnpayModal from '@/components/pos/PosVnpayModal';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faRotateLeft,
  faRightLeft,
  faMoneyBillWave,
  faShieldHalved,
  faClipboardCheck,
  faBoxesStacked,
  faCheck,
  faXmark,
  faEye,
  faPlus,
  faFilter,
  faSearch,
  faSpinner,
  faTriangleExclamation,
  faCheckCircle,
  faClock,
  faWrench,
  faUserTie,
  faBuildingColumns,
  faReceipt,
  faCircleInfo,
  faLock,
  faCartShopping,
  faTrash,
  faCreditCard,
  faBarcode,
  faQrcode,
  faRotate,
} from '@fortawesome/free-solid-svg-icons';

interface ProductInfo {
  id: number;
  name: string;
  brandId?: number;
  warrantyMonths?: number;
}

interface VariantInfo {
  id: number;
  sku: string;
  price: string | number;
  mauMatSo?: string;
  mauDayDeo?: string;
  product?: ProductInfo;
}

interface SerialInfo {
  id: number;
  serialNumber: string;
  status: string;
  itemCondition: string;
  location: string;
  variant?: VariantInfo;
}

interface AdminActor {
  id: number;
  name: string;
  staffCode: string;
  position: string;
}

interface PaymentTx {
  id: number;
  transactionType: 'in' | 'out';
  paymentMethod: string;
  amount: number | string;
  referenceCode?: string;
  note?: string;
  createdAt: string;
}

interface OrderInfo {
  id: number;
  orderCode?: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  tongTienDonHang: number | string;
  customerName?: string;
  customerPhone?: string;
  createdAt: string;
  user?: {
    id: number;
    name: string;
    phone: string;
    email: string;
  };
}

interface ReturnItem {
  id: number;
  orderId: number;
  exchangeOrderId?: number;
  returnType: 'refund' | 'exchange';
  oldSerialNumberId: number;
  newSerialNumberId?: number;
  newSerialNumberIds?: number[];
  reason: string;
  technicianId?: number;
  inspectionNote?: string;
  inspectedAt?: string;
  phanTramKhauTru: number | string;
  soTienKhauTruMayCu: number | string;
  giaTriKhauTru?: number | string;
  giaTriBanDau?: number | string;
  soTienSauTruPhi: number | string;
  soTienBuThemNeuCan: number | string;
  approvedByAdminId?: number;
  approvedAt?: string;
  warehouseStaffId?: number;
  warehouseConfirmedAt?: string;
  cashierStaffId?: number;
  paymentSettledAt?: string;
  warehouseNewConfirmedAt?: string;
  warehouseOldConfirmedAt?: string;
  cashierHandoverAt?: string;
  saleRequestedWarehouseAt?: string;
  saleReceivedSerialAt?: string;
  splitCashAmount?: number | string;
  splitBankAmount?: number | string;
  paymentMethodUsed?: string;
  cashierStaff?: AdminActor;
  status: 'pending_inspection' | 'pending_admin_approval' | 'approved' | 'completed' | 'rejected';
  createdAt: string;
  order?: OrderInfo;
  exchangeOrder?: OrderInfo;
  oldSerial?: SerialInfo;
  newSerial?: SerialInfo;
  newSerials?: SerialInfo[];
  confirmedAtCounterSerials?: SerialInfo[];
  pendingBringOutSerials?: SerialInfo[];
  pendingReturnSerials?: SerialInfo[];
  technician?: AdminActor;
  approver?: AdminActor;
  warehouseStaff?: AdminActor;
  paymentTransactions?: PaymentTx[];
}

function ReturnsManagementContent() {
  const { admin } = useAdminAuth();
  const searchParams = useSearchParams();
  const userPos = (admin?.position || '').toLowerCase();
  const isManagerOrAdmin = admin?.role === 'admin' || userPos === 'manager';
  const canCashierAction = isManagerOrAdmin || userPos === 'cashier' || userPos === 'sales';
  const canWarehouseAction = isManagerOrAdmin || userPos === 'warehouse';
  const canTechnicianAction = isManagerOrAdmin || userPos === 'technician';
  const { isShiftReady, shiftBlockReason, refreshShift } = useActiveShiftGuard(canCashierAction);

  // State danh sách
  const [returns, setReturns] = useState<ReturnItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [search, setSearch] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterType, setFilterType] = useState<string>('ALL');

  // Modals state
  const [selectedReturn, setSelectedReturn] = useState<ReturnItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);
  const [isInspectModalOpen, setIsInspectModalOpen] = useState<boolean>(false);
  const [isApproveModalOpen, setIsApproveModalOpen] = useState<boolean>(false);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState<boolean>(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);

  // Form states cho Thẩm định kỹ thuật
  const [inspectPct, setInspectPct] = useState<number>(10);
  const [inspectNote, setInspectNote] = useState<string>('');
  const [submittingInspect, setSubmittingInspect] = useState<boolean>(false);

  // Form states cho Phê duyệt quản lý
  const [approveAction, setApproveAction] = useState<'approve' | 'request_reinspect' | 'reject'>('approve');
  const [adminDecisionNote, setAdminDecisionNote] = useState<string>('');
  const [submittingApprove, setSubmittingApprove] = useState<boolean>(false);

  // Form states cho Hoàn tất kho & quỹ
  const [completePaymentMethod, setCompletePaymentMethod] = useState<'cash' | 'card' | 'vnpay' | 'bank_transfer' | 'split'>('cash');
  const [completeSplitCash, setCompleteSplitCash] = useState<number | string>(0);
  const [completeSplitBank, setCompleteSplitBank] = useState<number | string>(0);
  const [completeItemCondition, setCompleteItemCondition] = useState<string>('returned_to_warehouse');
  const [completeNote, setCompleteNote] = useState<string>('');
  const [confirmNewSerial, setConfirmNewSerial] = useState<boolean>(true);
  const [confirmOldSerial, setConfirmOldSerial] = useState<boolean>(true);
  const [confirmCashierHandover, setConfirmCashierHandover] = useState<boolean>(true);
  const [warehouseCheckedSerialIds, setWarehouseCheckedSerialIds] = useState<number[]>([]);
  const [saleCheckedSerialIds, setSaleCheckedSerialIds] = useState<number[]>([]);
  const [rejectedCheckedSerialIds, setRejectedCheckedSerialIds] = useState<number[]>([]);
  const [submittingComplete, setSubmittingComplete] = useState<boolean>(false);

  // Form states cho Khởi tạo phiếu mới
  const [createOrderId, setCreateOrderId] = useState<string>('');
  const [createReturnType, setCreateReturnType] = useState<'refund' | 'exchange'>('exchange');
  const [createReason, setCreateReason] = useState<string>('');
  const [createInspectPct, setCreateInspectPct] = useState<number>(10);
  const [createInspectNote, setCreateInspectNote] = useState<string>('');
  const [eligibleSerials, setEligibleSerials] = useState<any[]>([]);
  const [loadingEligible, setLoadingEligible] = useState<boolean>(false);
  const [selectedOldSerialId, setSelectedOldSerialId] = useState<string>('');
  const [exchangeSearch, setExchangeSearch] = useState<string>('');
  const [availableExchangeSerials, setAvailableExchangeSerials] = useState<any[]>([]);
  const [loadingExchangeSerials, setLoadingExchangeSerials] = useState<boolean>(false);
  const [selectedNewSerialId, setSelectedNewSerialId] = useState<string>('');
  const [selectedNewSerialIds, setSelectedNewSerialIds] = useState<string[]>([]);
  const [submittingCreate, setSubmittingCreate] = useState<boolean>(false);

  // Form states cho Quầy POS Đổi Hàng (Sale)
  const [isPosExchangeModalOpen, setIsPosExchangeModalOpen] = useState<boolean>(false);
  const [posExchangeSerials, setPosExchangeSerials] = useState<any[]>([]);
  const [posSelectedSerialIds, setPosSelectedSerialIds] = useState<string[]>([]);
  const [posPaymentMethod, setPosPaymentMethod] = useState<'cash' | 'card' | 'vnpay' | 'bank_transfer' | 'split'>('cash');
  const [posSplitCash, setPosSplitCash] = useState<number | string>(0);
  const [posSplitBank, setPosSplitBank] = useState<number | string>(0);
  const [posNote, setPosNote] = useState<string>('');
  const [posSearchKeyword, setPosSearchKeyword] = useState<string>('');
  const [submittingPosExchange, setSubmittingPosExchange] = useState<boolean>(false);
  const [refreshingStatus, setRefreshingStatus] = useState<boolean>(false);

  // Notification message
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Fetch dữ liệu
  const fetchReturns = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/returns', {
        params: {
          page,
          limit: 10,
          status: filterStatus,
          returnType: filterType,
          search: search.trim() || undefined,
        },
      });
      if (res.data?.success) {
        setReturns(res.data.data || []);
        setTotalCount(res.data.pagination?.total || 0);
      }
    } catch (err: any) {
      console.error('Fetch returns error:', err);
      const isNetworkErr = err?.message === 'Network Error' || !err?.response;
      showToast(
        'error',
        err.response?.data?.message ||
          (isNetworkErr
            ? 'Không thể kết nối đến máy chủ Backend (Port 5000). Vui lòng kiểm tra server hoặc tải lại trang.'
            : err.message) ||
          'Không thể tải danh sách phiếu đổi trả'
      );
    } finally {
      setLoading(false);
    }
  };

  useRealtimeSync(
    ['returns', 'inventory', 'orders'],
    async (evt) => {
      fetchReturns();
      if (
        selectedReturn &&
        (isPosExchangeModalOpen || isCompleteModalOpen) &&
        (evt.topic !== 'returns' || !evt.entityId || Number(evt.entityId) === Number(selectedReturn.id))
      ) {
        try {
          const res = await apiClient.get(`/returns/${selectedReturn.id}`);
          if (res.data?.success && res.data?.data) {
            const freshItem: ReturnItem = res.data.data;
            setSelectedReturn((prev) =>
              prev && prev.id === freshItem.id ? { ...prev, ...freshItem } : prev
            );
          }
        } catch {
          // silent sync fail
        }
      }
    },
    { debounceMs: 350 }
  );

  // Fallback tự động đồng bộ mỗi 3 giây khi đang mở modal bàn giao (đề phòng SSE bị ngắt tạm thời)
  useEffect(() => {
    const activeReturnId = selectedReturn?.id;
    if (!activeReturnId || (!isPosExchangeModalOpen && !isCompleteModalOpen)) return;
    if (selectedReturn?.status === 'completed' || selectedReturn?.status === 'rejected') return;

    const timer = setInterval(async () => {
      try {
        const res = await apiClient.get(`/returns/${activeReturnId}`);
        if (res.data?.success && res.data?.data) {
          const freshItem: ReturnItem = res.data.data;
          setSelectedReturn((prev) =>
            prev && prev.id === freshItem.id ? { ...prev, ...freshItem } : prev
          );
        }
      } catch {
        // silent fallback poll
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [selectedReturn?.id, selectedReturn?.status, isPosExchangeModalOpen, isCompleteModalOpen]);

  useEffect(() => {
    fetchReturns();
  }, [page, filterStatus, filterType]);

  // Tự động mở form tạo phiếu đổi trả nếu được chuyển tiếp từ Lịch Hẹn VIP Salon
  useEffect(() => {
    if (!searchParams) return;
    const orderSearch = searchParams.get('orderSearch');
    const bookingId = searchParams.get('bookingId');
    const reasonParam = searchParams.get('reason');

    if (orderSearch || bookingId) {
      setIsCreateModalOpen(true);
      if (reasonParam) {
        setCreateReason(
          reasonParam.replace('[Đặt Lịch Đổi Trả Sản Phẩm]', '').trim() ||
            'Tiếp nhận đổi trả đồng hồ theo lịch hẹn VIP Salon'
        );
      }
      if (orderSearch) {
        const match = orderSearch.match(/#([A-Za-z0-9\-_]+)/);
        const code = match ? match[1] : orderSearch.split('-')[0].trim();
        setCreateOrderId(code);
      }
      handleSearchExchangeSerials();
    }
  }, [searchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchReturns();
  };

  // Tự động lưu draft vào sessionStorage để F5 không bao giờ mất đơn đang tạo tại Quầy POS
  useEffect(() => {
    if (!isPosExchangeModalOpen || !selectedReturn) return;
    try {
      if (typeof window !== 'undefined') {
        const draftData = {
          returnId: selectedReturn.id,
          serialIds: posSelectedSerialIds,
          paymentMethod: posPaymentMethod,
          splitCash: posSplitCash,
          splitBank: posSplitBank,
          note: posNote,
        };
        sessionStorage.setItem(`pos_exchange_draft_${selectedReturn.id}`, JSON.stringify(draftData));
        sessionStorage.setItem('pos_active_return_id', String(selectedReturn.id));
      }
    } catch (e) {}
  }, [
    isPosExchangeModalOpen,
    selectedReturn?.id,
    posSelectedSerialIds,
    posPaymentMethod,
    posSplitCash,
    posSplitBank,
    posNote,
  ]);

  // Silent Background Polling mỗi 3 giây khi đang mở Modal POS hoặc Modal Hoàn Tất
  useEffect(() => {
    if (!selectedReturn || (!isPosExchangeModalOpen && !isCompleteModalOpen)) {
      return;
    }

    const currentReturnId = selectedReturn.id;
    const intervalId = setInterval(async () => {
      try {
        const res = await apiClient.get(`/returns/${currentReturnId}`);
        if (res.data?.success && res.data?.data) {
          const freshItem: ReturnItem = res.data.data;
          setSelectedReturn((prev) => {
            if (!prev || prev.id !== freshItem.id) return prev;
            const isChanged =
              prev.warehouseNewConfirmedAt !== freshItem.warehouseNewConfirmedAt ||
              prev.saleReceivedSerialAt !== freshItem.saleReceivedSerialAt ||
              prev.saleRequestedWarehouseAt !== freshItem.saleRequestedWarehouseAt ||
              prev.warehouseOldConfirmedAt !== freshItem.warehouseOldConfirmedAt ||
              prev.status !== freshItem.status ||
              JSON.stringify(prev.newSerialNumberIds || []) !== JSON.stringify(freshItem.newSerialNumberIds || []);

            if (isChanged) {
              return { ...prev, ...freshItem };
            }
            return prev;
          });

          setReturns((prevList) =>
            prevList.map((item) => (item.id === freshItem.id ? { ...item, ...freshItem } : item))
          );
        }
      } catch (err) {
        // Silent fail, không làm gián đoạn người dùng
      }
    }, 3000);

    return () => clearInterval(intervalId);
  }, [selectedReturn?.id, isPosExchangeModalOpen, isCompleteModalOpen]);

  // Tự động khôi phục lại Quầy POS nếu người dùng F5 tải lại trang
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const activeIdStr = sessionStorage.getItem('pos_active_return_id');
    if (!activeIdStr || isPosExchangeModalOpen) return;
    const activeId = Number(activeIdStr);
    if (isNaN(activeId)) return;

    (async () => {
      try {
        const res = await apiClient.get(`/returns/${activeId}`);
        if (res.data?.success && res.data?.data) {
          handleOpenPosExchangeModal(res.data.data);
        }
      } catch (e) {
        sessionStorage.removeItem('pos_active_return_id');
      }
    })();
  }, []);

  // KPI stats count
  const stats = useMemo(() => {
    const pendingInspect = returns.filter((r) => r.status === 'pending_inspection').length;
    const pendingApprove = returns.filter((r) => r.status === 'pending_admin_approval').length;
    const approved = returns.filter((r) => r.status === 'approved').length;
    const completed = returns.filter((r) => r.status === 'completed').length;
    return { pendingInspect, pendingApprove, approved, completed };
  }, [returns]);

  // Format currency
  const formatVND = (val: number | string | undefined) => {
    if (val === undefined || val === null) return '0 ₫';
    return Number(val).toLocaleString('vi-VN') + ' ₫';
  };

  // Render Status Badge
  const renderStatusBadge = (status: ReturnItem['status']) => {
    switch (status) {
      case 'pending_inspection':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
            <FontAwesomeIcon icon={faWrench} className="w-3 h-3 animate-pulse" />
            Chờ Thẩm Định
          </span>
        );
      case 'pending_admin_approval':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <FontAwesomeIcon icon={faShieldHalved} className="w-3 h-3" />
            Chờ Quản Lý Duyệt
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            <FontAwesomeIcon icon={faReceipt} className="w-3 h-3" />
            Đã Duyệt (Chờ Sale Lên Đơn POS)
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            <FontAwesomeIcon icon={faCheckCircle} className="w-3 h-3" />
            Hoàn Tất
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
            <FontAwesomeIcon icon={faXmark} className="w-3 h-3" />
            Từ Chối
          </span>
        );
      default:
        return null;
    }
  };

  // Xử lý mở Modal Thẩm định
  const handleOpenInspect = (item: ReturnItem) => {
    setSelectedReturn(item);
    setInspectPct(Number(item.phanTramKhauTru) || 10);
    setInspectNote(item.inspectionNote || '');
    setIsInspectModalOpen(true);
  };

  // Xử lý Submit Thẩm định
  const handleSubmitInspect = async () => {
    if (!selectedReturn) return;
    setSubmittingInspect(true);
    try {
      const res = await apiClient.put(`/returns/${selectedReturn.id}/inspect`, {
        phanTramKhauTru: inspectPct,
        inspectionNote: inspectNote.trim(),
      });
      if (res.data?.success) {
        showToast('success', 'Đã lưu thẩm định kỹ thuật, chuyển Quản lý phê duyệt');
        setIsInspectModalOpen(false);
        fetchReturns();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi lưu thẩm định');
    } finally {
      setSubmittingInspect(false);
    }
  };

  // Xử lý mở Modal Quản lý Duyệt
  const handleOpenApprove = (item: ReturnItem) => {
    setSelectedReturn(item);
    setApproveAction('approve');
    setAdminDecisionNote('');
    setIsApproveModalOpen(true);
  };

  // Xử lý Submit Phê duyệt
  const handleSubmitApprove = async () => {
    if (!selectedReturn) return;
    if (approveAction === 'request_reinspect' && !adminDecisionNote.trim()) {
      showToast('error', 'Vui lòng nhập lý do / % mong muốn yêu cầu Kỹ thuật viên sửa');
      return;
    }
    if (approveAction === 'reject' && !adminDecisionNote.trim()) {
      showToast('error', 'Vui lòng nhập lý do từ chối yêu cầu đổi trả');
      return;
    }

    setSubmittingApprove(true);
    try {
      const res = await apiClient.put(`/returns/${selectedReturn.id}/approve`, {
        action: approveAction,
        isApproved: approveAction === 'approve',
        note: adminDecisionNote.trim(),
        rejectReason: adminDecisionNote.trim(),
      });
      if (res.data?.success) {
        if (approveAction === 'approve') {
          showToast('success', 'Đã phê duyệt phiếu đổi trả, chuyển Thủ kho & Thu ngân hoàn tất');
        } else if (approveAction === 'request_reinspect') {
          showToast('success', 'Đã chuyển trả phiếu về Kỹ thuật viên để thẩm định lại');
        } else {
          showToast('success', 'Đã từ chối phiếu đổi trả');
        }
        setIsApproveModalOpen(false);
        fetchReturns();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi xử lý phê duyệt');
    } finally {
      setSubmittingApprove(false);
    }
  };

  // Xử lý mở Modal Hoàn tất Kho & Quỹ
  const handleOpenComplete = (item: ReturnItem) => {
    setSelectedReturn(item);
    setCompletePaymentMethod(item.order?.paymentMethod === 'bank_transfer' ? 'bank_transfer' : 'cash');
    setCompleteItemCondition('returned_to_warehouse');
    setCompleteNote('');
    setConfirmNewSerial(true);
    setConfirmOldSerial(true);
    setConfirmCashierHandover(true);
    setWarehouseCheckedSerialIds([]);
    setSaleCheckedSerialIds([]);
    setRejectedCheckedSerialIds([]);
    setIsCompleteModalOpen(true);
  };

  // Xử lý các bước bàn giao (Sale, Kho, Thu ngân)
  const handleHandoverAction = async (
    step: string,
    options?: {
      newSerialIds?: number[];
      paymentMethod?: string;
      splitCash?: number;
      splitBank?: number;
      note?: string;
    }
  ) => {
    if (!selectedReturn) return;
    setSubmittingComplete(true);
    try {
      const pMethod = options?.paymentMethod || completePaymentMethod;
      const sCash = options?.splitCash !== undefined ? Number(options.splitCash) : Number(completeSplitCash || 0);
      const sBank = options?.splitBank !== undefined ? Number(options.splitBank) : Number(completeSplitBank || 0);

      const res = await apiClient.put(`/returns/${selectedReturn.id}/complete`, {
        step,
        paymentMethod: pMethod,
        splitCashAmount: sCash,
        splitBankAmount: sBank,
        newSerialNumberIds: options?.newSerialIds || (posSelectedSerialIds.length > 0 ? posSelectedSerialIds.map(Number) : undefined),
        oldItemCondition: completeItemCondition,
        confirmNewSerial,
        confirmOldSerial,
        note: (options?.note !== undefined ? options.note : completeNote).trim(),
      });
      if (res.data?.success) {
        showToast('success', res.data.message || 'Cập nhật tiến trình bàn giao thành công');
        const updated = res.data.data;
        if (updated) {
          setSelectedReturn(updated);
          if (step === 'sale_request_warehouse' || step === 'warehouse_receive_rejected_serials') {
            setWarehouseCheckedSerialIds([]);
            setSaleCheckedSerialIds([]);
            setRejectedCheckedSerialIds([]);
          }
          if (updated.status === 'completed') {
            setIsCompleteModalOpen(false);
            setIsPosExchangeModalOpen(false);
          }
        }
        fetchReturns();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi xử lý bàn giao');
    } finally {
      setSubmittingComplete(false);
    }
  };

  // Mở Quầy POS Tạo Đơn Đổi Hàng (Sale)
  const handleOpenPosExchangeModal = async (item: ReturnItem) => {
    setSelectedReturn(item);
    setWarehouseCheckedSerialIds([]);
    setSaleCheckedSerialIds([]);
    setRejectedCheckedSerialIds([]);

    let initialSerials =
      item.newSerialNumberIds && item.newSerialNumberIds.length > 0
        ? item.newSerialNumberIds.map(String)
        : item.newSerialNumberId
        ? [String(item.newSerialNumberId)]
        : [];
    let initialMethod = item.paymentMethodUsed === 'split' ? 'split' : 'cash';
    let initialCash = item.splitCashAmount ? Number(item.splitCashAmount) : 0;
    let initialBank = item.splitBankAmount ? Number(item.splitBankAmount) : 0;
    let initialNote = '';

    // Khôi phục nháp từ sessionStorage nếu người dùng trước đó đã chọn dở (chống mất đơn khi F5)
    try {
      if (typeof window !== 'undefined') {
        const saved = sessionStorage.getItem(`pos_exchange_draft_${item.id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.serialIds) && parsed.serialIds.length > 0) {
            initialSerials = parsed.serialIds;
          }
          if (parsed.paymentMethod) initialMethod = parsed.paymentMethod;
          if (parsed.splitCash !== undefined) initialCash = parsed.splitCash;
          if (parsed.splitBank !== undefined) initialBank = parsed.splitBank;
          if (parsed.note !== undefined) initialNote = parsed.note;
        }
      }
    } catch (e) {
      console.warn('Cannot parse draft from sessionStorage', e);
    }

    setPosSelectedSerialIds(initialSerials);
    setPosPaymentMethod(initialMethod as any);
    setPosSplitCash(initialCash);
    setPosSplitBank(initialBank);
    setPosNote(initialNote);
    setPosSearchKeyword('');
    setIsPosExchangeModalOpen(true);

    try {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pos_active_return_id', String(item.id));
      }
    } catch (e) {}

    try {
      const res = await apiClient.get('/returns/exchange-serials');
      if (res.data?.success) {
        setPosExchangeSerials(res.data.data || []);
      }
    } catch (err) {
      console.error('Fetch exchange serials error:', err);
    }
  };

  // Đóng Quầy POS & xóa nháp nếu người dùng chủ động bấm Hủy
  const handleClosePosExchangeModal = () => {
    if (selectedReturn && typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(`pos_exchange_draft_${selectedReturn.id}`);
        sessionStorage.removeItem('pos_active_return_id');
      } catch (e) {}
    }
    setIsPosExchangeModalOpen(false);
  };

  // Làm mới tiến trình bàn giao từ Kho & Hệ thống thủ công
  const handleRefreshReturnStatus = async () => {
    if (!selectedReturn) return;
    setRefreshingStatus(true);
    try {
      const res = await apiClient.get(`/returns/${selectedReturn.id}`);
      if (res.data?.success && res.data?.data) {
        const fresh: ReturnItem = res.data.data;
        setSelectedReturn(fresh);
        setReturns((prevList) =>
          prevList.map((item) => (item.id === fresh.id ? { ...item, ...fresh } : item))
        );
        showToast('success', '✓ Đã đồng bộ tiến trình bàn giao mới nhất từ Kho');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi khi làm mới trạng thái kho');
    } finally {
      setRefreshingStatus(false);
    }
  };

  // Hoàn tất Đơn Đổi Hàng tại Quầy POS
  const [returnVnpayModal, setReturnVnpayModal] = useState<{
    isOpen: boolean;
    amount: number;
    paymentUrl: string;
    txnRef: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const executeFinalizePosExchange = async (vnpayTxnRef?: string) => {
    if (!selectedReturn) return;
    setSubmittingPosExchange(true);
    try {
      const res = await apiClient.post(`/returns/${selectedReturn.id}/pos-exchange`, {
        newSerialNumberIds: posSelectedSerialIds.map(Number),
        paymentMethod: posPaymentMethod,
        splitCashAmount: posPaymentMethod === 'split' ? Number(posSplitCash || 0) : 0,
        splitBankAmount: posPaymentMethod === 'split' ? Number(posSplitBank || 0) : 0,
        note: posNote.trim(),
        ...(vnpayTxnRef ? { vnpayTxnRef } : {}),
      });
      if (res.data?.success) {
        showToast('success', '✓ Đã tạo đơn đổi sản phẩm mới tại quầy POS và bàn giao thành công!');
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem(`pos_exchange_draft_${selectedReturn.id}`);
            sessionStorage.removeItem('pos_active_return_id');
          }
        } catch (e) {}
        setReturnVnpayModal(null);
        setIsPosExchangeModalOpen(false);
        fetchReturns();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi tạo đơn đổi sản phẩm POS');
    } finally {
      setSubmittingPosExchange(false);
    }
  };

  const handleFinalizePosExchange = async () => {
    if (!selectedReturn) return;
    if (posSelectedSerialIds.length === 0) {
      showToast('error', 'Vui lòng chọn ít nhất 1 cỗ máy mới trên quầy POS để đổi cho khách');
      return;
    }

    const selectedSerials = posExchangeSerials.filter((s: any) => posSelectedSerialIds.includes(String(s.id)));
    const totalNewPrice = selectedSerials.reduce((sum: number, s: any) => sum + Number(s.variant?.price || 0), 0);
    const creditAmount = Number(selectedReturn.soTienSauTruPhi || 0);
    const buThem = totalNewPrice - creditAmount;

    const vnpAmount =
      buThem > 0
        ? posPaymentMethod === 'bank_transfer' || posPaymentMethod === 'vnpay'
          ? buThem
          : posPaymentMethod === 'split' && Number(posSplitBank || 0) > 0
          ? Number(posSplitBank || 0)
          : 0
        : 0;

    if (vnpAmount > 0) {
      try {
        setSubmittingPosExchange(true);
        const vnpRes = await apiClient.post('/payment/vnpay/create-url', {
          targetType: 'order_return',
          targetId: selectedReturn.id,
          amount: vnpAmount,
          orderInfo: `Thanh toan bu doi tra phieu ${selectedReturn.id}`,
        });
        const paymentUrl = vnpRes.data?.data?.paymentUrl || '';
        const txnRef = vnpRes.data?.data?.txnRef || '';
        setReturnVnpayModal({
          isOpen: true,
          amount: vnpAmount,
          paymentUrl,
          txnRef,
          title: `Thanh Toán VNPay — Phiếu Đổi Trả #${selectedReturn.id}`,
          subtitle:
            posPaymentMethod === 'split'
              ? `Hỗn hợp: Tiền mặt ${formatVND(Number(posSplitCash || 0))} + VNPay ${formatVND(vnpAmount)}`
              : `Khách bù thêm tiền đổi sản phẩm mới`,
        });
      } catch (err: any) {
        showToast('error', err.response?.data?.message || 'Không thể khởi tạo cổng VNPay cho phiếu đổi trả.');
      } finally {
        setSubmittingPosExchange(false);
      }
      return;
    }

    await executeFinalizePosExchange();
  };

  // Xử lý tải Serials của đơn hàng khi tạo phiếu mới (Hỗ trợ Mã đơn, Số Serial hoặc SĐT)
  const handleLoadOrderSerials = async () => {
    const rawInput = createOrderId.trim();
    if (!rawInput) return;
    setLoadingEligible(true);
    try {
      const res = await apiClient.get(`/returns/eligible-serials/${encodeURIComponent(rawInput)}`);
      if (res.data?.success && res.data?.data) {
        const serialsList = res.data.data;
        setEligibleSerials(serialsList);

        if (serialsList.length > 0) {
          const foundOrderCode = serialsList[0].orderCode;
          // Tự động điền Mã đơn hàng cũ vào ô nhập nếu người dùng nhập số Serial hoặc SĐT
          if (foundOrderCode && foundOrderCode !== rawInput) {
            setCreateOrderId(foundOrderCode);
            showToast('success', `Đã tìm thấy đơn hàng #${foundOrderCode} cho thông tin "${rawInput}"`);
          }

          // Tự động chọn đúng chiếc Serial mà người dùng vừa nhập
          const matched = serialsList.find(
            (s: any) => s.serialNumber?.toUpperCase() === rawInput.toUpperCase()
          );
          if (matched) {
            setSelectedOldSerialId(String(matched.serialId));
          } else {
            setSelectedOldSerialId(String(serialsList[0].serialId));
          }
        } else {
          setSelectedOldSerialId('');
          showToast('error', 'Đơn hàng không có Serial nào đủ điều kiện đổi trả');
        }
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Không tìm thấy đơn hàng tương ứng với thông tin đã nhập');
      setEligibleSerials([]);
    } finally {
      setLoadingEligible(false);
    }
  };

  // Xử lý tải danh sách Serial mới để đổi
  const handleSearchExchangeSerials = async () => {
    setLoadingExchangeSerials(true);
    try {
      const res = await apiClient.get('/returns/exchange-serials', {
        params: { search: exchangeSearch.trim() || undefined },
      });
      if (res.data?.success) {
        setAvailableExchangeSerials(res.data.data || []);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingExchangeSerials(false);
    }
  };

  // Submit tạo phiếu mới (Kỹ thuật viên tiếp nhận & thẩm định định giá)
  const handleCreateReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createOrderId || !selectedOldSerialId || !createReason.trim()) {
      showToast('error', 'Vui lòng điền đủ Mã đơn, chọn Serial trả và Lý do đổi trả');
      return;
    }

    setSubmittingCreate(true);
    try {
      const res = await apiClient.post('/returns', {
        orderId: isNaN(Number(createOrderId)) ? createOrderId.trim() : Number(createOrderId),
        returnType: createReturnType,
        oldSerialNumberId: Number(selectedOldSerialId),
        reason: createReason.trim(),
        phanTramKhauTru: createInspectPct,
        inspectionNote: createInspectNote.trim() || 'Kỹ thuật viên thẩm định tình trạng cỗ máy và đề xuất mức khấu trừ hao mòn.',
      });
      if (res.data?.success) {
        showToast('success', 'Đã lập phiếu thẩm định và gửi Quản lý duyệt định giá thành công!');
        const bId = searchParams.get('bookingId');
        const canUpdateBooking = admin?.role === 'admin' || admin?.position === 'manager' || admin?.position === 'technician';
        if (bId && canUpdateBooking) {
          apiClient.put(`/services/bookings/${bId}/status`, { status: 'completed' }).catch(() => {});
        }
        setIsCreateModalOpen(false);
        // Reset form
        setCreateOrderId('');
        setCreateReason('');
        setCreateInspectNote('');
        setCreateInspectPct(10);
        setSelectedOldSerialId('');
        setSelectedNewSerialId('');
        setSelectedNewSerialIds([]);
        setEligibleSerials([]);
        fetchReturns();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi khởi tạo phiếu');
    } finally {
      setSubmittingCreate(false);
    }
  };

  return (
    <AdminShell
      title="Quản Lý Đổi Trả Hàng (Return & Exchange)"
      subtitle="Quy trình 4 bước thẩm định kỹ thuật, duyệt tài chính và luân chuyển Serial chuẩn Haute Horlogerie"
    >
      {/* Toast Feedback */}
      {feedback && (
        <div
          className={`fixed top-5 right-5 z-[100] flex items-center gap-3 px-4 py-3 rounded-lg shadow-2xl border text-sm transition-all duration-300 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
          }`}
        >
          <FontAwesomeIcon icon={feedback.type === 'success' ? faCheckCircle : faTriangleExclamation} />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white/95 dark:bg-[#121824]/90 border border-slate-200 dark:border-white/[0.06] rounded-xl p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">Tổng Phiếu Đổi/Trả</p>
            <h4 className="text-2xl font-semibold text-slate-900 dark:text-white mt-1">{totalCount}</h4>
          </div>
          <div className="w-12 h-12 rounded-lg bg-[#d4af37]/10 border border-[#b38f28]/25 dark:border-[#d4af37]/20 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
            <FontAwesomeIcon icon={faRotateLeft} className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-[#121824]/90 border border-amber-500/20 rounded-xl p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-amber-400/90 font-medium">Chờ Thẩm Định Kỹ Thuật</p>
            <h4 className="text-2xl font-semibold text-amber-700 dark:text-amber-300 mt-1">{stats.pendingInspect}</h4>
          </div>
          <div className="w-12 h-12 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400">
            <FontAwesomeIcon icon={faWrench} className="w-5 h-5 animate-pulse" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-[#121824]/90 border border-blue-500/20 rounded-xl p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-blue-400/90 font-medium">Chờ Quản Lý Duyệt</p>
            <h4 className="text-2xl font-semibold text-blue-300 mt-1">{stats.pendingApprove}</h4>
          </div>
          <div className="w-12 h-12 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <FontAwesomeIcon icon={faShieldHalved} className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-[#121824]/90 border border-emerald-500/20 rounded-xl p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-400/90 font-medium">Đã Hoàn Tất Kho & Quỹ</p>
            <h4 className="text-2xl font-semibold text-emerald-700 dark:text-emerald-300 mt-1">{stats.completed}</h4>
          </div>
          <div className="w-12 h-12 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
            <FontAwesomeIcon icon={faCheckCircle} className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar & Action Button */}
      <div className="bg-[#121824]/80 border border-slate-200 dark:border-white/[0.06] rounded-xl p-4 mb-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <FontAwesomeIcon icon={faSearch} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm" />
            <input
              type="text"
              placeholder="Tìm theo Mã đơn hàng, ID phiếu..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/50"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#9a741e] dark:text-[#d4af37] hover:bg-[#d4af37]/30 rounded-lg text-sm font-medium transition"
          >
            Tìm
          </button>
        </form>

        <div className="flex items-center gap-3">
          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(1);
            }}
            className="bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-[#d4af37]/50"
          >
            <option value="ALL">Mọi Trạng Thái</option>
            <option value="pending_inspection">Chờ Thẩm Định</option>
            <option value="pending_admin_approval">Chờ Quản Lý Duyệt</option>
            <option value="approved">Đã Duyệt (Chờ Kho)</option>
            <option value="completed">Đã Hoàn Tất</option>
            <option value="rejected">Đã Từ Chối</option>
          </select>

          {/* Type Filter */}
          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setPage(1);
            }}
            className="bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-[#d4af37]/50"
          >
            <option value="ALL">Mọi Loại Giao Dịch</option>
            <option value="exchange">Đổi Mẫu Mới</option>
            <option value="refund">Trả Hàng Hoàn Tiền</option>
          </select>

          {/* Create Button - Kho không có quyền tạo phiếu đổi/trả */}
          {(canCashierAction || canTechnicianAction) && (
            <button
              onClick={() => {
                setIsCreateModalOpen(true);
                handleSearchExchangeSerials();
              }}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#d4af37] to-[#b8972e] text-black font-semibold text-xs uppercase tracking-wider rounded-lg shadow-md hover:brightness-110 transition cursor-pointer"
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Tạo Phiếu Đổi/Trả</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white/95 dark:bg-[#121824]/90 border border-slate-200 dark:border-white/[0.06] rounded-xl shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/[0.06] bg-[#F7F4EC] dark:bg-[#0b0f17]/60 text-slate-400 text-xs uppercase tracking-wider font-medium">
                <th className="py-3 px-4">Mã Phiếu</th>
                <th className="py-3 px-4">Đơn Hàng & Khách</th>
                <th className="py-3 px-4">Loại Đổi/Trả</th>
                <th className="py-3 px-4">Serial Cũ ➔ Mới</th>
                <th className="py-3 px-4 text-right">Khấu Trừ Hao Mòn</th>
                <th className="py-3 px-4 text-right">Tài Chính Bù/Hoàn</th>
                <th className="py-3 px-4 text-center">Trạng Thái</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04] text-sm text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <FontAwesomeIcon icon={faSpinner} spin className="text-xl text-[#9a741e] dark:text-[#d4af37] mr-2" />
                    Đang tải danh sách phiếu đổi trả...
                  </td>
                </tr>
              ) : returns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Chưa có phiếu đổi trả nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                returns.map((item) => {
                  const buThem = Number(item.soTienBuThemNeuCan);
                  const sauTru = Number(item.soTienSauTruPhi);
                  return (
                    <tr key={item.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition">
                      {/* ID & Date */}
                      <td className="py-3.5 px-4 font-mono text-xs">
                        <span className="text-[#9a741e] dark:text-[#d4af37] font-semibold">#{item.id}</span>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </div>
                      </td>

                      {/* Order & User */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">Đơn #{item.order?.orderCode || item.orderId}</div>
                        <div className="text-xs text-slate-400">
                          {item.order?.user?.name || 'Khách vãng lai'} ({item.order?.user?.phone || 'N/A'})
                        </div>
                      </td>

                      {/* Return Type */}
                      <td className="py-3.5 px-4">
                        {item.returnType === 'exchange' ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                            <FontAwesomeIcon icon={faRightLeft} className="text-[10px]" />
                            Đổi Mẫu Mới
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            <FontAwesomeIcon icon={faMoneyBillWave} className="text-[10px]" />
                            Trả Hoàn Tiền
                          </span>
                        )}
                      </td>

                      {/* Serials */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div>
                            <span className="text-xs text-rose-700 dark:text-rose-300 bg-rose-950/40 px-1.5 py-0.5 rounded border border-rose-800/40 font-mono">
                              {item.oldSerial?.serialNumber || 'N/A'}
                            </span>
                            <div className="text-[11px] text-slate-400 truncate max-w-[150px]">
                              {item.oldSerial?.variant?.product?.name || item.oldSerial?.variant?.sku}
                            </div>
                          </div>

                          {item.returnType === 'exchange' && (
                            <>
                              <FontAwesomeIcon icon={faRightLeft} className="text-slate-600 text-xs" />
                              <div>
                                {item.newSerials && item.newSerials.length > 1 ? (
                                  <div>
                                    <span className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-800/40 font-mono">
                                      {item.newSerials.length} máy đổi
                                    </span>
                                    <div className="text-[11px] text-slate-400 truncate max-w-[150px]" title={item.newSerials.map((s) => s.serialNumber).join(', ')}>
                                      {item.newSerials.map((s) => s.serialNumber).join(', ')}
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <span className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-800/40 font-mono">
                                      {item.newSerial?.serialNumber || 'Chưa chọn'}
                                    </span>
                                    <div className="text-[11px] text-slate-400 truncate max-w-[150px]">
                                      {item.newSerial?.variant?.product?.name || item.newSerial?.variant?.sku}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Khấu Trừ */}
                      <td className="py-3.5 px-4 text-right">
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">-{item.phanTramKhauTru}%</span>
                        <div className="text-xs text-slate-400">{formatVND(item.soTienKhauTruMayCu)}</div>
                      </td>

                      {/* Tài chính Bù/Hoàn */}
                      <td className="py-3.5 px-4 text-right">
                        {item.returnType === 'exchange' ? (
                          buThem > 0 ? (
                            <div>
                              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">+{formatVND(buThem)}</span>
                              <div className="text-[11px] text-slate-400">Khách bù thêm</div>
                            </div>
                          ) : buThem < 0 ? (
                            <div>
                              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">-{formatVND(Math.abs(buThem))}</span>
                              <div className="text-[11px] text-slate-400">Shop hoàn lại</div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 font-mono">0 ₫ (Ngang giá)</span>
                          )
                        ) : (
                          <div>
                            <span className="text-xs font-semibold text-cyan-400">{formatVND(sauTru)}</span>
                            <div className="text-[11px] text-slate-400">Hoàn tiền khách</div>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        {renderStatusBadge(item.status)}
                        {item.status === 'approved' && !item.approvedByAdminId && item.approvedAt && (
                          <div className="mt-1 text-[10px] font-mono text-emerald-400/90">
                            Tự duyệt Min–Max
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {/* Action buttons based on workflow */}
                          {item.status === 'pending_inspection' && (
                            canTechnicianAction ? (
                              <button
                                onClick={() => handleOpenInspect(item)}
                                className="px-2.5 py-1 text-xs bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 rounded transition flex items-center gap-1 cursor-pointer"
                                title="Thẩm định kỹ thuật máy cũ"
                              >
                                <FontAwesomeIcon icon={faWrench} />
                                <span>Thẩm Định</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-amber-400/80 italic px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 rounded">
                                Chờ Kỹ thuật viên
                              </span>
                            )
                          )}

                          {item.status === 'pending_admin_approval' && (
                            isManagerOrAdmin ? (
                              <button
                                onClick={() => handleOpenApprove(item)}
                                className="px-2.5 py-1 text-xs bg-blue-500/20 text-blue-300 hover:bg-blue-500/30 border border-blue-500/40 rounded transition flex items-center gap-1 shadow-sm"
                                title="Quản lý phê duyệt"
                              >
                                <FontAwesomeIcon icon={faShieldHalved} />
                                <span>Phê Duyệt</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-amber-400/80 italic px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 rounded">
                                Chờ Quản lý duyệt
                              </span>
                            )
                          )}

                          {item.status === 'approved' && (
                            <>
                              {item.returnType === 'exchange' ? (
                                canCashierAction ? (
                                  <button
                                    onClick={() => handleOpenPosExchangeModal(item)}
                                    className="px-3 py-1 text-xs bg-gradient-to-r from-[#d4af37] to-[#b8972e] text-black font-semibold hover:brightness-110 rounded transition flex items-center gap-1.5 shadow-md cursor-pointer"
                                    title="Tạo đơn đổi sản phẩm mới tại quầy POS cho khách"
                                  >
                                    <FontAwesomeIcon icon={faReceipt} className="text-xs" />
                                    <span>Tạo Đơn Đổi POS</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#d4af37]/80 italic px-2 py-0.5 bg-[#d4af37]/10 border border-[#b38f28]/25 dark:border-[#d4af37]/20 rounded">
                                    Chờ Sale lên đơn POS
                                  </span>
                                )
                              ) : (
                                canCashierAction ? (
                                  <button
                                    onClick={() => handleOpenComplete(item)}
                                    className="px-2.5 py-1 text-xs bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/40 rounded transition flex items-center gap-1 cursor-pointer"
                                    title="Thu ngân chi tiền hoàn trả cho khách"
                                  >
                                    <FontAwesomeIcon icon={faMoneyBillWave} />
                                    <span>Chi Tiền Trả Hàng</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-cyan-400/80 italic px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 rounded">
                                    Chờ Thu ngân chi tiền
                                  </span>
                                )
                              )}

                              {(canWarehouseAction || isManagerOrAdmin) && (
                                <button
                                  onClick={() => handleOpenComplete(item)}
                                  className="px-2.5 py-1 text-xs bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 rounded transition flex items-center gap-1 cursor-pointer"
                                  title="Thủ kho đối chiếu bàn giao và thu hồi Serial"
                                >
                                  <FontAwesomeIcon icon={faBoxesStacked} />
                                  <span>Bàn Giao & Kho</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* View Detail button */}
                          <button
                            onClick={() => {
                              setSelectedReturn(item);
                              setIsDetailModalOpen(true);
                            }}
                            className="px-2.5 py-1 text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-200 dark:border-white/10 rounded transition flex items-center justify-center"
                            title="Xem chi tiết phiếu"
                          >
                            <FontAwesomeIcon icon={faEye} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalCount > 10 && (
          <div className="py-3 px-4 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between text-xs text-slate-400">
            <span>Tổng cộng: {totalCount} phiếu đổi trả</span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              >
                Trang Trước
              </button>
              <span className="py-1 px-2 text-slate-900 dark:text-white">Trang {page}</span>
              <button
                disabled={page * 10 >= totalCount}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
              >
                Trang Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: THẨM ĐỊNH KỸ THUẬT (TECHNICIAN INSPECTION) */}
      {isInspectModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#d4af37]/30 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative text-slate-200">
            <button
              onClick={() => setIsInspectModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <FontAwesomeIcon icon={faXmark} className="text-lg" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400">
                <FontAwesomeIcon icon={faWrench} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Thẩm Định Kỹ Thuật Đồng Hồ Cũ</h3>
                <p className="text-xs text-slate-400">Phiếu #{selectedReturn.id} - Đơn hàng #{selectedReturn.order?.orderCode || selectedReturn.orderId}</p>
              </div>
            </div>

            <div className="bg-[#F7F4EC] dark:bg-[#0b0f17] p-3.5 rounded-lg border border-slate-200 dark:border-white/[0.06] mb-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Mã Serial mang trả:</span>
                <span className="font-mono text-rose-700 dark:text-rose-300 font-semibold">{selectedReturn.oldSerial?.serialNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Mẫu sản phẩm:</span>
                <span className="text-slate-900 dark:text-white">{selectedReturn.oldSerial?.variant?.product?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Lý do khách đưa ra:</span>
                <span className="text-amber-200/90 italic">{selectedReturn.reason}</span>
              </div>
            </div>

            {/* Thông báo nếu Quản lý yêu cầu thẩm định lại */}
            {selectedReturn.inspectionNote?.includes('[YÊU CẦU THẨM ĐỊNH LẠI BỞI QUẢN LÝ]') && (
              <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-lg text-xs text-amber-200 space-y-1.5 mb-4">
                <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <FontAwesomeIcon icon={faTriangleExclamation} />
                  <span>Ý Kiến Chỉ Đạo Của Quản Lý (Yêu cầu điều chỉnh %):</span>
                </div>
                <div className="whitespace-pre-line text-slate-200 pl-3 border-l-2 border-amber-400/60 font-medium">
                  {selectedReturn.inspectionNote.split('[YÊU CẦU THẨM ĐỊNH LẠI BỞI QUẢN LÝ]:')[1]?.trim() || selectedReturn.inspectionNote}
                </div>
              </div>
            )}

            {/* Slider % Khấu trừ hao mòn */}
            <div className="mb-4">
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Tỷ lệ khấu trừ hao mòn (Trầy xước, mở seal, hộp sổ):
                </label>
                <span className="text-sm font-bold text-amber-700 dark:text-amber-400">{inspectPct}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={inspectPct}
                onChange={(e) => setInspectPct(Number(e.target.value))}
                className="w-full accent-[#d4af37] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>0% (Nguyên seal 100%)</span>
                <span>10% - 20% (Tiêu chuẩn đã dùng)</span>
                <span>50%+ (Cấn móp nặng)</span>
              </div>
            </div>

            {/* Live Financial Calculation Box */}
            {(() => {
              const matchedOrderItem = (selectedReturn as any).order?.items?.find(
                (it: any) => Number(it.variantId) === Number((selectedReturn.oldSerial as any)?.variantId)
              );
              const oldPrice = Number(
                matchedOrderItem?.giaSanPhamTaiLucDo || selectedReturn.oldSerial?.variant?.price || 0
              );
              const khauTru = Math.round((oldPrice * inspectPct) / 100);
              const sauTru = oldPrice - khauTru;
              const newSerialList = Array.isArray((selectedReturn as any).newSerials) && (selectedReturn as any).newSerials.length > 0
                ? (selectedReturn as any).newSerials
                : selectedReturn.newSerial
                ? [selectedReturn.newSerial]
                : [];
              const newPrice = newSerialList.reduce(
                (sum: number, ns: any) => sum + Number(ns?.variant?.price || 0),
                0
              );
              const buThem = selectedReturn.returnType === 'exchange' ? newPrice - sauTru : 0;

              return (
                <div className="bg-[#F7F4EC] dark:bg-[#0b0f17]/90 border border-amber-500/20 rounded-xl p-3 mb-4 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Giá trị máy cũ:</span>
                    <span>{formatVND(oldPrice)}</span>
                  </div>
                  <div className="flex justify-between text-amber-700 dark:text-amber-400">
                    <span>Tiền khấu trừ ({inspectPct}%):</span>
                    <span>-{formatVND(khauTru)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-900 dark:text-white border-t border-slate-200 dark:border-white/[0.06] pt-1 mt-1">
                    <span>Giá trị máy cũ còn lại:</span>
                    <span className="text-emerald-700 dark:text-emerald-400">{formatVND(sauTru)}</span>
                  </div>

                  {selectedReturn.returnType === 'exchange' && (
                    <div className="pt-2 border-t border-dashed border-slate-200 dark:border-white/10 mt-2 space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>
                          Giá máy mới ({newSerialList.map((ns: any) => ns?.serialNumber).filter(Boolean).join(', ') || 'Chưa chọn'}):
                        </span>
                        <span>{formatVND(newPrice)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm">
                        <span>Số tiền khách bù thêm:</span>
                        <span className={buThem >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {buThem >= 0 ? `+${formatVND(buThem)}` : `Hoàn lại ${formatVND(Math.abs(buThem))}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Ghi chú thẩm định */}
            <div className="mb-5">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Ghi chú thẩm định kỹ thuật (Chi tiết vỏ máy, kính, cỗ máy calibre...):
              </label>
              <textarea
                rows={3}
                value={inspectNote}
                onChange={(e) => setInspectNote(e.target.value)}
                placeholder="Nhập ghi chú chi tiết về tình trạng máy cũ..."
                className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/50"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsInspectModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submittingInspect}
                onClick={handleSubmitInspect}
                className="px-5 py-2 bg-gradient-to-r from-amber-500 to-[#d4af37] text-black font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center gap-2"
              >
                {submittingInspect && <FontAwesomeIcon icon={faSpinner} spin />}
                Xác Nhận Thẩm Định & Gửi Quản Lý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: QUẢN LÝ PHÊ DUYỆT (MANAGER APPROVAL) */}
      {isApproveModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-blue-500/30 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative text-slate-200">
            <button
              onClick={() => setIsApproveModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <FontAwesomeIcon icon={faXmark} className="text-lg" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <FontAwesomeIcon icon={faShieldHalved} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Quản Lý Phê Duyệt Phương Án Đổi Trả</h3>
                <p className="text-xs text-slate-400">Phiếu #{selectedReturn.id} - Thẩm định bởi: {selectedReturn.technician?.name || 'Kỹ thuật viên'}</p>
              </div>
            </div>

            {/* Tóm tắt thẩm định */}
            <div className="bg-[#F7F4EC] dark:bg-[#0b0f17] p-3.5 rounded-lg border border-slate-200 dark:border-white/[0.06] mb-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Hình thức:</span>
                <span className="text-slate-900 dark:text-white font-medium">
                  {selectedReturn.returnType === 'exchange' ? 'Đổi Mẫu Mới' : 'Trả Hàng Hoàn Tiền'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Khấu trừ hao mòn đề xuất:</span>
                <span className="text-amber-700 dark:text-amber-400 font-bold">{selectedReturn.phanTramKhauTru}% ({formatVND(selectedReturn.soTienKhauTruMayCu)})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Giá trị còn lại của máy cũ:</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{formatVND(selectedReturn.soTienSauTruPhi)}</span>
              </div>
              {selectedReturn.returnType === 'exchange' ? (
                <div className="flex justify-between border-t border-slate-200 dark:border-white/[0.06] pt-1.5 font-bold">
                  <span className="text-slate-300">Khách bù thêm (hoặc Shop hoàn):</span>
                  <span className={Number(selectedReturn.soTienBuThemNeuCan) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    {Number(selectedReturn.soTienBuThemNeuCan) >= 0
                      ? `+${formatVND(selectedReturn.soTienBuThemNeuCan)} (Thu thêm)`
                      : `-${formatVND(Math.abs(Number(selectedReturn.soTienBuThemNeuCan)))} (Hoàn khách)`}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between border-t border-slate-200 dark:border-white/[0.06] pt-1.5 font-bold">
                  <span className="text-slate-300">Số tiền hoàn trả khách:</span>
                  <span className="text-cyan-400">{formatVND(selectedReturn.soTienSauTruPhi)}</span>
                </div>
              )}
              <div className="pt-1 text-slate-400">
                <span className="text-slate-500 block mb-1">Nhận xét kỹ thuật:</span>
                <div className="space-y-1 whitespace-pre-line">
                  {(selectedReturn.inspectionNote || '')
                    .replace(/\s+(?=\[[A-ZÀ-Ỹ0-9\s/]+\]:)/g, '\n')
                    .split(/\r?\n/)
                    .filter((line) => line.trim())
                    .map((line, idx) => (
                      <div key={idx}>{line.trim()}</div>
                    ))}
                </div>
              </div>
            </div>

            {/* Quyết định */}
            <div className="mb-4">
              <label className="block text-xs font-medium text-slate-300 mb-2">Quyết định phê duyệt:</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setApproveAction('approve')}
                  className={`p-2.5 rounded-lg text-xs font-semibold border flex flex-col items-center justify-center gap-1.5 transition ${
                    approveAction === 'approve'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-md ring-1 ring-emerald-500/50'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <FontAwesomeIcon icon={faCheck} className="text-sm text-emerald-700 dark:text-emerald-400" />
                  <span className="text-center leading-tight">Phê Duyệt (% Đề Xuất)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setApproveAction('request_reinspect')}
                  className={`p-2.5 rounded-lg text-xs font-semibold border flex flex-col items-center justify-center gap-1.5 transition ${
                    approveAction === 'request_reinspect'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-md ring-1 ring-amber-500/50'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <FontAwesomeIcon icon={faRotateLeft} className="text-sm text-amber-700 dark:text-amber-400" />
                  <span className="text-center leading-tight">Yêu Cầu KTV Sửa %</span>
                </button>

                <button
                  type="button"
                  onClick={() => setApproveAction('reject')}
                  className={`p-2.5 rounded-lg text-xs font-semibold border flex flex-col items-center justify-center gap-1.5 transition ${
                    approveAction === 'reject'
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300 shadow-md ring-1 ring-rose-500/50'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm text-rose-700 dark:text-rose-400" />
                  <span className="text-center leading-tight">Từ Chối Hủy Phiếu</span>
                </button>
              </div>
            </div>

            {/* Form ghi chú / lý do theo từng hành động */}
            {approveAction === 'approve' && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Ghi chú phê duyệt của Quản lý (tùy chọn):
                </label>
                <textarea
                  rows={2}
                  value={adminDecisionNote}
                  onChange={(e) => setAdminDecisionNote(e.target.value)}
                  placeholder="Nhập căn dặn thêm cho thủ kho xuất serial hoặc thu ngân hạch toán..."
                  className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
            )}

            {approveAction === 'request_reinspect' && (
              <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg space-y-2">
                <label className="block text-xs font-medium text-amber-700 dark:text-amber-300">
                  Lý do & Tỷ lệ % mong muốn gửi Kỹ thuật viên: <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={adminDecisionNote}
                  onChange={(e) => setAdminDecisionNote(e.target.value)}
                  placeholder="Ví dụ: Đổi lại 30% do có cấn viền máy / hoặc hạ xuống 10% hỗ trợ khách VIP..."
                  className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-amber-500/30 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <p className="text-[11px] text-amber-200/80">
                  ℹ️ Phiếu sẽ được chuyển trả về trạng thái &quot;Chờ Thẩm Định&quot;. Kỹ thuật viên sẽ thấy lời nhắn này để cập nhật lại % và gửi duyệt lại mà không cần tạo phiếu mới.
                </p>
              </div>
            )}

            {approveAction === 'reject' && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg space-y-2">
                <label className="block text-xs font-medium text-rose-700 dark:text-rose-300">
                  Lý do từ chối yêu cầu đổi trả: <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={adminDecisionNote}
                  onChange={(e) => setAdminDecisionNote(e.target.value)}
                  placeholder="Ví dụ: Máy bị mở can thiệp linh kiện bên ngoài, không đáp ứng chính sách bảo hành/đổi trả..."
                  className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-rose-500/30 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-rose-400"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setIsApproveModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submittingApprove}
                onClick={handleSubmitApprove}
                className={`px-5 py-2 font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center gap-2 ${
                  approveAction === 'approve'
                    ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white'
                    : approveAction === 'request_reinspect'
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-black'
                    : 'bg-gradient-to-r from-rose-600 to-rose-500 text-white'
                }`}
              >
                {submittingApprove && <FontAwesomeIcon icon={faSpinner} spin />}
                {approveAction === 'approve' && (
                  <>
                    <FontAwesomeIcon icon={faCheck} />
                    <span>Xác Nhận Phê Duyệt</span>
                  </>
                )}
                {approveAction === 'request_reinspect' && (
                  <>
                    <FontAwesomeIcon icon={faRotateLeft} />
                    <span>Gửi Yêu Cầu KTV Sửa %</span>
                  </>
                )}
                {approveAction === 'reject' && (
                  <>
                    <FontAwesomeIcon icon={faXmark} />
                    <span>Xác Nhận Từ Chối Phiếu</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: BÀN GIAO SERIAL & HẠCH TOÁN THANH TOÁN (HANDOVER & SETTLEMENT) */}
      {isCompleteModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#121824] border border-[#d4af37]/40 rounded-2xl w-full max-w-2xl p-6 shadow-2xl relative text-slate-200 max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setIsCompleteModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              <FontAwesomeIcon icon={faXmark} className="text-lg" />
            </button>

            <div className="flex items-center gap-3.5 mb-5 pb-3 border-b border-slate-200 dark:border-white/[0.08]">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#d4af37]/25 to-[#b8972e]/10 border border-[#d4af37]/40 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] shadow-lg">
                <FontAwesomeIcon icon={faBoxesStacked} className="text-lg" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 font-semibold">
                    {selectedReturn.returnType === 'exchange' ? 'Quy Trình Đổi Hàng 5 Bước' : 'Quy Trình Hoàn Tiền'}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">Phiếu #{selectedReturn.id}</span>
                </div>
                <h3 className="text-lg font-serif font-semibold text-slate-900 dark:text-white mt-0.5">
                  Điều Phối Bàn Giao Serial & Hạch Toán Quỹ
                </h3>
                <p className="text-xs text-slate-400">
                  Đơn gốc: <span className="text-slate-900 dark:text-white font-mono font-medium">#{selectedReturn.order?.orderCode || selectedReturn.orderId}</span>
                  {' '}• Khách hàng: <span className="text-slate-900 dark:text-white font-medium">{selectedReturn.order?.user?.name || selectedReturn.order?.customerName || 'Khách Vãng Lai'}</span>
                  {selectedReturn.approvedAt && (
                    <span className="text-slate-500">
                      {' '}• {selectedReturn.approver?.name ? `${selectedReturn.approver.name} duyệt` : 'Tự động duyệt'} lúc{' '}
                      {new Date(selectedReturn.approvedAt).toLocaleTimeString('vi-VN')}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Banner Hoàn tất toàn bộ quy trình nếu đã xong */}
            {selectedReturn.status === 'completed' && (
              <div className="p-3.5 mb-4 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex items-center gap-3 text-emerald-700 dark:text-emerald-300 text-xs">
                <FontAwesomeIcon icon={faCheckCircle} className="text-xl text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">Toàn bộ quy trình đổi trả & bàn giao đã hoàn tất thành công!</div>
                  <div className="text-[11px] text-emerald-300/80 mt-0.5">
                    {selectedReturn.exchangeOrder ? (
                      <>Đơn hàng mới tạo: <strong className="font-mono text-amber-700 dark:text-amber-300">#{selectedReturn.exchangeOrder.orderCode}</strong> • Thẻ bảo hành điện tử mới đã được kích hoạt.</>
                    ) : (
                      <>Thủ kho và Thu ngân đã hoàn tất đối chiếu và chốt sổ quỹ.</>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {selectedReturn.returnType === 'exchange' ? (
                <>
                  {(() => {
                    const allSelectedSerials =
                      selectedReturn.newSerials && selectedReturn.newSerials.length > 0
                        ? selectedReturn.newSerials
                        : selectedReturn.newSerial
                        ? [selectedReturn.newSerial]
                        : [];
                    const alreadyAtCounterSerials = selectedReturn.confirmedAtCounterSerials || [];
                    const targetNewSerials = Array.isArray(selectedReturn.pendingBringOutSerials)
                      ? selectedReturn.pendingBringOutSerials
                      : allSelectedSerials;
                    const pendingReturnSerials = selectedReturn.pendingReturnSerials || [];
                    const toggleSerialCheck = (
                      serialId: number,
                      setter: React.Dispatch<React.SetStateAction<number[]>>
                    ) => {
                      setter((prev) =>
                        prev.includes(serialId) ? prev.filter((id) => id !== serialId) : [...prev, serialId]
                      );
                    };
                    const isWarehouseAllChecked =
                      targetNewSerials.length === 0 ||
                      targetNewSerials.every((s) => warehouseCheckedSerialIds.includes(Number(s.id)));
                    const isSaleAllChecked =
                      targetNewSerials.length === 0 ||
                      targetNewSerials.every((s) => saleCheckedSerialIds.includes(Number(s.id)));
                    const isRejectedAllChecked =
                      pendingReturnSerials.length === 0 ||
                      pendingReturnSerials.every((s) => rejectedCheckedSerialIds.includes(Number(s.id)));

                    return (
                      <>
                  {/* ==================== BƯỚC 1: SALE YÊU CẦU KHO ĐEM SERIAL MỚI RA QUẦY ==================== */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.saleRequestedWarehouseAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.saleRequestedWarehouseAt ? 'bg-emerald-500 text-black' : 'bg-blue-600 text-white'
                        }`}>
                          {selectedReturn.saleRequestedWarehouseAt ? '✓' : '1'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 1: [Sale] Yêu Cầu Kho Đem Serial Mới Ra Quầy
                        </span>
                      </div>
                      {selectedReturn.saleRequestedWarehouseAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Đã yêu cầu ({new Date(selectedReturn.saleRequestedWarehouseAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ Sale yêu cầu</span>
                      )}
                    </div>

                    <div className="bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-white/[0.06] text-xs space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Danh sách Serial mới chọn đổi:</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                          {selectedReturn.newSerials && selectedReturn.newSerials.length > 0
                            ? selectedReturn.newSerials.map((s) => s.serialNumber).join(', ')
                            : (selectedReturn.newSerial?.serialNumber || 'Chưa gán Serial')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        {selectedReturn.newSerials && selectedReturn.newSerials.length > 0
                          ? selectedReturn.newSerials.map((s) => `${s.variant?.product?.name || s.serialNumber} (${formatVND(s.variant?.price)})`).join(' + ')
                          : (selectedReturn.newSerial?.variant?.product?.name ? `${selectedReturn.newSerial.variant.product.name} (${formatVND(selectedReturn.newSerial.variant.price)})` : 'Sale sẽ chọn máy mới tại Quầy POS')}
                      </div>
                    </div>

                    {!selectedReturn.saleRequestedWarehouseAt && (
                      <div className="mt-3">
                        {canCashierAction ? (
                          <button
                            type="button"
                            disabled={submittingComplete}
                            onClick={() => handleHandoverAction('sale_request_warehouse', {
                              newSerialIds: selectedReturn.newSerialNumberIds || (selectedReturn.newSerialNumberId ? [selectedReturn.newSerialNumberId] : undefined)
                            })}
                            className="w-full py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-slate-900 dark:text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                          >
                            {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faBoxesStacked} />}
                            <span>Yêu Cầu Kho Đem Serial Mới Ra Quầy</span>
                          </button>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                            <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                            <span>Chỉ <strong>Nhân viên Bán hàng (Sale)</strong> hoặc <strong>Quản lý</strong> mới có quyền gửi yêu cầu xuất kho.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ==================== BƯỚC 2: KHO XÁC NHẬN ĐÃ ĐEM ĐÚNG SERIAL MỚI RA QUẦY ==================== */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.warehouseNewConfirmedAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.warehouseNewConfirmedAt ? 'bg-emerald-500 text-black' : 'bg-amber-600 text-white'
                        }`}>
                          {selectedReturn.warehouseNewConfirmedAt ? '✓' : '2'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 2: [Kho] Xác Nhận Đã Đem Đúng Serial Mới Ra Quầy
                        </span>
                      </div>
                      {selectedReturn.warehouseNewConfirmedAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Kho đã bàn giao ({new Date(selectedReturn.warehouseNewConfirmedAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ Kho đem máy ra</span>
                      )}
                    </div>

                    {!selectedReturn.warehouseNewConfirmedAt && (
                      <div className="space-y-2.5 text-xs">
                        {!selectedReturn.saleRequestedWarehouseAt ? (
                          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400 italic flex items-center gap-2">
                            <FontAwesomeIcon icon={faClock} className="text-xs text-amber-700 dark:text-amber-400" />
                            <span>Đang chờ Bước 1: Nhân viên Sale gửi yêu cầu đem Serial mới ra quầy.</span>
                          </div>
                        ) : canWarehouseAction ? (
                          <div className="space-y-2.5">
                            {alreadyAtCounterSerials.length > 0 && (
                              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-700 dark:text-emerald-300">
                                Đã có sẵn tại quầy từ đợt trước (không cần xuất lại):{' '}
                                <span className="font-mono font-semibold">
                                  {alreadyAtCounterSerials.map((s) => s.serialNumber).join(', ')}
                                </span>
                              </div>
                            )}
                            {targetNewSerials.length > 0 && (
                              <div className="p-3 rounded-lg bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.06] space-y-2">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-slate-600 dark:text-stone-300 font-medium">
                                    Tích kiểm từng Serial trước khi bàn giao:
                                  </span>
                                  <span className={`font-mono font-semibold ${isWarehouseAllChecked ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                    {targetNewSerials.filter((s) => warehouseCheckedSerialIds.includes(Number(s.id))).length}/{targetNewSerials.length} Serial
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {targetNewSerials.map((s) => {
                                    const sid = Number(s.id);
                                    const checked = warehouseCheckedSerialIds.includes(sid);
                                    return (
                                      <label
                                        key={sid}
                                        className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                          checked
                                            ? 'bg-emerald-500/10 border-emerald-500/40 text-slate-900 dark:text-white'
                                            : 'bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-700 dark:text-stone-300 hover:border-amber-500/40'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleSerialCheck(sid, setWarehouseCheckedSerialIds)}
                                            className="w-4 h-4 rounded accent-amber-500 cursor-pointer shrink-0"
                                          />
                                          <div className="min-w-0">
                                            <div className="font-mono font-semibold text-xs truncate">{s.serialNumber}</div>
                                            <div className="text-[11px] text-slate-500 dark:text-stone-400 truncate">
                                              {s.variant?.product?.name || 'Đồng hồ'}
                                            </div>
                                          </div>
                                        </div>
                                        <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 shrink-0">
                                          {formatVND(s.variant?.price)}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            <button
                              type="button"
                              disabled={submittingComplete || !isWarehouseAllChecked}
                              onClick={() => handleHandoverAction('warehouse_bring_new_serials')}
                              className="w-full py-2 bg-gradient-to-r from-amber-600 to-amber-500 text-black font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faBoxesStacked} />}
                              <span>Kho Xác Nhận Đã Đem Đúng Serial Mới Ra Quầy</span>
                            </button>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                            <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                            <span>Chỉ <strong>Thủ Kho</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận đem Serial mới ra quầy.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ==================== BƯỚC 3: SALE XÁC NHẬN ĐÃ NHẬN ĐÚNG SERIAL TỪ KHO ==================== */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.saleReceivedSerialAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.saleReceivedSerialAt ? 'bg-emerald-500 text-black' : 'bg-cyan-600 text-white'
                        }`}>
                          {selectedReturn.saleReceivedSerialAt ? '✓' : '3'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 3: [Sale] Xác Nhận Đã Nhận Đúng Serial Mới Từ Kho
                        </span>
                      </div>
                      {selectedReturn.saleReceivedSerialAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Sale đã nhận ({new Date(selectedReturn.saleReceivedSerialAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ Sale đối chiếu</span>
                      )}
                    </div>

                    {!selectedReturn.saleReceivedSerialAt && (
                      <div className="space-y-2 text-xs">
                        {!selectedReturn.warehouseNewConfirmedAt ? (
                          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400 italic flex items-center gap-2">
                            <FontAwesomeIcon icon={faClock} className="text-xs text-amber-700 dark:text-amber-400" />
                            <span>Đang chờ Bước 2: Nhân viên Kho kiểm tra và đem Serial mới ra quầy.</span>
                          </div>
                        ) : canCashierAction ? (
                          <div className="space-y-2.5">
                            {alreadyAtCounterSerials.length > 0 && (
                              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-700 dark:text-emerald-300">
                                Đã nhận sẵn tại quầy từ đợt trước:{' '}
                                <span className="font-mono font-semibold">
                                  {alreadyAtCounterSerials.map((s) => s.serialNumber).join(', ')}
                                </span>
                              </div>
                            )}
                            {targetNewSerials.length > 0 && (
                              <div className="p-3 rounded-lg bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.06] space-y-2">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-slate-600 dark:text-stone-300 font-medium">
                                    Đối chiếu từng Serial đã nhận từ Kho:
                                  </span>
                                  <span className={`font-mono font-semibold ${isSaleAllChecked ? 'text-emerald-600 dark:text-emerald-400' : 'text-cyan-600 dark:text-cyan-400'}`}>
                                    {targetNewSerials.filter((s) => saleCheckedSerialIds.includes(Number(s.id))).length}/{targetNewSerials.length} Serial
                                  </span>
                                </div>
                                <div className="space-y-1.5">
                                  {targetNewSerials.map((s) => {
                                    const sid = Number(s.id);
                                    const checked = saleCheckedSerialIds.includes(sid);
                                    return (
                                      <label
                                        key={sid}
                                        className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                          checked
                                            ? 'bg-emerald-500/10 border-emerald-500/40 text-slate-900 dark:text-white'
                                            : 'bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-700 dark:text-stone-300 hover:border-cyan-500/40'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleSerialCheck(sid, setSaleCheckedSerialIds)}
                                            className="w-4 h-4 rounded accent-cyan-500 cursor-pointer shrink-0"
                                          />
                                          <div className="min-w-0">
                                            <div className="font-mono font-semibold text-xs truncate">{s.serialNumber}</div>
                                            <div className="text-[11px] text-slate-500 dark:text-stone-400 truncate">
                                              {s.variant?.product?.name || 'Đồng hồ'}
                                            </div>
                                          </div>
                                        </div>
                                        <span className="text-[11px] font-mono text-cyan-700 dark:text-cyan-400 shrink-0">
                                          {formatVND(s.variant?.price)}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            <button
                              type="button"
                              disabled={submittingComplete || !isSaleAllChecked}
                              onClick={() => handleHandoverAction('sale_receive_new_serials')}
                              className="w-full py-2 bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 text-slate-900 dark:text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faCheck} />}
                              <span>Sale Xác Nhận Đã Nhận Đúng Serial Mới Từ Kho</span>
                            </button>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                            <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                            <span>Chỉ <strong>Nhân viên Bán hàng (Sale)</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận nhận máy từ kho.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ==================== BƯỚC 4: KHO BẤM ĐÃ NHẬN SERIAL CŨ KHÁCH TRẢ VỀ KHO ==================== */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.warehouseOldConfirmedAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.warehouseOldConfirmedAt ? 'bg-emerald-500 text-black' : 'bg-amber-600 text-white'
                        }`}>
                          {selectedReturn.warehouseOldConfirmedAt ? '✓' : '4'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 4: [Kho] Xác Nhận Đã Nhận Serial Máy Cũ Vào Kho
                        </span>
                      </div>
                      {selectedReturn.warehouseOldConfirmedAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Kho đã nhận máy cũ ({new Date(selectedReturn.warehouseOldConfirmedAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ nhập kho máy cũ</span>
                      )}
                    </div>

                    <div className="p-2.5 bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.06] rounded-lg text-xs space-y-1 mb-2.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Serial máy cũ khách mang trả:</span>
                        <span className="font-mono text-rose-700 dark:text-rose-400 font-bold text-sm">
                          {selectedReturn.oldSerial?.serialNumber || selectedReturn.oldSerialNumberId}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Mẫu: {selectedReturn.oldSerial?.variant?.product?.name || 'Đồng hồ cao cấp'}
                      </div>
                    </div>

                    {!selectedReturn.warehouseOldConfirmedAt && (
                      <div className="space-y-2.5 text-xs">
                        {!selectedReturn.saleReceivedSerialAt ? (
                          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400 italic flex items-center gap-2">
                            <FontAwesomeIcon icon={faClock} className="text-xs text-amber-700 dark:text-amber-400" />
                            <span>Đang chờ Bước 3: Nhân viên Sale nhận và kiểm tra Serial mới từ kho trước khi nhập máy cũ.</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-slate-400">Phân loại kho nhập:</span>
                              <select
                                value={completeItemCondition}
                                onChange={(e) => setCompleteItemCondition(e.target.value)}
                                disabled={!canWarehouseAction}
                                className={`bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/10 rounded px-2 py-1 text-[11px] text-slate-900 dark:text-white ${!canWarehouseAction ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                <option value="returned_to_warehouse">Nhập kho hoàn trả (Bình thường)</option>
                                <option value="defective">Hàng lỗi / Cần sửa chữa</option>
                              </select>
                            </div>

                            {canWarehouseAction ? (
                              <button
                                type="button"
                                disabled={submittingComplete}
                                onClick={() => handleHandoverAction('warehouse_receive_old_serial')}
                                className="w-full py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-slate-900 dark:text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
                              >
                                {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faBoxesStacked} />}
                                <span>Kho Đã Nhận Serial Sản Phẩm Cũ Vào Kho</span>
                              </button>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                                <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                                <span>Chỉ <strong>Thủ Kho</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận nhận Serial cũ vào kho.</span>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ==================== THU HỒI SERIAL KHÁCH KHÔNG CHỌN VỀ KHO (NẾU CÓ ĐỔI Ý) ==================== */}
                  {pendingReturnSerials.length > 0 && (
                    <div className="p-4 rounded-xl border border-rose-500/35 bg-rose-950/15 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-rose-600 text-white">
                            !
                          </span>
                          <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                            [Kho] Thu Hồi Serial Khách Không Chọn Về Lại Kho
                          </span>
                        </div>
                        <span className="text-[11px] font-mono font-semibold text-rose-700 dark:text-rose-400">
                          {pendingReturnSerials.filter((s) => rejectedCheckedSerialIds.includes(Number(s.id))).length}/{pendingReturnSerials.length} Serial
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-white dark:bg-[#121824] border border-rose-500/20 space-y-1.5">
                        {pendingReturnSerials.map((s) => {
                          const sid = Number(s.id);
                          const checked = rejectedCheckedSerialIds.includes(sid);
                          return (
                            <label
                              key={sid}
                              className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                checked
                                  ? 'bg-emerald-500/10 border-emerald-500/40 text-slate-900 dark:text-white'
                                  : 'bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.06] text-slate-700 dark:text-stone-300 hover:border-rose-500/40'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!canWarehouseAction}
                                  onChange={() => toggleSerialCheck(sid, setRejectedCheckedSerialIds)}
                                  className="w-4 h-4 rounded accent-rose-500 cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-mono font-semibold text-xs truncate">{s.serialNumber}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-stone-400 truncate">
                                    {s.variant?.product?.name || 'Đồng hồ'}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] font-mono text-rose-600 dark:text-rose-400 shrink-0">
                                Chờ cất lại kho
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {canWarehouseAction ? (
                        <button
                          type="button"
                          disabled={submittingComplete || !isRejectedAllChecked}
                          onClick={() => handleHandoverAction('warehouse_receive_rejected_serials')}
                          className="w-full py-2 bg-gradient-to-r from-rose-600 to-amber-600 text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faBoxesStacked} />}
                          <span>Kho Xác Nhận Đã Nhận Lại Serial Khách Không Chọn Vào Kho</span>
                        </button>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                          <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                          <span>Chỉ <strong>Thủ Kho</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận thu hồi Serial vào kho.</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ==================== BƯỚC 5: THU NGÂN THANH TOÁN (HỖ TRỢ TIỀN MẶT + CHUYỂN KHOẢN) ==================== */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.paymentSettledAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.paymentSettledAt ? 'bg-emerald-500 text-black' : 'bg-[#d4af37] text-black'
                        }`}>
                          {selectedReturn.paymentSettledAt ? '✓' : '5'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 5: [Thu Ngân] Xác Nhận Thanh Toán Chênh Lệch & Xuất Đơn
                        </span>
                      </div>
                      {selectedReturn.paymentSettledAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Đã thanh toán ({new Date(selectedReturn.paymentSettledAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ Thu ngân thu tiền</span>
                      )}
                    </div>

                    <div className="bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-white/[0.06] mb-3 space-y-1.5 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Tài chính khoản chênh lệch:</span>
                        <span className={`font-mono font-bold text-sm ${
                          Number(selectedReturn.soTienBuThemNeuCan) >= 0 ? 'text-[#d4af37]' : 'text-cyan-400'
                        }`}>
                          {Number(selectedReturn.soTienBuThemNeuCan) >= 0
                            ? `Khách cần bù: +${formatVND(selectedReturn.soTienBuThemNeuCan)}`
                            : `Shop hoàn tiền thừa: -${formatVND(Math.abs(Number(selectedReturn.soTienBuThemNeuCan)))}`}
                        </span>
                      </div>

                      {/* Chi tiết thanh toán nếu đã xong */}
                      {selectedReturn.paymentSettledAt && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-300">
                          Hình thức thanh toán: <strong className="text-amber-700 dark:text-amber-300 font-mono">
                            {selectedReturn.paymentMethodUsed === 'split'
                              ? `Tiền mặt + Chuyển khoản (Tiền mặt: ${formatVND(selectedReturn.splitCashAmount)} | CK: ${formatVND(selectedReturn.splitBankAmount)})`
                              : selectedReturn.paymentMethodUsed === 'bank_transfer'
                              ? 'Chuyển khoản ngân hàng'
                              : 'Tiền mặt (Két ca)'}
                          </strong>
                        </div>
                      )}

                      {/* Form chọn phương thức thanh toán nếu chưa thanh toán */}
                      {!selectedReturn.paymentSettledAt && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-2">
                          <label className="block text-[11px] text-slate-400 font-medium">
                            Chọn hình thức thanh toán khoản chênh lệch:
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            <label className={`flex items-center gap-2 bg-[#F7F4EC] dark:bg-[#0b0f17] p-2 rounded border transition ${
                              completePaymentMethod === 'cash' ? 'border-[#d4af37] bg-[#d4af37]/10 text-white' : 'border-white/10 text-slate-300'
                            } ${canCashierAction ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} text-xs`}>
                              <input
                                type="radio"
                                name="complete_pm"
                                value="cash"
                                checked={completePaymentMethod === 'cash'}
                                onChange={() => canCashierAction && setCompletePaymentMethod('cash')}
                                disabled={!canCashierAction}
                                className="accent-[#d4af37]"
                              />
                              <FontAwesomeIcon icon={faMoneyBillWave} className="text-amber-700 dark:text-amber-400 text-xs" />
                              <span>Tiền mặt (Két ca)</span>
                            </label>

                            <label className={`flex items-center gap-2 bg-[#F7F4EC] dark:bg-[#0b0f17] p-2 rounded border transition ${
                              completePaymentMethod === 'bank_transfer' ? 'border-blue-400 bg-blue-500/10 text-white' : 'border-white/10 text-slate-300'
                            } ${canCashierAction ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} text-xs`}>
                              <input
                                type="radio"
                                name="complete_pm"
                                value="bank_transfer"
                                checked={completePaymentMethod === 'bank_transfer'}
                                onChange={() => canCashierAction && setCompletePaymentMethod('bank_transfer')}
                                disabled={!canCashierAction}
                                className="accent-blue-400"
                              />
                              <FontAwesomeIcon icon={faBuildingColumns} className="text-blue-400 text-xs" />
                              <span>Chuyển khoản</span>
                            </label>

                            {Number(selectedReturn.soTienBuThemNeuCan || 0) > 0 && (
                              <label className={`flex items-center gap-2 bg-[#F7F4EC] dark:bg-[#0b0f17] p-2 rounded border transition ${
                                completePaymentMethod === 'split' ? 'border-[#d4af37] bg-[#d4af37]/15 text-white' : 'border-white/10 text-slate-300'
                              } ${canCashierAction ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} text-xs`}>
                                <input
                                  type="radio"
                                  name="complete_pm"
                                  value="split"
                                  checked={completePaymentMethod === 'split'}
                                  onChange={() => {
                                    if (canCashierAction) {
                                      setCompletePaymentMethod('split');
                                      const diff = Number(selectedReturn.soTienBuThemNeuCan || 0);
                                      if (diff > 0 && !completeSplitCash && !completeSplitBank) {
                                        setCompleteSplitCash(Math.floor(diff / 2));
                                        setCompleteSplitBank(diff - Math.floor(diff / 2));
                                      }
                                    }
                                  }}
                                  disabled={!canCashierAction}
                                  className="accent-[#d4af37]"
                                />
                                <FontAwesomeIcon icon={faRightLeft} className="text-[#9a741e] dark:text-[#d4af37] text-xs" />
                                <span>Tiền mặt + CK</span>
                              </label>
                            )}
                          </div>

                          {/* Nhập phân bổ Tiền mặt + Chuyển khoản nếu chọn split */}
                          {completePaymentMethod === 'split' && (
                            <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-lg border border-[#d4af37]/30 space-y-2 mt-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-amber-700 dark:text-amber-300">Nhập số tiền mặt và chuyển khoản:</span>
                                <span className="text-slate-400">
                                  Tổng cần thu: <strong className="text-amber-700 dark:text-amber-400 font-mono">{formatVND(selectedReturn.soTienBuThemNeuCan)}</strong>
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">Tiền mặt (Ghi nhận két ca):</label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1000"
                                    value={completeSplitCash}
                                    onChange={(e) => setCompleteSplitCash(Number(e.target.value) || 0)}
                                    className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/10 rounded p-1.5 text-xs font-mono text-amber-700 dark:text-amber-400 focus:outline-none focus:border-[#d4af37]"
                                    placeholder="0"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">Chuyển khoản ngân hàng:</label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1000"
                                    value={completeSplitBank}
                                    onChange={(e) => setCompleteSplitBank(Number(e.target.value) || 0)}
                                    className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/10 rounded p-1.5 text-xs font-mono text-cyan-400 focus:outline-none focus:border-cyan-400"
                                    placeholder="0"
                                  />
                                </div>
                              </div>

                              {(() => {
                                const diff = Number(selectedReturn.soTienBuThemNeuCan || 0);
                                const cashVal = Number(completeSplitCash || 0);
                                const bankVal = Number(completeSplitBank || 0);
                                const diffSplit = diff - (cashVal + bankVal);

                                return (
                                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-white/[0.04] text-[11px]">
                                    {Math.abs(diffSplit) === 0 ? (
                                      <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                                        <FontAwesomeIcon icon={faCheck} />
                                        Đã khớp chuẩn số tiền cần thu
                                      </span>
                                    ) : (
                                      <span className="text-rose-700 dark:text-rose-400 font-medium">
                                        {diffSplit > 0 ? `Còn thiếu ${formatVND(diffSplit)}` : `Vượt quá ${formatVND(Math.abs(diffSplit))}`}
                                      </span>
                                    )}

                                    {diffSplit !== 0 && (
                                      <button
                                        type="button"
                                        onClick={() => setCompleteSplitBank(Math.max(0, diff - cashVal))}
                                        className="text-[10px] px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 hover:bg-blue-500/30 border border-blue-500/30 transition cursor-pointer"
                                      >
                                        Điền số dư vào Chuyển khoản
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {!selectedReturn.paymentSettledAt && (
                      <div className="space-y-2 text-xs">
                        {!selectedReturn.warehouseOldConfirmedAt ? (
                          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400 italic flex items-center gap-2">
                            <FontAwesomeIcon icon={faClock} className="text-xs text-amber-700 dark:text-amber-400" />
                            <span>Đang chờ Bước 4: Thủ kho xác nhận đã thu hồi cỗ máy cũ vào kho trước khi thanh toán xuất đơn đổi.</span>
                          </div>
                        ) : canCashierAction ? (
                          <>
                            {!isShiftReady && (
                              <ShiftGuardBanner
                                shiftBlockReason={shiftBlockReason}
                                onRefresh={refreshShift}
                              />
                            )}
                            <button
                              type="button"
                              disabled={
                                !isShiftReady ||
                                submittingComplete ||
                                (completePaymentMethod === 'split' &&
                                  Number(selectedReturn.soTienBuThemNeuCan) > 0 &&
                                  (Number(completeSplitCash || 0) < 0 ||
                                    Number(completeSplitBank || 0) < 0 ||
                                    Math.abs(Number(completeSplitCash || 0) + Number(completeSplitBank || 0) - Number(selectedReturn.soTienBuThemNeuCan)) > 100))
                              }
                              onClick={() => handleHandoverAction('cashier_settle_payment', {
                                paymentMethod: completePaymentMethod,
                                splitCash: Number(completeSplitCash || 0),
                                splitBank: Number(completeSplitBank || 0),
                              })}
                              className="w-full py-2 bg-gradient-to-r from-[#d4af37] via-[#e5c05b] to-[#b8972e] text-black font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faReceipt} />}
                              <span>Thu Ngân Xác Nhận Thanh Toán & Xuất Đơn Đổi</span>
                            </button>
                          </>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                            <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                            <span>Chỉ <strong>Thu Ngân / Bán Hàng</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận thanh toán/hoàn tiền.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                      </>
                    );
                  })()}
                </>
              ) : (
                /* ==================== QUY TRÌNH HOÀN TIỀN (REFUND) ==================== */
                <>
                  {/* BƯỚC 1 (REFUND): THU NGÂN CHI TIỀN */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.paymentSettledAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.paymentSettledAt ? 'bg-emerald-500 text-black' : 'bg-cyan-600 text-white'
                        }`}>
                          {selectedReturn.paymentSettledAt ? '✓' : '1'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 1: [Thu Ngân] Chi Tiền Hoàn Trả Cho Khách & Gọi Kho
                        </span>
                      </div>
                      {selectedReturn.paymentSettledAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Đã chi tiền ({new Date(selectedReturn.paymentSettledAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400 font-mono font-medium">Chờ chi tiền</span>
                      )}
                    </div>

                    <div className="bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-white/[0.06] text-xs space-y-2 mb-3">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Số tiền hoàn trả khách (sau khấu trừ):</span>
                        <span className="font-mono text-cyan-400 font-bold text-sm">
                          {formatVND(selectedReturn.soTienSauTruPhi)}
                        </span>
                      </div>

                      {!selectedReturn.paymentSettledAt && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] flex items-center gap-3">
                          <label className="text-[11px] text-slate-400">Hình thức hoàn:</label>
                          <label className={`flex items-center gap-1.5 text-xs text-slate-200 ${canCashierAction ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                            <input
                              type="radio"
                              name="refund_pm"
                              value="cash"
                              checked={completePaymentMethod === 'cash'}
                              onChange={() => canCashierAction && setCompletePaymentMethod('cash')}
                              disabled={!canCashierAction}
                              className="accent-[#d4af37]"
                            />
                            <span>Tiền mặt (Két ca)</span>
                          </label>
                          <label className={`flex items-center gap-1.5 text-xs text-slate-200 ${canCashierAction ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                            <input
                              type="radio"
                              name="refund_pm"
                              value="bank_transfer"
                              checked={completePaymentMethod === 'bank_transfer'}
                              onChange={() => canCashierAction && setCompletePaymentMethod('bank_transfer')}
                              disabled={!canCashierAction}
                              className="accent-blue-400"
                            />
                            <span>Chuyển khoản</span>
                          </label>
                        </div>
                      )}

                      {/* Trạng thái phát tín hiệu gọi kho khi đã chi tiền */}
                      {selectedReturn.paymentSettledAt && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span>
                              Đã hoàn tiền cho khách! Đã phát thông báo gọi Thủ kho ra quầy tiếp nhận cỗ máy cũ (Serial: <strong className="font-mono text-slate-900 dark:text-white">{selectedReturn.oldSerial?.serialNumber || selectedReturn.oldSerialNumberId}</strong>).
                            </span>
                          </div>
                          {!selectedReturn.warehouseOldConfirmedAt && canCashierAction && (
                            <button
                              type="button"
                              disabled={submittingComplete}
                              onClick={() => handleHandoverAction('cashier_call_warehouse_for_refund')}
                              className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 text-[11px] font-medium transition flex items-center gap-1 cursor-pointer"
                              title="Bấm để phát lại tín hiệu nhắc Thủ kho ra quầy nhận máy"
                            >
                              <FontAwesomeIcon icon={faClock} />
                              <span>Nhắc Kho Ra Lấy Máy</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {!selectedReturn.paymentSettledAt && (
                      canCashierAction ? (
                        <div className="space-y-2.5">
                          {!isShiftReady && (
                            <ShiftGuardBanner
                              shiftBlockReason={shiftBlockReason}
                              onRefresh={refreshShift}
                            />
                          )}
                          <button
                            type="button"
                            disabled={!isShiftReady || submittingComplete}
                            onClick={() => handleHandoverAction('cashier_settle_payment', { paymentMethod: completePaymentMethod })}
                            className="w-full py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-slate-900 dark:text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faMoneyBillWave} />}
                            <span>Thu Ngân Xác Nhận Chi Tiền Hoàn Trả & Gọi Kho</span>
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-rose-950/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5">
                          <FontAwesomeIcon icon={faLock} className="text-rose-700 dark:text-rose-400 text-sm shrink-0" />
                          <span>
                            <strong>Không có thẩm quyền chi tiền:</strong> Kỹ thuật viên và Thủ kho tuyệt đối không có quyền chi tiền hoàn trả cho khách. Thao tác này chỉ dành riêng cho <strong>Thu Ngân / Bán Hàng</strong> hoặc <strong>Quản Lý</strong>.
                          </span>
                        </div>
                      )
                    )}
                  </div>

                  {/* BƯỚC 2 (REFUND): KHO NHẬN LẠI SERIAL CŨ VÀ ĐẶT VÀO KHO */}
                  <div className={`p-4 rounded-xl border transition ${
                    selectedReturn.warehouseOldConfirmedAt
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : selectedReturn.paymentSettledAt
                      ? 'bg-amber-950/20 border-amber-500/40'
                      : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/[0.08]'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          selectedReturn.warehouseOldConfirmedAt ? 'bg-emerald-500 text-black' : selectedReturn.paymentSettledAt ? 'bg-amber-500 text-black' : 'bg-slate-700 text-slate-300'
                        }`}>
                          {selectedReturn.warehouseOldConfirmedAt ? '✓' : '2'}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                          Bước 2: [Kho] Đối Chiếu Đúng Serial Cũ & Đặt Vào Kho
                        </span>
                      </div>
                      {selectedReturn.warehouseOldConfirmedAt ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono font-medium flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheck} />
                          Đã cất vào kho ({new Date(selectedReturn.warehouseOldConfirmedAt).toLocaleTimeString('vi-VN')})
                        </span>
                      ) : selectedReturn.paymentSettledAt ? (
                        <span className="text-[11px] text-amber-700 dark:text-amber-300 font-mono font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                          Chờ Thủ kho lấy máy & cất kho
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500 font-mono font-medium">Chờ bước 1</span>
                      )}
                    </div>

                    <div className="p-2.5 bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.06] rounded-lg text-xs space-y-1 mb-2.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Mã Số Serial Khách Trả Về:</span>
                        <span className="font-mono text-rose-700 dark:text-rose-400 font-bold text-sm">
                          {selectedReturn.oldSerial?.serialNumber || selectedReturn.oldSerialNumberId}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Mẫu: {selectedReturn.oldSerial?.variant?.product?.name || 'Đồng hồ cao cấp'}
                      </div>
                    </div>

                    {!selectedReturn.warehouseOldConfirmedAt && (
                      <div className="space-y-2.5 text-xs">
                        {!selectedReturn.paymentSettledAt ? (
                          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400 italic flex items-center gap-2">
                            <FontAwesomeIcon icon={faClock} className="text-xs text-amber-700 dark:text-amber-400" />
                            <span>Đang chờ Bước 1: Thu ngân phải xác nhận hoàn tiền cho khách xong thì mới gọi Thủ kho ra nhận máy.</span>
                          </div>
                        ) : (
                          <>
                            <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200 flex items-center gap-2">
                              <FontAwesomeIcon icon={faCircleInfo} className="text-xs text-amber-700 dark:text-amber-400 shrink-0" />
                              <span>
                                Thu ngân đã hoàn tiền và gọi Kho ra quầy! Thủ kho vui lòng kiểm tra thực tế nắp đáy cỗ máy, chọn phân loại và bấm xác nhận:
                              </span>
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-[11px] text-slate-400">Phân loại kho nhập:</span>
                              <select
                                value={completeItemCondition}
                                onChange={(e) => setCompleteItemCondition(e.target.value)}
                                disabled={!canWarehouseAction}
                                className={`bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/10 rounded px-2 py-1 text-[11px] text-slate-900 dark:text-white ${!canWarehouseAction ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                <option value="returned_to_warehouse">Nhập kho hoàn trả (Bình thường)</option>
                                <option value="defective">Hàng lỗi / Cần sửa chữa</option>
                              </select>
                            </div>

                            {canWarehouseAction ? (
                              <button
                                type="button"
                                disabled={submittingComplete}
                                onClick={() => handleHandoverAction('warehouse_receive_old_serial')}
                                className="w-full py-2 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-slate-900 dark:text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-emerald-500/20"
                              >
                                {submittingComplete ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faBoxesStacked} />}
                                <span>Thủ Kho Xác Nhận Đã Nhận Đúng Serial & Đặt Vào Kho</span>
                              </button>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                                <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                                <span>Chỉ <strong>Thủ Kho</strong> hoặc <strong>Quản Lý</strong> mới có quyền xác nhận nhận Serial cũ vào kho.</span>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Ghi chú chung */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Ghi chú bổ sung (tùy chọn):</label>
                <input
                  type="text"
                  value={completeNote}
                  onChange={(e) => setCompleteNote(e.target.value)}
                  placeholder="Mã chuẩn chi, ghi chú bàn giao phụ kiện..."
                  className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-4 mt-4 border-t border-slate-200 dark:border-white/[0.06]">
              {/* Nút hoàn tất trọn gói nhanh cho Quản lý / Admin */}
              {isManagerOrAdmin && selectedReturn.status !== 'completed' && (
                <button
                  type="button"
                  disabled={submittingComplete}
                  onClick={() => handleHandoverAction('complete_all')}
                  className="px-3 py-1.5 bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 rounded-lg text-xs hover:bg-purple-500/30 transition flex items-center gap-1.5 cursor-pointer"
                  title="Quản lý xác nhận gộp toàn bộ các bước"
                >
                  <FontAwesomeIcon icon={faShieldHalved} />
                  <span>Quản Lý Duyệt Hoàn Tất Gộp</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsCompleteModalOpen(false)}
                className="ml-auto px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: TẠO PHIẾU ĐỔI TRẢ MỚI (CREATE NEW RETURN) */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#d4af37]/40 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative text-slate-200 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsCreateModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <FontAwesomeIcon icon={faXmark} className="text-lg" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
                <FontAwesomeIcon icon={faPlus} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Khởi Tạo Phiếu Đổi / Trả Đồng Hồ</h3>
                <p className="text-xs text-slate-400">Áp dụng cho đơn hàng đã hoàn tất (Completed)</p>
              </div>
            </div>

            <form onSubmit={handleCreateReturnSubmit} className="space-y-4">
              {/* Chọn Đơn Hàng */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  1. Nhập Mã Đơn Hàng HOẶC Số Serial trên nắp đáy / SĐT khách:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={createOrderId}
                    onChange={(e) => setCreateOrderId(e.target.value)}
                    onBlur={() => {
                      if (createOrderId.trim() && eligibleSerials.length === 0) {
                        handleLoadOrderSerials();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleLoadOrderSerials();
                      }
                    }}
                    placeholder="Nhập mã đơn (ORD-...), hoặc số Serial (SN-...), hoặc SĐT khách"
                    className="flex-1 bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/50 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleLoadOrderSerials}
                    disabled={loadingEligible || !createOrderId.trim()}
                    className="px-4 py-2 bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#9a741e] dark:text-[#d4af37] rounded-lg text-xs font-semibold hover:bg-[#d4af37]/30 transition disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                  >
                    {loadingEligible ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} spin className="text-xs" />
                        <span>Đang tìm...</span>
                      </>
                    ) : (
                      <>
                        <FontAwesomeIcon icon={faSearch} className="text-xs" />
                        <span>Tra Cứu Thông Minh</span>
                      </>
                    )}
                  </button>
                </div>
                {eligibleSerials.length > 0 && eligibleSerials[0]?.orderCode && (
                  <div className="mt-2 p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 font-mono flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faCheck} className="text-emerald-700 dark:text-emerald-400 text-xs" />
                      <span>Đã nạp thành công đơn hàng gốc: <strong className="text-emerald-200">#{eligibleSerials[0].orderCode}</strong></span>
                    </div>
                    <span className="text-emerald-400/80">({eligibleSerials.length} chiếc đủ điều kiện đổi trả)</span>
                  </div>
                )}
              </div>

              {/* Danh sách Serial có thể trả */}
              {eligibleSerials.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    2. Chọn Serial Đồng Hồ Mang Trả:
                  </label>
                  <select
                    value={selectedOldSerialId}
                    onChange={(e) => setSelectedOldSerialId(e.target.value)}
                    className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#d4af37]/50"
                  >
                    {eligibleSerials.map((s) => (
                      <option key={s.serialId} value={s.serialId}>
                        Serial: {s.serialNumber} - {s.productName} ({formatVND(s.variantPrice)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Loại Đổi Trả */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">3. Loại Yêu Cầu:</label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 bg-[#F7F4EC] dark:bg-[#0b0f17] p-2.5 rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer text-xs">
                    <input
                      type="radio"
                      name="createType"
                      value="exchange"
                      checked={createReturnType === 'exchange'}
                      onChange={() => setCreateReturnType('exchange')}
                      className="accent-[#d4af37]"
                    />
                    <FontAwesomeIcon icon={faRightLeft} className="text-[#9a741e] dark:text-[#d4af37]" />
                    <span>Đổi Mẫu Mới (Exchange)</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[#F7F4EC] dark:bg-[#0b0f17] p-2.5 rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer text-xs">
                    <input
                      type="radio"
                      name="createType"
                      value="refund"
                      checked={createReturnType === 'refund'}
                      onChange={() => setCreateReturnType('refund')}
                      className="accent-cyan-400"
                    />
                    <FontAwesomeIcon icon={faMoneyBillWave} className="text-cyan-400" />
                    <span>Trả Hàng Hoàn Tiền (Refund)</span>
                  </label>
                </div>
              </div>

              {/* Lý do đổi trả */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">4. Lý Do Đổi / Trả Từ Khách Hàng:</label>
                <textarea
                  rows={2}
                  required
                  value={createReason}
                  onChange={(e) => setCreateReason(e.target.value)}
                  placeholder="Khách muốn lên đời mẫu đắt hơn, hoặc mặt số không vừa cổ tay..."
                  className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/50"
                />
              </div>

              {/* 5. Thẩm Định Kỹ Thuật & Khấu Trừ Hao Mòn */}
              {(() => {
                const selectedOldObj = eligibleSerials.find((s) => String(s.serialId) === String(selectedOldSerialId));
                const oldPrice = selectedOldObj ? Number(selectedOldObj.variantPrice || 0) : 0;
                const khauTruAmount = Math.round((oldPrice * (createInspectPct || 0)) / 100);
                const sauTruPhi = oldPrice - khauTruAmount;

                return (
                  <div className="space-y-3.5 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
                    {/* Khấu Trừ Hao Mòn */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-xs font-medium text-[#9a741e] dark:text-[#d4af37] flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faWrench} className="text-xs" />
                          <span>5. Thẩm Định Kỹ Thuật - Tỷ Lệ Khấu Trừ Hao Mòn:</span>
                        </label>
                        <span className="text-xs font-bold text-[#9a741e] dark:text-[#d4af37] font-mono px-2 py-0.5 bg-[#d4af37]/15 rounded border border-[#d4af37]/30">
                          {createInspectPct}% Khấu trừ
                        </span>
                      </div>

                      {/* Range Slider & Direct Input */}
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={createInspectPct}
                          onChange={(e) => setCreateInspectPct(Number(e.target.value))}
                          className="flex-1 accent-[#d4af37] cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                        />
                        <div className="flex items-center gap-1 w-20">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={createInspectPct}
                            onChange={(e) => setCreateInspectPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                            className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded px-2 py-1 text-xs text-slate-900 dark:text-white text-right font-mono focus:outline-none focus:border-[#d4af37]/50"
                          />
                          <span className="text-xs text-slate-400">%</span>
                        </div>
                      </div>

                      {/* Quick presets */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {[
                          { label: '0% (Nguyên Seal)', val: 0 },
                          { label: '5% (Like New 99%)', val: 5 },
                          { label: '10% (Trầy Xước Nhẹ)', val: 10 },
                          { label: '20% (Tiêu Chuẩn)', val: 20 },
                          { label: '30% (Hao Mòn Thường Xuyên)', val: 30 },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setCreateInspectPct(preset.val)}
                            className={`text-[10px] px-2 py-1 rounded transition border cursor-pointer ${
                              createInspectPct === preset.val
                                ? 'bg-[#d4af37]/25 border-[#d4af37]/60 text-[#d4af37] font-medium'
                                : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Ghi chú thẩm định */}
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        6. Ghi Chú Thẩm Định Kỹ Thuật (Vỏ, kính, máy, phụ kiện):
                      </label>
                      <textarea
                        rows={2}
                        value={createInspectNote}
                        onChange={(e) => setCreateInspectNote(e.target.value)}
                        placeholder="Ví dụ: Vỏ xước dăm nhẹ, kính sapphire không trầy, máy chạy chuẩn sai số +2s/ngày, đầy đủ hộp sổ thẻ..."
                        className="w-full bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/50"
                      />
                    </div>

                    {/* Tóm tắt tính toán tài chính trực tiếp */}
                    {oldPrice > 0 && (
                      <div className="p-3 bg-gradient-to-br from-[#0b0f17] to-[#121824] border border-[#d4af37]/30 rounded-xl space-y-2 text-xs">
                        <div className="flex items-center justify-between text-slate-300">
                          <span className="flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faReceipt} className="text-[#9a741e] dark:text-[#d4af37] text-[11px]" />
                            Giá mua cỗ máy ban đầu:
                          </span>
                          <span className="font-mono text-slate-900 dark:text-white font-medium">{formatVND(oldPrice)}</span>
                        </div>

                        <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                          <span>Khấu trừ hao mòn ({createInspectPct}%):</span>
                          <span className="font-mono font-medium">- {formatVND(khauTruAmount)}</span>
                        </div>

                        <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 pt-1 border-t border-slate-200 dark:border-white/[0.06]">
                          <span className="font-semibold">Hạn mức thu hồi cấn trừ máy cũ:</span>
                          <span className="font-mono font-bold text-base">{formatVND(sauTruPhi)}</span>
                        </div>

                        <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300/90 flex items-start gap-1.5">
                          <FontAwesomeIcon icon={faCircleInfo} className="text-amber-700 dark:text-amber-400 text-xs mt-0.5" />
                          <span>
                            Sau khi Quản lý duyệt định giá, thông tin hạn mức cấn trừ này sẽ tự động chuyển sang cho Nhân viên Sale tại quầy để tư vấn khách chọn mẫu mới và lên đơn tại quầy POS.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-5 py-2.5 bg-gradient-to-r from-[#d4af37] via-[#e5c05b] to-[#b8972e] text-black font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 cursor-pointer"
                >
                  {submittingCreate ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} spin />
                      <span>Đang gửi Quản lý duyệt...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faShieldHalved} className="text-sm" />
                      <span>Khởi Tạo & Gửi Quản Lý Duyệt Định Giá</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: XEM CHI TIẾT PHIẾU ĐỔI TRẢ (DETAIL MODAL) */}
      {isDetailModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#d4af37]/30 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative text-slate-200 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsDetailModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <FontAwesomeIcon icon={faXmark} className="text-lg" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
                <FontAwesomeIcon icon={faRotateLeft} />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Chi Tiết Hồ Sơ Đổi Trả #{selectedReturn.id}</h3>
                <p className="text-xs text-slate-400">Đơn hàng #{selectedReturn.order?.orderCode || selectedReturn.orderId} - Khởi tạo ngày {new Date(selectedReturn.createdAt).toLocaleString('vi-VN')}</p>
              </div>
            </div>

            {/* Trạng thái hiện tại */}
            <div className="flex items-center justify-between p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-xl border border-slate-200 dark:border-white/[0.06] mb-4">
              <span className="text-xs text-slate-400">Trạng thái hồ sơ:</span>
              <div>{renderStatusBadge(selectedReturn.status)}</div>
            </div>

            {/* 4-Step Visual Tracker */}
            <div className="grid grid-cols-4 gap-2 text-center text-[11px] mb-5">
              <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
                <FontAwesomeIcon icon={faCheck} className="block mx-auto mb-1" />
                1. Khởi Tạo
              </div>
              <div className={`p-2 rounded border ${
                selectedReturn.inspectedAt
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-500'
              }`}>
                <FontAwesomeIcon icon={selectedReturn.inspectedAt ? faCheck : faClock} className="block mx-auto mb-1" />
                2. Thẩm Định
              </div>
              <div className={`p-2 rounded border ${
                selectedReturn.approvedAt
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-500'
              }`}>
                <FontAwesomeIcon icon={selectedReturn.approvedAt ? faCheck : faClock} className="block mx-auto mb-1" />
                3. Quản Lý Duyệt
              </div>
              <div className={`p-2 rounded border ${
                selectedReturn.warehouseConfirmedAt
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#F7F4EC] dark:bg-[#0b0f17] border-white/10 text-slate-500'
              }`}>
                <FontAwesomeIcon icon={selectedReturn.warehouseConfirmedAt ? faCheck : faClock} className="block mx-auto mb-1" />
                4. Hoàn Tất Kho
              </div>
            </div>

            {/* Thông tin Máy Cũ & Mới */}
            <div className="space-y-3 mb-5 text-xs">
              <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-lg border border-slate-200 dark:border-white/[0.06]">
                <div className="text-[11px] uppercase tracking-wider text-rose-700 dark:text-rose-400 font-semibold mb-1">
                  Đồng hồ mang trả
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Mã Serial:</span>
                  <span className="font-mono text-slate-900 dark:text-white font-bold">{selectedReturn.oldSerial?.serialNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Mẫu:</span>
                  <span className="text-slate-200">{selectedReturn.oldSerial?.variant?.product?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Lý do đổi trả:</span>
                  <span className="text-amber-200 italic">{selectedReturn.reason}</span>
                </div>
              </div>

              {selectedReturn.returnType === 'exchange' && (
                <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-lg border border-slate-200 dark:border-white/[0.06] space-y-2">
                  <div className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold mb-1 flex justify-between items-center">
                    <span>Đồng hồ mới đổi sang {selectedReturn.newSerials && selectedReturn.newSerials.length > 1 ? `(${selectedReturn.newSerials.length} cỗ máy)` : ''}</span>
                    {selectedReturn.exchangeOrder && (
                      <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-600/30">
                        Đơn mới: #{selectedReturn.exchangeOrder.orderCode}
                      </span>
                    )}
                  </div>
                  {((selectedReturn.newSerials && selectedReturn.newSerials.length > 0)
                    ? selectedReturn.newSerials
                    : [selectedReturn.newSerial]
                  ).filter(Boolean).map((ns: any, idx: number) => (
                    <div key={idx} className="p-2 bg-white dark:bg-[#121824] rounded border border-slate-200 dark:border-white/[0.04] space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Mã Serial {idx + 1}:</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300 font-bold">{ns?.serialNumber}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Mẫu:</span>
                        <span className="text-slate-200">{ns?.variant?.product?.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Giá bán:</span>
                        <span className="text-slate-900 dark:text-white font-medium">{formatVND(ns?.variant?.price)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bảng hạch toán tài chính */}
            <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-lg border border-amber-500/20 mb-5 space-y-1.5 text-xs">
              <div className="text-[11px] uppercase tracking-wider text-[#9a741e] dark:text-[#d4af37] font-semibold mb-1">
                Chi Tiết Hạch Toán Tài Chính
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Tỷ lệ khấu trừ hao mòn máy cũ:</span>
                <span className="text-amber-700 dark:text-amber-400 font-bold">{selectedReturn.phanTramKhauTru}%</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Số tiền khấu trừ:</span>
                <span>-{formatVND(selectedReturn.soTienKhauTruMayCu)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Giá trị máy cũ sau trừ phí:</span>
                <span className="text-slate-900 dark:text-white font-medium">{formatVND(selectedReturn.soTienSauTruPhi)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-1.5 font-bold text-sm">
                <span>Số tiền bù thêm / Hoàn tiền:</span>
                <span className={Number(selectedReturn.soTienBuThemNeuCan) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {selectedReturn.returnType === 'exchange'
                    ? Number(selectedReturn.soTienBuThemNeuCan) >= 0
                      ? `+${formatVND(selectedReturn.soTienBuThemNeuCan)} (Khách bù)`
                      : `-${formatVND(Math.abs(Number(selectedReturn.soTienBuThemNeuCan)))} (Shop hoàn)`
                    : `${formatVND(selectedReturn.soTienSauTruPhi)} (Hoàn khách)`}
                </span>
              </div>
            </div>

            {/* Nhân sự thực hiện */}
            <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400 mb-4 p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-lg border border-slate-200 dark:border-white/[0.06]">
              <div>
                <span className="block text-slate-500 font-medium">Thẩm định viên:</span>
                <span className="text-slate-900 dark:text-white">{selectedReturn.technician?.name || 'Chưa thẩm định'}</span>
              </div>
              <div>
                <span className="block text-slate-500 font-medium">Quản lý duyệt:</span>
                <span className="text-slate-900 dark:text-white">
                  {selectedReturn.approver?.name ||
                    (selectedReturn.approvedAt ? 'Hệ thống tự duyệt (Min–Max)' : 'Chưa duyệt')}
                </span>
              </div>
              <div>
                <span className="block text-slate-500 font-medium">Thủ kho/Thu ngân:</span>
                <span className="text-slate-900 dark:text-white">{selectedReturn.warehouseStaff?.name || 'Chưa nhận kho'}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-5 py-2 bg-slate-800 text-slate-200 rounded-lg text-xs hover:bg-slate-700 transition"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: QUẦY POS SHOWROOM - LÊN ĐƠN ĐỔI SẢN PHẨM MỚI (SALES / CASHIER POS EXCHANGE) */}
      {isPosExchangeModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#101622] border border-[#d4af37]/30 rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl relative text-slate-200 p-6">
            {/* Close button */}
            <button
              onClick={handleClosePosExchangeModal}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              <FontAwesomeIcon icon={faXmark} className="text-xl" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3.5 pb-4 mb-5 border-b border-slate-200 dark:border-white/[0.08]">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#d4af37]/20 to-[#b8972e]/10 border border-[#d4af37]/40 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] text-lg shadow-lg">
                <FontAwesomeIcon icon={faCartShopping} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30 font-semibold">
                    Quầy Giao Dịch POS Showroom
                  </span>
                  <span className="text-xs text-slate-400 font-mono">Phiếu Đổi Trả #{selectedReturn.id}</span>
                </div>
                <h3 className="font-serif text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Lên Đơn Đổi Đồng Hồ Mới & Bàn Giao Quầy POS
                </h3>
                <p className="text-xs text-slate-400">
                  Khách hàng:{' '}
                  <span className="text-slate-900 dark:text-white font-medium">
                    {selectedReturn.order?.user?.name || selectedReturn.order?.customerName || 'Khách Vãng Lai'}
                  </span>{' '}
                  • SĐT:{' '}
                  <span className="text-slate-900 dark:text-white font-mono font-medium">
                    {selectedReturn.order?.customerPhone || selectedReturn.order?.user?.phone || 'N/A'}
                  </span>{' '}
                  • Đơn gốc: <span className="text-slate-900 dark:text-white font-mono">{selectedReturn.order?.orderCode}</span>
                </p>
              </div>
            </div>

            {/* Modal Body - 2 Columns */}
            {(() => {
              const creditAmount = Number(selectedReturn.soTienSauTruPhi || 0);
              const selectedSerials = posExchangeSerials.filter((s: any) =>
                posSelectedSerialIds.includes(String(s.id))
              );
              const totalNewPrice = selectedSerials.reduce(
                (sum: number, s: any) => sum + Number(s.variant?.price || 0),
                0
              );
              const posDifference = totalNewPrice - creditAmount;

              const filteredSerials = posExchangeSerials.filter((s: any) => {
                if (!posSearchKeyword.trim()) return true;
                const kw = posSearchKeyword.trim().toLowerCase();
                const serialNum = (s.serialNumber || '').toLowerCase();
                const prodName = (s.variant?.product?.name || '').toLowerCase();
                const sku = (s.variant?.sku || '').toLowerCase();
                const grade = (s.variant?.conditionGrade || '').toLowerCase();
                const condLabel =
                  s.itemCondition === 'like_new'
                    ? 'like new 99% cũ'
                    : s.itemCondition === 'pre_owned' || s.variant?.parentVariantId
                    ? 'hàng cũ đổi trả pre-owned'
                    : 'mới 100%';
                return (
                  serialNum.includes(kw) ||
                  prodName.includes(kw) ||
                  sku.includes(kw) ||
                  grade.includes(kw) ||
                  condLabel.includes(kw)
                );
              });

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* CỘT TRÁI: THẨM ĐỊNH MÁY CŨ & HẠN MỨC CẤN TRỪ (5 COLS) */}
                  <div className="lg:col-span-5 space-y-4">
                    {/* Hộp Thông tin máy mang trả */}
                    <div className="p-4 rounded-xl bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] pb-2">
                        <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faRotateLeft} className="text-[#9a741e] dark:text-[#d4af37]" />
                          Cỗ Máy Thu Hồi Mang Đổi:
                        </span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F3F0E9] dark:bg-white/[0.05] text-slate-300">
                          {selectedReturn.oldSerial?.serialNumber || selectedReturn.oldSerialNumberId}
                        </span>
                      </div>

                      <div className="text-xs space-y-1.5">
                        <div className="text-slate-900 dark:text-white font-serif font-medium">
                          {selectedReturn.oldSerial?.variant?.product?.name || 'Đồng hồ cao cấp'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          SKU: <span className="font-mono text-slate-300">{selectedReturn.oldSerial?.variant?.sku}</span>
                        </div>
                        <div className="flex justify-between text-slate-400 pt-1">
                          <span>Giá mua ban đầu:</span>
                          <span className="font-mono text-slate-900 dark:text-white font-medium">
                            {formatVND(
                              selectedReturn.giaTriBanDau ||
                                (Number(selectedReturn.soTienSauTruPhi || 0) +
                                  Number(selectedReturn.soTienKhauTruMayCu || 0))
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between text-rose-700 dark:text-rose-400">
                          <span>Khấu trừ hao mòn ({selectedReturn.phanTramKhauTru}%):</span>
                          <span className="font-mono font-medium">
                            - {formatVND(selectedReturn.giaTriKhauTru || selectedReturn.soTienKhauTruMayCu)}
                          </span>
                        </div>
                      </div>

                      {/* Ghi chú thẩm định */}
                      <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-400">
                        <span className="font-medium text-slate-300 block mb-1">Biên bản kiểm định máy cũ:</span>
                        <div className="bg-slate-50 dark:bg-black/40 p-2.5 rounded border border-slate-200 dark:border-white/[0.04] text-slate-300 space-y-1.5 max-h-52 overflow-y-auto">
                          {(selectedReturn.inspectionNote || 'Tình trạng máy đạt chuẩn thu hồi theo quy định.')
                            .replace(/\s+(?=\[[A-ZÀ-Ỹ0-9\s/]+\]:)/g, '\n')
                            .split(/\r?\n/)
                            .filter((line) => line.trim())
                            .map((line, idx) => {
                              const trimmed = line.trim();
                              const tagMatch = trimmed.match(/^(\[[A-ZÀ-Ỹ0-9\s/]+\]:)\s*(.*)$/);
                              if (!tagMatch) {
                                return (
                                  <div key={idx} className="italic text-slate-300">
                                    {trimmed}
                                  </div>
                                );
                              }
                              const [, tag, rest] = tagMatch;
                              const tagColor = tag.includes('SALE')
                                ? 'text-sky-400'
                                : tag.includes('THỦ KHO')
                                ? 'text-amber-400'
                                : tag.includes('THU NGÂN')
                                ? 'text-emerald-400'
                                : tag.includes('THU HỒI') || tag.includes('QUẢN LÝ')
                                ? 'text-rose-400'
                                : 'text-purple-400';
                              return (
                                <div key={idx} className="leading-relaxed">
                                  <span className={`font-semibold ${tagColor}`}>{tag}</span>{' '}
                                  <span className="text-slate-300">{rest}</span>
                                </div>
                              );
                            })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                        <span>Kỹ thuật viên: <strong className="text-slate-900 dark:text-white">{selectedReturn.technician?.name || 'KTV'}</strong></span>
                        <span>Phê duyệt: <strong className="text-emerald-700 dark:text-emerald-400">{selectedReturn.approver?.name || 'Tự động duyệt (Min–Max)'}</strong></span>
                      </div>
                    </div>

                    {/* Hộp Hạn Mức Cấn Trừ Trực Tiếp */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-950/30 via-[#0b0f17] to-amber-950/20 border border-emerald-500/30 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <FontAwesomeIcon icon={faShieldHalved} />
                        <span>Hạn Mức Thu Hồi Cấn Trừ Máy Cũ (Credit)</span>
                      </div>
                      <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
                        {formatVND(creditAmount)}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Số tiền này được cấn trừ trực tiếp 100% vào giá trị của các cỗ máy mới khách hàng chọn đổi bên cạnh.
                      </p>
                    </div>
                  </div>

                  {/* CỘT PHẢI: QUẦY POS - CHỌN MÁY MỚI & TÍNH TIỀN (7 COLS) */}
                  <div className="lg:col-span-7 space-y-4">
                    {/* Thanh tìm kiếm và chọn máy mới trên showroom */}
                    <div className="p-4 rounded-xl bg-[#F7F4EC] dark:bg-[#0b0f17] border border-slate-200 dark:border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                          <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                          1. Chọn Cỗ Máy Mới Tại Showroom (Đổi 1 hoặc nhiều):
                        </label>
                        <span className="text-[11px] text-slate-400">
                          Kho showroom sẵn có: <strong className="text-slate-900 dark:text-white">{posExchangeSerials.length}</strong> máy
                        </span>
                      </div>

                      {/* Search bar */}
                      <div className="relative">
                        <FontAwesomeIcon
                          icon={faSearch}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs"
                        />
                        <input
                          type="text"
                          value={posSearchKeyword}
                          onChange={(e) => setPosSearchKeyword(e.target.value)}
                          placeholder="Tìm nhanh theo Tên đồng hồ, Mã SKU, Số Serial hoặc 99% / 98%..."
                          className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.08] rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/60"
                        />
                      </div>

                      {/* Danh sách máy showroom cuộn chọn */}
                      <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1 border border-slate-200 dark:border-white/[0.04] rounded-lg p-1.5 bg-black/30">
                        {filteredSerials.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-500 italic">
                            Không tìm thấy cỗ máy mới khả dụng nào phù hợp với từ khóa
                          </div>
                        ) : (
                          filteredSerials.map((s: any) => {
                            const isChosen = posSelectedSerialIds.includes(String(s.id));
                            const sPrice = Number(s.variant?.price || 0);
                            const isPreOwned =
                              Boolean(s.variant?.parentVariantId) ||
                              Boolean(s.variant?.conditionGrade) ||
                              s.itemCondition === 'pre_owned' ||
                              s.itemCondition === 'like_new';
                            const conditionBadgeText = s.variant?.conditionGrade
                              ? `Hàng Cũ · ${s.variant.conditionGrade}`
                              : s.itemCondition === 'like_new'
                              ? 'Like New (99%)'
                              : s.itemCondition === 'pre_owned' || s.variant?.parentVariantId
                              ? 'Hàng Đổi Trả / Cũ'
                              : 'Mới 100%';

                            return (
                              <div
                                key={s.id}
                                onClick={() => {
                                  if (isChosen) {
                                    setPosSelectedSerialIds((prev) => prev.filter((id) => id !== String(s.id)));
                                  } else {
                                    setPosSelectedSerialIds((prev) => [...prev, String(s.id)]);
                                  }
                                }}
                                className={`p-2.5 rounded-lg border transition-all flex items-center justify-between text-xs cursor-pointer ${
                                  isChosen
                                    ? 'bg-[#d4af37]/15 border-[#d4af37]/60 text-white shadow-md'
                                    : 'bg-white dark:bg-[#121824] border-white/[0.06] text-slate-300 hover:border-white/20'
                                }`}
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">{s.serialNumber}</span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#F3F0E9] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 font-mono">
                                      {s.variant?.sku}
                                    </span>
                                    <span
                                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                                        isPreOwned
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                      }`}
                                    >
                                      {conditionBadgeText}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-300">
                                    {s.variant?.product?.name || 'Đồng hồ cao cấp'}
                                  </div>
                                </div>

                                <div className="flex items-center gap-3">
                                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                    {formatVND(sPrice)}
                                  </span>
                                  <button
                                    type="button"
                                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                                      isChosen
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                                        : 'bg-[#d4af37] text-black hover:brightness-110'
                                    }`}
                                  >
                                    {isChosen ? 'Bỏ chọn' : '+ Chọn Đổi'}
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Danh sách máy đã chọn trong giỏ đổi */}
                    {selectedSerials.length > 0 && (
                      <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] border border-[#b38f28]/25 dark:border-[#d4af37]/20 rounded-xl space-y-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faCartShopping} className="text-[#9a741e] dark:text-[#d4af37]" />
                            Giỏ Hàng Đồng Hồ Mới Chọn Đổi ({selectedSerials.length} cỗ máy):
                          </span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                            {formatVND(totalNewPrice)}
                          </span>
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                          {selectedSerials.map((s: any) => {
                            const isPreOwned =
                              Boolean(s.variant?.parentVariantId) ||
                              Boolean(s.variant?.conditionGrade) ||
                              s.itemCondition === 'pre_owned' ||
                              s.itemCondition === 'like_new';
                            const conditionBadgeText = s.variant?.conditionGrade
                              ? `Hàng Cũ · ${s.variant.conditionGrade}`
                              : s.itemCondition === 'like_new'
                              ? 'Like New (99%)'
                              : s.itemCondition === 'pre_owned' || s.variant?.parentVariantId
                              ? 'Hàng Đổi Trả / Cũ'
                              : 'Mới 100%';

                            return (
                            <div
                              key={s.id}
                              className="flex items-center justify-between text-[11px] bg-slate-50 dark:bg-black/40 px-2.5 py-1.5 rounded border border-slate-200 dark:border-white/[0.04]"
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{s.serialNumber}</span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                                    isPreOwned
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                  }`}
                                >
                                  {conditionBadgeText}
                                </span>
                                <span className="text-slate-400 truncate max-w-[200px]">
                                  {s.variant?.product?.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-emerald-700 dark:text-emerald-400">{formatVND(s.variant?.price)}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPosSelectedSerialIds((prev) => prev.filter((id) => id !== String(s.id)))
                                  }
                                  className="text-rose-700 dark:text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                                  title="Xóa máy này khỏi giỏ đổi"
                                >
                                  <FontAwesomeIcon icon={faTrash} />
                                </button>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* BẢNG TÍNH TOÁN TÀI CHÍNH POS REALTIME */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-[#0b0f17] to-[#121824] border border-[#d4af37]/30 space-y-3">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 border-b border-slate-200 dark:border-white/[0.06] pb-2">
                        <FontAwesomeIcon icon={faReceipt} className="text-[#9a741e] dark:text-[#d4af37]" />
                        2. Bảng Tính Tiền Bàn Giao Quầy POS:
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between text-slate-300">
                          <span>Tổng giá trị cỗ máy mới ({selectedSerials.length} máy):</span>
                          <span className="font-mono text-slate-900 dark:text-white font-medium">{formatVND(totalNewPrice)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                          <span>Khấu trừ cấn trừ cỗ máy cũ:</span>
                          <span className="font-mono font-medium">- {formatVND(creditAmount)}</span>
                        </div>

                        {/* Tổng chênh lệch POS */}
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-white text-sm">
                            {posDifference > 0
                              ? 'Khách thanh toán bù thêm:'
                              : posDifference < 0
                              ? 'Boutique hoàn tiền thừa cho khách:'
                              : 'Chênh lệch (Đổi ngang giá):'}
                          </span>
                          <span
                            className={`font-mono text-xl font-bold ${
                              posDifference > 0
                                ? 'text-amber-400'
                                : posDifference < 0
                                ? 'text-cyan-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {formatVND(Math.abs(posDifference))}
                          </span>
                        </div>
                      </div>

                      {/* Chọn Phương thức thanh toán nếu có chênh lệch */}
                      {posDifference !== 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-2">
                          <label className="block text-[11px] text-slate-300 font-medium">
                            Phương thức thanh toán khoản chênh lệch:
                          </label>
                          <div className="grid grid-cols-5 gap-1.5">
                            {[
                              { id: 'cash', label: 'Tiền mặt', icon: faMoneyBillWave },
                              { id: 'card', label: 'Quẹt POS', icon: faCreditCard },
                              { id: 'bank_transfer', label: 'Chuyển khoản', icon: faBuildingColumns },
                              { id: 'vnpay', label: 'VNPAY QR', icon: faQrcode },
                              { id: 'split', label: 'Tiền mặt + CK', icon: faRightLeft },
                            ].map((pm) => (
                              <button
                                key={pm.id}
                                type="button"
                                onClick={() => {
                                  setPosPaymentMethod(pm.id as any);
                                  if (pm.id === 'split' && posDifference > 0) {
                                    if (!posSplitCash && !posSplitBank) {
                                      setPosSplitCash(Math.floor(posDifference / 2));
                                      setPosSplitBank(posDifference - Math.floor(posDifference / 2));
                                    }
                                  }
                                }}
                                className={`py-2 px-1 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 transition cursor-pointer ${
                                  posPaymentMethod === pm.id
                                    ? 'bg-[#d4af37]/20 border-[#d4af37] text-white shadow-md'
                                    : 'bg-white dark:bg-[#121824] border-white/[0.08] text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <FontAwesomeIcon icon={pm.icon} className="text-xs" />
                                <span className="text-[10px] text-center leading-tight">{pm.label}</span>
                              </button>
                            ))}
                          </div>

                          {/* Nhập phân bổ Tiền mặt + Chuyển khoản nếu chọn split */}
                          {posPaymentMethod === 'split' && posDifference > 0 && (
                            <div className="p-3 bg-[#F7F4EC] dark:bg-[#0b0f17] rounded-xl border border-[#d4af37]/35 space-y-2 mt-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                  <FontAwesomeIcon icon={faRightLeft} className="text-xs" />
                                  Phân Bổ Tiền Mặt & Chuyển Khoản:
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  Tổng cần thu: <strong className="font-mono text-amber-700 dark:text-amber-400">{formatVND(posDifference)}</strong>
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Tiền mặt (Ghi nhận quỹ ca):
                                  </label>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      min="0"
                                      step="1000"
                                      value={posSplitCash}
                                      onChange={(e) => setPosSplitCash(Number(e.target.value) || 0)}
                                      className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/10 rounded-lg p-2 text-xs font-mono text-amber-700 dark:text-amber-400 focus:outline-none focus:border-[#d4af37]"
                                      placeholder="0"
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-mono">
                                      VND
                                    </span>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Chuyển khoản ngân hàng:
                                  </label>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      min="0"
                                      step="1000"
                                      value={posSplitBank}
                                      onChange={(e) => setPosSplitBank(Number(e.target.value) || 0)}
                                      className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/10 rounded-lg p-2 text-xs font-mono text-cyan-400 focus:outline-none focus:border-cyan-400"
                                      placeholder="0"
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-mono">
                                      VND
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {(() => {
                                const cashVal = Number(posSplitCash || 0);
                                const bankVal = Number(posSplitBank || 0);
                                const diffSplit = posDifference - (cashVal + bankVal);

                                return (
                                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-white/[0.04] text-[11px]">
                                    {Math.abs(diffSplit) === 0 ? (
                                      <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                                        <FontAwesomeIcon icon={faCheck} />
                                        Đã khớp chuẩn 100% số tiền ({formatVND(cashVal)} tiền mặt + {formatVND(bankVal)} CK)
                                      </span>
                                    ) : (
                                      <span className="text-rose-700 dark:text-rose-400 font-medium">
                                        {diffSplit > 0
                                          ? `Chưa khớp: Còn thiếu ${formatVND(diffSplit)}`
                                          : `Chưa khớp: Vượt quá ${formatVND(Math.abs(diffSplit))}`}
                                      </span>
                                    )}

                                    {diffSplit !== 0 && (
                                      <button
                                        type="button"
                                        onClick={() => setPosSplitBank(Math.max(0, posDifference - cashVal))}
                                        className="text-[10px] px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 hover:bg-blue-500/30 border border-blue-500/30 transition cursor-pointer"
                                      >
                                        Tự điền số dư vào Chuyển khoản
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Ghi chú lên đơn POS */}
                      <div>
                        <label className="block text-[11px] text-slate-300 font-medium mb-1">
                          Ghi chú đơn đổi hàng POS:
                        </label>
                        <input
                          type="text"
                          value={posNote}
                          onChange={(e) => setPosNote(e.target.value)}
                          placeholder="Ví dụ: Khách đổi sang 1 Cartier + 1 Rolex, thanh toán thêm qua quẹt thẻ..."
                          className="w-full bg-white dark:bg-[#121824] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2 text-xs text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-[#d4af37]/60"
                        />
                      </div>
                    </div>

                    {/* BANNER 5 BƯỚC BÀN GIAO THỜI GIAN THỰC (REAL-TIME STEPPER) */}
                    <div className="p-3.5 rounded-xl bg-[#F3F0E9] dark:bg-[#080d15] border border-slate-200 dark:border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] pb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <span className="text-xs font-semibold text-slate-200 uppercase tracking-wide flex items-center gap-1.5">
                            <FontAwesomeIcon icon={faBoxesStacked} className="text-[#9a741e] dark:text-[#d4af37]" />
                            Tiến Trình Bàn Giao Kho & Quầy (Real-time)
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                            {selectedReturn.warehouseNewConfirmedAt
                              ? '✓ Kho đã xuất serial ra quầy'
                              : selectedReturn.saleRequestedWarehouseAt
                              ? 'Đang chờ Kho đem máy ra quầy...'
                              : 'Chưa gửi lệnh cho Kho'}
                          </span>
                          <button
                            type="button"
                            disabled={refreshingStatus}
                            onClick={handleRefreshReturnStatus}
                            className="px-2.5 py-1 rounded bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] border border-slate-200 dark:border-white/[0.08] transition flex items-center gap-1.5 cursor-pointer"
                            title="Làm mới trạng thái từ Kho & Hệ thống"
                          >
                            <FontAwesomeIcon icon={faRotate} className={refreshingStatus ? 'animate-spin text-[#9a741e] dark:text-[#d4af37]' : ''} />
                            <span>Làm mới</span>
                          </button>
                        </div>
                      </div>

                      {/* 5 Bước Visual Stepper */}
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                        {/* Bước 1: Sale yêu cầu Kho */}
                        <div
                          className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                            selectedReturn.saleRequestedWarehouseAt
                              ? 'bg-blue-950/20 border-blue-500/40 text-blue-300'
                              : 'bg-slate-50 dark:bg-black/40 border-white/[0.06] text-slate-400'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                selectedReturn.saleRequestedWarehouseAt
                                  ? 'bg-blue-500 text-white'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              1
                            </span>
                            <span>Yêu cầu Kho</span>
                          </div>
                          <div className="text-[10px] mt-1 font-mono">
                            {selectedReturn.saleRequestedWarehouseAt
                              ? `✓ Đã gửi lúc ${new Date(selectedReturn.saleRequestedWarehouseAt).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : 'Chưa gửi'}
                          </div>
                        </div>

                        {/* Bước 2: Kho đem máy ra quầy */}
                        <div
                          className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                            selectedReturn.warehouseNewConfirmedAt
                              ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-300 shadow-sm shadow-emerald-500/10'
                              : selectedReturn.saleRequestedWarehouseAt
                              ? 'bg-amber-950/20 border-amber-500/40 text-amber-300 animate-pulse'
                              : 'bg-slate-50 dark:bg-black/40 border-white/[0.06] text-slate-400'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                selectedReturn.warehouseNewConfirmedAt
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              2
                            </span>
                            <span>Kho đem ra quầy</span>
                          </div>
                          <div className="text-[10px] mt-1 font-mono">
                            {selectedReturn.warehouseNewConfirmedAt
                              ? `✓ Kho đã giao ${new Date(selectedReturn.warehouseNewConfirmedAt).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : selectedReturn.saleRequestedWarehouseAt
                              ? '⏳ Chờ Kho xác nhận...'
                              : 'Chờ bước 1'}
                          </div>
                        </div>

                        {/* Bước 3: Sale nhận máy & kiểm tra */}
                        <div
                          className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                            selectedReturn.saleReceivedSerialAt
                              ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-300'
                              : selectedReturn.warehouseNewConfirmedAt
                              ? 'bg-sky-950/25 border-sky-500/40 text-sky-700 dark:text-sky-300'
                              : 'bg-slate-50 dark:bg-black/40 border-white/[0.06] text-slate-400'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                selectedReturn.saleReceivedSerialAt
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              3
                            </span>
                            <span>Sale nhận máy</span>
                          </div>
                          <div className="text-[10px] mt-1 font-mono">
                            {selectedReturn.saleReceivedSerialAt
                              ? `✓ Đã nhận ${new Date(selectedReturn.saleReceivedSerialAt).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : selectedReturn.warehouseNewConfirmedAt
                              ? '👉 Chờ Sale nhận'
                              : 'Chờ bước 2'}
                          </div>
                        </div>

                        {/* Bước 4: Kho nhận máy cũ */}
                        <div
                          className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                            selectedReturn.warehouseOldConfirmedAt
                              ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-300'
                              : selectedReturn.saleReceivedSerialAt
                              ? 'bg-amber-950/30 border-amber-500/50 text-amber-300'
                              : 'bg-slate-50 dark:bg-black/40 border-white/[0.06] text-slate-400'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                selectedReturn.warehouseOldConfirmedAt
                                  ? 'bg-emerald-500 text-white'
                                  : selectedReturn.saleReceivedSerialAt
                                  ? 'bg-amber-500 text-black'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              4
                            </span>
                            <span>Kho nhận máy cũ</span>
                          </div>
                          <div className="text-[10px] mt-1 font-mono">
                            {selectedReturn.warehouseOldConfirmedAt
                              ? `✓ Đã nhập ${new Date(selectedReturn.warehouseOldConfirmedAt).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : selectedReturn.saleReceivedSerialAt
                              ? '👉 Chờ Kho nhận'
                              : 'Chờ bước 3'}
                          </div>
                        </div>

                        {/* Bước 5: Lên đơn & thu tiền */}
                        <div
                          className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                            selectedReturn.status === 'completed'
                              ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-300'
                              : selectedReturn.warehouseOldConfirmedAt
                              ? 'bg-[#d4af37]/15 border-[#d4af37]/40 text-[#d4af37]'
                              : 'bg-slate-50 dark:bg-black/40 border-white/[0.06] text-slate-400'
                          }`}
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                selectedReturn.status === 'completed'
                                  ? 'bg-emerald-500 text-white'
                                  : selectedReturn.warehouseOldConfirmedAt
                                  ? 'bg-[#d4af37] text-black'
                                  : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              5
                            </span>
                            <span>Lên đơn & thu tiền</span>
                          </div>
                          <div className="text-[10px] mt-1 font-mono">
                            {selectedReturn.status === 'completed'
                              ? '✓ Đã hoàn tất'
                              : selectedReturn.warehouseOldConfirmedAt
                              ? 'Sẵn sàng lên đơn'
                              : 'Chờ bước 4'}
                          </div>
                        </div>
                      </div>

                      {/* Nút Sale xác nhận đã nhận máy từ Kho ngay trên POS (Bước 3) */}
                      {selectedReturn.warehouseNewConfirmedAt && !selectedReturn.saleReceivedSerialAt && (() => {
                        const posBringOutSerials = Array.isArray(selectedReturn.pendingBringOutSerials)
                          ? selectedReturn.pendingBringOutSerials
                          : selectedReturn.newSerials && selectedReturn.newSerials.length > 0
                          ? selectedReturn.newSerials
                          : selectedReturn.newSerial
                          ? [selectedReturn.newSerial]
                          : [];
                        const posAlreadyAtCounter = selectedReturn.confirmedAtCounterSerials || [];
                        const isPosSaleAllChecked =
                          posBringOutSerials.length === 0 ||
                          posBringOutSerials.every((s) => saleCheckedSerialIds.includes(Number(s.id)));

                        return (
                          <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                                <FontAwesomeIcon icon={faCheckCircle} className="text-emerald-700 dark:text-emerald-400" />
                                <span>
                                  Thủ kho đã đem đúng Serial mới ra quầy! Vui lòng tích kiểm từng Serial trước khi xác nhận:
                                </span>
                              </div>
                              {posBringOutSerials.length > 0 && (
                                <span className={`text-[11px] font-mono font-semibold ${isPosSaleAllChecked ? 'text-emerald-400' : 'text-amber-400'}`}>
                                  {posBringOutSerials.filter((s) => saleCheckedSerialIds.includes(Number(s.id))).length}/{posBringOutSerials.length} Serial
                                </span>
                              )}
                            </div>

                            {posAlreadyAtCounter.length > 0 && (
                              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
                                Đã nhận sẵn tại quầy từ đợt trước (không cần kiểm lại):{' '}
                                <span className="font-mono font-semibold">
                                  {posAlreadyAtCounter.map((s) => s.serialNumber).join(', ')}
                                </span>
                              </div>
                            )}

                            {posBringOutSerials.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {posBringOutSerials.map((s) => {
                                  const sid = Number(s.id);
                                  const checked = saleCheckedSerialIds.includes(sid);
                                  return (
                                    <label
                                      key={sid}
                                      className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                        checked
                                          ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                                          : 'bg-white/5 border-white/10 text-stone-300 hover:border-emerald-500/40'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          disabled={!canCashierAction}
                                          onChange={() =>
                                            setSaleCheckedSerialIds((prev) =>
                                              prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
                                            )
                                          }
                                          className="w-4 h-4 rounded accent-emerald-500 cursor-pointer shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <div className="font-mono font-semibold text-xs truncate">{s.serialNumber}</div>
                                          <div className="text-[10px] text-stone-400 truncate">
                                            {s.variant?.product?.name || 'Đồng hồ'}
                                          </div>
                                        </div>
                                      </div>
                                      <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                                        {formatVND(s.variant?.price)}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            <div className="flex justify-end">
                              {canCashierAction ? (
                                <button
                                  type="button"
                                  disabled={submittingComplete || !isPosSaleAllChecked}
                                  onClick={async () => {
                                    await handleHandoverAction('sale_receive_new_serials', {
                                      newSerialIds: posSelectedSerialIds.map(Number),
                                    });
                                  }}
                                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-slate-900 dark:text-white hover:brightness-110 transition flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  {submittingComplete ? (
                                    <FontAwesomeIcon icon={faSpinner} spin />
                                  ) : (
                                    <FontAwesomeIcon icon={faCheck} />
                                  )}
                                  <span>Xác Nhận Đã Nhận Đúng Serial Từ Kho</span>
                                </button>
                              ) : (
                                <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                  <FontAwesomeIcon icon={faLock} className="text-xs shrink-0" />
                                  <span>Đang chờ Nhân viên Bán hàng / Thu ngân nhận máy tại quầy</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Nút Kho xác nhận đã nhận máy cũ vào kho ngay trên POS (Bước 4) */}
                      {selectedReturn.saleReceivedSerialAt && !selectedReturn.warehouseOldConfirmedAt && (
                        <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                            <FontAwesomeIcon icon={faBoxesStacked} className="text-amber-700 dark:text-amber-400" />
                            <span>
                              Thủ kho tiếp nhận cỗ máy cũ (Serial: <strong className="font-mono text-slate-900 dark:text-white">{selectedReturn.oldSerial?.serialNumber || selectedReturn.oldSerialNumberId}</strong>) và xác nhận cất kho an toàn:
                            </span>
                          </div>
                          {canWarehouseAction ? (
                            <button
                              type="button"
                              disabled={submittingComplete}
                              onClick={async () => {
                                await handleHandoverAction('warehouse_receive_old_serial');
                              }}
                              className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-600 to-amber-500 text-black hover:brightness-110 transition flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
                            >
                              {submittingComplete ? (
                                <FontAwesomeIcon icon={faSpinner} spin />
                              ) : (
                                <FontAwesomeIcon icon={faCheck} />
                              )}
                              <span>4. Thủ Kho Xác Nhận Đã Nhận Máy Cũ Vào Kho</span>
                            </button>
                          ) : (
                            <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                              <FontAwesomeIcon icon={faLock} className="text-xs shrink-0 text-amber-700 dark:text-amber-400" />
                              <span>Đang chờ Thủ kho tiếp nhận máy cũ vào kho (Thu ngân không có quyền duyệt thay Kho)</span>
                            </div>
                          )}
                        </div>
                      )}
                      {/* Nút Kho xác nhận đã nhận lại Serial khách không chọn về kho ngay trên POS */}
                      {selectedReturn.pendingReturnSerials && selectedReturn.pendingReturnSerials.length > 0 && (() => {
                        const posPendingReturn = selectedReturn.pendingReturnSerials || [];
                        const isPosRejectedAllChecked = posPendingReturn.every((s) =>
                          rejectedCheckedSerialIds.includes(Number(s.id))
                        );
                        return (
                          <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/35 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs text-rose-300 flex items-center gap-2">
                                <FontAwesomeIcon icon={faBoxesStacked} className="text-rose-400" />
                                <span>
                                  Khách đã đổi sang mẫu khác — Thủ kho cần xác nhận đã nhận lại Serial không chọn về kho:
                                </span>
                              </div>
                              <span className="text-[11px] font-mono font-semibold text-rose-400">
                                {posPendingReturn.filter((s) => rejectedCheckedSerialIds.includes(Number(s.id))).length}/{posPendingReturn.length} Serial
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {posPendingReturn.map((s) => {
                                const sid = Number(s.id);
                                const checked = rejectedCheckedSerialIds.includes(sid);
                                return (
                                  <label
                                    key={sid}
                                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition ${
                                      checked
                                        ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                                        : 'bg-white/5 border-white/10 text-stone-300 hover:border-rose-500/40'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!canWarehouseAction}
                                        onChange={() =>
                                          setRejectedCheckedSerialIds((prev) =>
                                            prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
                                          )
                                        }
                                        className="w-4 h-4 rounded accent-rose-500 cursor-pointer shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <div className="font-mono font-semibold text-xs truncate">{s.serialNumber}</div>
                                        <div className="text-[10px] text-stone-400 truncate">
                                          {s.variant?.product?.name || 'Đồng hồ'}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="text-[10px] font-mono text-rose-400 shrink-0">Chờ cất kho</span>
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex justify-end">
                              {canWarehouseAction ? (
                                <button
                                  type="button"
                                  disabled={submittingComplete || !isPosRejectedAllChecked}
                                  onClick={async () => {
                                    await handleHandoverAction('warehouse_receive_rejected_serials');
                                  }}
                                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-rose-600 to-amber-600 text-white hover:brightness-110 transition flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  {submittingComplete ? (
                                    <FontAwesomeIcon icon={faSpinner} spin />
                                  ) : (
                                    <FontAwesomeIcon icon={faCheck} />
                                  )}
                                  <span>Kho Xác Nhận Đã Nhận Lại Serial Khách Không Chọn Vào Kho</span>
                                </button>
                              ) : (
                                <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                                  <FontAwesomeIcon icon={faLock} className="text-xs shrink-0 text-amber-400" />
                                  <span>Đang chờ Thủ kho thu hồi Serial khách không chọn về kho</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* THÔNG BÁO TIẾN TRÌNH RÀNG BUỘC (GUIDANCE BANNER) */}
                    {(() => {
                      const isStep1Done = !!selectedReturn.saleRequestedWarehouseAt;
                      const isStep2Done = !!selectedReturn.warehouseNewConfirmedAt;
                      const isStep3Done = !!selectedReturn.saleReceivedSerialAt;
                      const isStep4Done = !!selectedReturn.warehouseOldConfirmedAt;
                      const isRejectedReturned = !(selectedReturn.pendingReturnSerials && selectedReturn.pendingReturnSerials.length > 0);
                      const isHandoverReady = isStep1Done && isStep2Done && isStep3Done && isStep4Done && isRejectedReturned;

                      return (
                        <>
                          {!isHandoverReady ? (
                            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2">
                                <FontAwesomeIcon icon={faTriangleExclamation} className="text-amber-700 dark:text-amber-400 text-sm shrink-0" />
                                <span className="leading-relaxed">
                                  {!isStep1Done ? (
                                    <>
                                      <strong>Chưa thể lên đơn:</strong> Vui lòng bấm nút{' '}
                                      <span className="text-sky-700 dark:text-sky-300 font-semibold font-mono">[1. Yêu Cầu Kho Đem Serial Mới Ra Quầy]</span> để gửi lệnh cho Thủ kho trước.
                                    </>
                                  ) : !isStep2Done ? (
                                    <>
                                      <strong>Đang chờ Bước 2:</strong> Lệnh đã gửi, đang chờ Thủ kho lấy máy và bấm{' '}
                                      <span className="text-amber-700 dark:text-amber-300 font-semibold">[Xác nhận đã đem serial ra quầy]</span> (Hệ thống tự động đồng bộ ngầm).
                                    </>
                                  ) : !isStep3Done ? (
                                    <>
                                      <strong>Chờ xác nhận Bước 3:</strong> Thủ kho đã đem máy ra, nhân viên Sale vui lòng kiểm tra thực tế và bấm{' '}
                                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold">[Xác Nhận Đã Nhận Đúng Serial Từ Kho]</span>.
                                    </>
                                  ) : !isStep4Done ? (
                                    <>
                                      <strong>Chờ xác nhận Bước 4:</strong> Thủ kho tiếp nhận cỗ máy cũ từ khách trả về và bấm{' '}
                                      <span className="text-amber-700 dark:text-amber-300 font-semibold">[4. Thủ Kho Xác Nhận Đã Nhận Máy Cũ Vào Kho]</span>.
                                    </>
                                  ) : (
                                    <>
                                      <strong>Chờ thu hồi Serial khách không chọn:</strong> Thủ kho cần xác nhận đã nhận lại{' '}
                                      <span className="text-rose-300 font-semibold">{selectedReturn.pendingReturnSerials?.map((s) => s.serialNumber).join(', ')}</span> về kho trước khi lên đơn.
                                    </>
                                  )}
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0 font-semibold">
                                {!isStep1Done ? 'Chờ Bước 1' : !isStep2Done ? 'Chờ Bước 2' : !isStep3Done ? 'Chờ Bước 3' : 'Chờ Bước 4'}
                              </span>
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/40 text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm shadow-emerald-500/10">
                              <div className="flex items-center gap-2">
                                <FontAwesomeIcon icon={faCheckCircle} className="text-emerald-700 dark:text-emerald-400 text-sm shrink-0" />
                                <span>
                                  <strong className="text-emerald-700 dark:text-emerald-300 font-semibold">Đã hoàn tất quy trình 4 bước kiểm định & bàn giao:</strong> Đã kiểm tra đúng cỗ máy mới và cất máy cũ an toàn vào kho, sẵn sàng bấm xác nhận lên đơn đổi và xuất hóa đơn bàn giao cho khách hàng!
                                </span>
                              </div>
                              <span className="px-2.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0 font-bold flex items-center gap-1">
                                <FontAwesomeIcon icon={faCheck} />
                                Đủ Điều Kiện Lên Đơn (Bước 5)
                              </span>
                            </div>
                          )}

                          {!isShiftReady && (
                            <ShiftGuardBanner
                              shiftBlockReason={shiftBlockReason}
                              onRefresh={refreshShift}
                            />
                          )}

                          {/* Action buttons */}
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                            {/* Nút Sale gửi yêu cầu Kho đem Serial mới ra quầy (KHÔNG đóng modal POS) */}
                            <button
                              type="button"
                              disabled={submittingComplete || posSelectedSerialIds.length === 0 || !canCashierAction}
                              onClick={async () => {
                                await handleHandoverAction('sale_request_warehouse', {
                                  newSerialIds: posSelectedSerialIds.map(Number),
                                });
                              }}
                              className={`px-4 py-2 text-white font-semibold rounded-lg text-xs hover:brightness-110 transition flex items-center gap-1.5 shadow-md disabled:opacity-40 cursor-pointer ${
                                selectedReturn.saleRequestedWarehouseAt
                                  ? 'bg-blue-900/60 border border-blue-500/40 text-blue-200'
                                  : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700'
                              }`}
                              title={
                                !canCashierAction
                                  ? 'Chỉ Bán hàng / Thu ngân mới có quyền gửi yêu cầu cho Thủ kho'
                                  : 'Lưu cỗ máy mới đã chọn và gửi lệnh cho Thủ kho đem ra quầy đối chiếu'
                              }
                            >
                              {submittingComplete ? (
                                <FontAwesomeIcon icon={faSpinner} spin />
                              ) : (
                                <FontAwesomeIcon icon={faBoxesStacked} />
                              )}
                              <span>
                                {selectedReturn.saleRequestedWarehouseAt
                                  ? '✓ Gửi lại yêu cầu Kho xuất serial mới'
                                  : '1. Yêu Cầu Kho Đem Serial Mới Ra Quầy'}
                              </span>
                            </button>

                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                type="button"
                                onClick={handleClosePosExchangeModal}
                                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition cursor-pointer"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !isShiftReady ||
                                  !isHandoverReady ||
                                  submittingPosExchange ||
                                  posSelectedSerialIds.length === 0 ||
                                  (posPaymentMethod === 'split' &&
                                    posDifference > 0 &&
                                    (Number(posSplitCash || 0) < 0 ||
                                      Number(posSplitBank || 0) < 0 ||
                                      Math.abs(Number(posSplitCash || 0) + Number(posSplitBank || 0) - posDifference) > 100))
                                }
                                onClick={handleFinalizePosExchange}
                                className={`px-5 py-2.5 rounded-lg text-xs font-bold transition flex items-center gap-2 shadow-lg ${
                                  isShiftReady && isHandoverReady && posSelectedSerialIds.length > 0
                                    ? 'bg-gradient-to-r from-[#d4af37] via-[#e5c05b] to-[#b8972e] text-black hover:brightness-110 shadow-[#d4af37]/20 cursor-pointer'
                                    : 'bg-stone-800 text-stone-500 border border-white/[0.05] cursor-not-allowed opacity-60'
                                }`}
                                title={
                                  !isShiftReady
                                    ? shiftBlockReason || 'Chưa có ca làm việc mở & xác nhận quỹ két'
                                    : !isHandoverReady
                                    ? 'Chưa đủ điều kiện: Phải hoàn tất đầy đủ 4 bước (1. Yêu cầu kho -> 2. Kho đem ra -> 3. Sale nhận máy -> 4. Kho nhận máy cũ) mới được bấm Bước 5'
                                    : 'Bấm để tạo đơn đổi sản phẩm mới và kích hoạt bảo hành'
                                }
                              >
                                {submittingPosExchange ? (
                                  <>
                                    <FontAwesomeIcon icon={faSpinner} spin />
                                    <span>Đang tạo đơn đổi & bàn giao POS...</span>
                                  </>
                                ) : (
                                  <>
                                    <FontAwesomeIcon icon={faReceipt} className="text-sm" />
                                    <span>5. Xác Nhận Lên Đơn Đổi & Bàn Giao POS</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {returnVnpayModal && (
        <PosVnpayModal
          isOpen={returnVnpayModal.isOpen}
          title={returnVnpayModal.title}
          subtitle={returnVnpayModal.subtitle}
          amount={returnVnpayModal.amount}
          paymentUrl={returnVnpayModal.paymentUrl}
          txnRef={returnVnpayModal.txnRef}
          onSuccess={(txnRef) => executeFinalizePosExchange(txnRef)}
          onClose={() => setReturnVnpayModal(null)}
        />
      )}
    </AdminShell>
  );
}

export default function ReturnsManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F3F0E9] dark:bg-[#070e0a] flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] text-xs font-mono">
          Đang tải dữ liệu đổi trả...
        </div>
      }
    >
      <ReturnsManagementContent />
    </Suspense>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBoxesStacked,
  faCircleCheck,
  faTriangleExclamation,
  faMagnifyingGlass,
  faFilter,
  faSpinner,
  faCheck,
  faCheckDouble,
  faXmark,
  faDownload,
  faFileExcel,
  faBarcode,
  faCircleInfo,
  faShieldHalved,
  faClock,
  faRotateRight,
  faUserCheck,
  faBan,
  faCloudArrowUp,
  faTruckFast,
  faBox,
  faLocationDot,
  faLock,
  faRotateLeft,
  faTags,
  faPenToSquare,
  faLayerGroup,
} from '@fortawesome/free-solid-svg-icons';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { hasPermission } from '@/utils/permissions';
import apiClient from '@/lib/axios';

interface SerialItem {
  id: number;
  variantId: number;
  serialNumber: string;
  status:
  | 'pending_approval'
  | 'pending_warehouse_check'
  | 'available'
  | 'missing_on_import'
  | 'reserved'
  | 'sold'
  | 'defective'
  | 'in_repair'
  | 'returned_to_warehouse';
  itemCondition: 'new' | 'like_new' | 'pre_owned';
  location: 'warehouse' | 'showroom';
  importedByAdminId?: number | null;
  adminApprovedAt?: string | null;
  warehouseConfirmedById?: number | null;
  warehouseConfirmedAt?: string | null;
  note?: string | null;
  variant?: {
    id: number;
    parentVariantId?: number | null;
    conditionGrade?: string | null;
    sku: string;
    price: number | string;
    mauMatSo?: string | null;
    mauDayDeo?: string | null;
    mauNieng?: string | null;
    parentVariant?: {
      id: number;
      sku: string;
      price: number | string;
      mauMatSo?: string | null;
    } | null;
    product?: {
      id: number;
      name: string;
      slug: string;
      imageUrl?: string | null;
      chatLieuDayDeo?: string | null;
      chatLieuNieng?: string | null;
    };
  };
  importedBy?: {
    id: number;
    name: string;
    staffCode?: string;
    email?: string;
  };
  warehouseStaff?: {
    id: number;
    name: string;
    staffCode?: string;
    email?: string;
  };
}

export default function InventoryWarehousePage() {
  const { admin } = useAdminAuth();
  const isAdmin = admin?.role === 'admin' || admin?.position === 'manager';
  const isWarehouse = admin?.position === 'warehouse';

  // Tab: 'pending' | 'available' | 'all' | 'pos_handovers' | 'order_packing' | 'returned_pre_owned'
  const [activeTab, setActiveTab] = useState<'pending' | 'available' | 'all' | 'pos_handovers' | 'order_packing' | 'returned_pre_owned'>('pending');

  // Đơn hàng online chờ đóng gói & xuất GHN
  const [packingOrders, setPackingOrders] = useState<any[]>([]);
  const [selectedPackingSerials, setSelectedPackingSerials] = useState<{ [slotKey: string]: number }>({});
  const [availableSerialsByVariant, setAvailableSerialsByVariant] = useState<{ [variantId: number]: any[] }>({});
  const [loadingPackingAction, setLoadingPackingAction] = useState<number | null>(null);

  // Dữ liệu
  const [loading, setLoading] = useState<boolean>(true);
  const [pendingSerials, setPendingSerials] = useState<SerialItem[]>([]);
  const [returnedPreOwnedSerials, setReturnedPreOwnedSerials] = useState<SerialItem[]>([]);
  const [resaleVariants, setResaleVariants] = useState<any[]>([]);
  const [allSerials, setAllSerials] = useState<SerialItem[]>([]);
  const [posHandovers, setPosHandovers] = useState<any[]>([]);
  const [posPendingReturns, setPosPendingReturns] = useState<any[]>([]);
  const [stats, setStats] = useState({
    pending: 0,
    available: 0,
    defective: 0,
    missing: 0,
    returned: 0,
    returnedPreOwned: 0,
    total: 0,
  });
  const [pagination, setPagination] = useState({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    limit: 20,
  });

  // Bộ lọc
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Đang chọn các serial để xác nhận hàng loạt
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedReturnedIds, setSelectedReturnedIds] = useState<number[]>([]);
  const [submittingAction, setSubmittingAction] = useState<boolean>(false);

  // Modal đưa hàng đổi trả (returned_to_warehouse + pre_owned) vào mục hàng 99%/98%/90%
  const [resaleTargetSerials, setResaleTargetSerials] = useState<SerialItem[]>([]);
  const [resaleForm, setResaleForm] = useState<{
    conditionGrade: string;
    customGrade: string;
    resalePrice: string;
    itemCondition: 'like_new' | 'pre_owned';
  }>({
    conditionGrade: '99%',
    customGrade: '',
    resalePrice: '',
    itemCondition: 'like_new',
  });

  // Modal chỉnh giá nhanh cho biến thể hàng đổi trả đang bán
  const [editingResaleVariant, setEditingResaleVariant] = useState<any | null>(null);
  const [editResalePriceForm, setEditResalePriceForm] = useState<{
    price: string;
    conditionGrade: string;
  }>({
    price: '',
    conditionGrade: '',
  });

  // Modal Nhập Serial Bằng Excel
  const [showSerialImportModal, setShowSerialImportModal] = useState<boolean>(false);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importingExcel, setImportingExcel] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<any>(null);
  const excelInputRef = React.useRef<HTMLInputElement | null>(null);

  // Modal Báo cáo Sai Lệch (Hỏng / Thiếu)
  const [reportingSerial, setReportingSerial] = useState<SerialItem | null>(null);
  const [discrepancyForm, setDiscrepancyForm] = useState({
    status: 'missing_on_import' as 'missing_on_import' | 'defective',
    note: '',
  });

  // Thông báo Toast
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // Tải danh sách serial & đơn chờ đóng gói
  const fetchData = async (pageOverride?: number | unknown) => {
    const targetPage = typeof pageOverride === 'number' ? pageOverride : (pagination.currentPage ?? 1);
    try {
      setLoading(true);
      const [pendingRes, allRes, posRes, posReturnRes, ordersRes, returnedRes, resaleVariantsRes] = await Promise.allSettled([
        apiClient.get('/serials/pending-check'),
        apiClient.get(`/serials?status=${statusFilter}&search=${encodeURIComponent(search)}&page=${targetPage}&limit=50`),
        apiClient.get('/serials/pos-pending-handovers'),
        apiClient.get('/serials/pos-pending-returns'),
        apiClient.get('/orders', { params: { limit: 100 } }),
        apiClient.get('/serials', {
          params: {
            status: 'returned_to_warehouse',
            itemCondition: 'pre_owned',
            search: search || undefined,
            page: 1,
            limit: 100,
          },
        }),
        apiClient.get('/serials/resale-variants'),
      ]);

      if (pendingRes.status === 'fulfilled' && pendingRes.value.data?.success) {
        setPendingSerials(pendingRes.value.data.data || []);
      }

      if (returnedRes.status === 'fulfilled' && returnedRes.value.data?.success) {
        const retPayload = returnedRes.value.data.data;
        const retList = Array.isArray(retPayload) ? retPayload : (retPayload?.serials || []);
        setReturnedPreOwnedSerials(retList);
      }

      if (resaleVariantsRes.status === 'fulfilled' && resaleVariantsRes.value.data?.success) {
        setResaleVariants(resaleVariantsRes.value.data.data || []);
      }

      if (posRes.status === 'fulfilled' && posRes.value.data?.success) {
        setPosHandovers(posRes.value.data.data || []);
      }

      if (posReturnRes.status === 'fulfilled' && posReturnRes.value.data?.success) {
        setPosPendingReturns(posReturnRes.value.data.data || []);
      }

      if (ordersRes.status === 'fulfilled' && ordersRes.value.data?.success) {
        const allOrders = ordersRes.value.data.data || [];
        const packingList = allOrders.filter((o: any) => o.orderStatus === 'packing');
        setPackingOrders(packingList);

        // Nạp trước danh sách số Seri khả dụng cho từng mẫu đồng hồ
        const variantMap: { [vId: number]: any[] } = {};
        for (const ord of packingList) {
          for (const item of ord.items || []) {
            if (!variantMap[item.variantId]) {
              try {
                const sRes = await apiClient.get(`/serials/available-by-variant/${item.variantId}`);
                variantMap[item.variantId] = sRes.data?.data || [];
              } catch {
                variantMap[item.variantId] = [];
              }
            }
          }
        }
        setAvailableSerialsByVariant(variantMap);
      }

      if (allRes.status === 'fulfilled' && allRes.value.data?.success) {
        const payload = allRes.value.data.data;
        const list = Array.isArray(payload) ? payload : (payload?.serials || []);
        setAllSerials(list);
        if (payload?.stats) {
          setStats(payload.stats);
        }
        const meta = allRes.value.data.meta || payload?.pagination;
        if (meta) {
          setPagination(meta);
        }
      }
    } catch (err: any) {
      console.error('Lỗi tải dữ liệu kho:', err);
      showToast('error', 'Không thể kết nối đến máy chủ lấy dữ liệu kho.');
    } finally {
      setLoading(false);
    }
  };

  useRealtimeSync(['inventory', 'orders', 'returns'], () => {
    fetchData();
  }, { debounceMs: 400 });

  // Kho xác nhận đóng gói đúng số Seri cho đơn hàng
  const handleWarehousePackOrder = async (orderId: number) => {
    const order = packingOrders.find((o) => o.id === orderId);
    if (!order) return;

    const itemSerials: Array<{ orderItemId: number; serialId: number }> = [];
    for (const item of order.items || []) {
      const qty = Math.max(1, Number(item.quantity || 1));
      for (let slotIdx = 0; slotIdx < qty; slotIdx++) {
        const slotKey = `${item.id}_${slotIdx}`;
        const existingSerial = item.serials?.[slotIdx];
        const serialId = selectedPackingSerials[slotKey] || existingSerial?.id || null;
        if (serialId) {
          itemSerials.push({ orderItemId: item.id, serialId: Number(serialId) });
        }
      }
    }

    if (itemSerials.length === 0) {
      showToast('error', 'Vui lòng chọn mã số Serial đồng hồ từ kho Vault.');
      return;
    }

    setLoadingPackingAction(orderId);
    try {
      const res = await apiClient.post(`/orders/${orderId}/warehouse-pack`, { itemSerials });
      if (res.data?.success) {
        showToast('success', `✓ Kho đã xác nhận đóng gói đúng Seri đơn #${order.orderCode}!`);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi xác nhận đóng gói');
    } finally {
      setLoadingPackingAction(null);
    }
  };

  // Kho bấm xuất sang GHN Express 1-chạm
  const handleWarehouseDispatchGHN = async (orderId: number) => {
    setLoadingPackingAction(orderId);
    try {
      const res = await apiClient.post(`/orders/${orderId}/dispatch-ghn`);
      if (res.data?.success) {
        const { trackingCode } = res.data.data;
        showToast('success', `🚀 Đã xuất đơn sang GHN Express thành công! Mã vận đơn: ${trackingCode}`);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi xuất GHN');
    } finally {
      setLoadingPackingAction(null);
    }
  };

  useEffect(() => {
    fetchData(1);
  }, [statusFilter]);

  // Xử lý chọn/bỏ chọn tất cả ở tab Pending
  const handleSelectAllPending = () => {
    if (selectedIds.length === pendingSerials.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingSerials.map((s) => s.id));
    }
  };

  const handleToggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Nhân viên kho Xác nhận đối chiếu đúng & Nhập kho (Available)
  const handleConfirmWarehouse = async (idsToConfirm: number[]) => {
    if (idsToConfirm.length === 0) {
      showToast('error', 'Vui lòng chọn ít nhất 1 số Serial để xác nhận nhập kho.');
      return;
    }

    try {
      setSubmittingAction(true);
      const res = await apiClient.put('/serials/warehouse-confirm', {
        serialIds: idsToConfirm,
      });

      if (res.data?.success) {
        showToast(
          'success',
          res.data.message || `Đã đối chiếu & xác nhận nhập kho thành công ${idsToConfirm.length} chiếc!`
        );
        setSelectedIds([]);
        await fetchData();
      }
    } catch (err: any) {
      console.error('Lỗi xác nhận kho:', err);
      const msg = err.response?.data?.message || err.message || 'Không thể xác nhận kiểm kho';
      showToast('error', msg);
    } finally {
      setSubmittingAction(false);
    }
  };

  // Nhân viên kho xác nhận mang đồng hồ ra quầy Showroom bán lẻ POS
  const handleConfirmPosHandover = async (serialId: number, serialNumber: string) => {
    try {
      await apiClient.post('/serials/pos-warehouse-confirm', { serialId });
      showToast('success', `Đã xác nhận mang số Seri ${serialNumber} ra quầy showroom!`);
      await fetchData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi bàn giao quầy POS');
    }
  };

  // Nhân viên kho xác nhận đã nhận lại đồng hồ khách không mua từ Thu ngân và cất vào kho
  const handleConfirmPosReturn = async (serialId: number, serialNumber: string) => {
    try {
      await apiClient.post('/serials/pos-warehouse-confirm-return', { serialId });
      showToast('success', `Đã thu hồi Serial ${serialNumber} từ quầy POS và cất kho an toàn!`);
      await fetchData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi xác nhận thu hồi về kho');
    }
  };

  // Gửi báo cáo sai lệch
  const handleSubmitDiscrepancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingSerial) return;

    try {
      setSubmittingAction(true);
      const res = await apiClient.put('/serials/report-discrepancy', {
        serialId: reportingSerial.id,
        status: discrepancyForm.status,
        note: discrepancyForm.note.trim(),
      });

      if (res.data?.success) {
        showToast(
          'success',
          `Đã ghi nhận báo cáo sai lệch cho Seri ${reportingSerial.serialNumber}.`
        );
        setReportingSerial(null);
        setDiscrepancyForm({ status: 'missing_on_import', note: '' });
        await fetchData();
      }
    } catch (err: any) {
      console.error('Lỗi báo cáo sai lệch:', err);
      const msg = err.response?.data?.message || err.message || 'Không thể lưu báo cáo';
      showToast('error', msg);
    } finally {
      setSubmittingAction(false);
    }
  };

  // Upload file Excel serials
  const handleImportSerialsExcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelFile) {
      showToast('error', 'Vui lòng chọn file Excel (.xlsx / .xls / .csv) để nhập.');
      return;
    }

    try {
      setImportingExcel(true);
      setImportResult(null);
      const formData = new FormData();
      formData.append('file', excelFile);

      const res = await apiClient.post('/serials/import-excel', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (res.data?.success) {
        setImportResult(res.data.data);
        showToast('success', res.data.message || 'Đã nhập danh sách số Serial thành công!');
        await fetchData();
      }
    } catch (err: any) {
      console.error('Lỗi upload Excel serials:', err);
      const msg = err.response?.data?.message || err.message || 'Không thể xử lý file Excel';
      showToast('error', msg);
    } finally {
      setImportingExcel(false);
    }
  };

  // Tải file mẫu Excel
  const handleDownloadTemplate = async () => {
    try {
      const res = await apiClient.get('/serials/template', {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'BRU_WATCH_Serial_Template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('success', 'Đã tải xuống file Excel mẫu.');
    } catch (err: any) {
      console.error('Lỗi tải file mẫu:', err);
      showToast('error', 'Không thể tải file mẫu');
    }
  };

  // Helper gợi ý giá & mở modal đưa hàng đổi trả vào mục Hàng 99% / 98% / 90%
  const openResaleModalForSerials = (serials: SerialItem[]) => {
    if (!serials || serials.length === 0) return;

    const baseIds = new Set(
      serials.map((s) => Number(s.variant?.parentVariantId || s.variantId))
    );
    if (baseIds.size > 1) {
      showToast(
        'error',
        'Vui lòng chỉ chọn các số Serial cùng 1 phiên bản SKU gốc trong mỗi lần phân loại.'
      );
      return;
    }

    const first = serials[0];
    const baseVariantId = Number(first.variant?.parentVariantId || first.variantId);
    const originalPrice = Number(
      first.variant?.parentVariant?.price || first.variant?.price || 0
    );

    const existingGrade99 = resaleVariants.find(
      (rv) => Number(rv.parentVariantId) === baseVariantId && rv.conditionGrade === '99%'
    );
    const suggestedPrice = existingGrade99
      ? String(Math.round(Number(existingGrade99.price)))
      : originalPrice > 0
      ? String(Math.round(originalPrice * 0.9))
      : '';

    setResaleTargetSerials(serials);
    setResaleForm({
      conditionGrade: '99%',
      customGrade: '',
      resalePrice: suggestedPrice,
      itemCondition: 'like_new',
    });
  };

  const handleToggleSelectReturned = (id: number) => {
    setSelectedReturnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Gửi API đưa hàng đổi trả vào mục Hàng 99% / 98% / 90% để bán lại
  const handleSubmitResaleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resaleTargetSerials.length === 0) return;

    const finalGrade =
      resaleForm.conditionGrade === 'custom'
        ? resaleForm.customGrade.trim()
        : resaleForm.conditionGrade.trim();

    if (!finalGrade) {
      showToast('error', 'Vui lòng chọn hoặc nhập phân hạng hàng cũ (VD: 99%, 98%, 90%).');
      return;
    }

    const numericPrice = Number(resaleForm.resalePrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      showToast('error', 'Vui lòng nhập giá bán hợp lệ (lớn hơn 0).');
      return;
    }

    try {
      setSubmittingAction(true);
      const res = await apiClient.post('/serials/resale-assign', {
        serialIds: resaleTargetSerials.map((s) => s.id),
        conditionGrade: finalGrade,
        resalePrice: numericPrice,
        itemCondition: resaleForm.itemCondition,
      });

      if (res.data?.success) {
        showToast('success', res.data.message || 'Đã thêm sản phẩm đổi trả vào mục mở bán!');
        setResaleTargetSerials([]);
        setSelectedReturnedIds([]);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi đưa hàng đổi trả lên kệ');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Admin cập nhật giá bán cho biến thể hàng đổi trả
  const handleSubmitEditResalePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResaleVariant) return;

    const numericPrice = Number(editResalePriceForm.price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      showToast('error', 'Vui lòng nhập mức giá bán hợp lệ (lớn hơn 0).');
      return;
    }

    try {
      setSubmittingAction(true);
      const res = await apiClient.put(`/serials/resale-variants/${editingResaleVariant.id}`, {
        price: numericPrice,
        conditionGrade: editResalePriceForm.conditionGrade.trim() || undefined,
      });
      if (res.data?.success) {
        showToast('success', res.data.message || 'Đã cập nhật giá bán hàng đổi trả!');
        setEditingResaleVariant(null);
        await fetchData();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Lỗi khi cập nhật giá bán');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Helper render badge trạng thái
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'pending_warehouse_check':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Chờ Kiểm Kho
          </span>
        );
      case 'available':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Sẵn Sàng Mở Bán
          </span>
        );
      case 'missing_on_import':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
            <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />
            Thiếu Hàng Khi Nhập
          </span>
        );
      case 'defective':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            <FontAwesomeIcon icon={faBan} className="text-[9px]" />
            Hàng Lỗi / Hỏng
          </span>
        );
      case 'returned_to_warehouse':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <FontAwesomeIcon icon={faRotateLeft} className="text-[9px]" />
            Đã Nhập Kho (Hàng Trả)
          </span>
        );
      case 'in_repair':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-orange-500/15 text-orange-300 border border-orange-500/30">
            Đang Sửa Chữa / Bảo Dưỡng
          </span>
        );
      case 'sold':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
            Đã Xuất Bán
          </span>
        );
      case 'reserved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
            Đang Giữ Chỗ
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-stone-500/15 text-slate-600 dark:text-stone-400 border border-stone-500/30">
            {status}
          </span>
        );
    }
  };

  // Helper render badge tình trạng máy (new / like_new / pre_owned)
  const renderConditionBadge = (condition?: string) => {
    switch (condition) {
      case 'pre_owned':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            Hàng Cũ (Pre-owned)
          </span>
        );
      case 'like_new':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
            Like New 99%
          </span>
        );
      case 'new':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            Mới 100%
          </span>
        );
    }
  };

  const renderSerialPagination = (prefix: string) => {
    if (pagination.totalPages <= 1) return null;
    const total = pagination.totalPages;
    const curr = pagination.currentPage;
    const pages: (number | string)[] = [];
    for (let i = 1; i <= total; i++) {
      if (i === 1 || i === total || (i >= curr - 2 && i <= curr + 2)) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600 dark:text-stone-400">
        <span>
          Trang <strong className="text-slate-900 dark:text-white">{curr}</strong> / {total} ({pagination.totalItems} Serial)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={curr <= 1 || loading}
            onClick={() => fetchData(curr - 1)}
            className="px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300 disabled:opacity-40 cursor-pointer"
          >
            Trang trước
          </button>
          {pages.map((p, idx) =>
            p === '...' ? (
              <span key={`dots-${prefix}-${idx}`} className="px-2 py-1 text-slate-400">
                ...
              </span>
            ) : (
              <button
                key={`page-${prefix}-${p}`}
                type="button"
                disabled={loading}
                onClick={() => fetchData(Number(p))}
                className={`min-w-[32px] h-8 px-2 rounded-lg font-mono text-xs transition cursor-pointer ${
                  curr === p
                    ? 'bg-[#d4af37] text-black font-bold shadow-sm'
                    : 'bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-stone-300'
                }`}
              >
                {p}
              </button>
            )
          )}
          <button
            type="button"
            disabled={curr >= total || loading}
            onClick={() => fetchData(curr + 1)}
            className="px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300 disabled:opacity-40 cursor-pointer"
          >
            Trang sau
          </button>
        </div>
      </div>
    );
  };

  return (
    <AdminShell
      title="Kiểm Định Kho & Đối Chiếu Serial"
      subtitle="Quy trình nghiêm ngặt: Kiểm tra số Seri vật lý thực tế, đối chiếu tình trạng lô hàng và xác nhận nhập kho trước khi mở bán"
    >
      <div className="space-y-6">
        {/* Toast thông báo */}
        {toast && (
          <div
            className={`fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-md animate-slideDown ${toast.type === 'success'
              ? 'bg-emerald-950/90 text-white border-emerald-500/40'
              : 'bg-red-950/90 text-white border-red-500/40'
              }`}
          >
            <FontAwesomeIcon
              icon={toast.type === 'success' ? faCircleCheck : faTriangleExclamation}
              className="text-lg"
            />
            <span className="text-xs font-medium">{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-2 text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white">
              <FontAwesomeIcon icon={faXmark} className="text-xs" />
            </button>
          </div>
        )}

        {/* Thống kê nhanh - Bấm vào thẻ để chuyển tab nhanh */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div
            onClick={() => {
              setActiveTab('pending');
            }}
            className="luxury-card rounded-xl p-3.5 border border-amber-500/30 bg-white dark:bg-[#09100c] hover:border-amber-400 transition-all cursor-pointer group shadow-sm"
          >
            <span className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5 font-medium group-hover:text-amber-200">
              <FontAwesomeIcon icon={faClock} className="text-xs" />
              Chờ Kiểm Kho Thực Tế
            </span>
            <p className="text-2xl font-bold text-amber-200 mt-1 font-mono">
              {stats.pending || pendingSerials.length}
            </p>
            <span className="text-[10px] text-slate-500 dark:text-stone-500 mt-1 block">Bấm để đối chiếu hàng</span>
          </div>

          <div
            onClick={() => {
              setActiveTab('available');
              setStatusFilter('available');
            }}
            className="luxury-card rounded-xl p-3.5 border border-emerald-500/30 bg-white dark:bg-[#09100c] hover:border-emerald-400 transition-all cursor-pointer group shadow-sm"
          >
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium group-hover:text-emerald-200">
              <FontAwesomeIcon icon={faCircleCheck} className="text-xs" />
              Sẵn Sàng Mở Bán
            </span>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">
              {stats.available || allSerials.filter((s) => s.status === 'available').length}
            </p>
            <span className="text-[10px] text-emerald-400/70 mt-1 block font-medium">Bấm để xem danh sách có sẵn</span>
          </div>

          <div
            onClick={() => {
              setActiveTab('all');
              setStatusFilter('defective');
            }}
            className="luxury-card rounded-xl p-3.5 border border-red-500/30 bg-white dark:bg-[#09100c] hover:border-red-400 transition-all cursor-pointer group shadow-sm"
          >
            <span className="text-[11px] text-red-300 flex items-center gap-1.5 font-medium group-hover:text-red-200">
              <FontAwesomeIcon icon={faTriangleExclamation} className="text-xs" />
              Sai Lệch / Hàng Lỗi
            </span>
            <p className="text-2xl font-bold text-red-400 mt-1 font-mono">
              {(stats.defective + stats.missing) || allSerials.filter((s) => ['missing_on_import', 'defective'].includes(s.status)).length}
            </p>
            <span className="text-[10px] text-slate-500 dark:text-stone-500 mt-1 block">Báo cáo thiếu hoặc hỏng</span>
          </div>

          <div
            onClick={() => {
              setActiveTab('all');
              setStatusFilter('all');
            }}
            className="luxury-card rounded-xl p-3.5 border border-sky-500/30 bg-white dark:bg-[#09100c] hover:border-sky-400 transition-all cursor-pointer group shadow-sm"
          >
            <span className="text-[11px] text-sky-700 dark:text-sky-300 flex items-center gap-1.5 font-medium group-hover:text-sky-200">
              <FontAwesomeIcon icon={faBoxesStacked} className="text-xs" />
              Tổng Số Serial Đã Lưu
            </span>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {stats.total || pagination.totalItems || allSerials.length}
            </p>
            <span className="text-[10px] text-slate-500 dark:text-stone-500 mt-1 block">Xem toàn bộ lịch sử</span>
          </div>
        </div>

        {/* Banner hướng dẫn luồng nghiệp vụ - Ẩn đối với Nhân viên kho theo yêu cầu */}
        {!isWarehouse && (
          <div className="luxury-card rounded-xl p-4 border border-[#b38f28]/25 dark:border-[#d4af37]/20 bg-[#F3F0E9] dark:bg-[#070e0a] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37] shrink-0">
                <FontAwesomeIcon icon={faShieldHalved} className="text-lg" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Quy Trình Kiểm Tra & Xác Nhận Nhập Kho
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                  Đối chiếu số Serial khắc trên nắp lưng đồng hồ với phiếu nhập trước khi bấm xác nhận mở bán vào kho chính.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  onClick={() => {
                    setExcelFile(null);
                    setImportResult(null);
                    setShowSerialImportModal(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <FontAwesomeIcon icon={faFileExcel} className="text-xs text-emerald-700 dark:text-emerald-400" />
                  Nhập Serial Excel
                </button>
              )}
              <button
                onClick={handleDownloadTemplate}
                className="px-3 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-white/[0.08] text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faDownload} className="text-xs text-[#9a741e] dark:text-[#d4af37]" />
                File Mẫu
              </button>
              <button
                onClick={fetchData}
                className="px-3 py-2 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faRotateRight} className={`text-xs ${loading ? 'fa-spin' : ''}`} />
                Làm Mới
              </button>
            </div>
          </div>
        )}

        {/* Tab Selector & Control */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.08] pb-3">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Tab 1: Chờ kiểm tra */}
            <button
              onClick={() => {
                setActiveTab('pending');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'pending'
                ? 'bg-amber-500 text-black border border-amber-400 shadow-md shadow-amber-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faClock} className={activeTab === 'pending' ? 'text-black' : 'text-amber-600 dark:text-amber-400'} />
              <span>1. Chờ Kiểm Tra</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${activeTab === 'pending' ? 'bg-black/20 text-black' : 'bg-amber-500/20 text-amber-700 dark:bg-amber-500/30 dark:text-amber-200'}`}>
                {stats.pending || pendingSerials.length}
              </span>
            </button>

            {/* Tab 2: Sẵn sàng mở bán (Available) */}
            <button
              onClick={() => {
                setActiveTab('available');
                setStatusFilter('available');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'available'
                ? 'bg-emerald-600 text-white border border-emerald-400 shadow-md shadow-emerald-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faCircleCheck} className={activeTab === 'available' ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'} />
              <span>2. Đã Duyệt - Sẵn Sàng Bán</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${activeTab === 'available' ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-700 dark:bg-emerald-500/30 dark:text-emerald-200'}`}>
                {stats.available || allSerials.filter((s) => s.status === 'available').length}
              </span>
            </button>

            {/* Tab 3: Toàn bộ kho & Lịch sử */}
            <button
              onClick={() => {
                setActiveTab('all');
                setStatusFilter('all');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'all'
                ? 'bg-[#d4af37] text-black border border-[#f3e3be]/60 shadow-md shadow-amber-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faBoxesStacked} className={activeTab === 'all' ? 'text-black' : 'text-[#9a741e] dark:text-[#d4af37]'} />
              <span>3. Toàn Bộ Serial</span>
            </button>

            {/* Tab 4: Yêu cầu xuất hàng quầy POS */}
            <button
              onClick={() => setActiveTab('pos_handovers')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'pos_handovers'
                ? 'bg-amber-500 text-black border border-amber-400 shadow-md shadow-amber-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faTruckFast} className={activeTab === 'pos_handovers' ? 'text-black' : 'text-amber-600 dark:text-amber-400'} />
              <span>4. Xuất Bán Quầy POS</span>
              {(posHandovers.length + posPendingReturns.length) > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-black text-[10px] font-mono font-bold animate-pulse">
                  {posHandovers.length + posPendingReturns.length}
                </span>
              )}
            </button>

            {/* Tab 5: Đóng gói đơn online & Xuất GHN */}
            <button
              onClick={() => setActiveTab('order_packing')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'order_packing'
                ? 'bg-purple-600 text-white border border-purple-400 shadow-md shadow-purple-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faBox} className={activeTab === 'order_packing' ? 'text-white' : 'text-purple-600 dark:text-purple-400'} />
              <span>5. Đóng Gói & Xuất GHN</span>
              {packingOrders.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-purple-500 text-white text-[10px] font-mono font-bold animate-pulse">
                  {packingOrders.length}
                </span>
              )}
            </button>

            {/* Tab 6: Hàng Đổi Trả Thu Hồi Về Kho (returned_to_warehouse + pre_owned) */}
            <button
              onClick={() => setActiveTab('returned_pre_owned')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'returned_pre_owned'
                ? 'bg-orange-500 text-white border border-orange-400 shadow-md shadow-orange-500/25'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 hover:text-slate-950 border border-slate-300/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-stone-100 dark:hover:text-white dark:border-white/20'
                }`}
            >
              <FontAwesomeIcon icon={faRotateLeft} className={activeTab === 'returned_pre_owned' ? 'text-white' : 'text-orange-600 dark:text-orange-400'} />
              <span>6. Hàng Đổi Trả (Pre-owned)</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${activeTab === 'returned_pre_owned' ? 'bg-white/20 text-white' : 'bg-orange-500/20 text-orange-700 dark:bg-orange-500/30 dark:text-orange-200'}`}>
                {stats.returnedPreOwned || returnedPreOwnedSerials.length}
              </span>
            </button>
          </div>

          {/* Quick search input & Refresh */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-stone-400 text-xs"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchData()}
                placeholder="Tìm theo Serial, SKU, mẫu..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#F3F0E9] dark:bg-[#070e0a] rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-stone-200 placeholder-stone-500 focus:outline-none focus:border-[#d4af37]"
              />
            </div>
            <button
              onClick={fetchData}
              title="Làm mới dữ liệu kho"
              className="px-2.5 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-stone-300 hover:text-[#d4af37] text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <FontAwesomeIcon icon={faRotateRight} className={`text-xs ${loading ? 'fa-spin' : ''}`} />
              <span className="hidden sm:inline">Làm Mới</span>
            </button>
          </div>
        </div>

        {/* TAB 1: DANH SÁCH CHỜ NHÂN VIÊN KHO KIỂM TRA (PENDING) */}
        {activeTab === 'pending' && (
          <div className="space-y-4">
            {/* Thanh tác vụ hàng loạt */}
            <div className="luxury-card rounded-xl p-3 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      pendingSerials.length > 0 && selectedIds.length === pendingSerials.length
                    }
                    onChange={handleSelectAllPending}
                    className="w-4 h-4 rounded border-stone-600 text-emerald-600 focus:ring-0 focus:ring-offset-0 bg-[#040806]"
                  />
                  <span>
                    Chọn tất cả (
                    <strong className="text-slate-900 dark:text-white">{selectedIds.length}</strong> / {pendingSerials.length})
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIds.length === 0 || submittingAction}
                  onClick={() => handleConfirmWarehouse(selectedIds)}
                  className="px-4 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-40 transition-all cursor-pointer"
                >
                  {submittingAction ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xs" />
                      Đang Xác Nhận...
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faCheckDouble} className="text-xs" />
                      Xác Nhận Đã Kiểm Tra ({selectedIds.length} Chiếc)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Bảng danh sách hàng chờ */}
            {loading ? (
              <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-3">
                <FontAwesomeIcon icon={faSpinner} className="fa-spin text-2xl text-[#9a741e] dark:text-[#d4af37]" />
                <p className="text-xs">Đang kiểm tra danh sách hàng chờ từ CSDL MySQL...</p>
              </div>
            ) : pendingSerials.length === 0 ? (
              <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-3 border border-dashed border-slate-200 dark:border-white/[0.1]">
                <FontAwesomeIcon icon={faCheck} className="text-3xl text-emerald-700 dark:text-emerald-400" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Kho Hiện Tại Không Có Hàng Chờ Kiểm Định!</p>
                <p className="text-xs text-slate-600 dark:text-stone-400">
                  Tất cả các số Serial đã được đối chiếu và đưa vào trạng thái sẵn sàng giao dịch.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#040806] text-slate-600 dark:text-stone-400 border-b border-slate-200 dark:border-white/[0.06] text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={
                            pendingSerials.length > 0 && selectedIds.length === pendingSerials.length
                          }
                          onChange={handleSelectAllPending}
                          className="w-4 h-4 rounded border-stone-600 text-emerald-600 focus:ring-0 bg-[#040806]"
                        />
                      </th>
                      <th className="py-3 px-3">Số Serial (Khắc Nắp Lưng)</th>
                      <th className="py-3 px-3">Mã SKU</th>
                      <th className="py-3 px-3">Mẫu Đồng Hồ & Màu Sắc</th>
                      <th className="py-3 px-3">Admin Đẩy Lên</th>
                      <th className="py-3 px-3 text-center">Trạng Thái</th>
                      <th className="py-3 px-3 text-right">Thao Tác Thủ Kho</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {pendingSerials.map((serial) => {
                      const isSelected = selectedIds.includes(serial.id);
                      return (
                        <tr
                          key={serial.id}
                          className={`transition-colors ${isSelected ? 'bg-[#d4af37]/5' : 'hover:bg-white/[0.02]'
                            }`}
                        >
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectOne(serial.id)}
                              className="w-4 h-4 rounded border-stone-600 text-emerald-600 focus:ring-0 bg-[#040806]"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <FontAwesomeIcon icon={faBarcode} className="text-slate-500 dark:text-stone-500 text-xs" />
                              <span className="font-mono font-bold text-amber-200 text-sm tracking-wide">
                                {serial.serialNumber}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {serial.variant?.sku || `VAR-${serial.variantId}`}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-[#040806] border border-slate-200 dark:border-white/[0.1] overflow-hidden shrink-0">
                                {serial.variant?.product?.imageUrl ? (
                                  <img
                                    src={serial.variant.product.imageUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-stone-600">
                                    <FontAwesomeIcon icon={faClock} />
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-slate-900 dark:text-white truncate max-w-[200px]">
                                  {serial.variant?.product?.name || 'Mẫu đồng hồ'}
                                </p>
                                <p className="text-[10px] text-slate-600 dark:text-stone-400 mt-0.5">
                                  Mặt: <span className="text-slate-600 dark:text-stone-300">{serial.variant?.mauMatSo || 'Tiêu chuẩn'}</span>
                                  {serial.variant?.mauNieng && (
                                    <> • Niềng: <span className="text-[#9a741e] dark:text-[#d4af37]">{serial.variant.mauNieng}</span></>
                                  )}
                                  {serial.variant?.mauDayDeo && (
                                    <> • Dây: <span className="text-slate-600 dark:text-stone-300">{serial.variant.mauDayDeo}</span></>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-600 dark:text-stone-300 font-medium block">
                              {serial.importedBy?.name || 'Admin'}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">
                              {serial.adminApprovedAt
                                ? new Date(serial.adminApprovedAt).toLocaleString('vi-VN')
                                : 'Vừa cập nhật'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {renderStatusBadge(serial.status)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleConfirmWarehouse([serial.id])}
                                title="Xác nhận đúng Seri & Hàng nguyên vẹn"
                                className="px-2.5 py-1.5 rounded-lg bg-[#00844e]/20 hover:bg-[#00844e]/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <FontAwesomeIcon icon={faCheck} className="text-[10px]" />
                                Khớp Seri
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReportingSerial(serial);
                                  setDiscrepancyForm({ status: 'missing_on_import', note: '' });
                                }}
                                title="Báo cáo sai lệch (Thiếu chiếc này / Hàng bị lỗi trầy xước)"
                                className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 border border-red-500/30 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <FontAwesomeIcon icon={faTriangleExclamation} className="text-[10px]" />
                                Báo Sai Lệch
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: DANH SÁCH SERIAL ĐÃ ĐƯỢC DUYỆT (AVAILABLE - SẴN SÀNG ĐỂ BÁN) */}
        {activeTab === 'available' && (
          <div className="space-y-4 animate-fadeIn">
            <div className="luxury-card rounded-xl p-3.5 border border-emerald-500/30 bg-emerald-950/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                  <FontAwesomeIcon icon={faCircleCheck} className="text-sm" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Danh Sách Serial Đã Được Kiểm Tra & Sẵn Sàng Bán (Available)
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                    Các số Serial này đã được Thủ kho đối chiếu thực tế và kích hoạt trạng thái mở bán lên hệ thống CSDL.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 text-xs font-mono font-bold">
                {stats.available || allSerials.filter((s) => s.status === 'available').length} chiếc sẵn sàng
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#040806] text-slate-600 dark:text-stone-400 border-b border-slate-200 dark:border-white/[0.06] text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3">Số Serial (Khắc Nắp Lưng)</th>
                    <th className="py-3 px-3">Mã SKU</th>
                    <th className="py-3 px-3">Mẫu Đồng Hồ & Màu Sắc</th>
                    <th className="py-3 px-3 text-center">Trạng Thái</th>
                    <th className="py-3 px-3">Thủ Kho Đã Duyệt</th>
                    <th className="py-3 px-3">Thời Gian Duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                  {allSerials.filter((s) => s.status === 'available').length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-600 dark:text-stone-400">
                        <FontAwesomeIcon icon={faBoxesStacked} className="text-3xl text-stone-600 mb-2 block" />
                        <p className="text-sm font-semibold text-slate-600 dark:text-stone-300">Chưa có số Serial nào ở trạng thái &quot;Sẵn sàng mở bán&quot;!</p>
                        <p className="text-xs text-slate-500 dark:text-stone-500 mt-1">
                          Vui lòng vào tab <strong>&quot;1. Chờ Kiểm Tra&quot;</strong> để đối chiếu hàng và bấm <strong>&quot;Khớp Seri&quot;</strong> để duyệt.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    allSerials
                      .filter((s) => s.status === 'available')
                      .map((s) => (
                        <tr key={s.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <FontAwesomeIcon icon={faBarcode} className="text-emerald-700 dark:text-emerald-400 text-xs" />
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-sm tracking-wide">
                                {s.serialNumber}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-semibold text-slate-900 dark:text-stone-200">
                              {s.variant?.sku || `VAR-${s.variantId}`}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-[#040806] border border-slate-200 dark:border-white/[0.1] overflow-hidden shrink-0">
                                {s.variant?.product?.imageUrl ? (
                                  <img
                                    src={s.variant.product.imageUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-stone-600">
                                    <FontAwesomeIcon icon={faClock} />
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-slate-900 dark:text-white truncate max-w-[200px]">
                                  {s.variant?.product?.name || 'Đồng hồ cao cấp'}
                                </p>
                                <p className="text-[10px] text-slate-600 dark:text-stone-400">
                                  Mặt: <span className="text-slate-600 dark:text-stone-300">{s.variant?.mauMatSo || 'Tiêu chuẩn'}</span>
                                  {s.variant?.mauNieng && <> • Niềng: <span className="text-[#9a741e] dark:text-[#d4af37]">{s.variant.mauNieng}</span></>}
                                  {s.variant?.mauDayDeo && <> • Dây: <span className="text-slate-600 dark:text-stone-300">{s.variant.mauDayDeo}</span></>}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {renderStatusBadge(s.status)}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-900 dark:text-stone-200 font-semibold block">
                              {s.warehouseStaff?.name || 'Thủ Kho'}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">
                              Mã NV: {s.warehouseStaff?.staffCode || 'KHO'}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-stone-300">
                            {s.warehouseConfirmedAt
                              ? new Date(s.warehouseConfirmedAt).toLocaleString('vi-VN')
                              : 'Vừa duyệt'}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderSerialPagination('avail')}
          </div>
        )}

        {/* TAB 3: TOÀN BỘ SERIAL TRONG KHO (ALL SERIALS) */}
        {activeTab === 'all' && (
          <div className="space-y-4">
            {/* Bộ lọc trạng thái */}
            <div className="luxury-card rounded-xl p-3 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FontAwesomeIcon icon={faFilter} className="text-slate-600 dark:text-stone-400 text-xs" />
                <span className="text-xs text-slate-600 dark:text-stone-300 font-medium">Lọc theo trạng thái:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-[#040806] text-slate-900 dark:text-stone-200 border border-slate-200 dark:border-white/[0.1] text-xs focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="available">Sẵn sàng mở bán (Available)</option>
                  <option value="pending_warehouse_check">Chờ kho kiểm tra (Pending)</option>
                  <option value="returned_to_warehouse">Hàng đổi trả đã nhập lại kho (Returned)</option>
                  <option value="defective">Hàng lỗi / Hỏng hóc</option>
                  <option value="missing_on_import">Thiếu hàng khi nhập</option>
                  <option value="sold">Đã xuất bán (Sold)</option>
                  <option value="reserved">Đang giữ chỗ (Reserved)</option>
                </select>
              </div>

              <div className="text-xs text-slate-600 dark:text-stone-400">
                Hiển thị: <strong className="text-slate-900 dark:text-white">{allSerials.length}</strong> kết quả
              </div>
            </div>

            {/* Bảng dữ liệu */}
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#040806] text-slate-600 dark:text-stone-400 border-b border-slate-200 dark:border-white/[0.06] text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3">Số Serial</th>
                    <th className="py-3 px-3">Mã SKU</th>
                    <th className="py-3 px-3">Mẫu Đồng Hồ</th>
                    <th className="py-3 px-3 text-center">Tình Trạng</th>
                    <th className="py-3 px-3 text-center">Trạng Thái Kho</th>
                    <th className="py-3 px-3">Thủ Kho Đã Xác Nhận</th>
                    <th className="py-3 px-3">Ghi Chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-600 dark:text-stone-400">
                        <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xl text-[#9a741e] dark:text-[#d4af37] mb-2" />
                        <p>Đang tải danh sách serial...</p>
                      </td>
                    </tr>
                  ) : allSerials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-stone-500 italic">
                        Không tìm thấy số Serial nào với bộ lọc này.
                      </td>
                    </tr>
                  ) : (
                    allSerials.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-3">
                          <span className="font-mono font-bold text-slate-900 dark:text-stone-200">
                            {s.serialNumber}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {s.variant?.sku || `VAR-${s.variantId}`}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="text-slate-600 dark:text-stone-300 font-medium">
                            {s.variant?.product?.name || 'Đồng hồ cao cấp'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {renderConditionBadge(s.itemCondition)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {renderStatusBadge(s.status)}
                        </td>
                        <td className="py-3 px-3">
                          {s.warehouseStaff ? (
                            <div>
                              <span className="text-slate-900 dark:text-stone-200 font-medium block">
                                {s.warehouseStaff.name} ({s.warehouseStaff.staffCode || 'KHO'})
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-stone-500 font-mono">
                                {s.warehouseConfirmedAt
                                  ? new Date(s.warehouseConfirmedAt).toLocaleString('vi-VN')
                                  : ''}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-500 dark:text-stone-500 italic">Chưa xác nhận</span>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-xs truncate text-slate-600 dark:text-stone-400">
                          {s.note || '---'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {renderSerialPagination('all')}
          </div>
        )}

        {/* TAB 4: DANH SÁCH YÊU CẦU XUẤT BÁN QUẦY POS */}
        {activeTab === 'pos_handovers' && (
          <div className="space-y-4 animate-fadeIn">
            <div className="luxury-card rounded-xl p-3.5 border border-amber-500/30 bg-amber-950/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center">
                  <FontAwesomeIcon icon={faTruckFast} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Yêu Cầu Xuất Hàng Ra Quầy Bán Lẻ POS ({posHandovers.length})
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400">
                    Thu ngân quầy Showroom đã yêu cầu lấy đồng hồ theo số Seri chỉ định từ kho Vault
                  </p>
                </div>
              </div>

              <button
                onClick={fetchData}
                className="px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-xs text-slate-600 dark:text-stone-300 flex items-center gap-1.5 cursor-pointer"
              >
                <FontAwesomeIcon icon={faRotateRight} className={loading ? 'fa-spin' : ''} />
                Làm Mới Yêu Cầu
              </button>
            </div>

            {posHandovers.length === 0 ? (
              <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-3 border border-dashed border-slate-200 dark:border-white/[0.1]">
                <FontAwesomeIcon icon={faCheck} className="text-3xl text-emerald-700 dark:text-emerald-400" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Hiện Chưa Có Yêu Cầu Xuất Hàng POS Nào Đang Chờ!</p>
                <p className="text-xs text-slate-600 dark:text-stone-400">
                  Khi thu ngân quầy tạo đơn và bấm &quot;Yêu Cầu Kho Đem Hàng Ra&quot;, danh sách sẽ xuất hiện tại đây ngay lập tức.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {posHandovers.map((item) => (
                  <div
                    key={item.id}
                    className="luxury-card rounded-xl p-4 border border-amber-500/30 bg-white dark:bg-[#09100c] space-y-3 shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-white/[0.06] pb-2.5">
                      <div>
                        <h5 className="font-semibold text-slate-900 dark:text-white text-xs line-clamp-1">
                          {item.variant?.product?.name || 'Đồng hồ cao cấp'}
                        </h5>
                        <p className="text-[10px] text-slate-600 dark:text-stone-400">
                          SKU: <span className="font-mono text-slate-600 dark:text-stone-300">{item.variant?.sku}</span>
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-semibold shrink-0 animate-pulse">
                        Chờ Mang Ra
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 dark:text-stone-400 text-[11px]">Mã Seri Đáy Máy:</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/30 text-[11px] tracking-wider">
                          {item.serialNumber}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-stone-400">Vị trí lưu kho:</span>
                        <span className="text-slate-900 dark:text-stone-200">{item.location || 'Kho chính - Tủ Vault'}</span>
                      </div>
                      {item.note && (
                        <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.04]">
                          {item.note}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => handleConfirmPosHandover(item.id, item.serialNumber)}
                      className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
                    >
                      <FontAwesomeIcon icon={faTruckFast} />
                      Xác Nhận Đã Mang Ra Quầy Showroom
                    </button>
                  </div>
                ))}
              </div>
            )}
            {posPendingReturns.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-rose-950/20 border border-rose-500/35">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 flex items-center justify-center text-base">
                      <FontAwesomeIcon icon={faRotateLeft} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Thu Hồi Máy Từ Quầy POS Về Kho ({posPendingReturns.length})
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                        Thu ngân đã bỏ chọn / trả lại máy do khách đổi mẫu tại quầy. Thủ kho nhận máy, kiểm tra số Seri và bấm xác nhận cất lại vào kho.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {posPendingReturns.map((item) => (
                    <div
                      key={item.id}
                      className="luxury-card rounded-xl p-4 border border-rose-500/35 bg-white dark:bg-[#09100c] space-y-3 shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-white/[0.06] pb-2.5">
                        <div>
                          <h5 className="font-semibold text-slate-900 dark:text-white text-xs line-clamp-1">
                            {item.variant?.product?.name || 'Đồng hồ cao cấp'}
                          </h5>
                          <p className="text-[10px] text-slate-600 dark:text-stone-400">
                            SKU: <span className="font-mono text-slate-600 dark:text-stone-300">{item.variant?.sku}</span>
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 font-semibold shrink-0">
                          Chờ Cất Kho
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-stone-400 text-[11px]">Mã Seri Cần Thu Hồi:</span>
                          <span className="font-mono font-bold text-rose-700 dark:text-rose-300 bg-rose-950/30 px-2 py-0.5 rounded border border-rose-500/30 text-[11px] tracking-wider">
                            {item.serialNumber}
                          </span>
                        </div>
                        {item.note && (
                          <p className="text-[10px] text-slate-600 dark:text-stone-400 italic pt-1 border-t border-slate-200 dark:border-white/[0.04]">
                            {item.note}
                          </p>
                        )}
                      </div>

                      <button
                        onClick={() => handleConfirmPosReturn(item.id, item.serialNumber)}
                        className="w-full py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
                      >
                        <FontAwesomeIcon icon={faCheck} />
                        Xác Nhận Đã Nhận &amp; Cất Vào Kho
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 5: ĐƠN CHỜ ĐÓNG GÓI NIÊM PHONG & XUẤT GHN EXPRESS (WAREHOUSE PACKING)
        ========================================================================= */}
        {activeTab === 'order_packing' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-purple-950/20 border border-purple-500/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 flex items-center justify-center text-lg">
                  <FontAwesomeIcon icon={faBox} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Quy Trình Kho Đóng Gói Niêm Phong & Xuất GHN Express
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                    Thủ kho đối chiếu số Seri máy vật lý từ tủ Vault ➔ Gắn mã Seri vào đơn ➔ Bấm xuất sang bưu cục GHN 1-chạm (Địa chỉ khách sẽ tự động đồng bộ)
                  </p>
                </div>
              </div>

              <button
                onClick={fetchData}
                className="px-3 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-xs text-slate-600 dark:text-stone-300 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <FontAwesomeIcon icon={faRotateRight} className={loading ? 'fa-spin' : ''} />
                Làm Mới Danh Sách
              </button>
            </div>

            {packingOrders.length === 0 ? (
              <div className="luxury-card rounded-xl p-12 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-3 border border-dashed border-slate-200 dark:border-white/[0.1]">
                <FontAwesomeIcon icon={faCheck} className="text-3xl text-emerald-700 dark:text-emerald-400" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Hiện Chưa Có Đơn Hàng Nào Cần Đóng Gói!</p>
                <p className="text-xs text-slate-600 dark:text-stone-400">
                  Khi Admin duyệt đơn và bấm &quot;Bắt Đầu Đóng Gói&quot;, đơn hàng sẽ xuất hiện tại đây để nhân viên kho kiểm định số Seri.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {packingOrders.map((order) => {
                  const isProcessing = loadingPackingAction === order.id;

                  return (
                    <div
                      key={order.id}
                      className="luxury-card rounded-2xl p-5 border border-purple-500/30 bg-white dark:bg-[#09100c] space-y-4 shadow-xl"
                    >
                      {/* Header card */}
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-white/[0.06] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#9a741e] dark:text-[#d4af37] text-sm">
                              #{order.orderCode}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                              Chờ Đóng Gói Niêm Phong
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-600 dark:text-stone-400">
                            Khởi tạo: {order.createdAt?.split('T')[0]} • Kênh:{' '}
                            <strong className="text-slate-600 dark:text-stone-300">
                              {order.banOnlineHoacOffline === 'online' ? 'Website Online' : 'Quầy Showroom'}
                            </strong>
                          </span>
                        </div>

                        <span className="font-mono font-bold text-slate-900 dark:text-white text-base">
                          {Number(order.tongTienDonHang || 0).toLocaleString('vi-VN')} ₫
                        </span>
                      </div>

                      {/* Địa chỉ phát hàng */}
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/[0.06] space-y-1 text-xs text-slate-600 dark:text-stone-300">
                        <div className="flex items-center gap-1.5 text-slate-600 dark:text-stone-400 font-semibold uppercase text-[10px]">
                          <FontAwesomeIcon icon={faLocationDot} className="text-[#9a741e] dark:text-[#d4af37]" />
                          Nơi Phát Hàng & Thu Hộ:
                        </div>
                        <div className="flex justify-between">
                          <span>Người nhận:</span>
                          <strong className="text-slate-900 dark:text-white">{order.address?.receiverName || order.user?.name || 'Khách Hàng'}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Số điện thoại:</span>
                          <strong className="font-mono text-slate-900 dark:text-stone-200">{order.address?.phone || order.user?.phone || '0964694715'}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Địa chỉ:</span>
                          <span className="text-slate-900 dark:text-stone-200 text-right max-w-[65%] truncate">
                            {order.address?.address || 'Showroom Tràng Tiền Plaza'}
                          </span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-white/[0.04] text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                          <span>Thu hộ COD:</span>
                          <strong>
                            {order.paymentMethod === 'cod' && order.paymentStatus !== 'paid'
                              ? Number(order.tongTienDonHang).toLocaleString('vi-VN') + ' ₫'
                              : '0 ₫ (Đã thanh toán trước)'}
                          </strong>
                        </div>
                      </div>

                      {/* Danh sách đồng hồ & chọn Seri */}
                      <div className="space-y-2 text-xs">
                        <span className="text-slate-600 dark:text-stone-400 uppercase text-[10px] font-semibold tracking-wider">
                          Đồng Hồ Trong Đơn & Số Seri Đáy Máy:
                        </span>

                        <div className="space-y-2">
                          {order.items?.map((item: any) => {
                            const availableList = availableSerialsByVariant[item.variantId] || [];
                            const qty = Math.max(1, Number(item.quantity || 1));

                            return (
                              <div
                                key={item.id}
                                className="p-3 rounded-xl bg-black/70 border border-slate-200 dark:border-white/[0.08] space-y-2"
                              >
                                <div className="flex justify-between items-start">
                                  <div>
                                    <div className="font-semibold text-slate-900 dark:text-white">
                                      {item.variant?.product?.name || `Sản phẩm #${item.variantId}`}
                                    </div>
                                    <div className="text-[10px] text-slate-600 dark:text-stone-400">
                                      {item.variant?.sku} • {item.variant?.color || item.variant?.mauMatSo || 'Bản Tiêu Chuẩn'} (x{qty})
                                    </div>
                                  </div>
                                </div>

                                {Array.from({ length: qty }).map((_, slotIdx) => {
                                  const slotKey = `${item.id}_${slotIdx}`;
                                  const assignedSerial = item.serials?.[slotIdx] || null;
                                  const isSlotConfirmed =
                                    assignedSerial &&
                                    (assignedSerial.status === 'sold' || assignedSerial.OrderItemSerial?.saleConfirmedReceived);
                                  const chosenId = selectedPackingSerials[slotKey] || (assignedSerial ? assignedSerial.id : '');

                                  return isSlotConfirmed ? (
                                    <div key={slotKey} className="pt-2 border-t border-slate-200 dark:border-white/[0.05] flex items-center justify-between">
                                      <span className="text-[11px] text-slate-600 dark:text-stone-300 flex items-center gap-1.5 shrink-0">
                                        <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                                        {qty > 1 ? `Chiếc #${slotIdx + 1}: ` : 'Số Seri Đáy Máy Niêm Phong:'}
                                      </span>
                                      <span className="px-2.5 py-1 rounded bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 font-mono text-xs font-bold flex items-center gap-1.5">
                                        <FontAwesomeIcon icon={faCheck} className="text-emerald-700 dark:text-emerald-400" />
                                        #{assignedSerial.serialNumber} (Đã niêm phong chuẩn)
                                      </span>
                                    </div>
                                  ) : (
                                    <div key={slotKey} className="pt-2 border-t border-slate-200 dark:border-white/[0.05] space-y-2">
                                      {assignedSerial && (
                                        <div className="flex items-center justify-between p-2 rounded-lg bg-purple-950/30 border border-purple-500/30 text-xs">
                                          <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
                                            <FontAwesomeIcon icon={faBarcode} className="text-[#9a741e] dark:text-[#d4af37]" />
                                            <span>🎯 {qty > 1 ? `Chiếc #${slotIdx + 1} chỉ định:` : 'Seri hệ thống chỉ định:'}</span>
                                            <strong className="font-mono text-slate-900 dark:text-white bg-purple-900/60 px-2 py-0.5 rounded border border-purple-500/40">
                                              #{assignedSerial.serialNumber}
                                            </strong>
                                          </div>
                                          <span className="text-[10px] text-slate-600 dark:text-stone-400">
                                            Vị trí: {assignedSerial.location === 'showroom' ? 'Showroom' : 'Tủ Vault'}
                                          </span>
                                        </div>
                                      )}

                                      <div className="flex items-center justify-between gap-2">
                                        <label className="text-[11px] text-slate-600 dark:text-stone-300 flex items-center gap-1.5 shrink-0">
                                          {qty > 1 ? `Chiếc #${slotIdx + 1} (${assignedSerial ? 'Đối chiếu' : 'Chọn Seri'}):` : assignedSerial ? 'Thủ kho đối chiếu nắp lưng máy:' : 'Chọn mã số Seri máy:'}
                                        </label>

                                        <select
                                          value={chosenId}
                                          onChange={(e) =>
                                            setSelectedPackingSerials({
                                              ...selectedPackingSerials,
                                              [slotKey]: Number(e.target.value),
                                            })
                                          }
                                          className="px-2.5 py-1.5 rounded-lg bg-black/90 border border-slate-200 dark:border-white/[0.15] text-white font-mono text-xs focus:outline-none focus:border-[#d4af37] w-56"
                                        >
                                          {assignedSerial && (
                                            <option value={assignedSerial.id}>
                                              ✓ Khớp Seri: #{assignedSerial.serialNumber}
                                            </option>
                                          )}
                                          {!assignedSerial && <option value="">-- Chọn Seri Từ Vault --</option>}
                                          {availableList.filter((s: any) => !assignedSerial || s.id !== assignedSerial.id).map((s: any) => (
                                            <option key={s.id} value={s.id}>
                                              {assignedSerial ? 'Đổi sang: ' : ''}#{s.serialNumber} ({s.location === 'showroom' ? 'Showroom' : 'Tủ Vault'})
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Action buttons */}
                      {(() => {
                        const isAllConfirmed = Boolean(
                          order.items &&
                          order.items.length > 0 &&
                          order.items.every((itm: any) => {
                            const qty = Math.max(1, Number(itm.quantity || 1));
                            if (!Array.isArray(itm.serials) || itm.serials.length < qty) return false;
                            return itm.serials.slice(0, qty).every(
                              (s: any) => s && (s.status === 'sold' || s.OrderItemSerial?.saleConfirmedReceived)
                            );
                          })
                        );

                        return (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => handleWarehousePackOrder(order.id)}
                              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 ${
                                isAllConfirmed
                                  ? 'bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                                  : 'bg-purple-600/30 hover:bg-purple-600/40 text-purple-200 border border-purple-500/40'
                              }`}
                            >
                              <FontAwesomeIcon icon={isProcessing ? faSpinner : faCheck} className={isProcessing ? 'animate-spin' : ''} />
                              <span>{isAllConfirmed ? '✓ Đã Xác Nhận Seri (Cập Nhật Lại)' : '1. Xác Nhận Đã Chọn Đúng Seri'}</span>
                            </button>

                            {/* CHỈ XUẤT HIỆN NÚT XUẤT SANG GHN KHI ĐÃ XÁC NHẬN ĐÚNG SERI */}
                            {isAllConfirmed ? (
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleWarehouseDispatchGHN(order.id)}
                                className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-900 dark:text-white font-bold text-xs flex items-center gap-1.5 shadow-lg transition-all cursor-pointer disabled:opacity-40 animate-fadeIn"
                              >
                                <FontAwesomeIcon icon={isProcessing ? faSpinner : faTruckFast} className={isProcessing ? 'animate-spin' : ''} />
                                <span>2. 🚀 Xuất Sang GHN Express</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-500/30 flex items-center gap-1.5">
                                <FontAwesomeIcon icon={faLock} className="text-amber-700 dark:text-amber-400 text-xs" />
                                Chờ xác nhận Seri để mở khóa GHN
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 6: HÀNG ĐỔI TRẢ THU HỒI VỀ KHO (returned_to_warehouse + pre_owned)
        ========================================================================= */}
        {activeTab === 'returned_pre_owned' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Banner thông tin */}
            <div className="luxury-card rounded-xl p-4 border border-orange-500/25 bg-orange-950/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-300 border border-orange-500/35 flex items-center justify-center shrink-0">
                  <FontAwesomeIcon icon={faRotateLeft} />
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                    Kho Hàng Đổi Trả Đã Thu Hồi (Returned To Warehouse • Pre-owned)
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                    Chọn các số Serial đổi trả (status: <span className="font-mono text-orange-300">returned_to_warehouse</span>, tình trạng: <span className="font-mono text-amber-700 dark:text-amber-300">pre_owned</span>) để phân hạng (Hàng 99%, 98%, 90%...) và đặt giá mở bán riêng theo từng phiên bản gốc.
                  </p>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedReturnedIds.length === 0 || submittingAction}
                    onClick={() => {
                      const chosen = returnedPreOwnedSerials.filter((s) =>
                        selectedReturnedIds.includes(s.id)
                      );
                      openResaleModalForSerials(chosen);
                    }}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black font-semibold text-xs flex items-center gap-2 shadow-md disabled:opacity-40 transition-all cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faTags} className="text-xs" />
                    <span>Thêm Vào Mục Hàng Cũ ({selectedReturnedIds.length})</span>
                  </button>
                </div>
              )}
            </div>

            {/* Bảng danh sách Serial Đổi Trả Chờ Đưa Lên Kệ */}
            {loading ? (
              <div className="luxury-card rounded-xl p-10 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-2 border border-slate-200 dark:border-white/[0.08]">
                <FontAwesomeIcon icon={faSpinner} className="fa-spin text-2xl text-[#9a741e] dark:text-[#d4af37]" />
                <p className="text-xs">Đang tải danh sách hàng đổi trả từ kho...</p>
              </div>
            ) : returnedPreOwnedSerials.length === 0 ? (
              <div className="luxury-card rounded-xl p-10 text-center text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-2 border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
                <FontAwesomeIcon icon={faCheck} className="text-2xl text-emerald-700 dark:text-emerald-400" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">Không còn đồng hồ đổi trả nào chờ phân loại!</p>
                <p className="text-xs text-slate-600 dark:text-stone-400">
                  Tất cả sản phẩm đổi trả đã được phân hạng hoặc hiện chưa có phiếu đổi/trả mới hoàn tất về kho.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#040806] text-slate-600 dark:text-stone-400 border-b border-slate-200 dark:border-white/[0.06] text-[11px] uppercase tracking-wider">
                    <tr>
                      {isAdmin && (
                        <th className="py-3 px-3 w-10 text-center">
                          <FontAwesomeIcon icon={faLayerGroup} className="text-slate-500 dark:text-stone-500 text-xs" />
                        </th>
                      )}
                      <th className="py-3 px-3">Số Serial</th>
                      <th className="py-3 px-3">Mã SKU Gốc</th>
                      <th className="py-3 px-3">Mẫu Đồng Hồ & Phiên Bản</th>
                      <th className="py-3 px-3 text-right">Giá Gốc (Mới 100%)</th>
                      <th className="py-3 px-3 text-center">Tình Trạng</th>
                      <th className="py-3 px-3 text-center">Trạng Thái Kho</th>
                      {isAdmin && <th className="py-3 px-3 text-right">Thao Tác Admin</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                    {returnedPreOwnedSerials.map((s) => {
                      const isChecked = selectedReturnedIds.includes(s.id);
                      const baseSku = s.variant?.parentVariant?.sku || s.variant?.sku || `VAR-${s.variantId}`;
                      const basePrice = Number(s.variant?.parentVariant?.price || s.variant?.price || 0);
                      return (
                        <tr
                          key={s.id}
                          className={`transition-colors ${isChecked ? 'bg-[#d4af37]/5' : 'hover:bg-white/[0.02]'}`}
                        >
                          {isAdmin && (
                            <td className="py-3 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleSelectReturned(s.id)}
                                className="w-4 h-4 rounded border-stone-600 text-[#9a741e] dark:text-[#d4af37] focus:ring-0 bg-[#040806]"
                              />
                            </td>
                          )}
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <FontAwesomeIcon icon={faBarcode} className="text-orange-400 text-xs" />
                              <span className="font-mono font-semibold text-amber-200 text-sm tracking-wide">
                                {s.serialNumber}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {baseSku}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-[#040806] border border-slate-200 dark:border-white/[0.08] overflow-hidden shrink-0">
                                {s.variant?.product?.imageUrl ? (
                                  <img
                                    src={s.variant.product.imageUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-stone-600">
                                    <FontAwesomeIcon icon={faClock} />
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-slate-900 dark:text-white truncate max-w-[220px]">
                                  {s.variant?.product?.name || 'Đồng hồ cao cấp'}
                                </p>
                                <p className="text-[10px] text-slate-600 dark:text-stone-400 mt-0.5">
                                  Mặt: <span className="text-slate-600 dark:text-stone-300">{s.variant?.mauMatSo || 'Tiêu chuẩn'}</span>
                                  {s.variant?.mauNieng && (
                                    <> • Niềng: <span className="text-[#9a741e] dark:text-[#d4af37]">{s.variant.mauNieng}</span></>
                                  )}
                                  {s.variant?.mauDayDeo && (
                                    <> • Dây: <span className="text-slate-600 dark:text-stone-300">{s.variant.mauDayDeo}</span></>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-stone-300">
                            {basePrice.toLocaleString('vi-VN')} ₫
                          </td>
                          <td className="py-3 px-3 text-center">
                            {renderConditionBadge(s.itemCondition)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {renderStatusBadge(s.status)}
                          </td>
                          {isAdmin && (
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => openResaleModalForSerials([s])}
                                className="px-3 py-1.5 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <FontAwesomeIcon icon={faTags} className="text-[10px]" />
                                <span>Thêm vào Hàng 99/98/90</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Danh sách các mục Hàng Đổi Trả Đang Mở Bán & Chỉnh Giá */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon icon={faTags} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                    Danh Sách Mục Hàng Cũ / Đổi Trả Đã Tạo ({resaleVariants.length} Mục)
                  </h4>
                </div>
                <span className="text-[11px] text-slate-600 dark:text-stone-400">
                  Admin có thể chỉnh trực tiếp giá bán cho từng phân hạng hàng cũ tại đây
                </span>
              </div>

              {resaleVariants.length === 0 ? (
                <div className="rounded-xl p-6 text-center text-slate-500 dark:text-stone-500 text-xs border border-slate-200 dark:border-white/[0.06] bg-[#F3F0E9] dark:bg-[#070e0a]">
                  Chưa có mục hàng đổi trả (99% / 98% / 90%) nào được tạo. Hãy chọn Serial ở bảng trên để thêm mới.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/[0.08] bg-[#F3F0E9] dark:bg-[#070e0a]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#040806] text-slate-600 dark:text-stone-400 border-b border-slate-200 dark:border-white/[0.06] text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-3">SKU Hàng Cũ</th>
                        <th className="py-3 px-3">Sản Phẩm & SKU Gốc</th>
                        <th className="py-3 px-3 text-center">Phân Hạng</th>
                        <th className="py-3 px-3 text-right">Giá Hàng Mới</th>
                        <th className="py-3 px-3 text-right">Giá Bán Hàng Cũ</th>
                        <th className="py-3 px-3 text-center">Tồn Kho Sẵn Bán</th>
                        <th className="py-3 px-3">Danh Sách Serial Đang Gắn</th>
                        {isAdmin && <th className="py-3 px-3 text-right">Chỉnh Giá</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                      {resaleVariants.map((rv) => {
                        const availableSerials = Array.isArray(rv.serialNumbers)
                          ? rv.serialNumbers.filter((sn: any) => sn.status === 'available')
                          : [];
                        const origPrice = Number(rv.parentVariant?.price || 0);
                        const resalePrice = Number(rv.price || 0);
                        return (
                          <tr key={rv.id} className="hover:bg-slate-100 dark:hover:bg-white/[0.02]">
                            <td className="py-3 px-3 font-mono font-semibold text-orange-300">
                              {rv.sku}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-900 dark:text-white truncate max-w-[210px]">
                                {rv.product?.name || 'Đồng hồ'}
                              </p>
                              <p className="text-[10px] text-slate-600 dark:text-stone-400 font-mono">
                                Gốc: {rv.parentVariant?.sku || '---'} • {rv.mauMatSo || 'Tiêu chuẩn'}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-orange-500/20 text-orange-300 border border-orange-500/35">
                                Hàng {rv.conditionGrade || 'Cũ'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-slate-500 dark:text-stone-500 line-through">
                              {origPrice > 0 ? `${origPrice.toLocaleString('vi-VN')} ₫` : '---'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-[#9a741e] dark:text-[#d4af37]">
                              {resalePrice.toLocaleString('vi-VN')} ₫
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                                  availableSerials.length > 0
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-stone-500/15 text-stone-400 border border-stone-500/30'
                                }`}
                              >
                                {availableSerials.length} sẵn bán
                              </span>
                            </td>
                            <td className="py-3 px-3 max-w-[220px]">
                              {Array.isArray(rv.serialNumbers) && rv.serialNumbers.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {rv.serialNumbers.map((sn: any) => (
                                    <span
                                      key={sn.id}
                                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                                        sn.status === 'available'
                                          ? 'bg-emerald-950/50 text-emerald-300 border-emerald-500/30'
                                          : 'bg-stone-900 text-stone-400 border-white/[0.06]'
                                      }`}
                                    >
                                      {sn.serialNumber}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-500 dark:text-stone-500 italic">Trống</span>
                              )}
                            </td>
                            {isAdmin && (
                              <td className="py-3 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingResaleVariant(rv);
                                    setEditResalePriceForm({
                                      price: String(Math.round(Number(rv.price || 0))),
                                      conditionGrade: rv.conditionGrade || '',
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 text-slate-900 dark:text-stone-200 hover:text-[#d4af37] border border-slate-200 dark:border-white/[0.08] hover:border-[#d4af37]/40 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <FontAwesomeIcon icon={faPenToSquare} className="text-[10px]" />
                                  <span>Chỉnh Giá</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODAL: Đưa Hàng Đổi Trả Vào Mục Hàng 99% / 98% / 90% & Cài Giá */}
        {resaleTargetSerials.length > 0 && (() => {
          const sample = resaleTargetSerials[0];
          const baseVariantId = Number(sample.variant?.parentVariantId || sample.variantId);
          const baseSku = sample.variant?.parentVariant?.sku || sample.variant?.sku || `VAR-${sample.variantId}`;
          const basePrice = Number(sample.variant?.parentVariant?.price || sample.variant?.price || 0);
          const activeGrade =
            resaleForm.conditionGrade === 'custom'
              ? resaleForm.customGrade.trim()
              : resaleForm.conditionGrade;

          const selectPresetGrade = (grade: string) => {
            const matchedExisting = resaleVariants.find(
              (rv) => Number(rv.parentVariantId) === baseVariantId && rv.conditionGrade === grade
            );
            const defaultFactor =
              grade === '99%' ? 0.9 : grade === '98%' ? 0.85 : grade === '95%' ? 0.8 : 0.72;
            const autoPrice = matchedExisting
              ? String(Math.round(Number(matchedExisting.price)))
              : basePrice > 0
              ? String(Math.round(basePrice * defaultFactor))
              : resaleForm.resalePrice;

            setResaleForm((prev) => ({
              ...prev,
              conditionGrade: grade,
              resalePrice: autoPrice,
              itemCondition: grade === '99%' ? 'like_new' : 'pre_owned',
            }));
          };

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
              <div className="luxury-card rounded-2xl w-full max-w-lg border border-[#d4af37]/30 bg-[#F3F0E9] dark:bg-[#070e0a] shadow-2xl p-6 text-slate-900 dark:text-stone-200 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
                      <FontAwesomeIcon icon={faTags} className="text-base" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        Phân Loại & Mở Bán Hàng Đổi Trả
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-stone-400">
                        Tạo nút lựa chọn Hàng 99% / 98% / 90% dưới phiên bản {baseSku}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResaleTargetSerials([])}
                    className="p-2 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faXmark} className="text-sm" />
                  </button>
                </div>

                <form onSubmit={handleSubmitResaleAssign} className="py-4 space-y-4">
                  {/* Thông tin Serial đang chọn */}
                  <div className="p-3.5 rounded-xl bg-[#030604] border border-slate-200 dark:border-white/[0.06] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-stone-400">Sản phẩm:</span>
                      <span className="text-slate-900 dark:text-white font-medium text-right">
                        {sample.variant?.product?.name || 'Đồng hồ cao cấp'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-stone-400">Phiên bản gốc:</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">{baseSku}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-stone-400">Giá niêm yết mới 100%:</span>
                      <span className="font-mono text-slate-600 dark:text-stone-300">
                        {basePrice.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200 dark:border-white/[0.05] flex flex-wrap gap-1.5 items-center">
                      <span className="text-slate-600 dark:text-stone-400 text-[11px] mr-1">
                        Serial ({resaleTargetSerials.length}):
                      </span>
                      {resaleTargetSerials.map((sn) => (
                        <span
                          key={sn.id}
                          className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 font-mono text-[11px] text-amber-200"
                        >
                          {sn.serialNumber}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Chọn phân hạng 99% / 98% / 90% hoặc tự nhập */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-2">
                      1. Chọn Phân Hạng Hàng Đổi Trả (Sẽ hiển thị nút cho khách chọn)
                    </label>
                    <div className="grid grid-cols-5 gap-2">
                      {['99%', '98%', '95%', '90%'].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => selectPresetGrade(g)}
                          className={`py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            resaleForm.conditionGrade === g
                              ? 'bg-[#d4af37]/20 text-[#d4af37] border-[#d4af37]'
                              : 'bg-[#030604] text-stone-300 border-white/[0.08] hover:border-white/[0.2]'
                          }`}
                        >
                          Hàng {g}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setResaleForm((prev) => ({ ...prev, conditionGrade: 'custom' }))
                        }
                        className={`py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                          resaleForm.conditionGrade === 'custom'
                            ? 'bg-[#d4af37]/20 text-[#d4af37] border-[#d4af37]'
                            : 'bg-[#030604] text-stone-300 border-white/[0.08] hover:border-white/[0.2]'
                        }`}
                      >
                        Tự nhập
                      </button>
                    </div>

                    {resaleForm.conditionGrade === 'custom' && (
                      <input
                        type="text"
                        value={resaleForm.customGrade}
                        onChange={(e) =>
                          setResaleForm((prev) => ({ ...prev, customGrade: e.target.value }))
                        }
                        placeholder="Nhập mức độ mới (VD: 97%, 96%, Lướt 99%...)"
                        className="mt-2 w-full px-3 py-2 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                      />
                    )}
                  </div>

                  {/* Giá bán lại Admin set */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1.5">
                      2. Giá Bán Cho Mục Hàng {activeGrade || 'Cũ'} (VNĐ) <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={resaleForm.resalePrice}
                      onChange={(e) =>
                        setResaleForm((prev) => ({ ...prev, resalePrice: e.target.value }))
                      }
                      placeholder="Nhập giá bán (VD: 7500000)"
                      className="w-full px-3 py-2.5 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.12] text-sm font-mono font-semibold text-[#9a741e] dark:text-[#d4af37] focus:outline-none focus:border-[#d4af37]"
                    />
                    {basePrice > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className="text-[10px] text-slate-600 dark:text-stone-400 mr-1">Gợi ý giảm nhanh:</span>
                        {[5, 10, 15, 20, 30].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              setResaleForm((prev) => ({
                                ...prev,
                                resalePrice: String(Math.round(basePrice * (1 - pct / 100))),
                              }))
                            }
                            className="px-2 py-1 rounded bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-[#d4af37]/15 text-[10px] font-mono text-slate-600 dark:text-stone-300 hover:text-[#d4af37] border border-slate-200 dark:border-white/[0.08] cursor-pointer"
                          >
                            -{pct}% ({Math.round(basePrice * (1 - pct / 100)).toLocaleString('vi-VN')}đ)
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Phân loại itemCondition trên Serial */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1.5">
                      3. Tình Trạng Serial Lưu Kho
                    </label>
                    <select
                      value={resaleForm.itemCondition}
                      onChange={(e) =>
                        setResaleForm((prev) => ({
                          ...prev,
                          itemCondition: e.target.value as 'like_new' | 'pre_owned',
                        }))
                      }
                      className="w-full px-3 py-2 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="like_new">Like New (Hàng lướt đẹp như mới - VD 99%)</option>
                      <option value="pre_owned">Pre-owned (Hàng đã qua sử dụng - VD 98% / 90%)</option>
                    </select>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setResaleTargetSerials([])}
                      className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs transition-colors cursor-pointer"
                    >
                      Hủy Bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={submittingAction}
                      className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {submittingAction ? (
                        <>
                          <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xs" />
                          Đang Lưu...
                        </>
                      ) : (
                        <>
                          <FontAwesomeIcon icon={faCheck} className="text-xs" />
                          Xác Nhận Mở Bán Hàng {activeGrade || 'Cũ'}
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

        {/* MODAL: Admin Chỉnh Giá Cho Mục Hàng Cũ / Đổi Trả */}
        {editingResaleVariant && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
            <div className="luxury-card rounded-2xl w-full max-w-md border border-[#d4af37]/30 bg-[#F3F0E9] dark:bg-[#070e0a] shadow-2xl p-6 text-slate-900 dark:text-stone-200">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/30 flex items-center justify-center text-[#9a741e] dark:text-[#d4af37]">
                    <FontAwesomeIcon icon={faPenToSquare} className="text-base" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">Chỉnh Giá Hàng Đổi Trả</h3>
                    <p className="text-xs font-mono text-orange-300">{editingResaleVariant.sku}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingResaleVariant(null)}
                  className="p-2 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm" />
                </button>
              </div>

              <form onSubmit={handleSubmitEditResalePrice} className="py-4 space-y-4">
                <div className="p-3 rounded-xl bg-[#030604] border border-slate-200 dark:border-white/[0.06] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-stone-400">Sản phẩm:</span>
                    <span className="text-slate-900 dark:text-white font-medium">{editingResaleVariant.product?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-stone-400">SKU gốc:</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">
                      {editingResaleVariant.parentVariant?.sku || '---'}
                    </span>
                  </div>
                  {editingResaleVariant.parentVariant?.price && (
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-stone-400">Giá mới 100%:</span>
                      <span className="font-mono text-slate-600 dark:text-stone-300">
                        {Number(editingResaleVariant.parentVariant.price).toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Nhãn Phân Hạng (VD: 99%, 98%, 90%)
                  </label>
                  <input
                    type="text"
                    value={editResalePriceForm.conditionGrade}
                    onChange={(e) =>
                      setEditResalePriceForm((prev) => ({
                        ...prev,
                        conditionGrade: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Giá Bán Mới (VNĐ) <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={editResalePriceForm.price}
                    onChange={(e) =>
                      setEditResalePriceForm((prev) => ({ ...prev, price: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.12] text-sm font-mono font-semibold text-[#9a741e] dark:text-[#d4af37] focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingResaleVariant(null)}
                    className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs transition-colors cursor-pointer"
                  >
                    Hủy Bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f28] hover:from-[#e5c158] hover:to-[#c49f32] text-black text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {submittingAction ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xs" />
                        Đang Cập Nhật...
                      </>
                    ) : (
                      <>
                        <FontAwesomeIcon icon={faCheck} className="text-xs" />
                        Lưu Giá Mới
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: Báo Cáo Sai Lệch / Hàng Hỏng (Discrepancy) */}
        {reportingSerial && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
            <div className="luxury-card rounded-2xl w-full max-w-md border border-red-500/40 bg-[#F3F0E9] dark:bg-[#070e0a] shadow-2xl p-6 text-slate-900 dark:text-stone-200">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
                    <FontAwesomeIcon icon={faTriangleExclamation} className="text-base" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Báo Cáo Sai Lệch Hàng Hóa</h3>
                    <p className="text-xs text-slate-600 dark:text-stone-400">Ghi nhận tình trạng thực tế tại kho</p>
                  </div>
                </div>
                <button
                  onClick={() => setReportingSerial(null)}
                  className="p-2 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm" />
                </button>
              </div>

              <form onSubmit={handleSubmitDiscrepancy} className="py-4 space-y-4">
                <div className="p-3 rounded-lg bg-[#030604] border border-slate-200 dark:border-white/[0.06] text-xs space-y-1">
                  <div>
                    Số Serial:{' '}
                    <strong className="font-mono text-amber-200">{reportingSerial.serialNumber}</strong>
                  </div>
                  <div>
                    Mã SKU:{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {reportingSerial.variant?.sku}
                    </strong>
                  </div>
                  <div>
                    Mẫu đồng hồ:{' '}
                    <span className="text-slate-900 dark:text-white">{reportingSerial.variant?.product?.name}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Trạng Thái Sai Lệch Phát Hiện <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={discrepancyForm.status}
                    onChange={(e) =>
                      setDiscrepancyForm((prev) => ({
                        ...prev,
                        status: e.target.value as any,
                      }))
                    }
                    className="w-full px-3 py-2 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-red-400"
                  >
                    <option value="missing_on_import">
                      Thiếu Hàng Khi Nhập (Trong file có nhưng thực tế không thấy chiếc này)
                    </option>
                    <option value="defective">
                      Hàng Lỗi / Hỏng Hóc (Trầy xước mặt kính, niềng móp méo, máy không chạy)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1">
                    Ghi Chú Chi Tiết Lý Do / Tình Trạng Lô Hàng
                  </label>
                  <textarea
                    rows={3}
                    value={discrepancyForm.note}
                    onChange={(e) =>
                      setDiscrepancyForm((prev) => ({ ...prev, note: e.target.value }))
                    }
                    placeholder="VD: Mở kiện hàng thấy thiếu 1 hộp; hoặc phát hiện mặt kính sapphire bị xước dăm khi soi kính lúp..."
                    className="w-full px-3 py-2 bg-[#030604] rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-stone-200 focus:outline-none focus:border-red-400 resize-none"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setReportingSerial(null)}
                    className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs transition-colors cursor-pointer"
                  >
                    Hủy Bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {submittingAction ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xs" />
                        Đang Lưu Báo Cáo...
                      </>
                    ) : (
                      <>
                        <FontAwesomeIcon icon={faTriangleExclamation} className="text-xs" />
                        Xác Nhận Báo Sai Lệch
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: Nhập Serial Bằng File Excel (Dành Riêng Cho Quản Trị Viên) */}
        {isAdmin && showSerialImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
            <div className="luxury-card rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto border border-[#d4af37]/40 bg-[#F3F0E9] dark:bg-[#070e0a] shadow-2xl p-6 text-slate-900 dark:text-stone-200">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                    <FontAwesomeIcon icon={faFileExcel} className="text-base" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Nhập Serial Bằng File Excel</h3>
                    <p className="text-xs text-slate-600 dark:text-stone-400">Luồng đồng bộ: Admin đẩy file -&gt; Chuyển giao kho kiểm tra</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowSerialImportModal(false);
                    setExcelFile(null);
                    setImportResult(null);
                  }}
                  className="p-2 rounded-lg text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm" />
                </button>
              </div>

              {/* Hướng dẫn quy trình 3 bước */}
              <div className="mt-4 p-3.5 rounded-xl bg-[#030604] border border-slate-200 dark:border-white/[0.06] space-y-2">
                <span className="text-[11px] font-semibold text-[#9a741e] dark:text-[#d4af37] uppercase tracking-wider flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faCircleInfo} className="text-xs" />
                  Quy Trình Quản Lý Serial Hàng Mới
                </span>
                <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-600 dark:text-stone-400">
                  <div className="p-2 rounded bg-[#F3F0E9] dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.04]">
                    <strong className="text-slate-600 dark:text-stone-300 block mb-0.5">1. Admin tạo SKU</strong>
                    Tạo mẫu và các mã biến thể SKU đồng hồ trước trên hệ thống.
                  </div>
                  <div className="p-2 rounded bg-[#d4af37]/10 border border-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37]">
                    <strong className="text-amber-200 block mb-0.5">2. Tải File Excel</strong>
                    Admin upload file ghép SKU và số Serial. Trạng thái: Chờ kiểm kho.
                  </div>
                  <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300">
                    <strong className="text-emerald-200 block mb-0.5">3. Kho Xác Nhận</strong>
                    Nhân viên kho đối chiếu hàng thực tế &amp; xác nhận mở bán (Available).
                  </div>
                </div>
              </div>

              {/* Tải file mẫu */}
              <div className="mt-4 p-3.5 rounded-xl bg-[#F3F0E9] dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">Chưa có file mẫu Excel?</h4>
                  <p className="text-[11px] text-slate-600 dark:text-stone-400 mt-0.5">
                    Tải file mẫu chuẩn đã điền sẵn danh sách SKU đang có trong hệ thống
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3 py-2 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/35 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <FontAwesomeIcon icon={faDownload} className="text-xs" />
                  Tải File Mẫu (.xlsx)
                </button>
              </div>

              {/* Form Upload */}
              <form onSubmit={handleImportSerialsExcel} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-stone-300 mb-1.5">
                    Chọn File Excel Danh Sách Serial (.xlsx, .xls, .csv) <span className="text-red-400">*</span>
                  </label>
                  <div
                    onClick={() => excelInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${excelFile
                      ? 'border-emerald-500/60 bg-emerald-500/5 text-emerald-300'
                      : 'border-white/[0.12] hover:border-[#d4af37]/50 bg-[#040806] text-stone-400 hover:text-stone-200'
                      }`}
                  >
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setExcelFile(file);
                        setImportResult(null);
                      }}
                      className="hidden"
                    />
                    <FontAwesomeIcon
                      icon={excelFile ? faCircleCheck : faCloudArrowUp}
                      className={`text-3xl mb-2 ${excelFile ? 'text-emerald-400' : 'text-[#d4af37]'}`}
                    />
                    {excelFile ? (
                      <div>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{excelFile.name}</p>
                        <p className="text-[10px] text-slate-600 dark:text-stone-400 mt-0.5">
                          Kích thước: {(excelFile.size / 1024).toFixed(1)} KB • Bấm để chọn file khác
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-medium">Bấm vào đây để chọn file Excel từ máy tính</p>
                        <p className="text-[10px] text-slate-500 dark:text-stone-500 mt-1">Định dạng hỗ trợ: .xlsx, .xls, .csv</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Kết quả sau khi upload */}
                {importResult && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs space-y-2 animate-fadeIn">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <FontAwesomeIcon icon={faCheckDouble} className="text-sm" />
                      <span>Nhập Dữ Liệu Thành Công!</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                      <div className="p-2 rounded bg-black/30 border border-slate-200 dark:border-white/[0.04]">
                        <span className="text-slate-600 dark:text-stone-400 block text-[10px]">Tổng đọc được:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">{importResult.totalRows || 0}</span>
                      </div>
                      <div className="p-2 rounded bg-black/30 border border-slate-200 dark:border-white/[0.04]">
                        <span className="text-slate-600 dark:text-stone-400 block text-[10px]">Thành công (Chờ kho):</span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">+{importResult.successCount || 0}</span>
                      </div>
                      <div className="p-2 rounded bg-black/30 border border-slate-200 dark:border-white/[0.04]">
                        <span className="text-slate-600 dark:text-stone-400 block text-[10px]">Bỏ qua / Lỗi:</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">{importResult.failedCount || 0}</span>
                      </div>
                      <div className="p-2 rounded bg-black/30 border border-slate-200 dark:border-white/[0.04]">
                        <span className="text-slate-600 dark:text-stone-400 block text-[10px]">Trạng thái:</span>
                        <span className="font-mono font-bold text-sky-400 text-xs">Chờ kiểm tra</span>
                      </div>
                    </div>
                    {importResult.errors && importResult.errors.length > 0 && (
                      <div className="mt-2 p-2 rounded bg-red-950/40 border border-red-500/30 text-[11px] text-red-300 space-y-1 max-h-32 overflow-y-auto font-mono">
                        {importResult.errors.map((err: any, idx: number) => (
                          <div key={idx}>Dòng {err.line}: {err.error}</div>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-600 dark:text-stone-300 pt-1 leading-relaxed">
                      Toàn bộ số Serial trên đã được chuyển sang trạng thái{' '}
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono font-semibold">
                        pending_warehouse_check (Chờ kiểm kho)
                      </span>
                      . Nhân viên kho tiến hành mở hộp đối chiếu tại tab <strong>1. Chờ Kiểm Tra</strong> để duyệt mở bán.
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSerialImportModal(false);
                      setExcelFile(null);
                      setImportResult(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.05] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs transition-colors cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={!excelFile || importingExcel}
                    className="px-5 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-medium flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {importingExcel ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} className="fa-spin text-xs" />
                        Đang Xử Lý File Excel...
                      </>
                    ) : (
                      <>
                        <FontAwesomeIcon icon={faCloudArrowUp} className="text-xs" />
                        Tải Lên Hệ Thống
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}


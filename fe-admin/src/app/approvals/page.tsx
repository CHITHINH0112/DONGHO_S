'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AdminShell from '@/components/layout/AdminShell';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faFileCircleCheck,
  faShieldHalved,
  faCheck,
  faXmark,
  faClock,
  faUserTie,
  faCircleExclamation,
  faPlus,
  faRotate,
  faFilter,
  faReceipt,
  faPercent,
  faBoxesStacked,
  faArrowRight,
  faDatabase,
} from '@fortawesome/free-solid-svg-icons';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { hasPermission } from '@/utils/permissions';
import { apiClient } from '@/lib/axios';

export interface RealApprovalRequest {
  id: number;
  requestType: 'cancel_order' | 'excess_discount' | 'refund_exchange' | 'inventory_discrepancy' | 'import_serial';
  idBangLienQuan: string;
  nguoiYeuCau: number;
  nguoiPheDuyet: number | null;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  thoiDiemTao: string;
  thoiDiemPheDuyet: string | null;
  requester?: {
    id: number;
    staffCode: string;
    name: string;
    position?: string;
  };
  approver?: {
    id: number;
    staffCode: string;
    name: string;
    position?: string;
  };
}

export interface RealAuditLog {
  id: number;
  actor_type?: 'admin' | 'user' | 'system';
  actorType?: 'admin' | 'user' | 'system';
  Id_Doi_Tuong_Thuc_Hien?: number | null;
  idDoiTuongThucHien?: number | null;
  action: 'insert' | 'update' | 'delete' | 'other';
  Bang_Bi_Thao_Tac?: string;
  bangBiThaoTac?: string;
  Id_Dong_Du_Lieu_Bi_Thay_Doi?: string | null;
  idDongDuLieuBiThayDoi?: string | null;
  old_values?: any;
  new_values?: any;
  ip_address?: string | null;
  note: string | null;
  created_at?: string;
  createdAt?: string;
  actorName?: string;
  actorStaffCode?: string;
}

const AUDIT_TABS = [
  { key: 'all', label: 'Tất cả', icon: faDatabase },
  { key: 'shifts', label: 'Ca trực & Quỹ', icon: faReceipt },
  { key: 'orders', label: 'Đơn hàng & POS', icon: faBoxesStacked },
  { key: 'returns', label: 'Đổi trả hàng', icon: faRotate },
  { key: 'serials', label: 'Kho & Serial', icon: faFileCircleCheck },
  { key: 'system', label: 'Hệ thống & Phê duyệt', icon: faShieldHalved },
];

const getTableMeta = (tableName?: string) => {
  switch (tableName) {
    case 'cashier_shifts':
      return { label: 'Ca trực', color: 'text-teal-400 bg-teal-500/10 border-teal-500/25' };
    case 'orders':
      return { label: 'Đơn hàng', color: 'text-sky-400 bg-sky-500/10 border-sky-500/25' };
    case 'order_returns':
      return { label: 'Đổi trả', color: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25' };
    case 'serial_numbers':
      return { label: 'Kho Serial', color: 'text-[#9a741e] dark:text-[#d4af37] bg-[#d4af37]/10 border-[#d4af37]/25' };
    case 'approval_requests':
      return { label: 'Phê duyệt', color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25' };
    case 'admins':
      return { label: 'Nhân sự', color: 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25' };
    case 'vouchers':
      return { label: 'Ưu đãi', color: 'text-orange-400 bg-orange-500/10 border-orange-500/25' };
    case 'system_settings':
      return { label: 'Cấu hình', color: 'text-purple-400 bg-purple-500/10 border-purple-500/25' };
    default:
      return { label: tableName || 'Hệ thống', color: 'text-slate-600 dark:text-stone-400 bg-black/50 border-slate-200 dark:border-white/[0.05]' };
  }
};

export default function ApprovalsPage() {
  const { admin } = useAdminAuth();
  const canProcess = hasPermission(admin, 'APPROVALS_PROCESS');

  // Dữ liệu từ API thật
  const [approvals, setApprovals] = useState<RealApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<RealAuditLog[]>([]);
  const [loadingApprovals, setLoadingApprovals] = useState<boolean>(true);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(true);
  const [auditForbidden, setAuditForbidden] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [auditCategory, setAuditCategory] = useState<string>('all');
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal tạo phiếu đề xuất mới
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formRequestType, setFormRequestType] = useState<RealApprovalRequest['requestType']>('excess_discount');
  const [formTargetRef, setFormTargetRef] = useState<string>('');
  const [formReason, setFormReason] = useState<string>('');

  // Tải danh sách phiếu phê duyệt từ API
  const fetchApprovals = useCallback(async () => {
    try {
      setLoadingApprovals(true);
      const res = await apiClient.get('/admin/approvals');
      if (res.data?.success) {
        setApprovals(res.data.data || []);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách phiếu phê duyệt:', err);
    } finally {
      setLoadingApprovals(false);
    }
  }, []);

  // Tải danh sách nhật ký kiểm toán từ API theo phân loại
  const canViewAuditLogs = hasPermission(admin, 'AUDIT_LOGS_VIEW');

  const fetchAuditLogs = useCallback(async (cat?: string) => {
    if (!canViewAuditLogs) {
      setAuditForbidden(true);
      setLoadingAudit(false);
      return;
    }
    const targetCat = cat !== undefined ? cat : auditCategory;
    try {
      setLoadingAudit(true);
      setAuditForbidden(false);
      const url = `/admin/audit-logs?limit=50${targetCat && targetCat !== 'all' ? `&category=${targetCat}` : ''}`;
      const res = await apiClient.get(url);
      if (res.data?.success) {
        setAuditLogs(res.data.data || []);
      }
    } catch (err: any) {
      if (err.response?.status === 403) {
        setAuditForbidden(true);
      } else {
        console.error('Lỗi khi tải nhật ký kiểm toán:', err);
      }
    } finally {
      setLoadingAudit(false);
    }
  }, [auditCategory, canViewAuditLogs]);

  useEffect(() => {
    fetchApprovals();
    if (canViewAuditLogs) {
      fetchAuditLogs();
    }
  }, [fetchApprovals, fetchAuditLogs, canViewAuditLogs]);

  useRealtimeSync(['approvals', 'orders', 'returns', 'shifts', 'inventory'], () => {
    fetchApprovals();
    if (canViewAuditLogs) {
      fetchAuditLogs();
    }
  });

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ type, text });
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Xử lý phê duyệt hoặc từ chối phiếu thật
  const handleProcessApproval = async (id: number, status: 'approved' | 'rejected') => {
    try {
      const res = await apiClient.put(`/admin/approvals/${id}/process`, { status });
      if (res.data?.success) {
        showToast(status === 'approved' ? 'Đã phê duyệt yêu cầu thành công!' : 'Đã từ chối yêu cầu.');
        // Refresh cả phiếu lẫn audit log để cập nhật real-time
        await Promise.all([fetchApprovals(), fetchAuditLogs()]);
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Lỗi khi xử lý phê duyệt', 'error');
    }
  };

  // Tạo phiếu đề xuất phê duyệt mới vào database thật
  const handleCreateApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTargetRef.trim() || !formReason.trim()) {
      showToast('Vui lòng nhập đối tượng liên quan và lý do giải trình!', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await apiClient.post('/admin/approvals', {
        requestType: formRequestType,
        idBangLienQuan: formTargetRef.trim(),
        reason: formReason.trim(),
      });

      if (res.data?.success) {
        showToast('Gửi phiếu yêu cầu phê duyệt thành công!');
        setIsCreateModalOpen(false);
        setFormTargetRef('');
        setFormReason('');
        await Promise.all([fetchApprovals(), fetchAuditLogs()]);
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Lỗi khi tạo phiếu yêu cầu', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const getRequestTypeInfo = (type: RealApprovalRequest['requestType']) => {
    switch (type) {
      case 'excess_discount':
        return { label: 'Chiết khấu VIP', icon: faPercent, color: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/25' };
      case 'cancel_order':
        return { label: 'Hủy đơn hàng', icon: faReceipt, color: 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25' };
      case 'refund_exchange':
        return { label: 'Đổi trả / Hoàn tiền', icon: faRotate, color: 'text-sky-400 bg-sky-500/10 border-sky-500/25' };
      case 'inventory_discrepancy':
        return { label: 'Lệch kho kiểm kê', icon: faBoxesStacked, color: 'text-orange-400 bg-orange-500/10 border-orange-500/25' };
      case 'import_serial':
        return { label: 'Nhập serial mới', icon: faDatabase, color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25' };
      default:
        return { label: type, icon: faFileCircleCheck, color: 'text-slate-600 dark:text-stone-300 bg-stone-500/10 border-stone-500/25' };
    }
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} - ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    } catch {
      return dateStr;
    }
  };

  // Lọc phiếu theo status
  const filteredApprovals = approvals.filter((item) => {
    if (filterStatus === 'all') return true;
    return item.status === filterStatus;
  });

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;

  return (
    <AdminShell
      title="Phiếu Phê Duyệt & Nhật Ký Kiểm Toán Audit Logs"
      subtitle="Quy trình kiểm soát rủi ro, phân quyền quản lý cấp cao và truy vết giao dịch thời gian thực"
    >
      {/* Toast thông báo */}
      {actionMessage && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-2xl flex items-center gap-2 transition-all border ${
            actionMessage.type === 'success'
              ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
              : 'bg-rose-950/90 text-rose-300 border-rose-500/40'
          }`}
        >
          <FontAwesomeIcon icon={actionMessage.type === 'success' ? faCheck : faCircleExclamation} />
          <span>{actionMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI (5 CỘT): PHIẾU PHÊ DUYỆT THẬT */}
        <div className="lg:col-span-5 luxury-card rounded-xl p-5 lg:p-6 flex flex-col space-y-4">
          {/* Header Card */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faFileCircleCheck} className="text-[#9a741e] dark:text-[#d4af37] text-sm" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide uppercase">
                Phiếu Chờ Phê Duyệt
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#d4af37]/15 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/30">
                {pendingCount} chờ duyệt
              </span>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="px-2.5 py-1 bg-[#d4af37]/20 hover:bg-[#d4af37]/30 text-[#9a741e] dark:text-[#d4af37] border border-[#d4af37]/40 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                title="Tạo phiếu yêu cầu mới"
              >
                <FontAwesomeIcon icon={faPlus} className="text-[10px]" />
                <span>Tạo Phiếu</span>
              </button>
            </div>
          </div>

          {/* Filter Status Tabs */}
          <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg border border-slate-200 dark:border-white/[0.05] text-[11px]">
            <button
              onClick={() => setFilterStatus('pending')}
              className={`flex-1 py-1 px-2 rounded font-medium transition-all cursor-pointer ${
                filterStatus === 'pending'
                  ? 'bg-[#d4af37] text-black font-semibold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Chờ duyệt ({pendingCount})
            </button>
            <button
              onClick={() => setFilterStatus('approved')}
              className={`flex-1 py-1 px-2 rounded font-medium transition-all cursor-pointer ${
                filterStatus === 'approved'
                  ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Đã duyệt ({approvals.filter((a) => a.status === 'approved').length})
            </button>
            <button
              onClick={() => setFilterStatus('rejected')}
              className={`flex-1 py-1 px-2 rounded font-medium transition-all cursor-pointer ${
                filterStatus === 'rejected'
                  ? 'bg-rose-600 text-white font-semibold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Từ chối ({approvals.filter((a) => a.status === 'rejected').length})
            </button>
            <button
              onClick={() => setFilterStatus('all')}
              className={`flex-1 py-1 px-2 rounded font-medium transition-all cursor-pointer ${
                filterStatus === 'all'
                  ? 'bg-white/20 text-white font-semibold shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              Tất cả ({approvals.length})
            </button>
          </div>

          {/* Danh sách phiếu */}
          <div className="space-y-3 min-h-[300px]">
            {loadingApprovals ? (
              <div className="py-12 text-center text-xs text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-2">
                <FontAwesomeIcon icon={faRotate} className="text-base text-[#9a741e] dark:text-[#d4af37] animate-spin" />
                <span>Đang tải danh sách phiếu từ máy chủ...</span>
              </div>
            ) : filteredApprovals.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-600 dark:text-stone-400 bg-[#F3F0E9]/50 dark:bg-[#070e0a]/50 rounded-lg border border-dashed border-slate-200 dark:border-white/[0.08] p-6 space-y-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-base">
                  <FontAwesomeIcon icon={faCheck} />
                </div>
                <p className="font-medium text-slate-900 dark:text-stone-200">
                  {filterStatus === 'pending'
                    ? 'Không có phiếu nào đang chờ phê duyệt'
                    : 'Không tìm thấy phiếu theo bộ lọc đã chọn'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-stone-400">
                  Nhân viên có thể bấm nút &quot;Tạo Phiếu&quot; để gửi yêu cầu mới cho Quản lý.
                </p>
              </div>
            ) : (
              filteredApprovals.map((item) => {
                const typeInfo = getRequestTypeInfo(item.requestType);
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-lg bg-[#F3F0E9]/90 dark:bg-[#070e0a]/90 border border-slate-200 dark:border-white/[0.06] hover:border-[#d4af37]/35 transition-all space-y-2.5 shadow-sm"
                  >
                    {/* Header Item */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${typeInfo.color}`}
                        >
                          <FontAwesomeIcon icon={typeInfo.icon} className="text-[9px]" />
                          <span>{typeInfo.label}</span>
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#9a741e] dark:text-[#d4af37]">
                          #{item.id}
                        </span>
                      </div>

                      {/* Trạng thái duyệt */}
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase tracking-wider font-semibold ${
                          item.status === 'approved'
                            ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                            : item.status === 'rejected'
                            ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                            : 'text-amber-400 bg-amber-500/10 border-amber-500/30'
                        }`}
                      >
                        {item.status === 'approved'
                          ? 'Đã Duyệt'
                          : item.status === 'rejected'
                          ? 'Từ Chối'
                          : 'Chờ Duyệt'}
                      </span>
                    </div>

                    {/* Đối tượng tham chiếu */}
                    <div className="flex items-center gap-1 text-xs text-slate-900 dark:text-stone-200 font-medium">
                      <span className="text-slate-600 dark:text-stone-400 font-light text-[11px]">Đối tượng / Mã:</span>
                      <span className="font-mono text-[#9a741e] dark:text-[#d4af37] bg-black/40 px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/[0.05]">
                        {item.idBangLienQuan || 'N/A'}
                      </span>
                    </div>

                    {/* Lý do / Giải trình */}
                    <div className="text-[11px] text-slate-600 dark:text-stone-300 font-light leading-relaxed bg-white/80 dark:bg-[#0c1611]/80 p-2 rounded border border-slate-200 dark:border-white/[0.04]">
                      {item.reason}
                    </div>

                    {/* Footer: Người yêu cầu & nút duyệt */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/[0.04] text-[10px] text-slate-600 dark:text-stone-400 gap-2">
                      <div className="flex items-center gap-1 min-w-0 flex-1 truncate">
                        <FontAwesomeIcon icon={faUserTie} className="text-slate-600 dark:text-stone-400 text-[10px]" />
                        <span className="truncate">
                          {item.requester?.name || `ID #${item.nguoiYeuCau}`}
                        </span>
                        <span>•</span>
                        <span className="font-mono text-slate-600 dark:text-stone-400 shrink-0">
                          {formatDateTime(item.thoiDiemTao)}
                        </span>
                      </div>

                      {/* Nút hành động cho Manager nếu phiếu đang pending */}
                      {item.status === 'pending' && canProcess && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => handleProcessApproval(item.id, 'rejected')}
                            className="px-2 py-1 rounded text-slate-600 dark:text-stone-300 hover:text-rose-400 hover:bg-rose-500/10 border border-slate-200 dark:border-white/[0.08] transition-colors cursor-pointer"
                            title="Từ chối yêu cầu"
                          >
                            <FontAwesomeIcon icon={faXmark} className="text-[10px] mr-1" />
                            Từ chối
                          </button>
                          <button
                            onClick={() => handleProcessApproval(item.id, 'approved')}
                            className="px-2.5 py-1 rounded bg-[#00844e]/30 hover:bg-[#00844e]/50 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 transition-colors font-medium cursor-pointer"
                            title="Chấp nhận duyệt yêu cầu"
                          >
                            <FontAwesomeIcon icon={faCheck} className="text-[10px] mr-1" />
                            Duyệt
                          </button>
                        </div>
                      )}

                      {/* Đã duyệt xong -> hiện người duyệt */}
                      {item.status !== 'pending' && item.approver && (
                        <div className="text-[10px] text-slate-600 dark:text-stone-400 font-mono shrink-0">
                          Duyệt bởi: <span className="text-slate-900 dark:text-stone-200">{item.approver.name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Phân quyền footer */}
          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.05] text-[11px] text-slate-600 dark:text-stone-400 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-amber-400/90">
              <FontAwesomeIcon icon={faCircleExclamation} className="text-[10px]" />
              {canProcess ? 'Quyền Manager: Duyệt trực tiếp' : 'Vị trí của bạn: Chỉ gửi đề xuất'}
            </span>
            <button
              onClick={fetchApprovals}
              className="text-slate-600 dark:text-stone-400 hover:text-stone-200 flex items-center gap-1 transition-colors cursor-pointer"
              title="Làm mới danh sách"
            >
              <FontAwesomeIcon icon={faRotate} className="text-[10px]" />
              <span>Đồng bộ</span>
            </button>
          </div>
        </div>

        {/* CỘT PHẢI (7 CỘT): NHẬT KÝ KIỂM TOÁN AUDIT LOGS THẬT */}
        <div className="lg:col-span-7 luxury-card rounded-xl p-5 lg:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <FontAwesomeIcon icon={faShieldHalved} className="text-[#9a741e] dark:text-[#d4af37]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                Nhật Ký Kiểm Toán Hệ Thống (Audit Logs)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ghi Nhận Real-time ({auditLogs.length})
              </span>
              <button
                onClick={() => fetchAuditLogs()}
                className="p-1 px-2 rounded bg-[#F3F0E9] dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white text-xs border border-slate-200 dark:border-white/[0.06] transition-all cursor-pointer"
                title="Tải lại nhật ký kiểm toán"
              >
                <FontAwesomeIcon icon={faRotate} className={loadingAudit ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* BỘ LỌC PHÂN LOẠI AUDIT LOGS */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200 dark:border-white/[0.04]">
            {AUDIT_TABS.map((tab) => {
              const isActive = auditCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => {
                    setAuditCategory(tab.key);
                    fetchAuditLogs(tab.key);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/35 shadow-sm'
                      : 'text-stone-400 hover:text-stone-200 bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.05]'
                  }`}
                >
                  <FontAwesomeIcon icon={tab.icon} className="text-[11px]" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {auditForbidden ? (
            <div className="p-8 text-center text-xs text-slate-600 dark:text-stone-400 bg-[#F3F0E9]/50 dark:bg-[#070e0a]/50 rounded-lg border border-dashed border-amber-500/20 space-y-2">
              <FontAwesomeIcon icon={faCircleExclamation} className="text-amber-700 dark:text-amber-400 text-lg mb-1" />
              <p className="font-semibold text-slate-900 dark:text-stone-200">Giới Hạn Quyền Truy Cập</p>
              <p className="text-[11px] text-slate-600 dark:text-stone-400 max-w-md mx-auto">
                Nhật ký kiểm toán hệ thống (Audit Logs) chỉ dành riêng cho tài khoản Quản trị cấp cao (Admin / Manager) để đảm bảo an ninh vận hành.
              </p>
            </div>
          ) : loadingAudit ? (
            <div className="py-16 text-center text-xs text-slate-600 dark:text-stone-400 flex flex-col items-center justify-center gap-2">
              <FontAwesomeIcon icon={faRotate} className="text-base text-[#9a741e] dark:text-[#d4af37] animate-spin" />
              <span>Đang tải nhật ký kiểm toán hệ thống...</span>
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-600 dark:text-stone-400 bg-[#F3F0E9]/50 dark:bg-[#070e0a]/50 rounded-lg border border-dashed border-slate-200 dark:border-white/[0.08] p-6 space-y-2">
              <FontAwesomeIcon icon={faShieldHalved} className="text-emerald-700 dark:text-emerald-400 text-xl mb-1" />
              <p className="font-medium text-slate-900 dark:text-stone-200">Chưa phát sinh nhật ký trong nhóm này</p>
              <p className="text-[11px] text-slate-600 dark:text-stone-400">
                Toàn bộ thao tác nghiệp vụ thuộc phân hệ đã chọn sẽ tự động hiển thị thời gian thực tại đây.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {auditLogs.map((log) => {
                const actionBadgeColor =
                  log.action === 'insert'
                    ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
                    : log.action === 'update'
                    ? 'text-sky-400 bg-sky-500/10 border-sky-500/25'
                    : log.action === 'delete'
                    ? 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/25'
                    : 'text-slate-600 dark:text-stone-300 bg-stone-500/10 border-stone-500/25';

                const targetTable = log.bangBiThaoTac || log.Bang_Bi_Thao_Tac;
                const tableMeta = getTableMeta(targetTable);

                return (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-lg bg-[#F3F0E9]/90 dark:bg-[#070e0a]/90 border border-slate-200 dark:border-white/[0.05] hover:border-white/[0.12] transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[#9a741e] dark:text-[#d4af37] font-semibold text-[11px]">
                          #AUD-{log.id}
                        </span>
                        <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${actionBadgeColor}`}>
                          [{log.action}]
                        </span>
                        <span className="text-slate-600 dark:text-stone-300 font-medium text-[11px]">
                          {log.actorName || ((log.actorType || log.actor_type) === 'admin' ? `Admin #${log.idDoiTuongThucHien || log.Id_Doi_Tuong_Thuc_Hien}` : 'Hệ thống')}
                        </span>
                        {targetTable && (
                          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${tableMeta.color}`}>
                            {tableMeta.label}
                          </span>
                        )}
                      </div>

                      <div className="text-slate-900 dark:text-stone-200 text-[11px] leading-relaxed break-words">
                        {log.note || `Thao tác trên bản ghi #${log.idDongDuLieuBiThayDoi || log.Id_Dong_Du_Lieu_Bi_Thay_Doi || 'N/A'}`}
                      </div>
                    </div>

                    <div className="text-right text-[10px] text-slate-600 dark:text-stone-400 font-mono shrink-0 whitespace-nowrap self-start sm:self-center">
                      <FontAwesomeIcon icon={faClock} className="mr-1 text-[9px] text-slate-600 dark:text-stone-400" />
                      {formatDateTime(log.createdAt || log.created_at || null)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL: TẠO PHIẾU ĐỀ XUẤT PHÊ DUYỆT MỚI VÀO DATABASE THẬT */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="luxury-card rounded-xl p-6 w-full max-w-lg border border-[#d4af37]/30 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <FontAwesomeIcon icon={faPlus} className="text-[#9a741e] dark:text-[#d4af37]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                  Khởi Tạo Phiếu Đề Xuất Phê Duyệt
                </h3>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-600 dark:text-stone-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <FontAwesomeIcon icon={faXmark} className="text-sm" />
              </button>
            </div>

            <form onSubmit={handleCreateApproval} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium">
                  Loại Yêu Cầu Phê Duyệt <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <select
                  value={formRequestType}
                  onChange={(e) => setFormRequestType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 focus:border-[#d4af37] focus:outline-none"
                >
                  <option value="excess_discount">Chiết khấu vượt hạn mức cho khách VIP</option>
                  <option value="cancel_order">Hủy đơn hàng giá trị cao</option>
                  <option value="refund_exchange">Đổi trả / Hoàn tiền sản phẩm</option>
                  <option value="inventory_discrepancy">Biên bản lệch kho kiểm kê</option>
                  <option value="import_serial">Nhập bổ sung số serial mới</option>
                </select>
              </div>

              <div>
                <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium">
                  Đối Tượng / Mã Tham Chiếu <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Đơn hàng DH-2026-8808, Serial SN-RLX-9988210, Ca SHIFT-02..."
                  value={formTargetRef}
                  onChange={(e) => setFormTargetRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-600 dark:text-stone-300 block mb-1.5 font-medium">
                  Lý Do & Giải Trình Chi Tiết <span className="text-rose-700 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Nêu rõ lý do cần phê duyệt, mức tiền chiết khấu hoặc chi tiết sự việc để Quản lý xem xét..."
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F3F0E9] dark:bg-[#070e0a] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-stone-100 placeholder-stone-400 focus:border-[#d4af37] focus:outline-none leading-relaxed"
                  required
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.06] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 text-xs transition-colors cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#00844e] hover:bg-[#009b5c] text-white text-xs font-semibold flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <FontAwesomeIcon icon={faRotate} className="animate-spin text-xs" />
                      <span>Đang Gửi...</span>
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faCheck} className="text-xs" />
                      <span>Gửi Phiếu Phê Duyệt</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

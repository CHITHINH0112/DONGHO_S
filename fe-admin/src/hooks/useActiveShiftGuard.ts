'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/axios';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';

export interface ActiveShiftSnapshot {
  id: number;
  status: string;
  openingCashStatus: string;
  cashier?: { id: number; name: string; staffCode?: string };
}

export function useActiveShiftGuard(enabled: boolean = true) {
  const [activeShift, setActiveShift] = useState<ActiveShiftSnapshot | null>(null);
  const [shiftLoading, setShiftLoading] = useState<boolean>(false);

  const refreshShift = useCallback(async () => {
    if (!enabled) return;
    try {
      setShiftLoading(true);
      const res = await apiClient.get('/shifts/current');
      if (res.data?.success && res.data?.data) {
        const raw = res.data.data;
        const shiftObj = raw?.shift !== undefined ? raw.shift : raw;
        setActiveShift(shiftObj || null);
      } else {
        setActiveShift(null);
      }
    } catch {
      setActiveShift(null);
    } finally {
      setShiftLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    refreshShift();
  }, [refreshShift]);

  useRealtimeSync(['shifts'], () => {
    refreshShift();
  }, { enabled });

  const isShiftReady = Boolean(
    activeShift &&
      activeShift.status === 'open' &&
      activeShift.openingCashStatus === 'confirmed'
  );

  let shiftBlockReason: string | null = null;
  if (!activeShift || activeShift.status !== 'open') {
    shiftBlockReason =
      'Chưa có Ca Làm Việc nào đang mở. Vui lòng mở ca trực & xác nhận quỹ két trước khi thu/chi tiền.';
  } else if (activeShift.openingCashStatus === 'discrepancy') {
    shiftBlockReason = `Ca #${activeShift.id} đang bị lệch quỹ đầu ca và chưa được Quản lý phê duyệt.`;
  } else if (activeShift.openingCashStatus !== 'confirmed') {
    shiftBlockReason = `Ca #${activeShift.id} chưa được Thu ngân xác nhận khớp tiền nhận ca tại trang Ca Làm Việc.`;
  }

  return {
    activeShift,
    shiftLoading,
    isShiftReady,
    shiftBlockReason,
    refreshShift,
  };
}

'use client';

import React, { useEffect, useState, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCreditCard,
  faSpinner,
  faCircleCheck,
  faXmark,
  faArrowUpRightFromSquare,
} from '@fortawesome/free-solid-svg-icons';
import apiClient from '@/lib/axios';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';

interface PosVnpayModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  amount: number;
  paymentUrl: string;
  txnRef: string;
  onSuccess: (txnRef: string, tx?: any) => void;
  onClose: () => void;
}

export default function PosVnpayModal({
  isOpen,
  title,
  subtitle,
  amount,
  paymentUrl,
  txnRef,
  onSuccess,
  onClose,
}: PosVnpayModalProps) {
  const [paidTx, setPaidTx] = useState<any>(null);
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      setPaidTx(null);
      triggeredRef.current = false;
    }
  }, [isOpen, txnRef]);

  const checkStatus = async () => {
    if (!isOpen || !txnRef || triggeredRef.current) return;
    try {
      const res = await apiClient.get(`/payment/vnpay/status-by-ref/${encodeURIComponent(txnRef)}`);
      if (res.data?.success && res.data?.data?.paid) {
        triggeredRef.current = true;
        const tx = res.data.data.transaction;
        setPaidTx(tx);
        setTimeout(() => {
          onSuccess(txnRef, tx);
        }, 900);
      }
    } catch {
      // ignore silent poll error
    }
  };

  useRealtimeSync(['warranties', 'returns', 'orders'], (evt) => {
    if (isOpen && evt.meta?.txnRef === txnRef) {
      checkStatus();
    }
  });

  useEffect(() => {
    if (!isOpen || !txnRef) return;
    const timer = setInterval(checkStatus, 2500);
    return () => clearInterval(timer);
  }, [isOpen, txnRef]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="luxury-card w-full max-w-md rounded-2xl border border-[#d4af37]/40 bg-white dark:bg-[#0d1510] p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/[0.08] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 flex items-center justify-center">
              <FontAwesomeIcon icon={faCreditCard} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-500 dark:text-stone-400">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/[0.08] text-center space-y-1">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-stone-400">
            Số tiền thanh toán qua VNPay
          </div>
          <div className="text-2xl font-bold font-mono text-[#9a741e] dark:text-[#d4af37]">
            {Number(amount || 0).toLocaleString('vi-VN')} ₫
          </div>
          <div className="text-[10px] font-mono text-slate-400">Mã phiên: {txnRef}</div>
        </div>

        {!paidTx ? (
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-300 py-2 px-3 bg-amber-500/10 rounded-xl border border-amber-500/25">
              <FontAwesomeIcon icon={faSpinner} className="animate-spin text-xs" />
              <span>Đang chờ khách thanh toán trên Cổng VNPay Sandbox...</span>
            </div>

            {paymentUrl && (
              <button
                type="button"
                onClick={() => window.open(paymentUrl, '_blank')}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:brightness-110 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
                <span>Mở Cổng VNPay Sandbox (Màn Hình Khách)</span>
              </button>
            )}

            <p className="text-[11px] text-center text-slate-500 dark:text-stone-400">
              Sau khi khách hoàn tất thanh toán trên VNPay, hệ thống sẽ tự động xác nhận và hoàn tất phiếu.
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-center space-y-2">
            <FontAwesomeIcon icon={faCircleCheck} className="text-2xl text-emerald-500" />
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase">
              Đã nhận giao dịch VNPay thành công!
            </div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-stone-300">
              Mã GD VNPay: <strong>{paidTx.referenceCode}</strong> • Đang hoàn tất...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

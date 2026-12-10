'use client';

import React from 'react';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faTriangleExclamation,
  faRotate,
  faArrowRight,
} from '@fortawesome/free-solid-svg-icons';

interface ShiftGuardBannerProps {
  shiftBlockReason: string | null;
  onRefresh?: () => void;
  className?: string;
}

export default function ShiftGuardBanner({
  shiftBlockReason,
  onRefresh,
  className = '',
}: ShiftGuardBannerProps) {
  if (!shiftBlockReason) return null;

  return (
    <div
      className={`p-3 rounded-xl bg-rose-950/35 border border-rose-500/35 text-rose-200 text-[11px] space-y-2 ${className}`}
    >
      <div className="flex items-start gap-2">
        <FontAwesomeIcon
          icon={faTriangleExclamation}
          className="text-rose-700 dark:text-rose-400 text-xs mt-0.5 shrink-0"
        />
        <span className="leading-relaxed">{shiftBlockReason}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pl-5">
        <Link
          href="/shifts"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/35 text-[#9a741e] dark:text-[#d4af37] font-semibold transition-colors"
        >
          <span>Mở / Xác nhận Ca Làm Việc</span>
          <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
        </Link>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F0E9] dark:bg-white/[0.06] hover:bg-white/[0.1] text-slate-600 dark:text-stone-300 transition-colors cursor-pointer"
          >
            <FontAwesomeIcon icon={faRotate} className="text-[10px]" />
            <span>Kiểm tra lại ca</span>
          </button>
        )}
      </div>
    </div>
  );
}

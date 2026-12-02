import { apiClient } from "@/lib/axios";

export const PENDING_UNPAID_ORDER_STORAGE_KEY = "bru_pending_unpaid_order";
export const PENDING_ORDERS_EVENT = "bru_pending_orders_changed";
export const ORDER_PAYMENT_TIMEOUT_MINUTES = 15;

export const PREPAID_ONLINE_METHODS = [
  "vnpay",
  "bank_transfer",
  "card",
  "credit_card",
  "momo",
];

export interface PendingUnpaidOrderHint {
  id: number;
  orderCode: string;
  tongTienDonHang: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  createdAt: string;
  userId?: number | null;
  paymentUrl?: string | null;
  itemsCount?: number;
  primaryItemName?: string;
}

export const isOnlineAwaitingPayment = (
  order?: {
    orderStatus?: string;
    paymentStatus?: string;
    paymentMethod?: string;
  } | null
): boolean => {
  if (!order) return false;
  const method = String(order.paymentMethod || "").toLowerCase();
  return (
    order.orderStatus === "pending" &&
    order.paymentStatus === "unpaid" &&
    PREPAID_ONLINE_METHODS.includes(method)
  );
};

export const getRemainingPaymentMs = (
  createdAt?: string | null,
  timeoutMinutes: number = ORDER_PAYMENT_TIMEOUT_MINUTES
): number => {
  if (!createdAt) return timeoutMinutes * 60 * 1000;
  const parsed = new Date(createdAt).getTime();
  if (Number.isNaN(parsed)) return timeoutMinutes * 60 * 1000;
  return Math.max(0, parsed + timeoutMinutes * 60 * 1000 - Date.now());
};

export const formatRemainingCountdown = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

export const emitPendingOrdersChanged = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PENDING_ORDERS_EVENT));
  }
};

export const savePendingUnpaidOrderHint = (
  order: any,
  paymentUrl?: string | null
) => {
  if (typeof window === "undefined" || !order || !order.id) return;
  const firstItemName =
    order.items?.[0]?.variant?.product?.name ||
    order.items?.[0]?.watch?.name ||
    undefined;

  const payload: PendingUnpaidOrderHint = {
    id: Number(order.id),
    orderCode: String(order.orderCode || `ORD-${order.id}`),
    tongTienDonHang: Number(order.tongTienDonHang || order.totalVND || 0),
    paymentMethod: String(order.paymentMethod || "vnpay"),
    paymentStatus: String(order.paymentStatus || "unpaid"),
    orderStatus: String(order.orderStatus || "pending"),
    createdAt: order.createdAt || new Date().toISOString(),
    userId: order.userId ? Number(order.userId) : null,
    paymentUrl: paymentUrl || order.paymentUrl || null,
    itemsCount: Array.isArray(order.items) ? order.items.length : undefined,
    primaryItemName: firstItemName,
  };

  try {
    localStorage.setItem(PENDING_UNPAID_ORDER_STORAGE_KEY, JSON.stringify(payload));
    emitPendingOrdersChanged();
  } catch {
    // ignore storage quota errors
  }
};

export const readPendingUnpaidOrderHint = (
  currentUserId?: string | number | null
): PendingUnpaidOrderHint | null => {
  if (typeof window === "undefined" || !currentUserId) return null;
  try {
    const raw = localStorage.getItem(PENDING_UNPAID_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed: PendingUnpaidOrderHint = JSON.parse(raw);
    if (!parsed?.id) return null;
    if (
      parsed.userId &&
      Number(currentUserId) !== Number(parsed.userId)
    ) {
      return null;
    }
    // Discard stale local hint beyond 30 minutes when offline/unverified
    const ageMs = Date.now() - new Date(parsed.createdAt).getTime();
    if (!Number.isNaN(ageMs) && ageMs > 30 * 60 * 1000) {
      localStorage.removeItem(PENDING_UNPAID_ORDER_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const clearPendingUnpaidOrderHint = (
  orderIdOrCode?: string | number | null
) => {
  if (typeof window === "undefined") return;
  try {
    if (orderIdOrCode !== undefined && orderIdOrCode !== null) {
      const raw = localStorage.getItem(PENDING_UNPAID_ORDER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          String(parsed.id) !== String(orderIdOrCode) &&
          String(parsed.orderCode) !== String(orderIdOrCode)
        ) {
          return;
        }
      }
    }
    localStorage.removeItem(PENDING_UNPAID_ORDER_STORAGE_KEY);
    emitPendingOrdersChanged();
  } catch {
    // ignore storage errors
  }
};

export const fetchPendingUnpaidOrdersFromServer = async (): Promise<
  PendingUnpaidOrderHint[]
> => {
  const res = await apiClient.get("/orders?paymentStatus=unpaid&limit=10");
  const rows = Array.isArray(res.data?.data) ? res.data.data : [];
  const filtered: PendingUnpaidOrderHint[] = rows
    .filter((o: any) => isOnlineAwaitingPayment(o))
    .map((o: any) => ({
      id: Number(o.id),
      orderCode: String(o.orderCode || `ORD-${o.id}`),
      tongTienDonHang: Number(o.tongTienDonHang || 0),
      paymentMethod: String(o.paymentMethod || "vnpay"),
      paymentStatus: String(o.paymentStatus || "unpaid"),
      orderStatus: String(o.orderStatus || "pending"),
      createdAt: o.createdAt,
      userId: o.userId ? Number(o.userId) : null,
      itemsCount: Array.isArray(o.items) ? o.items.length : undefined,
      primaryItemName: o.items?.[0]?.variant?.product?.name || undefined,
    }))
    .sort(
      (a: PendingUnpaidOrderHint, b: PendingUnpaidOrderHint) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  if (filtered.length === 0) {
    clearPendingUnpaidOrderHint();
  } else {
    savePendingUnpaidOrderHint(filtered[0]);
  }

  return filtered;
};

'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import axios from 'axios';
import { useAdminAuth } from '@/context/AdminAuthContext';

export interface AdminRealtimeEvent {
  id: string;
  topic: string;
  action: string;
  entityId?: number | string | null;
  summary?: string | null;
  actorAdminId?: number | string | null;
  meta?: Record<string, any> | null;
  timestamp: string;
}

export type RealtimeStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected';

interface SubscriberEntry {
  topics: string[] | '*';
  callback: (evt: AdminRealtimeEvent) => void;
}

interface AdminRealtimeContextType {
  status: RealtimeStatus;
  lastEvent: AdminRealtimeEvent | null;
  subscribe: (
    topics: string[] | '*',
    callback: (evt: AdminRealtimeEvent) => void
  ) => () => void;
}

const AdminRealtimeContext = createContext<AdminRealtimeContextType | undefined>(undefined);

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export function AdminRealtimeProvider({ children }: { children: React.ReactNode }) {
  const { admin, isAuthenticated } = useAdminAuth();
  const [status, setStatus] = useState<RealtimeStatus>('disconnected');
  const [lastEvent, setLastEvent] = useState<AdminRealtimeEvent | null>(null);
  const subscribersRef = useRef<Set<SubscriberEntry>>(new Set());

  const subscribe = useCallback(
    (topics: string[] | '*', callback: (evt: AdminRealtimeEvent) => void) => {
      const entry: SubscriberEntry = { topics, callback };
      subscribersRef.current.add(entry);
      return () => {
        subscribersRef.current.delete(entry);
      };
    },
    []
  );

  const dispatchEvent = useCallback((evt: AdminRealtimeEvent) => {
    setLastEvent(evt);
    for (const sub of Array.from(subscribersRef.current)) {
      if (sub.topics === '*' || sub.topics.includes(evt.topic)) {
        try {
          sub.callback(evt);
        } catch (err) {
          console.error('[Realtime Subscriber Error]:', err);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !admin) {
      setStatus('disconnected');
      return;
    }

    let isDisposed = false;
    let activeController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

    const tryRefreshAdminToken = async (): Promise<string | null> => {
      const refreshToken = localStorage.getItem('admin_refresh_token');
      if (!refreshToken) return null;
      try {
        const res = await axios.post(`${API_BASE_URL}/auth/refresh-token`, {
          refreshToken,
        });
        const data = res.data?.data;
        const nextToken = data?.accessToken || data?.token;
        if (nextToken) {
          localStorage.setItem('admin_token', nextToken);
          if (data?.refreshToken) {
            localStorage.setItem('admin_refresh_token', data.refreshToken);
          }
          return nextToken;
        }
      } catch {
        // fallback handled by caller
      }
      return null;
    };

    const connectStream = async () => {
      if (isDisposed) return;

      let currentToken = localStorage.getItem('admin_token');
      if (!currentToken) {
        setStatus('disconnected');
        return;
      }

      setStatus(retryAttempt === 0 ? 'connecting' : 'reconnecting');
      activeController = new AbortController();

      try {
        let res = await fetch(`${API_BASE_URL}/admin/events`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${currentToken}`,
            Accept: 'text/event-stream',
          },
          signal: activeController.signal,
        });

        // Thử silent refresh nếu access token hết hạn
        if (res.status === 401 && !isDisposed) {
          const refreshed = await tryRefreshAdminToken();
          if (refreshed) {
            currentToken = refreshed;
            res = await fetch(`${API_BASE_URL}/admin/events`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${currentToken}`,
                Accept: 'text/event-stream',
              },
              signal: activeController.signal,
            });
          }
        }

        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }

        retryAttempt = 0;
        if (!isDisposed) setStatus('connected');

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (!isDisposed) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value) continue;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';

          for (const frame of frames) {
            if (!frame || frame.startsWith(':')) continue;
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;
            const rawData = dataLines.join('\n');

            if (eventName === 'admin_update') {
              try {
                const parsed: AdminRealtimeEvent = JSON.parse(rawData);
                dispatchEvent(parsed);
              } catch {
                // ignore malformed frame
              }
            }
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || isDisposed) return;
      }

      if (!isDisposed) {
        retryAttempt++;
        setStatus('reconnecting');
        const delayMs = Math.min(1000 * Math.pow(1.6, retryAttempt - 1), 15000);
        reconnectTimer = setTimeout(connectStream, delayMs);
      }
    };

    connectStream();

    return () => {
      isDisposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      activeController?.abort();
    };
  }, [isAuthenticated, admin?.id, dispatchEvent]);

  return (
    <AdminRealtimeContext.Provider value={{ status, lastEvent, subscribe }}>
      {children}
    </AdminRealtimeContext.Provider>
  );
}

export function useAdminRealtime() {
  const ctx = useContext(AdminRealtimeContext);
  if (!ctx) {
    throw new Error('useAdminRealtime must be used inside AdminRealtimeProvider');
  }
  return ctx;
}

/**
 * Hook lắng nghe đồng bộ theo danh sách topic với debounce tự động (tránh spam API & bảo vệ form đang mở)
 */
export function useRealtimeSync(
  topics: string | string[] | '*',
  onSync: (evt: AdminRealtimeEvent) => void,
  options?: { debounceMs?: number; enabled?: boolean }
) {
  const ctx = useContext(AdminRealtimeContext);
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  const debounceMs = options?.debounceMs ?? 350;
  const enabled = options?.enabled ?? true;
  const topicsKey = Array.isArray(topics) ? topics.join(',') : topics;

  useEffect(() => {
    if (!ctx || !enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const topicFilter: string[] | '*' =
      topicsKey === '*' ? '*' : topicsKey.split(',').filter(Boolean);

    const unsubscribe = ctx.subscribe(topicFilter, (evt) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onSyncRef.current(evt);
      }, debounceMs);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [ctx, topicsKey, debounceMs, enabled]);
}

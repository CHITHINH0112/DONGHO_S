"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/axios";
import { watchAudio } from "@/utils/audio";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faBoxArchive,
  faShieldHalved,
  faWrench,
  faStar,
  faCheckDouble,
  faRotateRight,
  faCircleCheck,
} from "@fortawesome/free-solid-svg-icons";

interface NotificationItem {
  id: string;
  category: "order" | "warranty" | "repair" | "review";
  title: string;
  message: string;
  tone: string;
  statusBadge?: string;
  href: string;
  createdAt?: string;
}

export default function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"all" | "order" | "service" | "review">("all");
  const containerRef = useRef<HTMLDivElement>(null);

  const storageKey = user?.id ? `bru_read_notifications_${user.id}` : null;

  // Khôi phục danh sách ID đã đọc từ localStorage
  useEffect(() => {
    if (!storageKey || typeof window === "undefined") {
      setReadIds([]);
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setReadIds(parsed);
      }
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  const persistReadIds = useCallback(
    (next: string[]) => {
      const trimmed = Array.from(new Set(next)).slice(-200);
      setReadIds(trimmed);
      if (storageKey && typeof window !== "undefined") {
        try {
          localStorage.setItem(storageKey, JSON.stringify(trimmed));
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [storageKey]
  );

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setNotifications([]);
      return;
    }
    try {
      setLoading(true);
      const res = await apiClient.get("/notifications");
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setNotifications(res.data.data);
      }
    } catch {
      // silent fail
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    fetchNotifications();
    if (!isAuthenticated || !user?.id) return;

    const interval = setInterval(fetchNotifications, 45000);
    const onRefresh = () => fetchNotifications();
    window.addEventListener("notifications:refresh", onRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("notifications:refresh", onRefresh);
    };
  }, [fetchNotifications, isAuthenticated, user?.id]);

  // Đóng dropdown khi bấm ra ngoài
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.includes(n.id)).length,
    [notifications, readIds]
  );

  const filteredNotifications = useMemo(() => {
    if (activeTab === "all") return notifications;
    if (activeTab === "order") return notifications.filter((n) => n.category === "order");
    if (activeTab === "service")
      return notifications.filter(
        (n) => n.category === "warranty" || n.category === "repair"
      );
    return notifications.filter((n) => n.category === "review");
  }, [notifications, activeTab]);

  if (!isAuthenticated || !user) return null;

  const getCategoryIcon = (category: NotificationItem["category"]) => {
    switch (category) {
      case "order":
        return faBoxArchive;
      case "warranty":
        return faShieldHalved;
      case "repair":
        return faWrench;
      case "review":
        return faStar;
      default:
        return faBell;
    }
  };

  const getToneStyle = (tone: string) => {
    switch (tone) {
      case "gold":
        return "text-[#d4af37] bg-[#d4af37]/15 border-[#d4af37]/30";
      case "emerald":
        return "text-emerald-400 bg-emerald-500/15 border-emerald-500/30";
      case "sky":
        return "text-sky-400 bg-sky-500/15 border-sky-500/30";
      case "purple":
        return "text-purple-400 bg-purple-500/15 border-purple-500/30";
      case "rose":
        return "text-rose-400 bg-rose-500/15 border-rose-500/30";
      case "amber":
      default:
        return "text-amber-400 bg-amber-500/15 border-amber-500/30";
    }
  };

  const markAllRead = () => {
    persistReadIds([...readIds, ...notifications.map((n) => n.id)]);
  };

  const markOneRead = (id: string) => {
    if (!readIds.includes(id)) {
      persistReadIds([...readIds, id]);
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          watchAudio.click();
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        title="Thông báo đơn hàng, bảo hành, sửa chữa & đánh giá"
        aria-label="Thông báo"
        className="relative flex items-center justify-center w-9 h-9 rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#d4af37]/20 border border-[#d4af37]/25 text-foreground transition-all hover:scale-105 active:scale-95 cursor-pointer"
      >
        <FontAwesomeIcon icon={faBell} className="w-3.5 h-3.5 text-[#d4af37]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#d4af37] text-black text-[10px] font-mono font-bold flex items-center justify-center shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-[340px] sm:w-[410px] rounded-2xl bg-white/95 dark:bg-[#09130e]/95 border border-[#d4af37]/30 shadow-2xl text-[#16201a] dark:text-white backdrop-blur-2xl z-50 animate-fadeIn overflow-hidden">
          {/* Popover Header */}
          <div className="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-[#f3efe6]/70 dark:bg-black/25">
            <div>
              <h4 className="font-serif text-sm font-medium dark:font-normal text-[#16201a] dark:text-white">
                Trung Tâm Thông Báo
              </h4>
              <p className="text-[10px] font-mono text-[#5a665e] dark:text-stone-400">
                Đơn hàng • Bảo hành • Sửa chữa • Đánh giá ({unreadCount} chưa đọc)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#d4af37]/20 text-[10px] font-mono text-[#9a761c] dark:text-[#d4af37] flex items-center gap-1 cursor-pointer transition-colors"
                  title="Đánh dấu tất cả đã đọc"
                >
                  <FontAwesomeIcon icon={faCheckDouble} className="text-[9px]" />
                  <span>Đã đọc</span>
                </button>
              )}
              <button
                type="button"
                onClick={fetchNotifications}
                className="w-7 h-7 rounded-lg bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[#5a665e] dark:text-stone-300 flex items-center justify-center cursor-pointer"
                title="Làm mới"
              >
                <FontAwesomeIcon
                  icon={faRotateRight}
                  className={`text-[11px] ${loading ? "fa-spin text-[#d4af37]" : ""}`}
                />
              </button>
            </div>
          </div>

          {/* Tabs Filter */}
          <div className="px-3 py-2 border-b border-black/[0.05] dark:border-white/[0.06] flex items-center gap-1.5 overflow-x-auto bg-[#F3F0E9] dark:bg-black/15">
            {[
              { id: "all", label: "Tất cả" },
              { id: "order", label: "Đơn hàng" },
              { id: "service", label: "Bảo hành & Sửa" },
              { id: "review", label: "Đánh giá" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#d4af37]/20 text-[#9a761c] dark:text-[#d4af37] border border-[#d4af37]/40 font-semibold"
                    : "text-[#5a665e] dark:text-stone-400 hover:text-[#16201a] dark:hover:text-white bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.05]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Notifications List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.05]">
            {filteredNotifications.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <FontAwesomeIcon
                  icon={faCircleCheck}
                  className="text-2xl text-emerald-600/70 dark:text-emerald-400/70"
                />
                <p className="text-xs font-serif text-[#16201a] dark:text-stone-200">
                  Hiện chưa có thông báo mới trong mục này
                </p>
                <p className="text-[11px] text-[#5a665e] dark:text-stone-500">
                  Mọi cập nhật về đơn hàng, thẻ bảo hành, sửa chữa và lời mời đánh giá sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const isUnread = !readIds.includes(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => markOneRead(item.id)}
                    className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[#f3efe6]/70 dark:hover:bg-white/[0.05] ${
                      isUnread ? "bg-[#d4af37]/[0.06] dark:bg-[#d4af37]/[0.04]" : ""
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${getToneStyle(
                        item.tone
                      )}`}
                    >
                      <FontAwesomeIcon
                        icon={getCategoryIcon(item.category)}
                        className="text-xs"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-[#16201a] dark:text-white leading-snug">
                          {item.title}
                        </p>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-[#d4af37] shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#5a665e] dark:text-stone-400 font-light leading-relaxed">
                        {item.message}
                      </p>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#5a665e]/80 dark:text-stone-500 pt-0.5">
                        <span>
                          {item.createdAt
                            ? new Date(item.createdAt).toLocaleDateString("vi-VN")
                            : "Mới nhất"}
                        </span>
                        <span className="text-[#9a761c] dark:text-[#d4af37] font-medium">Xem chi tiết →</span>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

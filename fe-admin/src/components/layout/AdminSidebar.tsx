'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCrown,
  faClock,
  faReceipt,
  faShieldHalved,
  faCashRegister,
  faFileCircleCheck,
  faUserTie,
  faSliders,
  faRightFromBracket,
  faCircle,
  faXmark,
  faBoxesStacked,
  faWrench,
  faTag,
  faLayerGroup,
  faTicket,
  faTruckFast,
  faPhotoFilm,
  faChartPie,
  faRotateLeft,
  faGear,
  faChevronDown,
  faChevronRight,
  faFolder,
  faFolderOpen,
  faAnglesLeft,
  faStar,
} from '@fortawesome/free-solid-svg-icons';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { useRealtimeSync } from '@/context/AdminRealtimeContext';
import { canAccessRoute, getPositionBadgeInfo } from '@/utils/permissions';
import { apiClient } from '@/lib/axios';

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isDesktopOpen?: boolean;
  onToggleDesktop?: () => void;
}

interface NavigationItem {
  name: string;
  href: string;
  icon: any;
  badge?: string | number | null;
  badgeColor?: 'gold' | 'emerald';
}

interface NavigationGroup {
  id: string;
  title: string;
  items: NavigationItem[];
}

export default function AdminSidebar({
  isOpen = false,
  onClose,
  isDesktopOpen = true,
  onToggleDesktop,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const { admin, logout } = useAdminAuth();
  const positionInfo = getPositionBadgeInfo(admin?.position, admin?.role);

  // Quản lý trạng thái đóng/mở của từng phân hệ chức năng
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Quản lý số lượng thông báo / công việc chờ xử lý real-time (dynamic badge counts)
  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});

  // Lấy số lượng công việc chờ xử lý theo từng module
  const fetchBadgeCounts = React.useCallback(async () => {
    try {
      const res = await apiClient.get('/admin/badge-counts');
      if (res.data?.success && res.data?.data) {
        setBadgeCounts(res.data.data);
      }
    } catch {
      // Silent fail nếu lỗi kết nối mạng
    }
  }, []);

  useEffect(() => {
    fetchBadgeCounts();
    const interval = setInterval(fetchBadgeCounts, 120000); // Fallback sync mỗi 120s
    return () => clearInterval(interval);
  }, [fetchBadgeCounts]);

  // Đồng bộ tức thì qua SSE khi có bất kỳ sự kiện nghiệp vụ nào phát sinh
  useRealtimeSync('*', () => {
    fetchBadgeCounts();
  }, { debounceMs: 300 });

  // Phân chia 5 phân hệ hoạt động chuẩn ERP Haute Horlogerie
  const navigationGroups: NavigationGroup[] = [
    {
      id: 'executive',
      title: 'Tổng Quan & Truyền Thông',
      items: [
        {
          name: 'Báo Cáo & Thống Kê',
          href: '/',
          icon: faChartPie,
        },
        {
          name: 'Banner & Video Showcase',
          href: '/banners',
          icon: faPhotoFilm,
        },
      ],
    },
    {
      id: 'sales_orders',
      title: 'Bán Hàng & Giao Dịch',
      items: [
        {
          name: 'Quản Lý Đơn Hàng',
          href: '/orders',
          icon: faReceipt,
        },
        {
          name: 'Quản Lý Đổi Trả',
          href: '/returns',
          icon: faRotateLeft,
        },
        {
          name: 'Vận Đơn & GHN Express',
          href: '/shipments',
          icon: faTruckFast,
        },
        {
          name: 'Quản Lý Ca Thu Ngân',
          href: '/shifts',
          icon: faCashRegister,
        },
      ],
    },
    {
      id: 'inventory_catalog',
      title: 'Kho Vận & Sản Phẩm',
      items: [
        {
          name: 'Kho Đồng Hồ & Mẫu',
          href: '/products',
          icon: faClock,
        },
        {
          name: 'Kiểm Kho & Serial Vault',
          href: '/inventory',
          icon: faBoxesStacked,
        },
        {
          name: 'Thương Hiệu & Hãng',
          href: '/brands',
          icon: faTag,
        },
        {
          name: 'Danh Mục Chế Tác',
          href: '/categories',
          icon: faLayerGroup,
        },
        {
          name: 'Tính Năng Kỹ Thuật',
          href: '/features',
          icon: faSliders,
        },
      ],
    },
    {
      id: 'service_crm',
      title: 'Dịch Vụ & Khách Hàng',
      items: [
        {
          name: 'Bảo Hành & Sửa Chữa',
          href: '/warranties',
          icon: faShieldHalved,
        },
        {
          name: 'Dịch Vụ Kỹ Thuật',
          href: '/services',
          icon: faWrench,
        },
        {
          name: 'Voucher & Hạng Khách',
          href: '/vouchers',
          icon: faTicket,
        },
        {
          name: 'Đánh Giá Khách Hàng',
          href: '/reviews',
          icon: faStar,
        },
      ],
    },
    {
      id: 'administration',
      title: 'Quản Trị & Hệ Thống',
      items: [
        {
          name: 'Quản Lý Tài Khoản',
          href: '/staff',
          icon: faUserTie,
        },
        {
          name: 'Phiếu Phê Duyệt & Audit',
          href: '/approvals',
          icon: faFileCircleCheck,
        },
        {
          name: 'Cài Đặt Hệ Thống',
          href: '/settings',
          icon: faGear,
        },
      ],
    },
  ];

  // Lọc động: Chỉ hiển thị các nhóm có ít nhất 1 mục mà user hiện tại có quyền truy cập
  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessRoute(admin, item.href)),
    }))
    .filter((group) => group.items.length > 0);

  const totalVisibleItems = visibleGroups.reduce((acc, g) => acc + g.items.length, 0);

  // Tự động mở phân hệ chứa trang hiện tại và lưu trạng thái vào localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bru_sidebar_collapsed_groups');
      const initial: Record<string, boolean> = saved ? JSON.parse(saved) : {};

      // Phân hệ đang chứa trang hiện tại sẽ luôn mở (không bị collapsed)
      const currentGroup = visibleGroups.find((g) => g.items.some((i) => pathname === i.href));
      if (currentGroup) {
        initial[currentGroup.id] = false;
      }
      setCollapsedGroups(initial);
    } catch {
      setCollapsedGroups({});
    }
  }, [pathname]);

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const updated = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem('bru_sidebar_collapsed_groups', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const isAllCollapsed = visibleGroups.length > 0 && visibleGroups.every((g) => collapsedGroups[g.id]);

  const toggleAllGroups = () => {
    const newState: Record<string, boolean> = {};
    const shouldCollapse = !isAllCollapsed;
    visibleGroups.forEach((g) => {
      newState[g.id] = shouldCollapse;
    });
    // Nếu thu gọn tất cả, vẫn giữ mở group đang active để tiện định vị
    if (shouldCollapse) {
      const currentGroup = visibleGroups.find((g) => g.items.some((i) => pathname === i.href));
      if (currentGroup) {
        newState[currentGroup.id] = false;
      }
    }
    setCollapsedGroups(newState);
    try {
      localStorage.setItem('bru_sidebar_collapsed_groups', JSON.stringify(newState));
    } catch {}
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 flex flex-col bg-[#09110d] border-r border-[#d4af37]/15 transition-transform duration-300 ease-in-out shadow-2xl ${
          isDesktopOpen ? 'lg:translate-x-0' : 'lg:-translate-x-full'
        } ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-20 px-5 flex items-center justify-between border-b border-white/[0.06] bg-[#070e0a]/80 backdrop-blur-md">
          <Link
            href={admin?.position === 'warehouse' ? '/inventory' : '/products'}
            className="flex items-center gap-3 group min-w-0"
          >
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#122319] to-[#070e0a] border border-[#d4af37]/40 flex items-center justify-center shadow-[0_0_15px_rgba(212,175,55,0.2)] group-hover:border-[#d4af37] transition-colors shrink-0">
              <FontAwesomeIcon icon={faCrown} className="text-[#d4af37] text-base" />
            </div>
            <div className="min-w-0 truncate">
              <div className="text-sm font-semibold tracking-[0.2em] text-white uppercase font-sans flex items-center gap-1.5 truncate">
                BRU_WATCH<span className="text-[#d4af37]"></span>
              </div>
              <div className="text-[10px] tracking-[0.25em] text-[#d4af37]/70 uppercase font-light truncate">
                LUXURY HORLOGERIE
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1">
            {/* Desktop collapse button */}
            {onToggleDesktop && (
              <button
                onClick={onToggleDesktop}
                className="p-2 rounded-lg text-stone-400 hover:text-[#d4af37] hover:bg-white/[0.05] hidden lg:block transition-colors cursor-pointer"
                title="Thu gọn thanh điều hướng (Ẩn)"
              >
                <FontAwesomeIcon icon={faAnglesLeft} className="text-xs" />
              </button>
            )}

            {/* Close button for mobile */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/[0.05] lg:hidden cursor-pointer"
            >
              <FontAwesomeIcon icon={faXmark} className="text-base" />
            </button>
          </div>
        </div>

        {/* Position-Specific Status Banner */}
        <div className="mx-4 my-2.5 px-3.5 py-2 rounded-lg bg-[#0c1a13]/80 border border-[#d4af37]/20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <div className="text-[11px] leading-tight">
              <span className="text-emerald-400 font-medium block">Hệ Thống Trực Tuyến</span>
              <span className="text-stone-400 text-[10px]">{totalVisibleItems} chức năng khả dụng</span>
            </div>
          </div>
          <span className="text-[10px] text-[#d4af37] font-mono font-medium bg-[#d4af37]/10 px-2 py-0.5 rounded border border-[#d4af37]/20">
            {admin?.name || 'Admin'}
          </span>
        </div>

        {/* Subsystems Control Bar: Title & Toggle All Button */}
        <div className="px-4 pt-1.5 pb-1 flex items-center justify-between text-xs font-mono">
          <span className="text-[10px] uppercase font-bold tracking-[0.18em] text-stone-400">
            Phân Hệ Chức Năng
          </span>
          <button
            onClick={toggleAllGroups}
            className="px-2 py-0.5 rounded text-[10px] bg-white/[0.04] hover:bg-[#d4af37]/15 border border-white/[0.08] hover:border-[#d4af37]/35 text-stone-300 hover:text-[#d4af37] transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            title={isAllCollapsed ? 'Mở tất cả các phân hệ chức năng' : 'Thu gọn tất cả các phân hệ'}
          >
            <FontAwesomeIcon icon={isAllCollapsed ? faFolderOpen : faFolder} className="text-[9px]" />
            <span>{isAllCollapsed ? 'Mở Tất Cả' : 'Thu Gọn'}</span>
          </button>
        </div>

        {/* Grouped Navigation Section with Accordion */}
        <nav className="flex-1 px-3 space-y-2 overflow-y-auto py-1 custom-scrollbar">
          {visibleGroups.map((group, groupIndex) => {
            const isCollapsed = Boolean(collapsedGroups[group.id]);
            const hasActiveItem = group.items.some((i) => pathname === i.href);
            const groupPendingCount = group.items.reduce((sum, item) => sum + (badgeCounts[item.href] || 0), 0);

            return (
              <div key={group.id} className="space-y-1">
                {/* Group Header Button (Accordion Trigger) */}
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-[10px] uppercase font-bold tracking-[0.16em] rounded-lg transition-all text-left cursor-pointer group/hdr ${
                    hasActiveItem
                      ? 'text-[#d4af37] bg-[#d4af37]/5'
                      : isCollapsed
                      ? 'text-stone-400 hover:text-[#d4af37] hover:bg-white/[0.03]'
                      : 'text-[#d4af37]/90 hover:bg-white/[0.03]'
                  } ${groupIndex > 0 ? 'mt-1.5 border-t border-white/[0.05] pt-2' : 'pt-1'}`}
                >
                  <div className="flex items-center gap-2">
                    <FontAwesomeIcon
                      icon={isCollapsed ? faChevronRight : faChevronDown}
                      className={`text-[8px] transition-transform duration-200 ${
                        hasActiveItem
                          ? 'text-[#d4af37]'
                          : isCollapsed
                          ? 'text-stone-500 group-hover/hdr:text-[#d4af37]'
                          : 'text-[#d4af37]'
                      }`}
                    />
                    <span className="font-semibold">{group.title}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {groupPendingCount > 0 && (
                      <span
                        className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40"
                        title={`${groupPendingCount} việc chờ xử lý trong phân hệ này`}
                      >
                        {groupPendingCount > 99 ? '99+' : groupPendingCount}
                      </span>
                    )}
                    <span className={`font-mono text-[9px] px-1.5 py-0.2 rounded border transition-colors ${
                      hasActiveItem
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/30 text-[#d4af37]'
                        : 'bg-black/40 border-white/[0.06] text-stone-500'
                    }`}>
                      {group.items.length}
                    </span>
                  </div>
                </button>

                {/* Group Items (Collapsible body) */}
                {!isCollapsed && (
                  <div className="space-y-0.5 animate-fadeIn">
                    {group.items.map((item) => {
                      const isActive = pathname === item.href;
                      const count = badgeCounts[item.href] ?? (typeof item.badge === 'number' ? item.badge : 0);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={onClose}
                          className={`group flex items-center justify-between px-3 py-2 rounded-lg text-xs font-normal transition-all duration-200 ${
                            isActive
                              ? 'bg-gradient-to-r from-[#00844e]/20 to-transparent text-[#f4f6f5] border-l-2 border-[#d4af37] font-medium shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]'
                              : 'text-stone-300 hover:text-white hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                                isActive
                                  ? 'text-[#d4af37] bg-[#d4af37]/10'
                                  : 'text-stone-400 group-hover:text-[#d4af37]'
                              }`}
                            >
                              <FontAwesomeIcon icon={item.icon} className="text-xs" />
                            </div>
                            <span className="tracking-wide text-xs">{item.name}</span>
                          </div>

                          {count > 0 && (
                            <span
                              className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#d4af37]/20 text-[#d4af37] border border-[#d4af37]/45 shadow-sm shrink-0 min-w-[20px] text-center"
                              title={`${count} công việc / thông báo chờ xử lý`}
                            >
                              {count > 99 ? '99+' : count}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Admin Profile & Exit Footer */}
        <div className="p-3 border-t border-white/[0.06] bg-[#070e0a]/90">
          <div className="p-2.5 rounded-lg bg-[#0c1611] border border-white/[0.05] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#d4af37] to-[#00844e] p-[1.5px] shadow-sm shrink-0">
                <div className="w-full h-full rounded-full bg-[#070e0a] flex items-center justify-center text-[11px] font-semibold text-[#d4af37]">
                  {admin?.name ? admin.name.substring(0, 2).toUpperCase() : 'AD'}
                </div>
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-medium text-stone-200 truncate">
                  {admin?.name || 'Quản Trị Viên'}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.2 rounded border font-medium truncate ${positionInfo.badgeColor}`}
                  >
                    {positionInfo.shortTitle}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={logout}
              title="Đăng xuất khỏi hệ thống"
              className="p-1.5 text-stone-400 hover:text-red-400 hover:bg-white/[0.04] rounded transition-colors shrink-0"
            >
              <FontAwesomeIcon icon={faRightFromBracket} className="text-xs" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

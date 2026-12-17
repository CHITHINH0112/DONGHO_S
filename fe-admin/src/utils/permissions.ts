import { AdminAccount } from '@/context/AdminAuthContext';

export type AdminPosition = 'manager' | 'sales' | 'warehouse' | 'technician' | string;

export type PermissionKey =
  | 'DASHBOARD_VIEW'
  | 'DASHBOARD_FINANCIALS'
  | 'PRODUCTS_VIEW'
  | 'PRODUCTS_MANAGE'
  | 'BRANDS_MANAGE'
  | 'CATEGORIES_MANAGE'
  | 'FEATURES_MANAGE'
  | 'INVENTORY_VIEW'
  | 'INVENTORY_CONFIRM'
  | 'ORDERS_VIEW'
  | 'ORDERS_CREATE'
  | 'SHIFTS_VIEW'
  | 'SHIFTS_MANAGE'
  | 'WARRANTIES_VIEW'
  | 'WARRANTIES_MANAGE'
  | 'APPROVALS_VIEW'
  | 'APPROVALS_REQUEST'
  | 'APPROVALS_PROCESS'
  | 'STAFF_MANAGE'
  | 'AUDIT_LOGS_VIEW'
  | 'SETTINGS_MANAGE'
  | 'VOUCHERS_VIEW'
  | 'VOUCHERS_MANAGE'
  | 'SHIPMENTS_MANAGE'
  | 'BANNERS_MANAGE'
  | 'RETURNS_VIEW'
  | 'RETURNS_MANAGE'
  | 'REVIEWS_VIEW'
  | 'REVIEWS_MANAGE';

// Matrix mapping permissions to positions
const POSITION_PERMISSIONS: Record<string, PermissionKey[]> = {
  // Manager / Admin: Toàn quyền tối cao
  manager: [
    'DASHBOARD_VIEW',
    'DASHBOARD_FINANCIALS',
    'PRODUCTS_VIEW',
    'PRODUCTS_MANAGE',
    'BRANDS_MANAGE',
    'CATEGORIES_MANAGE',
    'FEATURES_MANAGE',
    'INVENTORY_VIEW',
    'INVENTORY_CONFIRM',
    'ORDERS_VIEW',
    'ORDERS_CREATE',
    'SHIFTS_VIEW',
    'SHIFTS_MANAGE',
    'WARRANTIES_VIEW',
    'WARRANTIES_MANAGE',
    'APPROVALS_VIEW',
    'APPROVALS_REQUEST',
    'APPROVALS_PROCESS',
    'STAFF_MANAGE',
    'AUDIT_LOGS_VIEW',
    'SETTINGS_MANAGE',
    'VOUCHERS_VIEW',
    'VOUCHERS_MANAGE',
    'SHIPMENTS_MANAGE',
    'BANNERS_MANAGE',
    'RETURNS_VIEW',
    'RETURNS_MANAGE',
    'REVIEWS_VIEW',
    'REVIEWS_MANAGE',
  ],

  // Sales: Tư vấn bán hàng kiêm Thu ngân trực két (Không có quyền xem Báo cáo & Thống kê doanh thu)
  sales: [
    'PRODUCTS_VIEW',
    'ORDERS_VIEW',
    'ORDERS_CREATE',
    'SHIFTS_VIEW',
    'SHIFTS_MANAGE',
    'WARRANTIES_VIEW',
    'APPROVALS_VIEW',
    'APPROVALS_REQUEST',
    'VOUCHERS_VIEW',
    'RETURNS_VIEW',
    'RETURNS_MANAGE',
  ],

  // Warehouse: Thủ kho (Chỉ kiểm định đối chiếu Serial, tình trạng hàng và xác nhận nhập kho)
  warehouse: [
    'PRODUCTS_VIEW', // Chỉ xem danh sách và thông số mẫu đồng hồ (Read-only, KHÔNG được tạo/sửa/xóa)
    'FEATURES_MANAGE', // Quản lý tính năng kỹ thuật của đồng hồ
    'INVENTORY_VIEW', // Vào trang Kiểm Kho & Serial
    'INVENTORY_CONFIRM', // Xác nhận serial & báo sai lệch
    'ORDERS_VIEW', // Xem đơn để điều phối đóng gói & xuất kho
    'SHIPMENTS_MANAGE', // Quản lý đóng gói & giao vận GHN
    'RETURNS_VIEW',
    'RETURNS_MANAGE',
  ],

  // Technician: Kỹ thuật viên đồng hồ, phòng lab bảo hành
  technician: [
    'PRODUCTS_VIEW', // Xem thông số bộ máy calibre
    'WARRANTIES_VIEW',
    'WARRANTIES_MANAGE',
    'APPROVALS_VIEW',
    'APPROVALS_REQUEST',
    'RETURNS_VIEW',
    'RETURNS_MANAGE',
  ],
};

// Route permission requirements
const ROUTE_PERMISSIONS: Record<string, PermissionKey> = {
  '/': 'DASHBOARD_VIEW',
  '/products': 'PRODUCTS_VIEW',
  '/inventory': 'INVENTORY_VIEW',
  '/brands': 'BRANDS_MANAGE',
  '/categories': 'CATEGORIES_MANAGE',
  '/features': 'FEATURES_MANAGE',
  '/orders': 'ORDERS_VIEW',
  '/returns': 'RETURNS_VIEW',
  '/shipments': 'SHIPMENTS_MANAGE',
  '/shifts': 'SHIFTS_VIEW',
  '/vnpay': 'SHIFTS_VIEW',
  '/warranties': 'WARRANTIES_VIEW',
  '/services': 'WARRANTIES_VIEW',
  '/approvals': 'APPROVALS_VIEW',
  '/staff': 'STAFF_MANAGE',
  '/vouchers': 'VOUCHERS_VIEW',
  '/banners': 'BANNERS_MANAGE',
  '/reviews': 'REVIEWS_VIEW',
  '/settings': 'SETTINGS_MANAGE',
};

/**
 * Kiểm tra xem admin/staff có quyền cụ thể hay không
 */
export function hasPermission(admin: AdminAccount | null, permission: PermissionKey): boolean {
  if (!admin) return false;

  // Role admin luôn có full quyền
  if (admin.role === 'admin') return true;

  const position = (admin.position || 'sales').toLowerCase();
  const permissions = POSITION_PERMISSIONS[position] || [];
  return permissions.includes(permission);
}

/**
 * Kiểm tra xem tài khoản có thể truy cập route hay không
 */
export function canAccessRoute(admin: AdminAccount | null, pathname: string): boolean {
  if (!admin) return false;
  if (admin.role === 'admin') return true;

  // Chuẩn hóa pathname (loại trừ query params)
  const cleanPath = pathname.split('?')[0];

  // Tìm permission yêu cầu cho route
  const requiredPermission = ROUTE_PERMISSIONS[cleanPath];
  if (!requiredPermission) {
    // Nếu route con, ví dụ /products/123
    const parentRoute = Object.keys(ROUTE_PERMISSIONS).find(
      (r) => r !== '/' && cleanPath.startsWith(r)
    );
    if (parentRoute) {
      return hasPermission(admin, ROUTE_PERMISSIONS[parentRoute]);
    }
    return true;
  }

  return hasPermission(admin, requiredPermission);
}

/**
 * Lấy danh xưng chức vụ hiển thị
 */
export function getPositionBadgeInfo(position?: string, role?: string) {
  const pos = (position || '').toLowerCase();

  if (role === 'admin' || pos === 'manager') {
    return {
      title: 'Tổng Quản Lý Boutique',
      shortTitle: 'Manager',
      badgeColor: 'border-[#d4af37]/40 bg-[#d4af37]/15 text-[#d4af37]',
      tagColor: 'text-[#d4af37]',
      canApprove: true,
      canManageStaff: true,
      canAccessCashRegister: true,
    };
  }

  if (pos === 'sales') {
    return {
      title: 'Tư Vấn & Thu Ngân Trực Ca',
      shortTitle: 'Sales & Thu Ngân',
      badgeColor: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
      tagColor: 'text-emerald-400',
      canApprove: false,
      canManageStaff: false,
      canAccessCashRegister: true,
    };
  }

  if (pos === 'warehouse') {
    return {
      title: 'Quản Lý Kho & Số Serial',
      shortTitle: 'Thủ Kho',
      badgeColor: 'border-amber-500/40 bg-amber-500/15 text-amber-400',
      tagColor: 'text-amber-400',
      canApprove: false,
      canManageStaff: false,
      canAccessCashRegister: false,
    };
  }

  if (pos === 'technician') {
    return {
      title: 'Kỹ Thuật Viên Trưởng',
      shortTitle: 'Kỹ Thuật Viên',
      badgeColor: 'border-sky-500/40 bg-sky-500/15 text-sky-400',
      tagColor: 'text-sky-400',
      canApprove: false,
      canManageStaff: false,
      canAccessCashRegister: false,
    };
  }

  return {
    title: 'Nhân Viên Nội Bộ',
    shortTitle: 'Staff',
    badgeColor: 'border-white/20 bg-white/10 text-stone-300',
    tagColor: 'text-stone-300',
    canApprove: false,
    canManageStaff: false,
    canAccessCashRegister: false,
  };
}

import {
  Order,
  OrderItem,
  ProductVariant,
  Product,
  ProductReview,
  Warranty,
  WarrantyClaim,
  ServiceTicket,
  ServiceTicketItem,
  ServiceBooking,
  RepairTicket,
  SerialNumber,
  WatchService,
  OrderReturn,
} from '../models/index.js';

const ORDER_STATUS_META = {
  pending: {
    title: 'Đơn hàng đang chờ xác nhận',
    tone: 'amber',
  },
  confirmed: {
    title: 'Đơn hàng đã được xác nhận',
    tone: 'sky',
  },
  packing: {
    title: 'Đơn hàng đang được niêm phong tại kho Vault',
    tone: 'purple',
  },
  shipping: {
    title: 'Đơn hàng đang trên đường giao đến bạn',
    tone: 'sky',
  },
  completed: {
    title: 'Đơn hàng đã giao thành công',
    tone: 'emerald',
  },
  cancelled: {
    title: 'Đơn hàng đã bị hủy',
    tone: 'rose',
  },
  returned: {
    title: 'Đơn hàng đã được xử lý đổi / trả',
    tone: 'amber',
  },
};

const CLAIM_STATUS_META = {
  received: { label: 'Đã tiếp nhận yêu cầu bảo hành', tone: 'amber' },
  processing: { label: 'Kỹ thuật viên đang kiểm tra & bảo hành', tone: 'sky' },
  resolved: { label: 'Đã hoàn tất xử lý bảo hành', tone: 'emerald' },
  returned: { label: 'Đã bàn giao lại đồng hồ bảo hành', tone: 'emerald' },
  cancelled: { label: 'Yêu cầu bảo hành đã hủy', tone: 'rose' },
};

const TICKET_STATUS_META = {
  received: { label: 'Phiếu sửa chữa đã tiếp nhận tại xưởng', tone: 'amber' },
  repairing: { label: 'Thợ chế tác đang thực hiện sửa chữa / bảo dưỡng', tone: 'sky' },
  ready_for_pickup: { label: 'Đồng hồ đã sửa xong — Sẵn sàng bàn giao', tone: 'emerald' },
  completed: { label: 'Phiếu sửa chữa / bảo dưỡng đã hoàn tất', tone: 'emerald' },
  cancelled: { label: 'Phiếu dịch vụ đã hủy', tone: 'rose' },
};

const REPAIR_STATUS_META = {
  received: { label: 'Đã tiếp nhận đồng hồ sửa chữa', tone: 'amber' },
  inspecting: { label: 'Đang kiểm định kỹ thuật bộ máy', tone: 'sky' },
  in_progress: { label: 'Đang tiến hành sửa chữa', tone: 'sky' },
  completed: { label: 'Sửa chữa hoàn tất — Chờ bàn giao', tone: 'emerald' },
  delivered: { label: 'Đã bàn giao đồng hồ sau sửa chữa', tone: 'emerald' },
  cancelled: { label: 'Yêu cầu sửa chữa đã hủy', tone: 'rose' },
};

const BOOKING_STATUS_META = {
  pending: { label: 'Lịch hẹn bảo dưỡng đang chờ xác nhận', tone: 'amber' },
  confirmed: { label: 'Lịch hẹn bảo dưỡng tại Boutique đã xác nhận', tone: 'emerald' },
  completed: { label: 'Buổi chăm sóc đồng hồ đã hoàn tất', tone: 'emerald' },
  cancelled: { label: 'Lịch hẹn bảo dưỡng đã hủy', tone: 'rose' },
};

const RETURN_STATUS_META = {
  pending_inspection: { label: 'Phiếu đổi/trả đang chờ thẩm định kỹ thuật', tone: 'amber' },
  pending_admin_approval: { label: 'Phiếu đổi/trả đang chờ quản lý phê duyệt', tone: 'amber' },
  approved: { label: 'Phiếu đổi/trả đã được phê duyệt', tone: 'sky' },
  completed: { label: 'Phiếu đổi/trả đã hoàn tất', tone: 'emerald' },
  rejected: { label: 'Phiếu đổi/trả chưa được chấp thuận', tone: 'rose' },
};

/**
 * Tổng hợp toàn bộ thông báo cho khách hàng đã đăng nhập:
 * - Trạng thái đơn hàng
 * - Lời mời đánh giá sản phẩm sau khi mua (khi đơn completed và item chưa review)
 * - Trạng thái đánh giá (đã duyệt / phản hồi từ Admin)
 * - Thẻ bảo hành điện tử, yêu cầu bảo hành & phiếu sửa chữa/lịch hẹn kỹ thuật
 */
export const getUserNotifications = async (userId) => {
  const [
    orders,
    warranties,
    warrantyClaims,
    serviceTickets,
    repairTickets,
    serviceBookings,
    myReviews,
    orderReturns,
  ] = await Promise.all([
    Order.findAll({
      where: { userId },
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [
                {
                  model: Product,
                  as: 'product',
                  attributes: ['id', 'name', 'slug', 'imageUrl'],
                },
              ],
            },
            {
              model: ProductReview,
              as: 'review',
              required: false,
            },
          ],
        },
      ],
      order: [['id', 'DESC']],
      limit: 20,
    }).catch(() => []),

    Warranty.findAll({
      where: { userId },
      include: [
        {
          model: SerialNumber,
          as: 'serialNumber',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [
                {
                  model: Product,
                  as: 'product',
                  attributes: ['id', 'name'],
                },
              ],
            },
          ],
        },
      ],
      order: [['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    WarrantyClaim.findAll({
      where: { customerId: userId },
      include: [
        {
          model: SerialNumber,
          as: 'serialNumber',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
            },
          ],
        },
        {
          model: WatchService,
          as: 'service',
          attributes: ['id', 'name'],
        },
      ],
      order: [['updatedAt', 'DESC'], ['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    ServiceTicket.findAll({
      where: { customerId: userId },
      include: [
        {
          model: SerialNumber,
          as: 'serialNumber',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
            },
          ],
        },
        {
          model: ServiceTicketItem,
          as: 'items',
          include: [{ model: WatchService, as: 'service', attributes: ['id', 'name'] }],
        },
      ],
      order: [['updatedAt', 'DESC'], ['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    RepairTicket.findAll({
      where: { customerId: userId },
      include: [
        {
          model: SerialNumber,
          as: 'serialNumber',
          include: [
            {
              model: ProductVariant,
              as: 'variant',
              include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }],
            },
          ],
        },
        {
          model: WatchService,
          as: 'service',
          attributes: ['id', 'name'],
        },
      ],
      order: [['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    ServiceBooking.findAll({
      where: { userId },
      include: [
        {
          model: WatchService,
          as: 'service',
          attributes: ['id', 'name'],
        },
      ],
      order: [['updatedAt', 'DESC'], ['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    ProductReview.findAll({
      where: { userId },
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name'],
        },
      ],
      order: [['updatedAt', 'DESC'], ['id', 'DESC']],
      limit: 15,
    }).catch(() => []),

    OrderReturn.findAll({
      include: [
        {
          model: Order,
          as: 'order',
          where: { userId },
          attributes: ['id', 'orderCode'],
        },
      ],
      order: [['id', 'DESC']],
      limit: 15,
    }).catch(() => []),
  ]);

  const notifications = [];
  let ordersCount = 0;
  let warrantyAndRepairCount = 0;
  let reviewPromptsCount = 0;

  // 1. Đơn hàng & Lời mời đánh giá sau mua
  for (const order of orders) {
    const firstProdName = order.items?.[0]?.variant?.product?.name || 'Đồng hồ chế tác';
    const extraCount = (order.items?.length || 1) - 1;
    const itemSummary = extraCount > 0 ? `${firstProdName} (+${extraCount} mẫu)` : firstProdName;
    const meta = ORDER_STATUS_META[order.orderStatus] || {
      title: `Cập nhật đơn hàng (${order.orderStatus})`,
      tone: 'stone',
    };

    notifications.push({
      id: `order-${order.id}-${order.orderStatus}`,
      category: 'order',
      title: `${meta.title} • #${order.orderCode}`,
      message: `${itemSummary} • Tổng thanh toán: ${Number(order.tongTienDonHang || 0).toLocaleString('vi-VN')} ₫`,
      tone: meta.tone,
      statusBadge: order.orderStatus,
      href: `/account/orders/${order.id}`,
      createdAt: order.createdAt,
      priority: order.orderStatus === 'shipping' ? 2 : 1,
    });
    ordersCount++;

    // Thông báo mời đánh giá từng sản phẩm đã mua trong đơn đã hoàn tất
    if (order.orderStatus === 'completed') {
      for (const item of order.items || []) {
        if (!item.review) {
          const prodName = item.variant?.product?.name || 'Đồng hồ cao cấp';
          const sku = item.variant?.sku || '';
          reviewPromptsCount++;
          notifications.push({
            id: `review-prompt-${item.id}`,
            category: 'review',
            title: `Bạn có thể đánh giá sản phẩm đã mua`,
            message: `Đơn #${order.orderCode} đã bàn giao thành công. Hãy chia sẻ cảm nhận về "${prodName}"${sku ? ` (${sku})` : ''}.`,
            tone: 'gold',
            statusBadge: 'Chờ đánh giá',
            href: `/account/orders?reviewOrder=${order.id}&reviewItem=${item.id}`,
            createdAt: order.createdAt,
            priority: 3,
            meta: {
              orderId: order.id,
              orderItemId: item.id,
              productId: item.variant?.productId || item.variant?.product?.id,
              productName: prodName,
            },
          });
        }
      }
    }
  }

  // 2. Phản hồi / Duyệt đánh giá của User
  for (const rev of myReviews) {
    if (rev.status === 'approved' || rev.adminReply) {
      const prodName = rev.product?.name || 'sản phẩm';
      notifications.push({
        id: `review-status-${rev.id}-${rev.status}-${rev.adminRepliedAt ? 'replied' : 'norep'}`,
        category: 'review',
        title: rev.adminReply
          ? `Concierge đã phản hồi đánh giá của bạn`
          : `Đánh giá của bạn cho "${prodName}" đã được duyệt`,
        message: rev.adminReply
          ? `Phản hồi tại "${prodName}": "${rev.adminReply.slice(0, 90)}${rev.adminReply.length > 90 ? '...' : ''}"`
          : `Đánh giá ${rev.rating}★ của bạn đã hiển thị công khai trên trang sản phẩm.`,
        tone: 'emerald',
        statusBadge: rev.adminReply ? 'Đã phản hồi' : 'Đã duyệt',
        href: `/products/${rev.productId}`,
        createdAt: rev.adminRepliedAt || rev.updatedAt || rev.createdAt,
        priority: 2,
      });
    }
  }

  // 3. Thẻ bảo hành điện tử (Warranties)
  for (const w of warranties) {
    if (w.status === 'void') continue;
    const prodName = w.serialNumber?.variant?.product?.name || 'Đồng hồ chính hãng';
    const serialStr = w.serialNumber?.serialNumber || w.cardCode;
    const isPending = w.status === 'pending_activation';
    warrantyAndRepairCount++;
    notifications.push({
      id: `warranty-${w.id}-${w.status}`,
      category: 'warranty',
      title: isPending
        ? `Thẻ bảo hành chờ kích hoạt (${w.cardCode})`
        : `Thẻ bảo hành điện tử đang hiệu lực (${w.cardCode})`,
      message: isPending
        ? `${prodName} • Serial ${serialStr} đã sẵn sàng. Bấm để kiểm tra & kích hoạt bảo hành.`
        : `${prodName} • Serial ${serialStr} được bảo hành đến ${new Date(w.ngayHetBaoHanh).toLocaleDateString('vi-VN')}.`,
      tone: isPending ? 'amber' : 'emerald',
      statusBadge: isPending ? 'Chờ kích hoạt' : 'Đang hiệu lực',
      href: '/account/warranties',
      createdAt: w.activatedAt || w.startDate,
      priority: isPending ? 2 : 1,
    });
  }

  // 4. Yêu cầu bảo hành (WarrantyClaims)
  for (const c of warrantyClaims) {
    const meta = CLAIM_STATUS_META[c.status] || { label: `Bảo hành: ${c.status}`, tone: 'sky' };
    const prodName = c.serialNumber?.variant?.product?.name || 'Đồng hồ bảo hành';
    const serialStr = c.serialNumber?.serialNumber || `#${c.id}`;
    warrantyAndRepairCount++;
    notifications.push({
      id: `claim-${c.id}-${c.status}`,
      category: 'warranty',
      title: `${meta.label}`,
      message: `${prodName} (${serialStr})${c.service?.name ? ` • Hạng mục: ${c.service.name}` : ''}`,
      tone: meta.tone,
      statusBadge: c.status,
      href: '/account/warranties',
      createdAt: c.updatedAt || c.createdAt,
      priority: c.status === 'resolved' || c.status === 'returned' ? 2 : 1,
    });
  }

  // 5. Phiếu sửa chữa / bảo dưỡng kỹ thuật (ServiceTickets)
  for (const t of serviceTickets) {
    const meta = TICKET_STATUS_META[t.status] || { label: `Phiếu dịch vụ: ${t.status}`, tone: 'sky' };
    const watchLabel = t.isExternalWatch
      ? `${t.externalBrand || ''} ${t.externalModel || 'Đồng hồ'}`.trim()
      : t.serialNumber?.variant?.product?.name || 'Đồng hồ chế tác';
    const firstSrv = t.items?.[0]?.service?.name;
    warrantyAndRepairCount++;
    notifications.push({
      id: `service-ticket-${t.id}-${t.status}`,
      category: 'repair',
      title: `${meta.label} • #${t.ticketCode}`,
      message: `${watchLabel}${firstSrv ? ` • ${firstSrv}` : ''}`,
      tone: meta.tone,
      statusBadge: t.status,
      href: '/account/warranties?tab=tickets',
      createdAt: t.updatedAt || t.createdAt,
      priority: t.status === 'ready_for_pickup' ? 3 : 1,
    });
  }

  // 6. Phiếu sửa chữa cũ (RepairTickets - nếu có)
  for (const r of repairTickets) {
    const meta = REPAIR_STATUS_META[r.status] || { label: `Sửa chữa: ${r.status}`, tone: 'sky' };
    const watchLabel = r.serialNumber?.variant?.product?.name || 'Đồng hồ sửa chữa';
    warrantyAndRepairCount++;
    notifications.push({
      id: `repair-ticket-${r.id}-${r.status}`,
      category: 'repair',
      title: `${meta.label}`,
      message: `${watchLabel}${r.service?.name ? ` • ${r.service.name}` : ''}`,
      tone: meta.tone,
      statusBadge: r.status,
      href: '/account/warranties?tab=tickets',
      createdAt: r.appointmentDate || r.receivedDate,
      priority: r.status === 'completed' ? 2 : 1,
    });
  }

  // 7. Lịch hẹn bảo dưỡng (ServiceBookings)
  for (const b of serviceBookings) {
    const meta = BOOKING_STATUS_META[b.status] || { label: `Lịch hẹn: ${b.status}`, tone: 'amber' };
    warrantyAndRepairCount++;
    notifications.push({
      id: `booking-${b.id}-${b.status}`,
      category: 'repair',
      title: `${meta.label}`,
      message: `${b.watchInfo || 'Bảo dưỡng đồng hồ'}${b.service?.name ? ` • ${b.service.name}` : ''} (${b.preferredDate || ''})`,
      tone: meta.tone,
      statusBadge: b.status,
      href: '/services',
      createdAt: b.updatedAt || b.createdAt,
      priority: 1,
    });
  }

  // 8. Phiếu đổi/trả hàng (OrderReturns)
  for (const ret of orderReturns) {
    const meta = RETURN_STATUS_META[ret.status] || { label: `Đổi/Trả: ${ret.status}`, tone: 'amber' };
    ordersCount++;
    notifications.push({
      id: `return-${ret.id}-${ret.status}`,
      category: 'order',
      title: `${meta.label} • #${ret.order?.orderCode || ret.orderId}`,
      message: `${ret.returnType === 'refund' ? 'Yêu cầu trả hàng hoàn tiền' : 'Yêu cầu đổi sang mẫu mới'} • Lý do: ${String(ret.reason || '').slice(0, 80)}`,
      tone: meta.tone,
      statusBadge: ret.status,
      href: `/account/orders/${ret.orderId}`,
      createdAt: ret.warehouseConfirmedAt || ret.approvedAt || ret.inspectedAt || ret.createdAt,
      priority: 2,
    });
  }

  // Sắp xếp theo thời gian mới nhất (những thông báo mới phát sinh nổi lên trên)
  notifications.sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tB !== tA) return tB - tA;
    return (b.priority || 0) - (a.priority || 0);
  });

  return {
    notifications,
    summary: {
      total: notifications.length,
      orders: ordersCount,
      warrantyAndRepair: warrantyAndRepairCount,
      reviewPrompts: reviewPromptsCount,
    },
  };
};

export default {
  getUserNotifications,
};

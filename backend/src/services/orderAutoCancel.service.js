import { Op } from 'sequelize';
import {
  Order,
  OrderItem,
  SerialNumber,
  Shipment,
  OrderVoucher,
  Voucher,
  AuditLog,
} from '../models/index.js';

/**
 * Tự động quét và hủy các đơn hàng Online trả trước quá hạn thanh toán
 * - Điều kiện hủy:
 *   1. banOnlineHoacOffline = 'online'
 *   2. orderStatus = 'pending' (chưa duyệt, chưa giao shipper)
 *   3. paymentStatus = 'unpaid' (chưa thanh toán)
 *   4. paymentMethod thuộc nhóm trả trước: 'vnpay', 'bank_transfer', 'card', 'momo' (KHÔNG hủy đơn COD)
 *   5. createdAt < now - timeoutMinutes (mặc định 15 phút)
 */
export const autoCancelExpiredUnpaidOrders = async (timeoutMinutes = 15) => {
  try {
    const cutoffDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);

    const expiredOrders = await Order.findAll({
      where: {
        banOnlineHoacOffline: 'online',
        orderStatus: 'pending',
        paymentStatus: 'unpaid',
        paymentMethod: {
          [Op.in]: ['vnpay', 'bank_transfer', 'card', 'momo'],
        },
        createdAt: {
          [Op.lte]: cutoffDate,
        },
      },
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: SerialNumber, as: 'serials' }],
        },
      ],
    });

    if (!expiredOrders || expiredOrders.length === 0) {
      return 0;
    }

    console.log(
      `[AutoCancel] Phát hiện ${expiredOrders.length} đơn hàng online trả trước quá hạn ${timeoutMinutes} phút chưa thanh toán. Đang tự động hủy...`
    );

    let cancelledCount = 0;

    for (const order of expiredOrders) {
      try {
        order.orderStatus = 'cancelled';
        await order.save();

        // Cập nhật shipment status sang cancelled nếu có
        await Shipment.update({ status: 'cancelled' }, { where: { orderId: order.id } });

        // Giải phóng số Seri đang giữ chỗ (reserved -> available)
        for (const item of order.items || []) {
          for (const s of item.serials || []) {
            if (s.status === 'reserved') {
              s.status = 'available';
              s.note = `[TỰ ĐỘNG GIẢI PHÓNG] Đơn #${order.orderCode} quá hạn thanh toán ${timeoutMinutes}p`;
              await s.save();
            }
          }
        }

        // Hoàn trả voucher nếu có sử dụng
        const orderVouchers = await OrderVoucher.findAll({ where: { orderId: order.id } });
        for (const ov of orderVouchers) {
          if (ov.voucherId) {
            await Voucher.decrement('currentUses', {
              by: 1,
              where: { id: ov.voucherId, currentUses: { [Op.gt]: 0 } },
            }).catch(() => {});
          }
        }

        // Ghi Audit Log hệ thống
        await AuditLog.create({
          adminId: null,
          action: 'AUTO_CANCEL_EXPIRED_ORDER',
          targetType: 'orders',
          targetId: order.id,
          details: `[TỰ ĐỘNG HỦY ĐƠN QUÁ HẠN] Đơn hàng online #${order.orderCode} (${order.paymentMethod}) bị hủy tự động do quá hạn thanh toán ${timeoutMinutes} phút. Toàn bộ serial đã được trả lại kho.`,
        }).catch(() => {});

        cancelledCount++;
      } catch (orderErr) {
        console.error(`[AutoCancel Error] Lỗi khi hủy đơn #${order.id}:`, orderErr.message);
      }
    }

    if (cancelledCount > 0) {
      console.log(`[AutoCancel] Đã hủy thành công ${cancelledCount} đơn hàng quá hạn thanh toán và giải phóng kho.`);
    }

    return cancelledCount;
  } catch (error) {
    console.error('[AutoCancel Error] Lỗi trong quá trình quét đơn hàng quá hạn:', error.message);
    return 0;
  }
};

let autoCancelTimer = null;

/**
 * Khởi động tiến trình background timer quét đơn quá hạn định kỳ
 * @param {number} intervalSeconds Chu kỳ quét (mặc định 60 giây)
 * @param {number} timeoutMinutes Thời gian hết hạn thanh toán (mặc định 15 phút)
 */
export const startAutoCancelJob = (intervalSeconds = 60, timeoutMinutes = 15) => {
  if (autoCancelTimer) return;

  console.log(
    `[AutoCancel Service] Đã kích hoạt tiến trình tự động hủy đơn quá hạn (Quét mỗi ${intervalSeconds}s, timeout ${timeoutMinutes} phút).`
  );

  // Quét ngay lần đầu tiên
  autoCancelExpiredUnpaidOrders(timeoutMinutes).catch(() => {});

  // Lặp lại định kỳ
  autoCancelTimer = setInterval(() => {
    autoCancelExpiredUnpaidOrders(timeoutMinutes).catch(() => {});
  }, intervalSeconds * 1000);
};

export const stopAutoCancelJob = () => {
  if (autoCancelTimer) {
    clearInterval(autoCancelTimer);
    autoCancelTimer = null;
  }
};

export default {
  autoCancelExpiredUnpaidOrders,
  startAutoCancelJob,
  stopAutoCancelJob,
};

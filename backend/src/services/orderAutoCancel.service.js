import { Op } from 'sequelize';
import {
  sequelize,
  Order,
  OrderItem,
  SerialNumber,
  Shipment,
} from '../models/index.js';
import { refundOrderVouchers } from './crm.service.js';
import { recordAuditLog } from '../middlewares/audit.middleware.js';
import { emitAdminEvent } from './realtime.service.js';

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
      const transaction = await sequelize.transaction();
      try {
        const lockedOrder = await Order.findByPk(order.id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!lockedOrder || lockedOrder.orderStatus !== 'pending' || lockedOrder.paymentStatus !== 'unpaid') {
          await transaction.rollback();
          continue;
        }

        lockedOrder.orderStatus = 'cancelled';
        await lockedOrder.save({ transaction });

        // Cập nhật shipment status sang cancelled nếu có
        await Shipment.update({ status: 'cancelled' }, { where: { orderId: lockedOrder.id }, transaction });

        // Giải phóng số Seri đang giữ chỗ (reserved -> available)
        for (const item of order.items || []) {
          for (const s of item.serials || []) {
            await SerialNumber.update(
              {
                status: 'available',
                note: `[TỰ ĐỘNG GIẢI PHÓNG] Đơn #${lockedOrder.orderCode} quá hạn thanh toán ${timeoutMinutes}p`,
              },
              {
                where: { id: s.id, status: 'reserved' },
                transaction,
              }
            );
          }
        }

        // Hoàn trả voucher + bật lại UserVoucher trong ví khách hàng
        await refundOrderVouchers(lockedOrder.id, transaction);

        await transaction.commit();

        // Ghi Audit Log hệ thống đúng schema
        await recordAuditLog({
          actorType: 'system',
          actorId: null,
          action: 'update',
          tableName: 'orders',
          recordId: lockedOrder.id,
          note: `[TỰ ĐỘNG HỦY ĐƠN QUÁ HẠN] Đơn hàng online #${lockedOrder.orderCode} (${lockedOrder.paymentMethod}) bị hủy tự động do quá hạn thanh toán ${timeoutMinutes} phút. Toàn bộ serial đã được trả lại kho.`,
        }).catch(() => {});

        cancelledCount++;
      } catch (orderErr) {
        if (transaction && !transaction.finished) {
          await transaction.rollback().catch(() => {});
        }
        console.error(`[AutoCancel Error] Lỗi khi hủy đơn #${order.id}:`, orderErr.message);
      }
    }

    if (cancelledCount > 0) {
      console.log(`[AutoCancel] Đã hủy thành công ${cancelledCount} đơn hàng quá hạn thanh toán và giải phóng kho.`);
      emitAdminEvent({
        topic: 'orders',
        action: 'auto_cancelled',
        summary: `Tự động hủy ${cancelledCount} đơn quá hạn thanh toán`,
        positions: ['sales', 'warehouse'],
      });
      emitAdminEvent({
        topic: 'inventory',
        action: 'released',
        positions: ['warehouse'],
      });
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

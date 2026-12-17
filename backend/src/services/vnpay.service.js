import crypto from 'crypto';
import querystring from 'qs';
import { Op } from 'sequelize';
import { sequelize, Order, PaymentTransaction, ServiceTicket, OrderReturn, CashierShift } from '../models/index.js';
import { emitAdminEvent } from './realtime.service.js';

function sortObject(obj) {
  const sorted = {};
  const str = [];
  let key;
  for (key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      str.push(encodeURIComponent(key));
    }
  }
  str.sort();
  for (key = 0; key < str.length; key++) {
    sorted[str[key]] = encodeURIComponent(obj[decodeURIComponent(str[key])]).replace(/%20/g, '+');
  }
  return sorted;
}

export const createPaymentUrl = ({
  orderId,
  targetType = 'order',
  targetId = null,
  amount,
  orderInfo = 'Thanh toan don hang dong ho luxury',
  ipAddr = '127.0.0.1',
  bankCode = '',
}) => {
  const tmnCode = process.env.VNP_TMN_CODE || 'FLGXK8RF';
  const secretKey = process.env.VNP_HASH_SECRET || 'TQCQZKDOGQLPMFDLSOHTGZYDZXXPGHNT';
  let vnpUrl = process.env.VNP_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  const returnUrl = process.env.VNP_RETURN_URL || 'http://localhost:3000/checkout/success';

  const date = new Date();
  const formatVNPayDate = (d) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}${hours}${minutes}${seconds}`;
  };

  const createDate = formatVNPayDate(date);
  const expireDate = formatVNPayDate(new Date(date.getTime() + 15 * 60 * 1000));

  const locale = 'vn';
  const currCode = 'VND';

  // vnp_TxnRef bắt buộc phải DUY NHẤT trong ngày cho mỗi lần tạo phiên trên VNPay.
  const resolvedId = targetId || orderId;
  const prefix =
    targetType === 'service_ticket' ? 'SRV-' : targetType === 'order_return' ? 'RET-' : '';
  const txnRef = `${prefix}${resolvedId}_${Date.now()}`;

  // Chuẩn hóa orderInfo thành ASCII không dấu để tránh sai lệch ký tự đặc biệt
  const cleanOrderInfo = (orderInfo || `Thanh toan don hang ${orderId}`)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s#_-]/g, '')
    .trim();

  let vnp_Params = {};
  vnp_Params['vnp_Version'] = '2.1.0';
  vnp_Params['vnp_Command'] = 'pay';
  vnp_Params['vnp_TmnCode'] = tmnCode;
  vnp_Params['vnp_Locale'] = locale;
  vnp_Params['vnp_CurrCode'] = currCode;
  vnp_Params['vnp_TxnRef'] = txnRef;
  vnp_Params['vnp_OrderInfo'] = cleanOrderInfo;
  vnp_Params['vnp_OrderType'] = 'other';
  vnp_Params['vnp_Amount'] = Math.round(Number(amount) * 100);
  vnp_Params['vnp_ReturnUrl'] = returnUrl;
  vnp_Params['vnp_IpAddr'] = ipAddr;
  vnp_Params['vnp_CreateDate'] = createDate;
  vnp_Params['vnp_ExpireDate'] = expireDate;

  if (bankCode && bankCode.trim() !== '' && bankCode !== 'VNBANK') {
    vnp_Params['vnp_BankCode'] = bankCode;
  }

  vnp_Params = sortObject(vnp_Params);

  const signData = querystring.stringify(vnp_Params, { encode: false });
  const hmac = crypto.createHmac('sha512', secretKey);
  const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');
  vnp_Params['vnp_SecureHash'] = signed;
  vnpUrl += '?' + querystring.stringify(vnp_Params, { encode: false });

  return vnpUrl;
};

export const verifyReturnUrl = async (vnp_Params) => {
  const secretKey = process.env.VNP_HASH_SECRET || 'TQCQZKDOGQLPMFDLSOHTGZYDZXXPGHNT';
  const secureHash = vnp_Params['vnp_SecureHash'];

  const verifyParams = { ...vnp_Params };
  delete verifyParams['vnp_SecureHash'];
  delete verifyParams['vnp_SecureHashType'];

  const sortedParams = sortObject(verifyParams);
  const signData = querystring.stringify(sortedParams, { encode: false });
  const hmac = crypto.createHmac('sha512', secretKey);
  const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');

  const expectedTmn = process.env.VNP_TMN_CODE || 'FLGXK8RF';
  const hashMatch =
    typeof secureHash === 'string' &&
    secureHash.length === signed.length &&
    crypto.timingSafeEqual(Buffer.from(secureHash, 'utf8'), Buffer.from(signed, 'utf8'));
  const tmnMatch = !vnp_Params['vnp_TmnCode'] || vnp_Params['vnp_TmnCode'] === expectedTmn;
  const txnStatusOk = !vnp_Params['vnp_TransactionStatus'] || vnp_Params['vnp_TransactionStatus'] === '00';
  const isSuccess = hashMatch && tmnMatch && txnStatusOk && vnp_Params['vnp_ResponseCode'] === '00';
  const rawTxnRef = String(vnp_Params['vnp_TxnRef'] || '');
  const baseRef = rawTxnRef.includes('_') ? rawTxnRef.split('_')[0] : rawTxnRef;
  const isServiceTicket = baseRef.startsWith('SRV-');
  const isOrderReturn = baseRef.startsWith('RET-');
  const orderId = isServiceTicket || isOrderReturn ? baseRef.replace(/^(SRV-|RET-)/, '') : baseRef;
  const paidAmountVND = Number(vnp_Params['vnp_Amount'] || 0) / 100;

  let matchedOrder = null;
  if (isSuccess && isServiceTicket && orderId) {
    const transaction = await sequelize.transaction();
    try {
      const ticket = await ServiceTicket.findByPk(Number(orderId), { transaction, lock: transaction.LOCK.UPDATE });
      const openShift = await CashierShift.findOne({
        where: { status: 'open' },
        order: [['id', 'DESC']],
        transaction,
      });
      const vnpTxNo = vnp_Params['vnp_TransactionNo'] || `VNP-${Date.now()}`;
      if (ticket) {
        await PaymentTransaction.findOrCreate({
          where: {
            repairTicketId: ticket.id,
            referenceCode: vnpTxNo,
          },
          defaults: {
            repairTicketId: ticket.id,
            shiftId: ticket.cashierShiftId || openShift?.id || null,
            transactionType: 'in',
            paymentMethod: 'vnpay',
            amount: paidAmountVND,
            referenceCode: vnpTxNo,
            note: `Thanh toán Dịch vụ #${ticket.ticketCode} qua VNPay Sandbox - Mã GD: ${vnpTxNo} [REF:${rawTxnRef}]`,
          },
          transaction,
        });
      }
      await transaction.commit();
      emitAdminEvent({
        topic: 'warranties',
        action: 'vnpay_paid',
        entityId: Number(orderId),
        summary: `Phiếu dịch vụ #${ticket?.ticketCode || orderId} đã thanh toán VNPay`,
        positions: ['sales', 'cashier', 'technician'],
        meta: { txnRef: rawTxnRef, transactionNo: vnpTxNo, amount: paidAmountVND },
      });
    } catch (txErr) {
      if (transaction && !transaction.finished) await transaction.rollback().catch(() => {});
      throw txErr;
    }
  } else if (isSuccess && isOrderReturn && orderId) {
    const transaction = await sequelize.transaction();
    try {
      const retItem = await OrderReturn.findByPk(Number(orderId), { transaction, lock: transaction.LOCK.UPDATE });
      const openShift = await CashierShift.findOne({
        where: { status: 'open' },
        order: [['id', 'DESC']],
        transaction,
      });
      const vnpTxNo = vnp_Params['vnp_TransactionNo'] || `VNP-${Date.now()}`;
      if (retItem) {
        await PaymentTransaction.findOrCreate({
          where: {
            orderReturnId: retItem.id,
            referenceCode: vnpTxNo,
          },
          defaults: {
            orderId: retItem.orderId,
            orderReturnId: retItem.id,
            shiftId: openShift?.id || null,
            transactionType: 'in',
            paymentMethod: 'vnpay',
            amount: paidAmountVND,
            referenceCode: vnpTxNo,
            note: `Thanh toán Đổi trả #${retItem.id} qua VNPay Sandbox - Mã GD: ${vnpTxNo} [REF:${rawTxnRef}]`,
          },
          transaction,
        });
      }
      await transaction.commit();
      emitAdminEvent({
        topic: 'returns',
        action: 'vnpay_paid',
        entityId: Number(orderId),
        summary: `Phiếu đổi trả #${orderId} đã thanh toán VNPay`,
        positions: ['sales', 'cashier', 'warehouse'],
        meta: { txnRef: rawTxnRef, transactionNo: vnpTxNo, amount: paidAmountVND },
      });
    } catch (txErr) {
      if (transaction && !transaction.finished) await transaction.rollback().catch(() => {});
      throw txErr;
    }
  } else if (isSuccess && orderId) {
    const transaction = await sequelize.transaction();
    try {
      matchedOrder = await Order.findOne({
        where: isNaN(Number(orderId))
          ? { orderCode: orderId }
          : {
              [Op.or]: [
                { id: Number(orderId) },
                { orderCode: String(orderId) },
              ],
            },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (matchedOrder && matchedOrder.orderStatus !== 'cancelled' && matchedOrder.paymentStatus !== 'paid') {
        const expectedAmount = Number(matchedOrder.tongTienDonHang);
        const vnpTxNo = vnp_Params['vnp_TransactionNo'] || `VNP-${Date.now()}`;
        // KIỂM TRA ĐỐI SOÁT SỐ TIỀN VNPAY
        if (paidAmountVND >= expectedAmount) {
          matchedOrder.paymentStatus = 'paid';
          await matchedOrder.save({ transaction });

          // Ghi nhận giao dịch vào bảng payment_transactions
          try {
            await PaymentTransaction.findOrCreate({
              where: {
                orderId: matchedOrder.id,
                referenceCode: vnpTxNo,
              },
              defaults: {
                orderId: matchedOrder.id,
                transactionType: 'in',
                paymentMethod: 'vnpay',
                amount: paidAmountVND,
                referenceCode: vnpTxNo,
                note: `Thanh toán thành công qua Cổng VNPay Sandbox - Mã GD: ${vnpTxNo}`,
              },
              transaction,
            });
          } catch (txErr) {
            console.warn('[VNPay Service] Ghi transaction cảnh báo:', txErr.message);
          }
        } else {
          matchedOrder.paymentStatus = 'partially_paid';
          await matchedOrder.save({ transaction });
          try {
            await PaymentTransaction.findOrCreate({
              where: {
                orderId: matchedOrder.id,
                referenceCode: vnpTxNo,
              },
              defaults: {
                orderId: matchedOrder.id,
                shiftId: matchedOrder.shiftId || null,
                transactionType: 'in',
                paymentMethod: 'vnpay',
                amount: paidAmountVND,
                referenceCode: vnpTxNo,
                note: `Thanh toán một phần (Hỗn hợp) qua Cổng VNPay Sandbox - Mã GD: ${vnpTxNo}`,
              },
              transaction,
            });
          } catch (txErr) {
            console.warn('[VNPay Service] Ghi transaction hỗn hợp cảnh báo:', txErr.message);
          }
          console.warn(`[VNPay Warning] Đơn hàng #${matchedOrder.id} thanh toán một phần: Nhận ${paidAmountVND}₫ / Tổng ${expectedAmount}₫`);
        }

        await transaction.commit();

        emitAdminEvent({
          topic: 'orders',
          action: 'payment_updated',
          entityId: matchedOrder.id,
          summary: `Đơn #${matchedOrder.orderCode} cập nhật thanh toán VNPay (${matchedOrder.paymentStatus})`,
          positions: ['sales', 'warehouse'],
        });
      } else {
        await transaction.rollback();
      }
    } catch (txErr) {
      if (transaction && !transaction.finished) {
        await transaction.rollback().catch(() => {});
      }
      throw txErr;
    }
  }

  return {
    isSuccess,
    orderId,
    orderCode: matchedOrder?.orderCode || orderId,
    order: matchedOrder,
    responseCode: vnp_Params['vnp_ResponseCode'],
    transactionNo: vnp_Params['vnp_TransactionNo'],
    bankCode: vnp_Params['vnp_BankCode'],
    cardType: vnp_Params['vnp_CardType'],
    amount: paidAmountVND,
  };
};

export default {
  createPaymentUrl,
  verifyReturnUrl,
};


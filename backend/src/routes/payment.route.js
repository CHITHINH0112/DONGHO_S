import express from 'express';
import {
  createVNPayUrl,
  vnpayReturn,
  vnpayIpn,
  handleSepayWebhook,
  checkOrderPaymentStatus,
  resetOrderPaymentStatus,
  getVNPayTransactions,
  checkVNPayStatusByRef,
} from '../controllers/payment.controller.js';
import {
  verifyToken,
  authorizeRoles,
  authorizePositions,
} from '../middlewares/auth.middleware.js';

const router = express.Router();

// VNPay Endpoints
router.post('/vnpay/create-url', verifyToken, createVNPayUrl);
router.get('/vnpay/callback', vnpayReturn);
router.get('/vnpay/ipn', vnpayIpn);
router.get('/vnpay/status-by-ref/:txnRef', verifyToken, checkVNPayStatusByRef);
router.get(
  '/vnpay/transactions',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager', 'sales', 'cashier'),
  getVNPayTransactions
);

// SePay VietQR Payment Automation Endpoints
router.post('/sepay-webhook', handleSepayWebhook);
router.get('/sepay-status/:orderCode', verifyToken, checkOrderPaymentStatus);
router.post(
  '/sepay-reset/:orderCode',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  resetOrderPaymentStatus
);

export default router;


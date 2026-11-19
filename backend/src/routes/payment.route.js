import express from 'express';
import {
  createVNPayUrl,
  vnpayReturn,
  vnpayIpn,
  handleSepayWebhook,
  checkOrderPaymentStatus,
  resetOrderPaymentStatus,
} from '../controllers/payment.controller.js';
import { verifyToken } from '../middlewares/auth.middleware.js';

const router = express.Router();

// VNPay Endpoints
router.post('/vnpay/create-url', verifyToken, createVNPayUrl);
router.get('/vnpay/callback', vnpayReturn);
router.get('/vnpay/ipn', vnpayIpn);

// SePay VietQR Payment Automation Endpoints
router.post('/sepay-webhook', handleSepayWebhook);
router.get('/sepay-status/:orderCode', checkOrderPaymentStatus);
router.post('/sepay-reset/:orderCode', resetOrderPaymentStatus);

export default router;


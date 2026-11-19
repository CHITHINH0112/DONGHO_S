import express from 'express';
import {
  createVNPayUrl,
  vnpayReturn,
  vnpayIpn,
  handleSepayWebhook,
  checkOrderPaymentStatus,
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

export default router;


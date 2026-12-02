import { Router } from 'express';
import {
  getPublicVouchers,
  getMyWallet,
  claimVoucher,
  validateVoucher,
  suggestPOS,
  adminGetAllVouchers,
  adminGetVoucherById,
  adminCreateVoucher,
  adminUpdateVoucher,
  adminDeleteVoucher,
} from '../controllers/voucher.controller.js';
import { verifyToken, optionalToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';

const router = Router();

// ==========================================
// KHÁCH HÀNG (CUSTOMER & STOREFRONT)
// ==========================================

// Danh sách voucher công khai để săn mã
router.get('/public', optionalToken, getPublicVouchers);

// Ví voucher của khách hàng đăng nhập
router.get('/my-wallet', verifyToken, getMyWallet);

// Thu thập mã vào ví (với FOR UPDATE chống race condition)
router.post('/claim', verifyToken, claimVoucher);

// Kiểm tra mã giảm giá khi Checkout
router.post('/validate', optionalToken, validateVoucher);

// ==========================================
// POS BÁN HÀNG TẠI QUẦY (OFFLINE SALE)
// ==========================================
router.post('/pos/suggest', verifyToken, authorizeRoles('admin', 'staff'), suggestPOS);
router.post('/suggest-pos', verifyToken, authorizeRoles('admin', 'staff'), suggestPOS);

// ==========================================
// QUẢN TRỊ VIÊN (ADMIN PORTAL)
// ==========================================
router.get('/admin', verifyToken, authorizeRoles('admin', 'staff'), adminGetAllVouchers);
router.get('/admin/:id', verifyToken, authorizeRoles('admin', 'staff'), adminGetVoucherById);
router.post('/admin', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), adminCreateVoucher);
router.put('/admin/:id', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), adminUpdateVoucher);
router.delete('/admin/:id', verifyToken, authorizeRoles('admin', 'staff'), authorizePositions('manager'), adminDeleteVoucher);

export default router;


import express from 'express';
import {
  getFullDashboard,
  getFinancialOverview,
  getRevenueChart,
  getPopularProducts,
  getBrandDistribution,
} from '../controllers/report.controller.js';
import { verifyToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';

const router = express.Router();

// Yêu cầu đăng nhập tài khoản quản trị (Admin hoặc Manager)
router.use(verifyToken);
router.use(authorizeRoles('admin', 'staff'));
router.use(authorizePositions('manager'));

router.get('/', getFullDashboard);
router.get('/dashboard', getFullDashboard);
router.get('/overview', getFinancialOverview);
router.get('/chart', getRevenueChart);
router.get('/popular-products', getPopularProducts);
router.get('/brands', getBrandDistribution);

export default router;

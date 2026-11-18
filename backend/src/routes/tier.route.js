import { Router } from 'express';
import {
  getAllTiers,
  getTierById,
  createTier,
  updateTier,
  deleteTier,
} from '../controllers/tier.controller.js';
import { verifyToken, authorizeRoles } from '../middlewares/auth.middleware.js';

const router = Router();

// Lấy danh sách hạng thành viên (công khai hoặc quản trị)
router.get('/', getAllTiers);
router.get('/:id', getTierById);

// Quản trị viên thay đổi mốc chi tiêu & tỷ lệ chiết khấu
router.post('/', verifyToken, authorizeRoles('admin'), createTier);
router.put('/:id', verifyToken, authorizeRoles('admin'), updateTier);
router.delete('/:id', verifyToken, authorizeRoles('admin'), deleteTier);

export default router;


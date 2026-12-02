import express from 'express';
import {
  getProducts,
  getProductDetail,
  createProduct,
  updateProduct,
  deleteProduct,
  addProductVariant,
  updateProductVariant,
  deleteProductVariant,
} from '../controllers/product.controller.js';
import { verifyToken, optionalToken, authorizeRoles, authorizePositions } from '../middlewares/auth.middleware.js';
import { requireFields } from '../middlewares/validate.middleware.js';

const router = express.Router();

// Public routes (optionalToken dùng để nhận diện internal admin/staff hiển thị costPrice)
router.get('/', optionalToken, getProducts);
router.get('/:idOrSlug', optionalToken, getProductDetail);

// Protected routes (Admin / Manager only)
router.post(
  '/',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  requireFields('name', 'slug', 'basePrice'),
  createProduct
);

router.put(
  '/:id',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  updateProduct
);

router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  deleteProduct
);

router.post(
  '/:id/variants',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  requireFields('sku', 'price'),
  addProductVariant
);

router.put(
  '/:id/variants/:variantId',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  updateProductVariant
);

router.delete(
  '/:id/variants/:variantId',
  verifyToken,
  authorizeRoles('admin', 'staff'),
  authorizePositions('manager'),
  deleteProductVariant
);

export default router;

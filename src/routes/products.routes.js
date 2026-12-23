import { requireUser, requireAdmin } from '../middleware/auth.js';
import { Router } from 'express';
import {
  listProducts,
  getProductById,
  getProductBySlug,
  createProduct,
  updateProductStock,
  updateProduct,
  deleteProduct
} from '../controllers/products.controller.js';

const router = Router();

router.get('/', listProducts);
router.get('/slug/:slug', getProductBySlug);
router.get('/:id', getProductById);
router.post('/', requireUser, requireAdmin, createProduct);
router.patch('/:id/stock', requireUser, requireAdmin, updateProductStock);
router.patch('/:id', requireUser, requireAdmin, updateProduct);
router.delete('/:id', requireUser, requireAdmin, deleteProduct);

export default router;

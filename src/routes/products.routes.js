import { requireUser, requireAdmin } from '../middleware/auth.js';
import { Router } from 'express';
import {
  listProducts,
  getProductById,
  getProductImage,
  getProductBySlug,
  createProduct,
  updateProductStock,
  updateProduct,
  deleteProduct
} from '../controllers/products.controller.js';

import { uploadProductImage, normalizeProductImage } from '../middleware/productImage.js';

const router = Router();
const productForm = [requireUser, requireAdmin, uploadProductImage, normalizeProductImage];

router.get('/', listProducts);
router.get('/slug/:slug', getProductBySlug);
router.get('/:id/image', getProductImage);
router.get('/:id', getProductById);
router.post('/', productForm, createProduct);
router.patch('/:id/stock', requireUser, requireAdmin, updateProductStock);
router.patch('/:id', productForm, updateProduct);
router.delete('/:id', requireUser, requireAdmin, deleteProduct);

export default router;

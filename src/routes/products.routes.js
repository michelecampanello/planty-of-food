import { Router } from 'express';
import {
  listProducts,
  getProductById,
  createProduct,
  updateProductStock,
  updateProduct,
  deleteProduct
} from '../controllers/products.controller.js';

const router = Router();

router.get('/', listProducts);
router.get('/:id', getProductById);
router.post('/', createProduct);
router.patch('/:id/stock', updateProductStock);
router.patch('/:id', updateProduct);
router.delete('/:id', deleteProduct);

export default router;

import { Router } from 'express';
import {
  listProducts,
  getProductById,
  createProduct,
  updateProductStock
} from '../controllers/products.controller.js';

const router = Router();

router.get('/', listProducts);
router.get('/:id', getProductById);
router.post('/', createProduct);
router.patch('/:id/stock', updateProductStock);

export default router;

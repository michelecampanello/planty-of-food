import { requireUser } from '../middleware/auth.js';
import { Router } from 'express';
import { listOrders, createOrder } from '../controllers/orders.controller.js';

const router = Router();
router.use(requireUser);

router.get('/', listOrders);
router.post('/', createOrder);

export default router;

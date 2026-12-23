import { requireUser } from '../middleware/auth.js';
import { Router } from 'express';
import { listOrders, getOrder, createOrder, updateOrder, deleteOrder } from '../controllers/orders.controller.js';

const router = Router();
router.use(requireUser);

router.get('/', listOrders);
router.post('/', createOrder);
router.get('/:id', getOrder);
router.patch('/:id', updateOrder);
router.delete('/:id', deleteOrder);

export default router;

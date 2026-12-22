import { ordersService as defaultService } from '../services/orders.service.js';

export function createOrdersController(service = defaultService) {
  return {
    async listOrders(_req, res, next) {
      try {
        const data = await service.listOrders();
        res.json({ data, count: data.length });
      } catch (err) {
        next(err);
      }
    },

    async createOrder(req, res, next) {
      try {
        const order = await service.createOrder(req.body);
        res.status(201).json({ data: order });
      } catch (err) {
        next(err);
      }
    }
  };
}

export const { listOrders, createOrder } = createOrdersController();

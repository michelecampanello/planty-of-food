import { ordersService as defaultService } from '../services/orders.service.js';

export function createOrdersController(service = defaultService) {
  return {
    async listOrders(req, res) {
      const data = await service.listOrders(req.user, req.query);
      res.json({ data, count: data.length });
    },

    async getOrder(req, res) {
      res.json({ data: await service.getOrder(req.params.id, req.user) });
    },

    async createOrder(req, res) {
      const data = await service.createOrder(req.body, req.user);
      res.location(req.baseUrl + '/' + data.id).status(201).json({ data });
    },

    async updateOrder(req, res) {
      res.json({ data: await service.updateOrder(req.params.id, req.body, req.user) });
    },

    async deleteOrder(req, res) {
      await service.deleteOrder(req.params.id, req.user);
      res.sendStatus(204);
    }
  };
}

export const { listOrders, getOrder, createOrder, updateOrder, deleteOrder } = createOrdersController();

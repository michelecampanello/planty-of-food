import {
  listOrders as listOrdersService,
  createOrder as createOrderService,
  DomainError,
} from "../services/orders.service.js";

export function listOrders(_req, res) {
  const data = listOrdersService();
  res.json({ data, count: data.length });
}

export function createOrder(req, res, next) {
  try {
    const order = createOrderService(req.body);
    res.status(201).json({ data: order });
  } catch (err) {
    if (err instanceof DomainError) {
      return res.status(err.status).json({
        error: err.message,
        ...(err.details ? err.details : {}),
      });
    }
    next(err);
  }
}

import { orderFiltersSchema, orderSchema, orderId, updateOrderSchema } from '../validation/schemas.js';
import { ordersRepository as defaultRepo } from "../repositories/orders.repository.js";

const COLD_CHAIN_FEE_CENTS = 450;

export class DomainError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "DomainError";
    this.status = status;
    this.details = details;
  }
}

export function calculateColdChainFee(items) {
  const requiresColdChain = items.some((item) => item.storage !== "ambient");
  return {
    requiresColdChain,
    coldChainFeeCents: requiresColdChain ? COLD_CHAIN_FEE_CENTS : 0,
  };
}

export function createOrdersService(repo = defaultRepo) {
  function access(user, write = false) {
    if (user.role === 'admin') return {};
    const owner = { userId: user.id };
    return write ? owner : { $or: [owner, { userIds: user.id }] };
  }

  return {
    listOrders(user, query = {}) {
      const { date, productId } = orderFiltersSchema.parse(query);
      const filter = access(user);
      if (productId) filter['items.productId'] = productId;
      if (date) {
        const start = new Date(date + 'T00:00:00.000Z');
        const end = new Date(start);
        end.setUTCDate(end.getUTCDate() + 1);
        filter.createdAt = { $gte: start, $lt: end };
      }
      return repo.findAll(filter);
    },

    async getOrder(id, user) {
      const order = await repo.findOne({ _id: orderId.parse(id), ...access(user) });
      if (!order) throw new DomainError(404, 'Ordine non trovato');
      return order;
    },

    updateOrder(id, input, user) {
      return repo.updateOrderAtomic(
        { _id: orderId.parse(id), ...access(user, true) },
        updateOrderSchema.parse(input)
      );
    },

    deleteOrder(id, user) {
      return repo.deleteOrderAtomic({ _id: orderId.parse(id), ...access(user, true) });
    },

    createOrder(input, user) {
      return repo.createOrderAtomic({ ...orderSchema.parse(input), userId: user.id, customerEmail: user.email });
    },
  };
}

export const ordersService = createOrdersService();

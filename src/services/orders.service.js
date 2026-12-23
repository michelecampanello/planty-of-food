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
  return {
    listOrders(user) {
      return repo.findAll(user.role === "admin" ? {} : { userId: user.id });
    },

    createOrder(input, user) {
      if (!Array.isArray(input?.items) || input?.items.length === 0) {
        throw new DomainError(400, "items deve essere un array non vuoto");
      }
      return repo.createOrderAtomic({ ...input, userId: user.id, customerEmail: user.email });
    },
  };
}

export const ordersService = createOrdersService();

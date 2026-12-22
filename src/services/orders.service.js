import crypto from "node:crypto";
import { orders, products } from "../data/store.js";
import { ordersMongoRepository } from '../repositories/orders.mongo.repository.js';

const COLD_CHAIN_FEE_CENTS = 450;

export class DomainError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "DomainError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Calcola eventuale sovrapprezzo per catena del freddo in base ai prodotti.
 */
export function calculateColdChainFee(items) {
  const requiresColdChain = items.some((item) => item.storage !== "ambient");
  return {
    requiresColdChain,
    coldChainFeeCents: requiresColdChain ? COLD_CHAIN_FEE_CENTS : 0,
  };
}

/**
 * Verifica esistenza e disponibilità di stock per ogni riga d'ordine.
 */
export function verifyAndResolveStock(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new DomainError(400, "items deve essere un array non vuoto");
  }

  return items.map((item) => {
    const product = products.find((p) => p.id === item.productId);
    const qty = Number(item.quantity);

    if (!product) {
      throw new DomainError(404, `Prodotto ${item.productId} non trovato`);
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new DomainError(400, "quantity deve essere un intero > 0");
    }
    if (product.stock < qty) {
      throw new DomainError(409, `Stock insufficiente per ${product.name}`, {
        available: product.stock,
      });
    }

    return {
      productId: product.id,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity: qty,
      storage: product.storage,
    };
  });
}

function reserveStock(resolvedItems) {
  for (const item of resolvedItems) {
    const product = products.find((p) => p.id === item.productId);
    product.stock -= item.quantity;
  }
}

export function listOrders() {
  return orders;
}

export function createOrder({ customerEmail, items, deliverySlot = null }) {
  if (!customerEmail || typeof customerEmail !== "string") {
    throw new DomainError(400, "customerEmail è obbligatorio");
  }

  const resolvedItems = verifyAndResolveStock(items);
  reserveStock(resolvedItems);

  const subtotalCents = resolvedItems.reduce(
    (sum, i) => sum + i.unitPriceCents * i.quantity,
    0,
  );
  const { coldChainFeeCents } = calculateColdChainFee(resolvedItems);

  const order = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    customerEmail: customerEmail.trim(),
    status: "pending_payment",
    items: resolvedItems,
    subtotalCents,
    coldChainFeeCents,
    totalCents: subtotalCents + coldChainFeeCents,
    deliverySlot,
    createdAt: new Date().toISOString(),
  };

  orders.push(order);
  return order;
}

export async function createOrderMongo(input) {
  if (!input?.customerEmail || typeof input.customerEmail !== 'string') {
    throw new DomainError(400, 'customerEmail è obbligatorio');
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new DomainError(400, 'items deve essere un array non vuoto');
  }

  return ordersMongoRepository.createOrderAtomic(input);
}

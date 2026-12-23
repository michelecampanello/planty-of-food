import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { OrderModel } from '../models/order.model.js';
import { ProductModel } from '../models/product.model.js';
import { DomainError, calculateColdChainFee } from '../services/orders.service.js';

function toOrderDomain(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    id: obj.id ?? obj._id,
    customerEmail: obj.customerEmail,
    status: obj.status,
    items: obj.items,
    subtotalCents: obj.subtotalCents,
    coldChainFeeCents: obj.coldChainFeeCents,
    totalCents: obj.totalCents,
    deliverySlot: obj.deliverySlot ?? null,
    createdAt: obj.createdAt instanceof Date ? obj.createdAt.toISOString() : obj.createdAt
  };
}

export function createOrdersRepository({
  connection = mongoose,
  orderModel = OrderModel,
  productModel = ProductModel
} = {}) {
  return {
    async findAll(filter) {
      const docs = await orderModel.find(filter).sort({ createdAt: -1 });
      return docs.map(toOrderDomain);
    },

    async createOrderAtomic({ userId, customerEmail, items, deliverySlot = null }) {
      const session = await connection.startSession();
      let createdOrder = null;

      try {
        await session.withTransaction(async () => {
          const requestedByProduct = new Map();
          for (const item of items) {
            const qty = Number(item.quantity);
            if (!Number.isInteger(qty) || qty <= 0) {
              throw new DomainError(400, 'quantity deve essere un intero > 0');
            }
            requestedByProduct.set(
              item.productId,
              (requestedByProduct.get(item.productId) ?? 0) + qty
            );
          }

          const productIds = [...requestedByProduct.keys()];
          const productDocs = await productModel.find(
            { _id: { $in: productIds } },
            null,
            { session }
          );

          const docsById = new Map(productDocs.map((p) => [p._id, p]));
          for (const id of productIds) {
            if (!docsById.has(id)) {
              throw new DomainError(404, `Prodotto ${id} non trovato`);
            }
          }

          for (const [id, totalQty] of requestedByProduct.entries()) {
            const updated = await productModel.findOneAndUpdate(
              { _id: id, stock: { $gte: totalQty } },
              { $inc: { stock: -totalQty } },
              { new: true, session }
            );

            if (!updated) {
              const current = docsById.get(id);
              throw new DomainError(
                409,
                `Stock insufficiente per ${current.name}`,
                { available: current.stock }
              );
            }
          }

          const resolvedItems = items.map((item) => {
            const product = docsById.get(item.productId);
            return {
              productId: product._id,
              name: product.name,
              unitPriceCents: product.priceCents,
              quantity: Number(item.quantity),
              storage: product.storage
            };
          });

          const subtotalCents = resolvedItems.reduce(
            (sum, i) => sum + i.unitPriceCents * i.quantity,
            0
          );
          const { coldChainFeeCents } = calculateColdChainFee(resolvedItems);

          const [orderDoc] = await orderModel.create(
            [
              {
                _id: `ord-${crypto.randomUUID().slice(0, 8)}`,
                userId,
                customerEmail: customerEmail.trim().toLowerCase(),
                status: 'pending_payment',
                items: resolvedItems,
                subtotalCents,
                coldChainFeeCents,
                totalCents: subtotalCents + coldChainFeeCents,
                deliverySlot
              }
            ],
            { session }
          );

          createdOrder = toOrderDomain(orderDoc);
        });

        return createdOrder;
      } finally {
        await session.endSession();
      }
    }
  };
}

export const ordersRepository = createOrdersRepository();

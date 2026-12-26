import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { OrderModel } from '../models/order.model.js';
import { ProductModel } from '../models/product.model.js';
import { User } from "../models/user.model.js";
import { DomainError, calculateColdChainFee } from '../services/orders.service.js';

function toOrderDomain(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    id: obj.id ?? obj._id,
    userId: obj.userId,
    userIds: obj.userIds?.length ? obj.userIds : [obj.userId].filter(Boolean),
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
  productModel = ProductModel,
  userModel = User
} = {}) {
  async function transaction(work) {
    const session = await connection.startSession();
    try {
      return await session.withTransaction(() => work(session));
    } finally {
      await session.endSession();
    }
  }

  async function participants(owner, ids = [], session) {
    const unique = [...new Set([owner, ...ids].filter(Boolean).map(String))];
    const count = await userModel.countDocuments({ _id: { $in: unique } }, { session });
    if (count !== unique.length) throw new DomainError(404, 'Utente non trovato');
    return unique;
  }

  async function pendingOrder(filter, session) {
    const order = await orderModel.findOne(filter, null, { session });
    if (!order) throw new DomainError(404, 'Ordine non trovato');
    if (order.status !== 'pending_payment') {
      throw new DomainError(409, 'Operazione consentita solo per ordini in attesa di pagamento');
    }
    return order;
  }

  // Applica solo la differenza tra le quantità precedenti e quelle richieste.
  async function changeItems(previous, requested, session) {
    const deltas = new Map();
    for (const { productId, quantity } of previous) {
      deltas.set(productId, (deltas.get(productId) ?? 0) - quantity);
    }
    const ids = new Set();
    for (const { productId, quantity } of requested) {
      ids.add(productId);
      deltas.set(productId, (deltas.get(productId) ?? 0) + quantity);
    }
    const products = new Map();
    for (const [id, delta] of deltas) {
      const product = await productModel.findById(id, null, { session });
      if (!product) {
        if (ids.has(id)) throw new DomainError(404, `Prodotto ${id} non trovato`);
        continue; // Prodotto rimosso dal catalogo dopo la vendita.
      }
      if (ids.has(id) && product.priceCents == null) {
        throw new DomainError(409, 'Prodotto senza prezzo');
      }
      if (delta > product.stock) {
        throw new DomainError(409, `Stock insufficiente per ${product.name}`, {
          available: product.stock
        });
      }
      if (delta) await productModel.updateOne({ _id: id }, { $inc: { stock: -delta } }, { session });
      products.set(id, product);
    }
    const items = requested.map(({ productId, quantity }) => {
      const { name, priceCents, storage } = products.get(productId);
      return { productId, quantity, name, unitPriceCents: priceCents, storage };
    });
    const subtotalCents = items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    const { coldChainFeeCents } = calculateColdChainFee(items);
    const totalCents = subtotalCents + coldChainFeeCents;
    if (!Number.isSafeInteger(totalCents)) throw new DomainError(400, 'Totale ordine non valido');
    return { items, subtotalCents, coldChainFeeCents, totalCents };
  }

  return {
    async findAll(filter) {
      const docs = await orderModel.find(filter).sort({ createdAt: -1 });
      return docs.map(toOrderDomain);
    },

    async findOne(filter) {
      return toOrderDomain(await orderModel.findOne(filter));
    },

    createOrderAtomic({ userId, userIds, customerEmail, items, deliverySlot = null }) {
      return transaction(async session => {
        const [order] = await orderModel.create([{
          _id: `ord-${crypto.randomUUID()}`,
          userId, customerEmail, deliverySlot,
          userIds: await participants(userId, userIds, session),
          ...await changeItems([], items, session)
        }], { session });
        return toOrderDomain(order);
      });
    },

    updateOrderAtomic(filter, changes) {
      return transaction(async session => {
        const order = await pendingOrder(filter, session);
        const updates = {};
        if (changes.userIds) updates.userIds = await participants(order.userId, changes.userIds, session);
        if ('deliverySlot' in changes) updates.deliverySlot = changes.deliverySlot;
        if (changes.items) Object.assign(updates, await changeItems(order.items, changes.items, session));
        const updated = await orderModel.findOneAndUpdate(filter, { $set: updates },
          { session, new: true, runValidators: true });
        return toOrderDomain(updated);
      });
    },

    deleteOrderAtomic(filter) {
      return transaction(async session => {
        const order = await pendingOrder(filter, session);
        await changeItems(order.items, [], session);
        await orderModel.deleteOne(filter, { session });
      });
    }
  };
}

export const ordersRepository = createOrdersRepository();

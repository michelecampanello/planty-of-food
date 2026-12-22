import crypto from 'node:crypto';
import { orders, products } from '../data/store.js';

export function listOrders(_req, res) {
  res.json({ data: orders, count: orders.length });
}

export function createOrder(req, res) {
  const { customerEmail, items, deliverySlot } = req.body;

  if (!customerEmail || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      error: 'Servono customerEmail e items (array non vuoto)'
    });
  }

  const resolvedItems = [];
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    const qty = Number(item.quantity);

    if (!product) {
      return res.status(404).json({ error: `Prodotto ${item.productId} non trovato` });
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'quantity deve essere un intero > 0' });
    }
    if (product.stock < qty) {
      return res.status(409).json({
        error: `Stock insufficiente per ${product.name}`,
        available: product.stock
      });
    }

    resolvedItems.push({
      productId: product.id,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity: qty,
      storage: product.storage
    });
  }

  for (const item of resolvedItems) {
    const product = products.find((p) => p.id === item.productId);
    product.stock -= item.quantity;
  }

  const subtotalCents = resolvedItems.reduce(
    (sum, i) => sum + i.unitPriceCents * i.quantity,
    0
  );

  const requiresColdChain = resolvedItems.some((i) => i.storage !== 'ambient');
  const coldChainFeeCents = requiresColdChain ? 450 : 0;

  const order = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    customerEmail,
    status: 'pending_payment',
    items: resolvedItems,
    subtotalCents,
    coldChainFeeCents,
    totalCents: subtotalCents + coldChainFeeCents,
    deliverySlot: deliverySlot ?? null,
    createdAt: new Date().toISOString()
  };

  orders.push(order);
  res.status(201).json({ data: order });
}

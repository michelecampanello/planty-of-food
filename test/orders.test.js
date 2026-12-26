import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { createOrdersService } from '../src/services/orders.service.js';
import { createOrdersRepository } from '../src/repositories/orders.repository.js';

const owner = { id: 'a'.repeat(24), email: 'owner@example.org' };
const guest = { id: 'b'.repeat(24) };
const admin = { id: 'c'.repeat(24), role: 'admin' };
const item = (quantity, productId = 'tofu') => ({ productId, quantity });

function fixture() {
  const products = {
    tofu: { stock: 5, name: 'Tofu', priceCents: 300, storage: 'refrigerated' },
    rice: { stock: 2, name: 'Riso', priceCents: 150, storage: 'ambient' }
  };
  let order;
  const repo = createOrdersRepository({
    connection: { startSession: () => ({ withTransaction: work => work(), endSession() {} }) },
    userModel: { countDocuments: ({ _id }) => _id.$in.filter(id => [owner.id, guest.id].includes(id)).length },
    productModel: {
      findById: id => products[id],
      updateOne: ({ _id }, { $inc }) => { products[_id].stock += $inc.stock; }
    },
    orderModel: {
      create([data]) {
        order = { ...data, status: 'pending_payment' };
        return [order];
      },
      findOne({ _id, userId, $or }) {
        if (order?._id !== _id || (userId && order.userId !== userId)) return null;
        if ($or && !order.userIds.includes($or[1].userIds)) return null;
        return order;
      },
      findOneAndUpdate: (_, { $set }) => Object.assign(order, $set),
      deleteOne() { order = null; }
    }
  });
  return { service: createOrdersService(repo), products, pay() { order.status = 'paid'; } };
}

test('ordine condiviso, sostituzione articoli, revoca accesso e ripristino stock', async () => {
  const { service, products } = fixture();
  const order = await service.createOrder({
    items: [item(1), item(2)], userIds: [guest.id, guest.id]
  }, owner);
  assert.deepEqual(order.userIds, [owner.id, guest.id]);
  assert.equal(order.totalCents, 1350);
  assert.equal(products.tofu.stock, 2);
  assert.equal((await service.getOrder(order.id, guest)).id, order.id);
  await assert.rejects(service.deleteOrder(order.id, guest), { status: 404 });
  await assert.rejects(service.updateOrder(order.id, { userIds: [] }, guest), { status: 404 });
  const updated = await service.updateOrder(order.id, { items: [item(2, 'rice')], userIds: [] }, owner);
  assert.equal(updated.totalCents, 300);
  assert.equal(products.tofu.stock, 5);
  assert.equal(products.rice.stock, 0);
  await assert.rejects(service.getOrder(order.id, guest), { status: 404 });
  await service.deleteOrder(order.id, admin);
  assert.equal(products.rice.stock, 2);
  await assert.rejects(service.deleteOrder(order.id, owner), { status: 404 });
});

test('controlli su utenti, scorte e stato pagamento', async () => {
  const { service, products, pay } = fixture();
  const { id } = await service.createOrder({ items: [item(2)] }, owner);
  assert.throws(() => service.updateOrder(id, {}, owner), ZodError);
  assert.throws(() => service.updateOrder(id, { userIds: ['abc'] }, owner), ZodError);
  await assert.rejects(service.updateOrder(id, { userIds: [admin.id] }, owner), { status: 404 });
  await assert.rejects(service.updateOrder(id, { items: [item(6)] }, owner), { status: 409 });
  await service.updateOrder(id, { items: [item(5)] }, owner);
  assert.equal(products.tofu.stock, 0);
  pay();
  await assert.rejects(service.updateOrder(id, { deliverySlot: 'sera' }, owner), { status: 409 });
  await assert.rejects(service.deleteOrder(id, admin), { status: 409 });
});

test('ordine: prodotto assente, senza prezzo o rimosso dopo la prenotazione', async () => {
  const { service, products } = fixture();
  await assert.rejects(service.createOrder({ items: [item(1, 'missing')] }, owner), { status: 404 });
  delete products.rice.priceCents;
  await assert.rejects(service.createOrder({ items: [item(1, 'rice')] }, owner), { status: 409 });
  assert.equal(products.rice.stock, 2);
  const { id } = await service.createOrder({ items: [item(1)] }, owner);
  delete products.tofu;
  await service.deleteOrder(id, owner);
  await assert.rejects(service.getOrder(id, owner), { status: 404 });
});

test('ordine: modifica e azzeramento della consegna senza variazioni di stock', async () => {
  const { service, products } = fixture();
  const { id } = await service.createOrder({ items: [item(1), item(1, 'rice')] }, owner);
  const updated = await service.updateOrder(id, { deliverySlot: '18-20' }, admin);
  assert.equal(updated.deliverySlot, '18-20');
  assert.equal(updated.subtotalCents, 450);
  assert.equal(updated.coldChainFeeCents, 450);
  assert.equal(updated.totalCents, 900);
  assert.equal((await service.updateOrder(id, { deliverySlot: null }, owner)).deliverySlot, null);
  assert.equal(products.tofu.stock, 4);
  assert.equal(products.rice.stock, 1);
});

test('elenco ordini: filtri indipendenti, fine anno UTC e ordini storici', async () => {
  const queries = [];
  const repo = createOrdersRepository({ orderModel: {
    find(filter) {
      queries.push(filter);
      return { sort(order) {
        assert.deepEqual(order, { createdAt: -1 });
        return [{ _id: 'ord-1', userId: owner.id, createdAt: new Date('2025-12-31T23:59:59Z') }];
      } };
    }
  } });
  const service = createOrdersService(repo);
  const [record] = await service.listOrders(admin, { date: '2025-12-31' });
  assert.deepEqual(record.userIds, [owner.id]);
  assert.equal(record.createdAt, '2025-12-31T23:59:59.000Z');
  await service.listOrders(admin, { productId: 'tofu' });
  assert.deepEqual(queries, [
    { createdAt: { $gte: new Date('2025-12-31'), $lt: new Date('2026-01-01') } },
    { 'items.productId': 'tofu' }
  ]);
});

test('errore di scrittura: propagazione al gestore della transazione e chiusura sessione', async t => {
  const failure = new Error('scrittura fallita');
  const session = { withTransaction: work => work(), endSession: t.mock.fn() };
  const repo = createOrdersRepository({
    connection: { startSession: () => session },
    userModel: { countDocuments: () => 1 },
    productModel: {
      findById: () => ({ stock: 3, priceCents: 20, storage: 'ambient' }),
      updateOne(filter, update, options) { assert.equal(options.session, session); }
    },
    orderModel: { create(data, options) {
      assert.equal(options.session, session);
      throw failure;
    } }
  });
  await assert.rejects(createOrdersService(repo).createOrder({ items: [item(1)] }, owner), failure);
  assert.equal(session.endSession.mock.callCount(), 1);
});

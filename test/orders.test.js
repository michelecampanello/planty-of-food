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

import { issueAdminInvite } from '../src/services/auth.service.js';
import { productsRepository } from '../src/repositories/products.repository.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import auth from '../src/routes/auth.routes.js';
import products from '../src/routes/products.routes.js';
import orders from '../src/routes/orders.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { User } from '../src/models/user.model.js';
import { ordersRepository } from '../src/repositories/orders.repository.js';

test('autenticazione e autorizzazioni HTTP', async t => {
  let user;
  t.mock.method(User, 'create', async data => (user = new User(data)));
  t.mock.method(User, 'findOne', filter => ({
    select: async () => {
      if (filter.email) return filter.email === user.email ? user : null;
      return filter.tokenHash === user.tokenHash && user.expiresAt > filter.expiresAt.$gt
        ? user : null;
    }
  }));
  t.mock.method(User, 'updateOne', async (filter, update) => {
    if (filter._id !== user.id || (filter.role && filter.role !== user.role)) return { matchedCount: 0 };
    if (update.$set) user.set(update.$set);
    if (update.$unset && filter.tokenHash === user.tokenHash) user.tokenHash = undefined;
    return { matchedCount: 1 };
  });
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (filter._id !== user.id || filter.role !== user.role ||
        filter.tokenHash !== user.tokenHash || !(user.expiresAt > filter.expiresAt.$gt) ||
        filter.adminInviteHash !== user.adminInviteHash ||
        !(user.adminInviteExpiresAt > filter.adminInviteExpiresAt.$gt)) return null;
    user.set(update.$set);
    for (const key of Object.keys(update.$unset)) user.set(key, undefined);
    return user;
  });
  const list = t.mock.method(ordersRepository, 'findAll', async () => []);
  const create = t.mock.method(ordersRepository, 'createOrderAtomic', async () => ({}));
  t.mock.method(ordersRepository, 'findOne', async filter => filter);
  t.mock.method(ordersRepository, 'updateOrderAtomic', async (filter, changes) => ({ ...filter, ...changes }));
  const remove = t.mock.method(ordersRepository, 'deleteOrderAtomic', async () => {});
  const app = express();
  app.use(express.json());
  app.use('/auth', auth);
  app.use('/products', products);
  app.use('/orders', orders);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  let token;
  async function request(path, status, body, method = body ? 'POST' : 'GET') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, status);
    if (status === 400) {
      const result = await response.json();
      assert.equal(result.error, 'Dati non validi');
      return result.fields.map(issue => issue.field);
    }
    if (status !== 204) return (await response.json()).data;
  }
  const input = { email: ' Test@example.org ', password: 'una lunga frase di prova', role: 'admin' };
  await request('/orders', 401);
  t.mock.method(productsRepository, 'findBySlug', async slug => slug === 'tofu' ? { slug } : null);
  assert.deepEqual(await request('/products/slug/tofu', 200), { slug: 'tofu' });
  await request('/products/slug/assente', 404);
  await request('/products/slug/tofu--bio', 400);
  assert.deepEqual(await request('/products?storage=invalid', 400), ['storage']);
  assert.deepEqual(await request('/auth/login', 400, { ...input, email: 'test' }), ['email']);
  await request('/auth/register', 400, { ...input, password: 'breve' });
  assert.deepEqual(await request('/auth/register', 400, input), ['firstName', 'lastName']);
  const registration = { ...input, firstName: ' Maria ', lastName: ' De Luca ' };
  assert.deepEqual(await request('/auth/register', 400, { ...registration, lastName: ' ' }), ['lastName']);
  const profile = await request('/auth/register', 201, registration);
  assert.deepEqual(profile, { id: user.id, firstName: 'Maria', lastName: 'De Luca', email: 'test@example.org', role: 'customer' });
  await request('/auth/login', 401, { ...input, password: 'errata' });
  const session = await request('/auth/login', 200, input);
  assert.deepEqual(session.user, profile);
  token = session.token;
  assert.notEqual(user.tokenHash, token);
  assert.deepEqual(await request('/auth/me', 200), profile);
  await request('/products', 403, {});
  assert.deepEqual(await request('/orders', 400, {
    items: [{ productId: 'prod-1', quantity: 1 }, { productId: 'prod-2', quantity: '2' }]
  }), ['items.1.quantity']);
  assert.equal(create.mock.callCount(), 0);
  await request('/orders', 200);
  assert.deepEqual(list.mock.calls[0].arguments[0], { $or: [{ userId: user.id }, { userIds: user.id }] });
  await request('/orders', 201, { items: [{ productId: 'prod-1', quantity: 1 }], customerEmail: 'altro@example.org', userId: 'altro' });
  const order = create.mock.calls[0].arguments[0];
  assert.equal(order.userId, user.id);
  assert.equal(order.customerEmail, profile.email);
  const path = '/orders/ord-1';
  assert.equal((await request(path, 200))._id, 'ord-1');
  assert.deepEqual(await request(path, 400, { userIds: ['invalid'] }, 'PATCH'), ['userIds.0']);
  assert.deepEqual(await request(path, 200, { userIds: [] }, 'PATCH'), {
    _id: 'ord-1', userId: user.id, userIds: []
  });
  await request(path, 204, undefined, 'DELETE');
  assert.deepEqual(remove.mock.calls[0].arguments[0], { _id: 'ord-1', userId: user.id });
  const promote = '/auth/become-admin';
  await request(promote, 400, { code: 'breve' });
  const expired = await issueAdminInvite(user.id);
  user.adminInviteExpiresAt = new Date(0);
  await request(promote, 403, { code: expired });
  const code = await issueAdminInvite(user.id);
  assert.notEqual(user.adminInviteHash, code);
  await request(promote, 403, { code: expired });
  assert.equal(user.role, 'customer');
  assert.equal((await request(promote, 200, { code })).role, 'admin');
  assert.equal(user.adminInviteHash, undefined);
  await request(promote, 401, { code });
  token = (await request('/auth/login', 200, input)).token;
  await request(promote, 403, { code });
  assert.deepEqual(await request('/products', 400, {
    name: ' ', category: 'Tofu', priceCents: -1, stock: 1.5
  }), ['name', 'priceCents', 'stock']);
  await request('/orders', 200);
  assert.deepEqual(list.mock.calls[1].arguments[0], {});
  await request('/auth/logout', 204, {});
  await request('/auth/me', 401);
  token = (await request('/auth/login', 200, input)).token;
  user.expiresAt = new Date(0);
  await request('/auth/me', 401);
});

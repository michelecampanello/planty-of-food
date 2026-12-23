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
    if (update.$set) user.set(update.$set);
    if (update.$unset && filter.tokenHash === user.tokenHash) user.tokenHash = undefined;
  });
  const list = t.mock.method(ordersRepository, 'findAll', async () => []);
  const create = t.mock.method(ordersRepository, 'createOrderAtomic', async () => ({}));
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
  async function request(path, status, body) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: body ? 'POST' : 'GET',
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
  assert.deepEqual(await request('/products?storage=invalid', 400), ['storage']);
  assert.deepEqual(await request('/auth/login', 400, { ...input, email: 'test' }), ['email']);
  await request('/auth/register', 400, { ...input, password: 'breve' });
  const profile = await request('/auth/register', 201, input);
  assert.deepEqual(profile, { id: user.id, email: 'test@example.org', role: 'customer' });
  await request('/auth/login', 401, { ...input, password: 'errata' });
  token = (await request('/auth/login', 200, input)).token;
  assert.notEqual(user.tokenHash, token);
  assert.deepEqual(await request('/auth/me', 200), profile);
  await request('/products', 403, {});
  assert.deepEqual(await request('/orders', 400, {
    items: [{ productId: 'prod-1', quantity: 1 }, { productId: 'prod-2', quantity: '2' }]
  }), ['items.1.quantity']);
  assert.equal(create.mock.callCount(), 0);
  await request('/orders', 200);
  assert.deepEqual(list.mock.calls[0].arguments[0], { userId: user.id });
  await request('/orders', 201, { items: [{ productId: 'prod-1', quantity: 1 }], customerEmail: 'altro@example.org', userId: 'altro' });
  const order = create.mock.calls[0].arguments[0];
  assert.equal(order.userId, user.id);
  assert.equal(order.customerEmail, profile.email);
  user.role = 'admin';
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

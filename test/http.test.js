import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { serve } from '../test-support/http.mjs';
import { ProductModel } from '../src/models/product.model.js';
import { User } from '../src/models/user.model.js';
import { OrderModel } from '../src/models/order.model.js';
import { connectMongo } from '../src/config/db.js';

test('configurazione MongoDB: URI obbligatorio e connessione esplicita', async t => {
  const connect = t.mock.method(mongoose, 'connect', async () => {});
  await assert.rejects(connectMongo(''), /MONGODB_URI/);
  assert.equal(connect.mock.callCount(), 0);
  assert.equal(await connectMongo('mongodb://localhost/test'), mongoose.connection);
  assert.deepEqual(connect.mock.calls[0].arguments, ['mongodb://localhost/test']);
});

test('rotte pubbliche, endpoint inesistente, JSON malformato e autenticazione obbligatoria', async t => {
  const base = await serve(t);
  const health = await fetch(base + '/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
  assert.equal((await fetch(base + '/api/v1/missing')).status, 404);
  const invalid = await fetch(base + '/api/v1/users', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'JSON non valido' });
  for (const [method, path] of [['GET', 'orders'], ['GET', 'users'], ['DELETE', 'sessions/current'],
    ['POST', 'products'], ['PATCH', 'products/p1'], ['DELETE', 'products/p1']]) {
    const response = await fetch(base + '/api/v1/' + path, { method });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  }
});

test('email duplicata: 409 senza divulgare il valore della chiave', async t => {
  const base = await serve(t);
  t.mock.method(User, 'findOne', () => ({ select: async () => ({ id: 'a'.repeat(24) }) }));
  t.mock.method(User, 'findByIdAndUpdate', () => {
    throw Object.assign(new Error('email privata'), { code: 11000, keyPattern: { email: 1 } });
  });
  const response = await fetch(base + '/api/v1/users/me', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + 'b'.repeat(64), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@example.org' })
  });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'Risorsa già esistente', fields: ['email'] });
});

test('errori di validazione, cast e guasti interni del database', async t => {
  const base = await serve(t);
  const log = t.mock.method(console, 'error', () => {});
  const failures = [
    new mongoose.Error.ValidationError(),
    new mongoose.Error.CastError('ObjectId', 'abc', '_id'),
    new Error('dettagli privati')
  ];
  t.mock.method(ProductModel, 'findById', () => { throw failures.shift(); });
  for (const status of [400, 400, 500]) {
    const res = await fetch(base + '/api/v1/products/p1');
    assert.equal(res.status, status);
    const { error } = await res.json();
    if (status === 500) assert.equal(error, 'Errore interno del server');
  }
  assert.equal(log.mock.callCount(), 1);
});

test('modello ordine: ID pubblico e validazione delle quantità', async () => {
  const order = new OrderModel({ _id: 'ord-1', items: [{ quantity: 0 }] });
  const json = order.toJSON();
  assert.equal(json.id, 'ord-1');
  assert.equal('_id' in json, false);
  await assert.rejects(order.validate(), err => err.errors['items.0.quantity'].kind === 'min');
});

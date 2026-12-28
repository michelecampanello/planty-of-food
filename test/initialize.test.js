import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { ensureDatabase } from '../src/config/initialize.js';
import { User } from '../src/models/user.model.js';
import { ProductModel } from '../src/models/product.model.js';

test('MongoDB riprova dopo un errore e condivide la stessa inizializzazione', async t => {
  const uri = process.env.MONGODB_URI;
  t.after(() => {
    if (uri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = uri;
  });
  delete process.env.MONGODB_URI;
  await assert.rejects(ensureDatabase(), /MONGODB_URI/);

  process.env.MONGODB_URI = 'mongodb://localhost/test';
  const connect = t.mock.method(mongoose, 'connect', async () => {});
  t.mock.method(User, 'init', async () => {});
  t.mock.method(ProductModel, 'init', async () => {});
  t.mock.method(ProductModel, 'find', () => ({
    select() { return this; },
    lean() { return this; },
    cursor() { return []; }
  }));

  await Promise.all([ensureDatabase(), ensureDatabase()]);
  await ensureDatabase();
  assert.equal(connect.mock.callCount(), 1);
  assert.equal(ProductModel.find.mock.callCount(), 1);
});

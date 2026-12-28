import test from 'node:test';
import assert from 'node:assert/strict';
import { ProductModel } from '../src/models/product.model.js';
import { User } from '../src/models/user.model.js';
import { serve } from '../test-support/http.mjs';

const path = '/api/v1/products';

async function catalog(t) {
  const base = await serve(t);
  t.mock.method(User, 'findOne', () => ({ select: async () => ({ role: 'admin' }) }));
  return async (method, suffix, status, body) => {
    const response = await fetch(base + path + suffix, {
      method,
      headers: { Authorization: 'Bearer ' + 'a'.repeat(64), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, status, method + ' ' + suffix);
    if (status === 204) return assert.equal(await response.text(), '');
    const result = await response.json();
    if (status === 201) assert.equal(response.headers.get('location'), path + '/' + result.data.id);
    return result;
  };
}

test('catalogo JSON: creazione, lettura, rinomina e cancellazione', async t => {
  const request = await catalog(t);
  let doc;
  t.mock.method(ProductModel, 'create', data => (doc = new ProductModel(data)));
  t.mock.method(ProductModel, 'findById', id => doc?.id === id ? doc : null);
  t.mock.method(ProductModel, 'findByIdAndUpdate', (id, update) =>
    doc?.id === id ? doc.set(update.$set) : null);
  t.mock.method(ProductModel, 'findByIdAndDelete', id => {
    if (id !== doc?.id) return null;
    const deleted = doc;
    doc = null;
    return deleted;
  });
  const { data } = await request('POST', '', 201, { name: ' Tofu ' });
  const url = '/' + data.id;
  assert.equal(data.imageUrl, null);
  assert.equal(data.name, 'Tofu');
  assert.deepEqual(await request('GET', url, 200), { data });
  const updated = await request('PATCH', url, 200, { name: 'Tofu bio', priceCents: 320 });
  assert.deepEqual(updated.data, { ...data, name: 'Tofu bio', priceCents: 320 });
  await request('PATCH', url, 400, { $set: { stock: 99 } });
  await request('DELETE', url, 204);
  await request('GET', url, 404);
  await request('PATCH', url, 404, { name: 'Tofu' });
  await request('DELETE', url, 404);
});

test('catalogo: filtri normalizzati, ordinamento e rifiuto di operatori nella query', async t => {
  const request = await catalog(t);
  const count = t.mock.method(ProductModel, 'countDocuments', async () => 1);
  const find = t.mock.method(ProductModel, 'find', async () => [{ _id: 'p1', name: 'Cracker' }]);
  const result = await request('GET', '?category=Snack&cert=bio&storage=ambient&allergenFree=Soia,Latte', 200);
  assert.equal(result.count, 1);
  assert.equal(result.page, 1);
  assert.equal(result.limit, 20);
  assert.deepEqual(find.mock.calls[0].arguments[2], {
    sort: { createdAt: -1, _id: -1 }, skip: 0, limit: 20
  });
  assert.deepEqual(count.mock.calls[0].arguments[0], find.mock.calls[0].arguments[0]);
  assert.equal(result.data[0].id, 'p1');
  assert.deepEqual(find.mock.calls[0].arguments[0], {
    category: 'Snack', certifications: 'bio', storage: 'ambient', allergens: { $nin: ['soia', 'latte'] }
  });
  await request('GET', '', 200);
  assert.deepEqual(find.mock.calls[1].arguments[0], {});
  await request('GET', '?category[$ne]=x', 400);
  assert.equal(find.mock.callCount(), 2);
});

test('scorte: incremento atomico, disponibilità insufficiente e prodotto assente', async t => {
  const request = await catalog(t);
  const change = t.mock.method(ProductModel, 'findOneAndUpdate', (filter, update) =>
    update.$inc.stock === 3 ? { _id: filter._id, stock: 3 } : null);
  t.mock.method(ProductModel, 'findById', id => ({
    select: () => ({ lean: () => id === 'p1' ? { stock: 3 } : null })
  }));
  assert.equal((await request('PATCH', '/p1/stock', 200, { delta: 3 })).data.stock, 3);
  const conflict = await request('PATCH', '/p1/stock', 409, { delta: -4 });
  assert.equal(conflict.available, 3);
  assert.deepEqual(change.mock.calls[1].arguments.slice(0, 2), [
    { _id: 'p1', stock: { $gte: 4 } }, { $inc: { stock: -4 } }
  ]);
  await request('PATCH', '/missing/stock', 404, { delta: 1 });
  await request('PATCH', '/p1/stock', 400, { delta: 1.5 });
  assert.equal(change.mock.callCount(), 3);
});

test('catalogo: ultima pagina, pagina vuota e parametri non validi', async t => {
  const request = await catalog(t);
  const products = ['a', 'b', 'c'].map(_id => ({ _id }));
  const count = t.mock.method(ProductModel, 'countDocuments', async () => products.length);
  t.mock.method(ProductModel, 'find', async (_, projection, { skip, limit }) =>
    products.slice(skip, skip + limit));

  const last = await request('GET', '?page=2&limit=2', 200);
  assert.deepEqual(last.data.map(product => product.id), ['c']);
  assert.equal(last.count, 1);
  assert.deepEqual(await request('GET', '?page=3&limit=2', 200), {
    data: [], count: 0, page: 3, limit: 2, total: 3, totalPages: 2
  });
  for (const query of ['page=0', 'page=1.5', 'page=-1', 'limit=', 'limit=101', 'limit=1&limit=2']) {
    await request('GET', '?' + query, 400);
  }
  assert.equal(count.mock.callCount(), 2);
});

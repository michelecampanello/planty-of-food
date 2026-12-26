import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../test-support/http.mjs';
import sharp from 'sharp';
import { User } from '../src/models/user.model.js';
import { ProductModel } from '../src/models/product.model.js';

test('immagine prodotto: permessi, multipart, sostituzione e lettura pubblica', async t => {
  let role = 'customer';
  let product;
  t.mock.method(User, 'findOne', () => ({ select: async () => ({ role }) }));
  t.mock.method(ProductModel, 'create', data => (product = new ProductModel(data)));
  t.mock.method(ProductModel, 'findById', id => ({
    select: async () => product?.id === id ? product : null
  }));
  t.mock.method(ProductModel, 'findByIdAndUpdate', (id, update) =>
    product.id === id ? product.set(update.$set) : null);

  const base = await serve(t);
  const path = '/api/v1/products';
  const png = await sharp({ create: { width: 10, height: 8, channels: 3, background: 'red' } })
    .png().toBuffer();

  function upload(bytes, id, key = 'image', fields = {}) {
    const body = new FormData();
    if (!id) {
      body.set('name', 'Tofu');
      body.set('stock', '12');
    }
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    body.set(key, new Blob([bytes], { type: 'image/png' }), 'tofu.png');
    return fetch(base + path + (id ? '/' + id : ''), {
      method: id ? 'PATCH' : 'POST', body,
      headers: { Authorization: 'Bearer ' + 'a'.repeat(64) }
    });
  }

  assert.equal((await upload(png)).status, 403);
  role = 'admin';
  const gif = await sharp(png).gif().toBuffer();
  assert.equal((await upload(gif)).status, 415);
  assert.equal((await upload(png, null, 'image', { stock: 'tre' })).status, 400);
  assert.equal((await upload('fake')).status, 415);
  assert.equal((await upload(png, null, 'other')).status, 400);
  assert.equal((await upload(Buffer.alloc(5 * 1024 ** 2 + 1))).status, 413);
  assert.equal(product, undefined);
  const created = await upload(png);
  assert.equal(created.status, 201);
  const { data } = await created.json();
  assert.equal(data.stock, 12);
  assert.equal(data.image, undefined);
  assert.equal(data.imageUrl, path + '/' + data.id + '/image');
  const image = await fetch(base + data.imageUrl);
  assert.equal(image.headers.get('content-type'), 'image/webp');
  const original = Buffer.from(await image.arrayBuffer());
  assert.equal((await sharp(original).metadata()).format, 'webp');
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  const wide = await sharp(png).resize(2000, 1000).webp().toBuffer();
  assert.equal((await upload(wide, data.id)).status, 200);
  const resized = await fetch(base + data.imageUrl);
  const { width, height } = await sharp(Buffer.from(await resized.arrayBuffer())).metadata();
  assert.deepEqual([width, height], [1600, 800]);
  const jpeg = await sharp(png).negate().jpeg().toBuffer();
  assert.equal((await upload(jpeg, data.id)).status, 200);
  const updated = await fetch(base + data.imageUrl);
  assert.notDeepEqual(Buffer.from(await updated.arrayBuffer()), original);
  assert.equal((await fetch(base + path + '/missing/image')).status, 404);
});

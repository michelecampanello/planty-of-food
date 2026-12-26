import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { createProductsService } from '../src/services/products.service.js';
import { createProductsRepository } from '../src/repositories/products.repository.js';
import { orderSchema, filtersSchema } from '../src/validation/schemas.js';

test('prodotto normalizzato e controlli sui campi facoltativi', async () => {
  const service = createProductsService({ create: data => data });
  assert.equal((await service.createProduct({ name: 'Tofu' })).name, 'Tofu');
  await assert.rejects(service.createProduct({ name: { $ne: null } }), ZodError);
  const input = { name: ' Tofu ', category: 'Fresco', priceCents: 320, allergens: [' Soia '] };
  const product = await service.createProduct(input);
  assert.equal(product.name, 'Tofu');
  assert.deepEqual(product.allergens, ['soia']);
  assert.equal(product.stock, 0);
  for (const extra of [
    { shelfLifeDays: 0 }, { certifications: [null] }, { allergens: [' '] },
    { nutritionPer100g: { kcal: -1 } }, { currency: 'USD' }, { stock: '5' }
  ]) {
    await assert.rejects(service.createProduct({ ...input, ...extra }), ZodError);
  }
});

test('modifiche, scorte ed eliminazione distinguono input errati e prodotti assenti', async () => {
  const repo = createProductsRepository({
    findByIdAndUpdate: (id, update) => id === 'prod-1' ? { _id: id, ...update.$set } : null,
    findByIdAndDelete: () => null
  });
  const service = createProductsService(repo);
  for (const change of [{}, { stock: 2 }, { name: ' ' }, { priceCents: 1.2 }]) {
    await assert.rejects(service.updateProduct('prod-1', change), ZodError);
  }
  await assert.rejects(service.updateProductStock('prod-1', { delta: '3' }), ZodError);
  await assert.rejects(service.deleteProduct(' '), ZodError);
  await assert.rejects(service.deleteProduct('prod-2'), { status: 404 });
  await assert.rejects(service.updateProduct('prod-2', { name: 'Test' }), { status: 404 });
  assert.equal((await service.updateProduct('prod-1', { name: ' Test ' })).name, 'Test');
});

test('filtri e articoli di ordine non validi', () => {
  for (const filter of [{ cert: ['bio'] }, { allergenFree: 'soia,,latte' }, { typo: 'test' }]) {
    assert.throws(() => filtersSchema.parse(filter), ZodError);
  }
  for (const items of [[], [null], [{ productId: '', quantity: 1 }], [{ productId: 'a', quantity: 0 }]]) {
    assert.throws(() => orderSchema.parse({ items }), ZodError);
  }
});

test('repository prodotti: risultati asincroni senza query concatenabili e slug', async () => {
  const product = { _id: 'p1', slug: 'tofu', stock: 2 };
  const repo = createProductsRepository({
    find: async () => [product],
    findOne: async ({ slug }) => slug === product.slug ? product : null,
    findOneAndUpdate: async () => null,
    findById: async id => id === product._id ? product : null
  });
  const [listed] = await repo.findAll();
  assert.equal(listed.id, product._id);
  assert.deepEqual(await repo.findBySlug('tofu'), listed);
  assert.equal(await repo.findBySlug('missing'), null);
  assert.deepEqual(await repo.updateStock('p1', -3), { conflict: true, available: 2 });
  assert.equal(await repo.updateStock('missing', -3), null);
});

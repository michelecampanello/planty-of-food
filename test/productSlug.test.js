import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { createProductsService } from '../src/services/products.service.js';
import { createProductsRepository, initializeProductSlugs } from '../src/repositories/products.repository.js';
import { slugify } from '../src/services/productSlug.js';

const duplicate = { code: 11000, keyPattern: { slug: 1 } };

test('slug univoci e stabili dopo la rinomina', async () => {
  const docs = [];
  const service = createProductsService(createProductsRepository({
    create(doc) {
      if (docs.some(p => p.slug === doc.slug)) throw duplicate;
      docs.push(doc);
      return doc;
    },
    findOne: ({ slug }) => docs.find(p => p.slug === slug),
    findByIdAndUpdate: (id, { $set }) => Object.assign(docs.find(p => p._id === id), $set)
  }));
  const input = { name: 'Caffè   d’orzo!', category: 'Bevande', priceCents: 320 };
  const first = await service.createProduct(input);
  assert.equal(first.slug, 'caffe-d-orzo');
  assert.equal((await service.createProduct(input)).slug, 'caffe-d-orzo-2');
  await service.updateProduct(first.id, { name: 'Orzo' });
  assert.equal((await service.getProductBySlug(first.slug)).name, 'Orzo');
  await assert.rejects(service.getProductBySlug('assente'), { status: 404 });
  await assert.rejects(service.getProductBySlug('a--b'), ZodError);
  await assert.rejects(service.updateProduct(first.id, { slug: 'altro' }), ZodError);
  assert.equal(slugify('🍏'), 'prodotto');
});

test('la migrazione preserva gli slug assegnati e può essere rieseguita', async () => {
  const docs = [{ _id: 'a', name: 'Tofu', slug: 'tofu' }, { _id: 'b', name: 'Tofu' }];
  const model = {
    init() {},
    find: () => ({ select() { return this; }, lean() { return this; },
      cursor: () => docs.filter(p => !p.slug) }),
    collection: {
      updateOne({ _id }, { $set }) {
        if (docs.some(p => p.slug === $set.slug)) throw duplicate;
        Object.assign(docs.find(p => p._id === _id), $set);
      }
    }
  };
  await initializeProductSlugs(model);
  await initializeProductSlugs(model);
  assert.deepEqual(docs.map(p => p.slug), ['tofu', 'tofu-2']);
});

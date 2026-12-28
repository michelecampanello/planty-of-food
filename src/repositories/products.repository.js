import { withProductSlug } from '../services/productSlug.js';
import { ProductModel } from '../models/product.model.js';

function normalizeAllergenFree(allergenFree) {
  if (!allergenFree) return [];
  return String(allergenFree)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function toDomain(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    id: obj.id ?? obj._id,
    slug: obj.slug,
    imageUrl: obj.hasImage ? '/api/v1/products/' + (obj.id ?? obj._id) + '/image' : null,
    name: obj.name,
    category: obj.category,
    priceCents: obj.priceCents,
    currency: obj.currency ?? 'EUR',
    stock: obj.stock,
    storage: obj.storage,
    shelfLifeDays: obj.shelfLifeDays ?? 30,
    certifications: obj.certifications ?? [],
    allergens: obj.allergens ?? [],
    nutritionPer100g: obj.nutritionPer100g ?? null
  };
}

function buildFilter({ category, storage, allergenFree, cert } = {}) {
  const filter = {};

  if (category) filter.category = category;
  if (storage) filter.storage = storage;
  if (cert) filter.certifications = cert;

  const excluded = normalizeAllergenFree(allergenFree);
  if (excluded.length > 0) {
    filter.allergens = { $nin: excluded };
  }

  return filter;
}

export function createProductsRepository(model = ProductModel) {
  return {
    async findAll(filters = {}) {
      const { page, limit } = filters;
      const options = { sort: { createdAt: -1, _id: -1 } };
      if (limit !== undefined) {
        options.skip = (page - 1) * limit;
        options.limit = limit;
      }
      const docs = await model.find(buildFilter(filters), null, options);
      return docs.map(toDomain);
    },

    count(filters) {
      return model.countDocuments(buildFilter(filters));
    },

    async findById(id) {
      const doc = await model.findById(id);
      return toDomain(doc);
    },

    async findImage(id) {
      const doc = await model.findById(id).select('image');
      return doc?.image;
    },

    async findBySlug(slug) {
      return toDomain(await model.findOne({ slug }));
    },

    async create(product) {
      const normalized = {
        _id: product.id,
        ...product,
        allergens: (product.allergens ?? []).map((a) => String(a).toLowerCase())
      };
      const created = await model.create(normalized);
      return toDomain(created);
    },

    async update(id, changes) {
      return toDomain(await model.findByIdAndUpdate(id, { $set: changes }, {
        new: true, runValidators: true
      }));
    },

    async remove(id) {
      return model.findByIdAndDelete(id);
    },

    async updateStock(id, delta) {
      const query = { _id: id };
      if (delta < 0) {
        query.stock = { $gte: Math.abs(delta) };
      }

      const updated = await model.findOneAndUpdate(
        query,
        { $inc: { stock: delta } },
        { new: true, runValidators: true }
      );

      if (updated) {
        return { conflict: false, product: toDomain(updated) };
      }

      const existingQuery = model.findById(id);
      const existing =
        typeof existingQuery?.select === 'function'
          ? await existingQuery.select('stock').lean()
          : await existingQuery;

      if (!existing) return null;
      return { conflict: true, available: existing.stock };
    }
  };
}

export const productsRepository = createProductsRepository();

export async function initializeProductSlugs(model = ProductModel) {
  await model.init();
  const missing = { slug: { $in: [null, ''] } };
  const products = model.find(missing).select('name').lean().cursor();
  for await (const { _id, name } of products) {
    // Solo la migrazione può valorizzare lo slug immutabile dei prodotti esistenti.
    await withProductSlug(name, slug => model.collection.updateOne(
      { _id, ...missing }, { $set: { slug } }
    ));
  }
}

import { ProductModel } from "../models/product.model.js";

function toDomain(doc) {
  if (!doc) return null;
  const obj = doc.toJSON ? doc.toJSON() : doc;
  return {
    id: obj.id ?? obj._id,
    name: obj.name,
    category: obj.category,
    priceCents: obj.priceCents,
    currency: obj.currency,
    stock: obj.stock,
    storage: obj.storage,
    shelfLifeDays: obj.shelfLifeDays,
    certifications: obj.certifications ?? [],
    allergens: obj.allergens ?? [],
    nutritionPer100g: obj.nutritionPer100g ?? null,
  };
}

export const productsMongoRepository = {
  async findAll({ category, storage, allergenFree, cert } = {}) {
    const filter = {};

    if (category) filter.category = category;
    if (storage) filter.storage = storage;
    if (cert) filter.certifications = cert;

    if (allergenFree) {
      const excluded = String(allergenFree)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      if (excluded.length > 0) {
        filter.allergens = { $nin: excluded };
      }
    }

    const docs = await ProductModel.find(filter).sort({ createdAt: -1 });
    return docs.map(toDomain);
  },

  async findById(id) {
    const doc = await ProductModel.findById(id);
    return toDomain(doc);
  },

  async create(product) {
    const created = await ProductModel.create({
      _id: product.id,
      ...product,
      allergens: product.allergens.map((a) => String(a).toLowerCase()),
    });
    return toDomain(created);
  },

  async updateStock(id, delta) {
    const query = { _id: id };
    if (delta < 0) {
      query.stock = { $gte: Math.abs(delta) };
    }

    const updated = await ProductModel.findOneAndUpdate(
      query,
      { $inc: { stock: delta } },
      { new: true, runValidators: true },
    );

    if (updated) {
      return { conflict: false, product: toDomain(updated) };
    }

    // Distingue 404 (inesistente) da 409 (stock insufficiente)
    const existing = await ProductModel.findById(id).select("stock").lean();
    if (!existing) return null;

    return { conflict: true, available: existing.stock };
  },
};

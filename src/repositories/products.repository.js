import { products } from "../data/store.js";

export const productsRepository = {
  async findAll({ category, storage, allergenFree, cert } = {}) {
    let result = [...products];

    if (category) {
      result = result.filter((p) => p.category === category);
    }
    if (storage) {
      result = result.filter((p) => p.storage === storage);
    }
    if (cert) {
      result = result.filter((p) => p.certifications.includes(cert));
    }
    if (allergenFree) {
      const excluded = String(allergenFree)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      result = result.filter((p) =>
        excluded.every(
          (a) => !p.allergens.map((x) => x.toLowerCase()).includes(a),
        ),
      );
    }

    return result;
  },

  async findById(id) {
    return products.find((p) => p.id === id) ?? null;
  },

  async create(product) {
    products.push(product);
    return product;
  },

  async updateStock(id, delta) {
    const product = products.find((p) => p.id === id);
    if (!product) return null;

    const nextStock = product.stock + delta;
    if (nextStock < 0) {
      return { conflict: true, available: product.stock };
    }

    product.stock = nextStock;
    return { conflict: false, product };
  },
};

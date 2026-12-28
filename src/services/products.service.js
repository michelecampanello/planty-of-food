import { withProductSlug } from './productSlug.js';
import {
  createProductSchema, updateProductSchema, filtersSchema, productId, productSlug, stockSchema
} from '../validation/schemas.js';
import crypto from 'node:crypto';
import { productsRepository as defaultRepo } from '../repositories/products.repository.js';
import { DomainError } from './orders.service.js';

export function createProductsService(repo = defaultRepo) {
  return {
    async listProducts(filters) {
      const query = filtersSchema.parse(filters ?? {});
      const { page, limit } = query;
      const [data, total] = await Promise.all([repo.findAll(query), repo.count(query)]);
      return { data, count: data.length, page, limit, total, totalPages: Math.ceil(total / limit) };
    },

    async getProductById(id) {
      const product = await repo.findById(productId.parse(id));
      if (!product) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
      return product;
    },

    async getProductImage(id) {
      const image = await repo.findImage(productId.parse(id));
      if (!image) throw new DomainError(404, 'Immagine non trovata');
      return image;
    },

    async getProductBySlug(slug) {
      const product = await repo.findBySlug(productSlug.parse(slug));
      if (!product) throw new DomainError(404, 'Prodotto non trovato');
      return product;
    },

    async createProduct(input = {}, image) {
      const data = createProductSchema.parse(input);
      if (image) Object.assign(data, { image, hasImage: true });
      return withProductSlug(data.name, slug => repo.create({
        slug,
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        currency: 'EUR',
        stock: 0,
        storage: 'ambient',
        shelfLifeDays: 30,
        certifications: [],
        allergens: [],
        nutritionPer100g: null,
        ...data
      }));
    },

    async updateProduct(id, input, image) {
      const changes = image && Object.keys(input).length === 0 ? {} : updateProductSchema.parse(input);
      if (image) Object.assign(changes, { image, hasImage: true });
      const product = await repo.update(productId.parse(id), changes);
      if (!product) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
      return product;
    },

    async updateProductStock(id, input) {
      const { delta } = stockSchema.parse(input);
      const result = await repo.updateStock(productId.parse(id), delta);
      if (!result) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
      if (result.conflict) {
        throw new DomainError(409, 'Stock insufficiente', {
          available: result.available
        });
      }

      return result.product;
    },

    async deleteProduct(id) {
      const deleted = await repo.remove(productId.parse(id));
      if (!deleted) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
    }
  };
}

export const productsService = createProductsService();

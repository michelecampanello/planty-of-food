import crypto from 'node:crypto';
import { productsRepository as defaultRepo } from '../repositories/products.repository.js';
import { DomainError } from './orders.service.js';

const ALLOWED_STORAGE = new Set(['ambient', 'refrigerated', 'frozen']);

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;

// Campi modificabili: id, currency e stock sono volutamente esclusi
// (lo stock passa solo da updateProductStock).
const UPDATABLE_FIELDS = {
  name: isNonEmptyString,
  category: isNonEmptyString,
  priceCents: isPositiveInt,
  storage: (v) => ALLOWED_STORAGE.has(v),
  shelfLifeDays: isPositiveInt,
  certifications: Array.isArray,
  allergens: Array.isArray,
  nutritionPer100g: (v) => v === null || (typeof v === 'object' && !Array.isArray(v))
};

export function createProductsService(repo = defaultRepo) {
  return {
    listProducts(filters) {
      return repo.findAll(filters);
    },

    async getProductById(id) {
      const product = await repo.findById(id);
      if (!product) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
      return product;
    },

    async createProduct(input = {}) {
      const {
        name,
        category,
        priceCents,
        stock = 0,
        storage = 'ambient',
        shelfLifeDays = 30,
        certifications = [],
        allergens = [],
        nutritionPer100g = null
      } = input;

      if (!name || !category || !Number.isInteger(priceCents) || priceCents <= 0) {
        throw new DomainError(
          400,
          'Campi obbligatori: name, category, priceCents (intero > 0)'
        );
      }
      if (!ALLOWED_STORAGE.has(storage)) {
        throw new DomainError(
          400,
          'storage non valido (ambient | refrigerated | frozen)'
        );
      }

      const product = {
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        name: String(name).trim(),
        category: String(category).trim(),
        priceCents,
        currency: 'EUR',
        stock: Number.isInteger(stock) && stock >= 0 ? stock : 0,
        storage,
        shelfLifeDays: Number.isInteger(shelfLifeDays) && shelfLifeDays > 0 ? shelfLifeDays : 30,
        certifications: Array.isArray(certifications) ? certifications : [],
        allergens: Array.isArray(allergens) ? allergens : [],
        nutritionPer100g
      };

      return repo.create(product);
    },

    async updateProduct(id, input = {}) {
      const changes = {};

      for (const [field, isValid] of Object.entries(UPDATABLE_FIELDS)) {
        const value = input?.[field];
        if (value === undefined) continue;
        if (!isValid(value)) {
          throw new DomainError(400, `Campo non valido: ${field}`);
        }
        changes[field] = typeof value === 'string' ? value.trim() : value;
      }

      if (Object.keys(changes).length === 0) {
        throw new DomainError(400, 'Nessun campo aggiornabile fornito');
      }

      const product = await repo.update(id, changes);
      if (!product) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
      return product;
    },

    async updateProductStock(id, delta) {
      if (!Number.isInteger(delta)) {
        throw new DomainError(400, 'delta deve essere un intero');
      }

      const result = await repo.updateStock(id, delta);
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
      const deleted = await repo.remove(id);
      if (!deleted) {
        throw new DomainError(404, 'Prodotto non trovato');
      }
    }
  };
}

export const productsService = createProductsService();

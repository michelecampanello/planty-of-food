import crypto from "node:crypto";
import { productsRepository as defaultRepo } from "../repositories/products.repository.js";
import { DomainError } from "./orders.service.js";

const ALLOWED_STORAGE = new Set(["ambient", "refrigerated", "frozen"]);

export function createProductsService(repo = defaultRepo) {
  return {
    async listProducts(filters) {
      return repo.findAll(filters);
    },

    async getProductById(id) {
      const product = await repo.findById(id);
      if (!product) {
        throw new DomainError(404, "Prodotto non trovato");
      }
      return product;
    },

    async createProduct(input) {
      const {
        name,
        category,
        priceCents,
        stock = 0,
        storage = "ambient",
        shelfLifeDays = 30,
        certifications = [],
        allergens = [],
        nutritionPer100g = null,
      } = input;

      if (
        !name ||
        !category ||
        !Number.isInteger(priceCents) ||
        priceCents <= 0
      ) {
        throw new DomainError(
          400,
          "Campi obbligatori: name, category, priceCents (intero > 0)",
        );
      }
      if (!ALLOWED_STORAGE.has(storage)) {
        throw new DomainError(
          400,
          "storage non valido (ambient | refrigerated | frozen)",
        );
      }

      const product = {
        id: `prod-${crypto.randomUUID().slice(0, 8)}`,
        name: String(name).trim(),
        category: String(category).trim(),
        priceCents,
        currency: "EUR",
        stock: Number.isInteger(stock) && stock >= 0 ? stock : 0,
        storage,
        shelfLifeDays:
          Number.isInteger(shelfLifeDays) && shelfLifeDays > 0
            ? shelfLifeDays
            : 30,
        certifications: Array.isArray(certifications) ? certifications : [],
        allergens: Array.isArray(allergens) ? allergens : [],
        nutritionPer100g,
      };

      return repo.create(product);
    },

    async updateProductStock(id, delta) {
      if (!Number.isInteger(delta)) {
        throw new DomainError(400, "delta deve essere un intero");
      }

      const result = await repo.updateStock(id, delta);
      if (!result) {
        throw new DomainError(404, "Prodotto non trovato");
      }
      if (result.conflict) {
        throw new DomainError(409, "Stock insufficiente", {
          available: result.available,
        });
      }

      return result.product;
    },
  };
}

export const productsService = createProductsService();

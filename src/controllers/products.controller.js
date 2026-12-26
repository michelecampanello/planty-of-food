import { productsService as defaultService } from "../services/products.service.js";

export function createProductsController(service = defaultService) {
  return {
    async listProducts(req, res, next) {
      try {
        const data = await service.listProducts(req.query);
        res.json({ data, count: data.length });
      } catch (err) {
        next(err);
      }
    },

    async getProductById(req, res, next) {
      try {
        const data = await service.getProductById(req.params.id);
        res.json({ data });
      } catch (err) {
        next(err);
      }
    },

    async getProductImage(req, res) {
      const image = await service.getProductImage(req.params.id);
      res.set('X-Content-Type-Options', 'nosniff').type('image/webp').send(image);
    },

    async getProductBySlug(req, res) {
      const data = await service.getProductBySlug(req.params.slug);
      res.json({ data });
    },

    async createProduct(req, res, next) {
      try {
        const data = await service.createProduct(req.body, req.productImage);
        res.location(req.baseUrl + '/' + data.id).status(201).json({ data });
      } catch (err) {
        next(err);
      }
    },

    async updateProductStock(req, res, next) {
      try {
        const data = await service.updateProductStock(
          req.params.id,
          req.body,
        );
        res.json({ data });
      } catch (err) {
        next(err);
      }
    },

    async updateProduct(req, res, next) {
      try {
        const data = await service.updateProduct(req.params.id, req.body, req.productImage);
        res.json({ data });
      } catch (err) {
        next(err);
      }
    },

    async deleteProduct(req, res, next) {
      try {
        await service.deleteProduct(req.params.id);
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  };
}

export const {
  listProducts,
  getProductById,
  getProductImage,
  getProductBySlug,
  createProduct,
  updateProductStock,
  updateProduct,
  deleteProduct,
} = createProductsController();

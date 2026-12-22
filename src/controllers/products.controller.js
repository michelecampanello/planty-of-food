import { productsService } from "../services/products.service.js";
import { DomainError } from "../services/orders.service.js";

function handleDomainError(res, next, err) {
  if (err instanceof DomainError) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details ? err.details : {}),
    });
  }
  next(err);
}

export async function listProducts(req, res, next) {
  try {
    const data = await productsService.listProducts(req.query);
    res.json({ data, count: data.length });
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req, res, next) {
  try {
    const data = await productsService.getProductById(req.params.id);
    res.json({ data });
  } catch (err) {
    handleDomainError(res, next, err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const data = await productsService.createProduct(req.body);
    res.status(201).json({ data });
  } catch (err) {
    handleDomainError(res, next, err);
  }
}

export async function updateProductStock(req, res, next) {
  try {
    const data = await productsService.updateProductStock(
      req.params.id,
      req.body?.delta,
    );
    res.json({ data });
  } catch (err) {
    handleDomainError(res, next, err);
  }
}

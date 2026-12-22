import { Router } from 'express';
import crypto from 'node:crypto';
import { products } from '../data/store.js';

const router = Router();

// GET /api/v1/products?category=&storage=&allergenFree=&cert=
router.get('/', (req, res) => {
  const { category, storage, allergenFree, cert } = req.query;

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
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    result = result.filter((p) =>
      excluded.every((a) => !p.allergens.map((x) => x.toLowerCase()).includes(a))
    );
  }

  res.json({ data: result, count: result.length });
});

// GET /api/v1/products/:id
router.get('/:id', (req, res) => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Prodotto non trovato' });
  }
  res.json({ data: product });
});

// POST /api/v1/products
router.post('/', (req, res) => {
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
  } = req.body;

  if (!name || !category || !Number.isInteger(priceCents) || priceCents <= 0) {
    return res.status(400).json({
      error: 'Campi obbligatori: name, category, priceCents (intero > 0)'
    });
  }

  const created = {
    id: `prod-${crypto.randomUUID().slice(0, 8)}`,
    name: String(name).trim(),
    category: String(category).trim(),
    priceCents,
    currency: 'EUR',
    stock: Number(stock) || 0,
    storage,
    shelfLifeDays: Number(shelfLifeDays) || 30,
    certifications: Array.isArray(certifications) ? certifications : [],
    allergens: Array.isArray(allergens) ? allergens : [],
    nutritionPer100g
  };

  products.push(created);
  res.status(201).json({ data: created });
});

// PATCH /api/v1/products/:id/stock
router.patch('/:id/stock', (req, res) => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Prodotto non trovato' });
  }

  const { delta } = req.body;
  if (!Number.isInteger(delta)) {
    return res.status(400).json({ error: 'delta deve essere un intero' });
  }

  const nextStock = product.stock + delta;
  if (nextStock < 0) {
    return res.status(409).json({ error: 'Stock insufficiente' });
  }

  product.stock = nextStock;
  res.json({ data: product });
});

export default router;

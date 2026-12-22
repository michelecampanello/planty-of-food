export const products = [
  {
    id: 'prod-1',
    name: 'Tempeh affumicato artigianale',
    category: 'fermentati',
    priceCents: 490,
    currency: 'EUR',
    stock: 25,
    storage: 'refrigerated', // 'ambient' | 'refrigerated' | 'frozen'
    shelfLifeDays: 21,
    certifications: ['organic', 'gluten-free-certified'],
    allergens: ['soy'],
    nutritionPer100g: { kcal: 195, proteinG: 19.2, fiberG: 6.5 }
  },
  {
    id: 'prod-2',
    name: 'Burger di ceci e barbabietola',
    category: 'ready-meals',
    priceCents: 620,
    currency: 'EUR',
    stock: 12,
    storage: 'frozen',
    shelfLifeDays: 180,
    certifications: ['vegan-ok'],
    allergens: [],
    nutritionPer100g: { kcal: 210, proteinG: 11.4, fiberG: 7.8 }
  }
];

export const orders = [];

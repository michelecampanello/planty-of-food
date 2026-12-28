import { z } from 'zod';

z.config(z.locales.it());
const text = z.string().trim().min(1);
const positiveInt = z.int().positive();
const storage = z.enum(['ambient', 'refrigerated', 'frozen']);
export const productSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug non valido');
export const productId = text.regex(/^[a-zA-Z0-9_-]+$/, 'Identificativo prodotto non valido');

export const loginSchema = z.object({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(256)
});
export const userId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'ID utente non valido').toLowerCase();
export const userSchema = z.strictObject({
  firstName: text,
  lastName: text,
  email: loginSchema.shape.email
});
export const updateUserSchema = userSchema.partial().refine(
  data => Object.keys(data).length > 0, 'Specificare almeno un campo da modificare'
);
export const registerSchema = z.object({
  ...userSchema.shape,
  password: loginSchema.shape.password.refine(value => [...value].length >= 15,
    'La password deve contenere almeno 15 caratteri')
});

const nutrient = z.number().nonnegative();
const product = z.strictObject({
  name: text,
  category: text.optional(),
  priceCents: positiveInt.optional(),
  storage: storage.optional(),
  shelfLifeDays: positiveInt.optional(),
  certifications: z.array(text).optional(),
  allergens: z.array(text.toLowerCase()).optional(),
  nutritionPer100g: z.strictObject({
    kcal: nutrient,
    proteinG: nutrient,
    fiberG: nutrient
  }).nullish()
});

export const createProductSchema = product.extend({ stock: z.int().nonnegative().optional() });
export const updateProductSchema = product.partial().refine(
  data => Object.keys(data).length > 0, 'Specificare almeno un campo da modificare'
);
export const stockSchema = z.strictObject({ delta: z.int() });
const positiveInteger = z.string().regex(/^[1-9]\d*$/).transform(Number);

export const filtersSchema = z.strictObject({
  page: positiveInteger.pipe(z.int().max(Math.floor(Number.MAX_SAFE_INTEGER / 100))).default(1),
  limit: positiveInteger.pipe(z.int().max(100)).default(20),
  category: text.optional(),
  storage: storage.optional(),
  cert: text.optional(),
  allergenFree: text.refine(value => value.split(',').every(item => item.trim()),
    'Specificare allergeni separati da virgole').optional()
});

export const orderFiltersSchema = z.strictObject({
  date: z.iso.date().optional(),
  productId: productId.optional()
});

export const orderSchema = z.object({
  userIds: z.array(userId).optional(),
  items: z.array(z.strictObject({ productId, quantity: positiveInt })).min(1),
  deliverySlot: text.nullish()
});

export const orderId = text.regex(/^ord-[a-zA-Z0-9_-]+$/, 'ID ordine non valido');
export const updateOrderSchema = orderSchema.partial().strict().refine(
  data => Object.keys(data).length > 0, 'Specificare almeno un campo da modificare'
);

export const adminInviteSchema = z.strictObject({
  code: z.string().regex(/^[a-f0-9]{64}$/, 'Formato del codice non valido')
});

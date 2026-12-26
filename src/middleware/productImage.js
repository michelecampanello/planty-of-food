import multer from 'multer';
import sharp from 'sharp';
import { DomainError } from '../services/orders.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 ** 2, files: 1, fields: 16, fieldSize: 64 * 1024 }
}).single('image');

export function uploadProductImage(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  upload(req, res, err => {
    if (err) {
      const tooLarge = ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE'].includes(err.code);
      return next(new DomainError(tooLarge ? 413 : 400,
        tooLarge ? 'File o campo troppo grande' : 'Modulo non valido. Usare un solo file nel campo image'));
    }
    // I campi multipart arrivano come testo. La validazione Zod segue la conversione.
    for (const key of ['priceCents', 'stock', 'shelfLifeDays', 'certifications', 'allergens', 'nutritionPer100g']) {
      if (typeof req.body[key] !== 'string') continue;
      try {
        req.body[key] = JSON.parse(req.body[key]);
      } catch {
        return next(new DomainError(400, 'Valore non valido per ' + key));
      }
    }
    next();
  });
}

export async function normalizeProductImage(req, _res, next) {
  if (!req.file) return next();
  try {
    const input = sharp(req.file.buffer, { limitInputPixels: 20_000_000, failOn: 'warning' });
    const { format } = await input.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) {
      return next(new DomainError(415, 'Formato non supportato. Usare JPEG, PNG o WebP'));
    }
    req.productImage = await input.rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer();
  } catch {
    return next(new DomainError(415, 'Immagine non valida o superiore a 20 megapixel'));
  }
  next();
}

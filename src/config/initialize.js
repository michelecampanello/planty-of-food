import { initializeProductSlugs } from '../repositories/products.repository.js';
import { User } from '../models/user.model.js';
import { connectMongo } from './db.js';

let ready;

async function initialize() {
  await connectMongo();
  await User.init();
  await initializeProductSlugs();
}

export function ensureDatabase() {
  // Le richieste simultanee condividono l'avvio della stessa istanza.
  ready ??= initialize().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}

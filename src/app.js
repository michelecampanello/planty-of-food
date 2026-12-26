import "dotenv/config"
import { initializeProductSlugs } from './repositories/products.repository.js';
import { User } from './models/user.model.js';
import { connectMongo } from './config/db.js';
import { app } from './http.js';

const PORT = process.env.PORT || 3000;

async function start() {
  await connectMongo();
  await User.init();
  await initializeProductSlugs();
  app.listen(PORT, () => {
    console.log(`Server in ascolto su http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Errore di avvio:', err);
  process.exit(1);
});

import { initializeProductSlugs } from './repositories/products.repository.js';
import authRouter from './routes/auth.routes.js';
import { User } from './models/user.model.js';
import "dotenv/config"
import express from 'express';
import { connectMongo } from './config/db.js';
import productsRouter from './routes/products.routes.js';
import ordersRouter from './routes/orders.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'planty-of-food', db: 'mongodb' });
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/orders', ordersRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint non trovato' });
});

app.use(errorHandler);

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

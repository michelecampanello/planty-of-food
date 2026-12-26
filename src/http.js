import express from 'express';
import authRouter from './routes/auth.routes.js';
import productsRouter from './routes/products.routes.js';
import ordersRouter from './routes/orders.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export const app = express();

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'planty-of-food', db: 'mongodb' });
});

app.use('/api/v1', authRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/orders', ordersRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint non trovato' });
});

app.use(errorHandler);

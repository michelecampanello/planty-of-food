import express from 'express';
import productsRouter from './routes/products.routes.js';
import ordersRouter from './routes/orders.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import "dotenv/config"

const PORT = process.env.PORT || 3000;
const app = express();

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'plant-based-api' });
});

app.use('/api/v1/products', productsRouter);
app.use('/api/v1/orders', ordersRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint non trovato' });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server in ascolto su http://localhost:${PORT}`);
});

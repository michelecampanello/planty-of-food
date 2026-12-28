import express from 'express';
import { ensureDatabase } from './config/initialize.js';
import { app } from './http.js';

const server = express();

server.use(async (_req, res, next) => {
  try {
    await ensureDatabase();
  } catch (error) {
    console.error('Inizializzazione MongoDB fallita:', error.message);
    return res.status(503).json({ error: 'Database non disponibile' });
  }
  next();
});

server.use(app);

export default server;

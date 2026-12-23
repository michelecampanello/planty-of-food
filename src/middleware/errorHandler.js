import { DomainError } from '../services/orders.service.js';

export function errorHandler(err, _req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON non valido' });
  }
  if (err instanceof DomainError) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details ?? {})
    });
  }

  // Duplicate key su MongoDB
  if (err?.code === 11000) {
    return res.status(409).json({
      error: 'Risorsa già esistente',
      fields: Object.keys(err.keyPattern ?? {})
    });
  }

  // Errori di validazione o cast di Mongoose
  if (err?.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'Parametro o identificativo non valido' });
  }

  console.error(err);
  return res.status(err?.status || 500).json({
    error: err?.message || 'Errore interno del server'
  });
}

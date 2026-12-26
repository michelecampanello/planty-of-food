import { z } from 'zod';
import { DomainError } from '../services/orders.service.js';

export function errorHandler(err, _req, res, _next) {
  if (err instanceof z.ZodError) {
    const fields = err.issues.map(issue => ({
      field: issue.path.join('.') || issue.keys?.join(', ') || 'richiesta',
      message: issue.message
    }));
    return res.status(400).json({ error: 'Dati non validi', fields });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON non valido' });
  }
  if (err instanceof DomainError) {
    if (err.status === 401) res.set('WWW-Authenticate', 'Bearer');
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
    error: err.status < 500 ? err.message : 'Errore interno del server'
  });
}

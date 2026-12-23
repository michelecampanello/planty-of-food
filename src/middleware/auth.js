import { authenticate } from '../services/auth.service.js';

export async function requireUser(req, res, next) {
  req.user = await authenticate(req.get('Authorization'));
  res.set('Cache-Control', 'no-store');
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Accesso riservato agli amministratori' });
  }
  next();
}

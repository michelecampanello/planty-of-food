import { Router } from 'express';
import { requireUser, requireAdmin } from '../middleware/auth.js';
import { register, login, logout, becomeAdmin } from '../services/auth.service.js';
import { listUsers, getUser, updateUser, deleteUser } from '../services/users.service.js';

const router = Router();

router.post('/sessions', async (req, res) => {
  const data = await login(req.body);
  res.set('Cache-Control', 'no-store').location(req.baseUrl + '/sessions/current')
    .status(201).json({ data });
});

router.delete('/sessions/current', requireUser, async (req, res) => {
  await logout(req.user);
  res.sendStatus(204);
});

router.post('/users', (req, res, next) => {
  // Solo un amministratore può inserire un'anagrafica senza credenziali.
  if (req.body?.password === undefined && req.get('Authorization')) {
    return requireUser(req, res, () => requireAdmin(req, res, next));
  }
  next();
}, async (req, res) => {
  const data = await register(req.body, req.user);
  res.location(req.baseUrl + '/users/' + data.id).status(201).json({ data });
});

router.get('/users', requireUser, requireAdmin, async (_req, res) => {
  const data = await listUsers();
  res.json({ data, count: data.length });
});

router.patch('/users/me/role', requireUser, async (req, res) => {
  res.json({ data: await becomeAdmin(req.user, req.body) });
});

router.get('/users/:id', requireUser, async (req, res) => {
  res.json({ data: await getUser(req.params.id, req.user) });
});

router.patch('/users/:id', requireUser, async (req, res) => {
  res.json({ data: await updateUser(req.params.id, req.body, req.user) });
});

router.delete('/users/:id', requireUser, async (req, res) => {
  await deleteUser(req.params.id, req.user);
  res.sendStatus(204);
});

export default router;

import { Router } from 'express';
import { requireUser } from '../middleware/auth.js';
import { register, login, logout, profile, becomeAdmin } from '../services/auth.service.js';

const router = Router();

router.post('/register', async (req, res) => {
  res.status(201).json({ data: await register(req.body) });
});

router.post('/login', async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ data: await login(req.body) });
});

router.get('/me', requireUser, (req, res) => {
  res.json({ data: profile(req.user) });
});

router.post('/logout', requireUser, async (req, res) => {
  await logout(req.user);
  res.sendStatus(204);
});

router.post('/become-admin', requireUser, async (req, res) => {
  res.json({ data: await becomeAdmin(req.user, req.body) });
});

export default router;

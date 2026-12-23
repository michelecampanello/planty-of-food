import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { User } from '../models/user.model.js';
import { DomainError } from './orders.service.js';

const derive = promisify(scrypt);
const hashPassword = (password, salt) =>
  derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 });
const digest = token => createHash('sha256').update(token).digest('hex');
const dummySalt = randomBytes(16).toString('hex');

function credentials(body) {
  const { email, password } = body ?? {};
  if (typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length > 256 || !password) {
    throw new DomainError(400, 'Email o password non valide');
  }
  return { email: email.trim().toLowerCase(), password };
}

export function profile(user) {
  return { id: user.id, email: user.email, role: user.role };
}

export async function register(body) {
  const { email, password } = credentials(body);
  if ([...password].length < 15) {
    throw new DomainError(400, 'La password deve contenere almeno 15 caratteri');
  }
  const salt = randomBytes(16).toString('hex');
  const passwordHash = await hashPassword(password, salt);
  return profile(await User.create({ email, salt, passwordHash }));
}

export async function login(body) {
  const { email, password } = credentials(body);
  const user = await User.findOne({ email }).select('+salt +passwordHash');
  const hash = await hashPassword(password, user?.salt ?? dummySalt);
  if (!user || !timingSafeEqual(hash, user.passwordHash)) {
    throw new DomainError(401, 'Credenziali non valide');
  }
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 3600_000);
  await User.updateOne({ _id: user.id }, { $set: { tokenHash: digest(token), expiresAt } });
  return { token, expiresAt, user: profile(user) };
}

export async function authenticate(header) {
  const token = /^Bearer ([a-f0-9]{64})$/i.exec(header)?.[1];
  const user = token && await User.findOne({
    tokenHash: digest(token), expiresAt: { $gt: new Date() }
  }).select('+tokenHash');
  if (!user) throw new DomainError(401, 'Sessione assente, scaduta o non valida');
  return user;
}

export function logout(user) {
  return User.updateOne({ _id: user.id, tokenHash: user.tokenHash },
    { $unset: { tokenHash: 1, expiresAt: 1 } });
}

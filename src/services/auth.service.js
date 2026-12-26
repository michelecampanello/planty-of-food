import { adminInviteSchema, loginSchema, registerSchema, userSchema } from '../validation/schemas.js';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { User } from '../models/user.model.js';
import { DomainError } from './orders.service.js';

const derive = promisify(scrypt);
const hashPassword = (password, salt) =>
  derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 });
const digest = token => createHash('sha256').update(token).digest('hex');
const dummySalt = randomBytes(16).toString('hex');

export function profile(user) {
  return { id: user.id, firstName: user.firstName ?? null, lastName: user.lastName ?? null,
    email: user.email, role: user.role };
}

export async function register(body, actor) {
  if (actor?.role === 'admin' && body?.password === undefined) {
    return profile(await User.create(userSchema.parse(body)));
  }
  const { firstName, lastName, email, password } = registerSchema.parse(body);
  const salt = randomBytes(16).toString('hex');
  const passwordHash = await hashPassword(password, salt);
  return profile(await User.create({ firstName, lastName, email, salt, passwordHash }));
}

export async function login(body) {
  const { email, password } = loginSchema.parse(body);
  const user = await User.findOne({ email }).select('+salt +passwordHash');
  const hash = await hashPassword(password, user?.salt ?? dummySalt);
  if (!user?.passwordHash || !timingSafeEqual(hash, user.passwordHash)) {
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

export async function issueAdminInvite(userId) {
  const code = randomBytes(32).toString('hex');
  const result = await User.updateOne(
    { _id: userId, role: 'customer' },
    { $set: {
      adminInviteHash: digest(code),
      adminInviteExpiresAt: new Date(Date.now() + 15 * 60_000)
    } }
  );
  if (!result.matchedCount) throw new DomainError(404, 'Cliente non trovato');
  return code;
}

export async function becomeAdmin(user, body) {
  const { code } = adminInviteSchema.parse(body);
  const now = new Date();
  const promoted = await User.findOneAndUpdate({
    _id: user.id,
    role: 'customer',
    tokenHash: user.tokenHash,
    expiresAt: { $gt: now },
    adminInviteHash: digest(code),
    adminInviteExpiresAt: { $gt: now }
  }, {
    $set: { role: 'admin' },
    $unset: { adminInviteHash: 1, adminInviteExpiresAt: 1, tokenHash: 1, expiresAt: 1 }
  }, { new: true });
  if (!promoted) throw new DomainError(403, 'Invito non valido o scaduto');
  return profile(promoted);
}

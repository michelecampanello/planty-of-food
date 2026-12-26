import { User } from '../models/user.model.js';
import { userId, updateUserSchema } from '../validation/schemas.js';
import { profile } from './auth.service.js';
import { DomainError } from './orders.service.js';

function accessibleId(id, actor) {
  const target = id === 'me' ? actor.id : userId.parse(id);
  if (target !== actor.id && actor.role !== 'admin') {
    throw new DomainError(403, 'Accesso non consentito');
  }
  return target;
}

function existing(user) {
  if (!user) throw new DomainError(404, 'Utente non trovato');
  return user;
}

export async function listUsers() {
  return (await User.find({}, 'firstName lastName email role')).map(profile);
}

export async function getUser(id, actor) {
  const target = accessibleId(id, actor);
  return profile(target === actor.id ? actor : existing(await User.findById(target)));
}

export async function updateUser(id, input, actor) {
  const target = accessibleId(id, actor);
  const changes = updateUserSchema.parse(input);
  const updated = await User.findByIdAndUpdate(target, { $set: changes },
    { new: true, runValidators: true });
  return profile(existing(updated));
}

export async function deleteUser(id, actor) {
  existing(await User.findByIdAndDelete(accessibleId(id, actor)));
}

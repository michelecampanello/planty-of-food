import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true },
  salt: { type: String, required: true, select: false },
  passwordHash: { type: Buffer, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  adminInviteHash: { type: String, select: false },
  adminInviteExpiresAt: { type: Date, select: false },
  tokenHash: { type: String, index: true, select: false },
  expiresAt: Date
});

export const User = mongoose.model('User', userSchema);

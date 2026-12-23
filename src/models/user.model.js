import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  salt: { type: String, required: true, select: false },
  passwordHash: { type: Buffer, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  tokenHash: { type: String, index: true, select: false },
  expiresAt: Date
});

export const User = mongoose.model('User', userSchema);

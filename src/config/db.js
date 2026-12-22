import mongoose from 'mongoose';

export async function connectMongo(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error('MONGODB_URI non impostata');
  }
  await mongoose.connect(uri);
  return mongoose.connection;
}

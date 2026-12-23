import 'dotenv/config';
import mongoose from 'mongoose';
import { connectMongo } from '../src/config/db.js';
import { issueAdminInvite } from '../src/services/auth.service.js';

const userId = process.argv[2];
if (!mongoose.isObjectIdOrHexString(userId)) {
  console.error('Uso: npm run invite-admin -- <id-utente>');
  process.exitCode = 1;
} else {
  try {
    await connectMongo();
    console.log(await issueAdminInvite(userId));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

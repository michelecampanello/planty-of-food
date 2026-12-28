import 'dotenv/config';
import { ensureDatabase } from '../src/config/initialize.js';
import { app } from '../src/http.js';

const port = process.env.PORT || 3000;

try {
  await ensureDatabase();
  app.listen(port, () => {
    console.log(`Server in ascolto su http://localhost:${port}`);
  });
} catch (error) {
  console.error('Errore di avvio:', error);
  process.exit(1);
}

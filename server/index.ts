import { networkInterfaces } from 'node:os';
import { createApp } from './app.js';
import { assertProductionConfig, config, isProduction } from './config.js';
import { openDatabase } from './db.js';
import { createMailer } from './mailer.js';

assertProductionConfig();

const db = await openDatabase(config.databaseUrl, config.devDataDir);
const mailer = createMailer();
const app = createApp(db, mailer.send);

app.listen(config.port, '0.0.0.0', (error) => {
  if (error) throw error;
  console.log(`Database: ${db.kind === 'neon' ? 'PostgreSQL (DATABASE_URL)' : 'local PGlite (.data/pg)'}`);
  console.log(`Mail: ${mailer.live ? `Gmail (${config.gmailUser})` : 'console only, codes are printed here'}`);
  const port = isProduction ? config.port : 5173;
  console.log(`Open: http://localhost:${port}`);
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === 'IPv4' && !net.internal) console.log(`Phone (same Wi-Fi): http://${net.address}:${port}`);
    }
  }
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void db.close().finally(() => process.exit(0));
  });
}

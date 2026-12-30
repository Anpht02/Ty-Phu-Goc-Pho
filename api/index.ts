// Vercel Function entry: vercel.json sends every /api/* request here and Express routes it.
// The web client is served by Vercel's CDN; local development and `npm start` use server/index.ts.

import { createApp } from '../server/app.js';
import { assertProductionConfig, config } from '../server/config.js';
import { openDatabase } from '../server/db.js';
import { createMailer } from '../server/mailer.js';

assertProductionConfig();

// Opened once per instance and reused by the requests that instance serves.
const db = await openDatabase(config.databaseUrl, config.devDataDir);

export default createApp(db, createMailer().send);

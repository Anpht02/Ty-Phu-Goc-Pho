import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { authRouter } from './auth.js';
import { config } from './config.js';
import type { Db } from './db.js';
import { gameRouter } from './game.js';
import { HttpError, errorHandler } from './http.js';
import type { SendCode } from './mailer.js';

export function createApp(db: Db, sendCode: SendCode) {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Would force https on a LAN http address and leave phones with a blank page.
          upgradeInsecureRequests: config.secureCookie ? [] : null,
        },
      },
      strictTransportSecurity: config.secureCookie,
    }),
  );
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  // CSRF: state changing requests must be JSON, which a cross-site form cannot send,
  // and SameSite=Lax already keeps the cookie off cross-site POSTs.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && !req.is('application/json')) throw new HttpError(415, 'Chỉ nhận JSON');
    next();
  });

  app.get('/api/health', (_req, res) => void res.json({ ok: true }));
  app.use('/api/auth', authRouter(db, sendCode));
  app.use('/api', gameRouter(db));
  app.use('/api', () => {
    throw new HttpError(404, 'Không tìm thấy');
  });

  if (config.serveClient) {
    const dist = fileURLToPath(new URL('../dist/client', import.meta.url));
    app.use(express.static(dist));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile('index.html', { root: dist }) : next()));
  }

  app.use(errorHandler);
  return app;
}

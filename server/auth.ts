// Email + password accounts verified by a one-time code sent to the player's Gmail.

import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { newProfile } from '../shared/profile.js';
import { config } from './config.js';
import type { Db } from './db.js';
import { HttpError, parse, random } from './http.js';
import type { CodePurpose, SendCode } from './mailer.js';
import { databaseRateStore } from './rate-store.js';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

const SESSION_COOKIE = 'tpgp_session';
const SESSION_DAYS = 30;
const CODE_MINUTES = 10;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':');
  const expected = Buffer.from(key, 'hex');
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Email không hợp lệ').max(100))
  .refine((value) => config.allowedDomains.includes(value.split('@')[1]), {
    message: `Chỉ chấp nhận email @${config.allowedDomains.join(', @')}`,
  });

const password = z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(100);
const code = z.string().regex(/^\d{6}$/, 'Mã gồm 6 chữ số');

const schemas = {
  register: z.object({ email, password, displayName: z.string().trim().min(2, 'Tên tối thiểu 2 ký tự').max(24) }),
  verify: z.object({ email, code }),
  login: z.object({ email, password: z.string().min(1).max(100) }),
  forgot: z.object({ email }),
  reset: z.object({ email, code, password }),
};

export interface SessionUser {
  id: number;
  email: string;
  displayName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function requireUser(db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') {
      const rows = await db.query<SessionUser>(
        `SELECT u.id, u.email, u.display_name AS "displayName"
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [sha256(token)],
      );
      req.user = rows[0];
    }
    if (!req.user) throw new HttpError(401, 'Vui lòng đăng nhập');
    next();
  };
}

export function authRouter(db: Db, sendCode: SendCode): Router {
  const router = Router();

  router.use(
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      // Guards password guessing, so it has to hold across server instances.
      store: databaseRateStore(db, 'auth'),
      message: { error: 'Bạn thao tác quá nhanh, thử lại sau ít phút' },
    }),
  );

  const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: config.secureCookie, path: '/' };

  async function openSession(res: Response, userId: number) {
    const token = randomBytes(32).toString('base64url');
    await db.query('DELETE FROM sessions WHERE expires_at <= now()');
    await db.query(
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
      [sha256(token), userId, String(SESSION_DAYS)],
    );
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_DAYS * 86_400_000 });
  }

  /** Stores a fresh code and mails it. Resending is throttled per address. */
  async function issueCode(address: string, purpose: CodePurpose, payload: object | null) {
    const recent = await db.query(
      `SELECT 1 FROM email_codes
        WHERE email = $1 AND purpose = $2 AND sent_at > now() - ($3 || ' seconds')::interval`,
      [address, purpose, String(RESEND_SECONDS)],
    );
    if (recent.length) throw new HttpError(429, `Vui lòng đợi ${RESEND_SECONDS} giây trước khi gửi lại mã`);

    const value = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await db.query(
      `INSERT INTO email_codes (email, purpose, code_hash, payload, expires_at)
       VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval)
       ON CONFLICT (email, purpose) DO UPDATE
         SET code_hash = EXCLUDED.code_hash, payload = EXCLUDED.payload, attempts = 0,
             sent_at = now(), expires_at = EXCLUDED.expires_at`,
      [address, purpose, sha256(`${address}:${value}`), payload ? JSON.stringify(payload) : null, String(CODE_MINUTES)],
    );
    try {
      await sendCode(address, value, purpose);
    } catch (error) {
      await db.query('DELETE FROM email_codes WHERE email = $1 AND purpose = $2', [address, purpose]);
      console.error('Sending mail failed:', (error as Error).message);
      throw new HttpError(502, 'Không gửi được email, vui lòng thử lại');
    }
  }

  /** Counts the attempt first so parallel guesses cannot exceed the limit. */
  async function consumeCode<T>(address: string, purpose: CodePurpose, value: string): Promise<T> {
    const rows = await db.query<{ code_hash: string; payload: T }>(
      `UPDATE email_codes SET attempts = attempts + 1
        WHERE email = $1 AND purpose = $2 AND expires_at > now() AND attempts < $3
        RETURNING code_hash, payload`,
      [address, purpose, MAX_ATTEMPTS],
    );
    if (!rows[0] || rows[0].code_hash !== sha256(`${address}:${value}`)) {
      throw new HttpError(400, 'Mã không đúng hoặc đã hết hạn');
    }
    await db.query('DELETE FROM email_codes WHERE email = $1 AND purpose = $2', [address, purpose]);
    return rows[0].payload;
  }

  const userExists = async (address: string) =>
    (await db.query('SELECT 1 FROM users WHERE email = $1', [address])).length > 0;

  router.post('/register', async (req, res) => {
    const body = parse(schemas.register, req.body);
    if (await userExists(body.email)) throw new HttpError(409, 'Email này đã có tài khoản');
    await issueCode(body.email, 'register', {
      displayName: body.displayName,
      passwordHash: await hashPassword(body.password),
    });
    res.json({ ok: true });
  });

  router.post('/verify', async (req, res) => {
    const body = parse(schemas.verify, req.body);
    const pending = await consumeCode<{ displayName: string; passwordHash: string }>(body.email, 'register', body.code);
    const rows = await db.query<{ id: number }>(
      `INSERT INTO users (email, display_name, password_hash, profile) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [body.email, pending.displayName, pending.passwordHash, JSON.stringify(newProfile(random))],
    );
    if (!rows[0]) throw new HttpError(409, 'Email này đã có tài khoản');
    await openSession(res, rows[0].id);
    res.json({ ok: true });
  });

  // Verifying against a dummy hash keeps the response time equal for unknown addresses.
  const dummyHash = hashPassword(randomBytes(16).toString('hex'));

  router.post('/login', async (req, res) => {
    const body = parse(schemas.login, req.body);
    const rows = await db.query<{ id: number; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE email = $1',
      [body.email],
    );
    const valid = await verifyPassword(body.password, rows[0]?.password_hash ?? (await dummyHash));
    if (!rows[0] || !valid) throw new HttpError(401, 'Email hoặc mật khẩu không đúng');
    await openSession(res, rows[0].id);
    res.json({ ok: true });
  });

  // Always answers ok so the endpoint does not reveal which addresses are registered.
  router.post('/forgot', async (req, res) => {
    const body = parse(schemas.forgot, req.body);
    if (await userExists(body.email)) await issueCode(body.email, 'reset', null);
    res.json({ ok: true });
  });

  router.post('/reset', async (req, res) => {
    const body = parse(schemas.reset, req.body);
    await consumeCode(body.email, 'reset', body.code);
    const rows = await db.query<{ id: number }>('UPDATE users SET password_hash = $2 WHERE email = $1 RETURNING id', [
      body.email,
      await hashPassword(body.password),
    ]);
    if (!rows[0]) throw new HttpError(400, 'Mã không đúng hoặc đã hết hạn');
    await db.query('DELETE FROM sessions WHERE user_id = $1', [rows[0].id]);
    await openSession(res, rows[0].id);
    res.json({ ok: true });
  });

  router.post('/logout', async (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.json({ ok: true });
  });

  return router;
}

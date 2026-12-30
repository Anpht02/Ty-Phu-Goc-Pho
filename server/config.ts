import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

/** Vercel sets VERCEL on its builds and functions. */
const onVercel = Boolean(process.env.VERCEL);

export const isProduction = onVercel || process.argv.includes('--prod') || process.env.NODE_ENV === 'production';

const text = (name: string) => process.env[name]?.trim() ?? '';

export const config = {
  // In development PORT belongs to the web dev server (some runners set it), so the API has its own.
  port: Number(isProduction ? process.env.PORT : process.env.API_PORT) || 3001,
  databaseUrl: text('DATABASE_URL'),
  gmailUser: text('GMAIL_USER'),
  gmailAppPassword: text('GMAIL_APP_PASSWORD').replaceAll(' ', ''),
  allowedDomains: (text('ALLOWED_EMAIL_DOMAINS') || 'gmail.com')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  /** On Vercel the CDN serves dist/client, so the function only answers /api. */
  serveClient: isProduction && !onVercel,
  /** Hosts behind a TLS proxy (Vercel...) need this so cookies and rate limits work. */
  trustProxy: text('TRUST_PROXY') === '1' || onVercel,
  /** Secure cookies break plain-http LAN testing, so they can be switched off explicitly. */
  secureCookie: text('COOKIE_SECURE') ? text('COOKIE_SECURE') === '1' : onVercel,
  devDataDir: fileURLToPath(new URL('../.data/pg', import.meta.url)),
};

/** A public deployment must never silently fall back to the local database or console mail. */
export function assertProductionConfig(): void {
  if (!onVercel && !text('REQUIRE_FULL_CONFIG')) return;
  const missing = ['DATABASE_URL', 'GMAIL_USER', 'GMAIL_APP_PASSWORD'].filter((name) => !text(name));
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}

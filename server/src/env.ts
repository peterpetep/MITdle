// zod-validated environment (§11.3). Import `env` everywhere; never read process.env directly.
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  APP_URL: z.url().default('http://localhost:8080'),
  DATABASE_URL: z.string().min(1).default('postgres://mitdle:mitdle@localhost:5432/mitdle'),
  /** Built client (vite → dist/). */
  DIST_DIR: z.string().default('dist'),
  /** classes.json + meta.json. */
  DATA_DIR: z.string().default('public/data'),

  SESSION_SECRET: z.string().optional(),
  EMAIL_HASH_SECRET: z.string().optional(),
  IP_HASH_SECRET: z.string().optional(),
  ROLL_CLAIM_SECRET: z.string().optional(),

  /**
   * Shared secret between the Cloudflare Worker on the custom domain and the app
   * (server/src/lib/proxy.ts). Unset: no Worker in front, nothing changes.
   */
  PROXY_SECRET: z.string().min(16).optional().or(z.literal('').transform(() => undefined)),

  SMTP_URL: z.string().default('smtp://localhost:1025'),
  MAIL_FROM: z.string().default('MITdle <noreply@localhost>'),

  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@localhost'),

  DAILY_RESET_TZ: z
    .string()
    .default('America/New_York')
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'not a valid IANA time zone'),
  GUEST_ROLL_CLAIMING_ENABLED: bool,
  /** Skip running migrations on boot (tests run them explicitly). */
  SKIP_MIGRATIONS: bool,
});

const SECRET_KEYS = ['SESSION_SECRET', 'EMAIL_HASH_SECRET', 'IP_HASH_SECRET', 'ROLL_CLAIM_SECRET'] as const;
type SecretKey = (typeof SECRET_KEYS)[number];

export type Env = Omit<z.infer<typeof schema>, SecretKey> & Record<SecretKey, string> & {
  isProd: boolean;
  /** APP_URL is http://localhost / 127.0.0.1, so missing secrets fall back to fixed dev values. */
  isLocal: boolean;
  appOrigin: string;
};

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const r = schema.safeParse(source);
  if (!r.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(r.error)}`);
  }
  const e = r.data;
  const url = new URL(e.APP_URL);
  const isLocal = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

  const secrets = {} as Record<SecretKey, string>;
  const missing: string[] = [];
  for (const k of SECRET_KEYS) {
    const v = e[k];
    if (v && v.length >= 16) secrets[k] = v;
    else if (isLocal) secrets[k] = `insecure-dev-${k.toLowerCase()}`;
    else missing.push(k);
  }
  if (missing.length) {
    throw new Error(
      `Missing or short (<16 chars) secrets for a non-local APP_URL: ${missing.join(', ')}. Run \`npm run secrets\`.`,
    );
  }

  return { ...e, ...secrets, isProd: e.NODE_ENV === 'production', isLocal, appOrigin: url.origin };
}

export const env: Env = parseEnv();

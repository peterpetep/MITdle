// `npm run hyades:config`: prints the microVM entries for ~/.config/hyades.json
// from .env.hyades, so secrets never need to be typed by hand. Paste the output
// into `edit` in the Hyades console (merge with any microVMs you already have).
//
// Two microVMs:
//   mitdle-db  Postgres 17, data on the `mitdle-pg` volume
//   mitdle     app + worker (MITDLE_ROLE=all), on mitdle-db's network so
//              Postgres is reachable at localhost:5432
import { existsSync, readFileSync } from 'node:fs';

const file = process.argv[2] ?? '.env.hyades';
if (!existsSync(file)) {
  console.error(`${file} not found. Copy deploy/env.hyades.example to ${file} and fill it in.`);
  process.exit(1);
}

const vars: Record<string, string> = {};
for (const line of readFileSync(file, 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (!m) continue;
  let v = m[2];
  if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
  else v = v.replace(/\s+#.*$/, '');
  vars[m[1]] = v;
}

const required = [
  'POSTGRES_PASSWORD', 'SESSION_SECRET', 'EMAIL_HASH_SECRET', 'IP_HASH_SECRET', 'ROLL_CLAIM_SECRET',
  'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'PROXY_SECRET', 'SMTP_URL', 'MAIL_FROM',
];
const missing = required.filter((k) => !vars[k]);
if (missing.length) {
  console.error(`Missing in ${file}: ${missing.join(', ')}. \`npm run secrets\` prints the random ones.`);
  process.exit(1);
}

const name = vars.HYADES_NAME || 'mitdle';
const db = `${name}-db`;
const image = vars.MITDLE_IMAGE || 'forgejo.mit.edu/peterxyd/mitdle:latest';
const appUrl = vars.APP_URL || `https://${name}.sipb.cloud`;
const host = new URL(appUrl).hostname;
const pass = encodeURIComponent(vars.POSTGRES_PASSWORD);

// Everything the app reads (server/src/env.ts) that isn't derived above.
const passthrough = [
  'SESSION_SECRET', 'EMAIL_HASH_SECRET', 'IP_HASH_SECRET', 'ROLL_CLAIM_SECRET',
  'PROXY_SECRET', 'SMTP_URL', 'MAIL_FROM', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT',
  'DAILY_RESET_TZ', 'GUEST_ROLL_CLAIMING_ENABLED',
];
const appEnvs: Record<string, string> = {
  NODE_ENV: 'production',
  MITDLE_ROLE: 'all',
  APP_URL: appUrl,
  DATABASE_URL: `postgres://mitdle:${pass}@localhost:5432/mitdle`,
};
for (const k of passthrough) if (vars[k]) appEnvs[k] = vars[k];

const config = {
  [db]: {
    image: 'docker.io/library/postgres:17-alpine',
    ports: {},
    volumes: { [`${name}-pg`]: '/var/lib/postgresql/data' },
    envs: {
      POSTGRES_DB: 'mitdle',
      POSTGRES_USER: 'mitdle',
      POSTGRES_PASSWORD: vars.POSTGRES_PASSWORD,
      // A subdirectory, so initdb never trips over files at the volume root.
      PGDATA: '/var/lib/postgresql/data/pgdata',
    },
    network: '',
    // Hyades requires this key on every entry (its `edit` crashes without it).
    exposeports: [],
  },
  [name]: {
    image,
    ports: { [name]: 8080 },
    volumes: {},
    envs: appEnvs,
    network: db,
    // The game is public: without this, visitors off MITnet hit a Touchstone login.
    expose: [name],
    exposeports: [],
  },
};

const json = JSON.stringify(config, null, 2);
console.log(json.slice(1, -1).replace(/^\n/, '').replace(/\n$/, ''));
if (!host.endsWith('.sipb.cloud') && !vars.PROXY_SECRET) {
  console.error(
    `\nNote: APP_URL is ${appUrl} but PROXY_SECRET is empty. Set it to the Cloudflare Worker's secret ` +
      '(DEPLOY.md, "Custom domain"), or the site will only work at its sipb.cloud address.',
  );
}

// `npm run secrets`: prints fresh random secrets and VAPID keys for .env (§11.3).
import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys } from 'web-push';

const secret = () => randomBytes(32).toString('base64url');
const vapid = generateVAPIDKeys();

console.log(`# Paste into .env. Keep EMAIL_HASH_SECRET forever: rotating it orphans every account.
POSTGRES_PASSWORD=${randomBytes(18).toString('base64url')}
SESSION_SECRET=${secret()}
EMAIL_HASH_SECRET=${secret()}
IP_HASH_SECRET=${secret()}
ROLL_CLAIM_SECRET=${secret()}
PROXY_SECRET=${secret()}
VAPID_PUBLIC_KEY=${vapid.publicKey}
VAPID_PRIVATE_KEY=${vapid.privateKey}`);

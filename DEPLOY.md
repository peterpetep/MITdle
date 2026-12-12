# Deploying MITdle to Hyades

MITdle runs on [Hyades](https://hyades.mit.edu), SIPB's microVM hosting, the same way castlefall does: build the image on your machine, push it to `forgejo.mit.edu`, and ping Hyades to pull it. Hyades terminates HTTPS itself, so the Caddy service in `docker-compose.yml` isn't used there (compose is still the local dev stack and a self-hosting option).

## What runs

Two microVMs, defined in `~/.config/hyades.json` on Hyades:

| microVM | Image | Notes |
|---|---|---|
| `mitdle-db` | `docker.io/library/postgres:17-alpine` | Data on the `mitdle-pg` volume. No public port. |
| `mitdle` | `forgejo.mit.edu/peterxyd/mitdle:latest` | App and worker in one VM (`MITDLE_ROLE=all`). Port 8080 is served at `https://mitdle.sipb.cloud`; the public address `https://mitdle.com` is a Cloudflare Worker in front of it (see Custom domain). Joins `mitdle-db`'s network, so Postgres is `localhost:5432`. |

Hyades can't override a container's command, so the image picks its process from `MITDLE_ROLE` (`app` by default, `worker`, or `all`; see `server/start.sh`). With `all`, the container exits if either process dies. You can split the worker into its own microVM later with `MITDLE_ROLE=worker` and the same envs, if Hyades lets two VMs join one network.

The `mitdle` entry lists itself under `expose`, which makes the site public. Without it, visitors off MITnet get a Touchstone login first.

## One-time setup

1. **Hyades account.** `kinit YOU@ATHENA.MIT.EDU`, then `ssh -K YOU@hyades.mit.edu`. Run `editssh` if you want key logins later.
2. **Forgejo.** Log in with `podman login forgejo.mit.edu` (a Forgejo access token with package write access). Push once (step 4) so the `mitdle` package exists. If the package is private, create a read-only token and run `login` in the Hyades console so Hyades can pull it.
3. **Secrets.** `cp deploy/env.hyades.example .env.hyades` (gitignored), then fill it in. `npm run secrets` prints every random value. Set `SMTP_URL` and `MAIL_FROM` to a real mail provider, since sign-in is by magic link (Resend setup is under Custom domain below). Keep `EMAIL_HASH_SECRET` forever; rotating it orphans every account.
4. **First push.** `npm run deploy` (no update token yet, so it only builds and pushes).
5. **Define the microVMs.** `npm run hyades:config` prints both entries, secrets filled in. In the Hyades console, run `edit` and paste them into the top-level object, next to any microVMs you already have (castlefall). Every entry needs both `expose` (list for a public site) and `exposeports` (usually empty), like castlefall's; Hyades' `edit` crashes with `KeyError: 'exposeports'` if one is missing.
6. **Start.** `start mitdle-db`, then `start mitdle`. Watch `logs mitdle` for `migrations: up to date` and `MITdle listening on :8080`.
7. **Update token.** Run `updtoken` and put the value in `.env.hyades` as `HYADES_UPDATE_TOKEN=...`.

## Every deploy

```sh
npm run deploy
```

This builds for `linux/amd64` (Hyades runs x86, so a plain build on an Apple Silicon Mac won't start), pushes, and asks Hyades to update. Without the token, run `update` in the console. Hyades also pulls new images daily. Migrations run on boot under an advisory lock. Set `CONTAINER_CLI=docker` to use Docker instead of Podman, or `MITDLE_IMAGE` for another image name.

Changing a secret or env var means editing `.env.hyades`, re-running `npm run hyades:config`, pasting into `edit` again, and `restart mitdle`.

## Backups and data

The database lives only in the `mitdle-pg` volume. `expvol mitdle-pg` exports it (stop `mitdle-db` first so the files are consistent), and `impvol` restores. For a logical dump instead: `exec mitdle-db sh`, then `pg_dump -U mitdle mitdle > /var/lib/postgresql/data/dump.sql`.

## Custom domain (mitdle.com) and email

`mitdle.com` is on Cloudflare (registrar and DNS). Instead of asking Hyades to serve another name, a Cloudflare Worker (`deploy/cloudflare/`) answers on `mitdle.com`, holds its certificate, and fetches each request from `https://mitdle.sipb.cloud`. To Hyades that fetch is an ordinary HTTPS request for `mitdle.sipb.cloud` (same SNI and Host), so nothing changes on the Hyades side.

How the app copes with being behind it (`server/src/lib/proxy.ts`):

- The Worker adds `x-mitdle-proxy: PROXY_SECRET` and `x-mitdle-client-ip` (the visitor's IP from Cloudflare). The app trusts that IP only when the secret matches, so rate limits see real visitors, not one Cloudflare address.
- With `PROXY_SECRET` set, a request that reaches the app without the secret (someone typing `mitdle.sipb.cloud`) gets a 308 to `APP_URL`, so sessions, CSRF checks and magic links all live on `mitdle.com`.
- Cookies have no `Domain`, so the browser files them under `mitdle.com`. Magic links, canonical URLs and `og:image` already come from `APP_URL`.
- The Worker sends `www.mitdle.com` to `mitdle.com`, rewrites any redirect that names `mitdle.sipb.cloud`, and answers 502 (instead of looping) if the app bounces it, which means the two `PROXY_SECRET` values differ.

Moving the address resets per-browser state: guest stats and settings live in `localStorage` and push subscriptions are tied to the origin, so visitors on `mitdle.sipb.cloud` start fresh on `mitdle.com` and signed-in players sign in once more. Their accounts and stats on the server are untouched.

### Worker

1. `npm run secrets` and copy the `PROXY_SECRET` line into `.env.hyades`.
2. `cd deploy/cloudflare && npx wrangler login && npx wrangler secret put PROXY_SECRET` (paste the same value), then `npx wrangler deploy`. The `custom_domain` routes in `wrangler.toml` make Cloudflare create the DNS records and certificate for `mitdle.com` and `www.mitdle.com`. If either name already has a DNS record (the registrar's parking page), delete it first.
3. In `.env.hyades` set `APP_URL=https://mitdle.com`, run `npm run hyades:config`, paste it into `edit`, and `restart mitdle`. Order matters: until the app has `PROXY_SECRET`, the Worker's requests look like direct visits; until the Worker is live, the redirect sends people to a name that doesn't answer. Do step 2 before step 3 and expect a minute of 502s in between.
4. Check: `https://mitdle.com` loads, sign-in works, `https://mitdle.sipb.cloud/leaderboard` redirects to `https://mitdle.com/leaderboard`, and `logs mitdle` shows no CSRF errors.

The Workers free plan allows 100,000 requests a day. A visit costs roughly 10 to 20 requests (page, scripts, API calls), so that's several thousand players a day. Past that, the Workers Paid plan is $5 a month.

To go back to `mitdle.sipb.cloud`, clear `PROXY_SECRET`, set `APP_URL=https://mitdle.sipb.cloud`, and regenerate the config.

### Sending email (Resend)

Sign-in is by magic link, so production needs a real sender. Resend has a free tier and an SMTP endpoint, which is all the app needs (`server/src/lib/mailer.ts` uses `SMTP_URL`).

1. In Resend, add the domain `mitdle.com`. Use its Cloudflare auto-configure button, or copy the records it lists (a DKIM `TXT` at `resend._domainkey`, and an `MX` plus SPF `TXT` on the `send` subdomain) into Cloudflare DNS. Leave them DNS-only (grey cloud). Wait for Resend to show the domain as verified.
2. Add a DMARC record in Cloudflare: `TXT` named `_dmarc`, value `v=DMARC1; p=none; rua=mailto:YOU@mit.edu`. Tighten to `p=quarantine` once mail has gone out cleanly for a while.
3. Create a Resend API key with sending access for `mitdle.com`. In `.env.hyades`: `SMTP_URL=smtps://resend:THE_KEY@smtp.resend.com:465` and `MAIL_FROM="MITdle <login@mitdle.com>"`. Regenerate the config and restart.
4. Sign in once with your own address and check the email arrives, isn't in spam, and its link opens `https://mitdle.com/auth/callback`.

If Hyades blocks outbound port 465 (sign-in requests hang, then `logs mitdle` shows a connection timeout), use Resend's alternate port: `smtps://resend:THE_KEY@smtp.resend.com:2465`.

### Receiving email (optional)

Cloudflare Email Routing (free) can forward `hello@mitdle.com` (the `VAPID_SUBJECT` contact) or any other address to your inbox: Email > Email Routing in the Cloudflare dashboard, then add the address and destination. It adds its own `MX` and SPF records on the apex; they don't clash with Resend's, which live on `send.mitdle.com`.

## Quotas

Hyades gives each user 10 microVMs, 4 vCPUs, 32 GiB RAM (8 GiB per VM) and 40 GiB disk. These two VMs plus castlefall fit comfortably.

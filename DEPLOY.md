# Deploying MITdle to Hyades

MITdle runs on [Hyades](https://hyades.mit.edu), SIPB's microVM hosting, the same way castlefall does: build the image on your machine, push it to `forgejo.mit.edu`, and ping Hyades to pull it. Hyades terminates HTTPS itself, so the Caddy service in `docker-compose.yml` isn't used there (compose is still the local dev stack and a self-hosting option).

## What runs

Two microVMs, defined in `~/.config/hyades.json` on Hyades:

| microVM | Image | Notes |
|---|---|---|
| `mitdle-db` | `docker.io/library/postgres:17-alpine` | Data on the `mitdle-pg` volume. No public port. |
| `mitdle` | `forgejo.mit.edu/peterxyd/mitdle:latest` | App and worker in one VM (`MITDLE_ROLE=all`). Port 8080 is served at `https://mitdle.sipb.cloud`. Joins `mitdle-db`'s network, so Postgres is `localhost:5432`. |

Hyades can't override a container's command, so the image picks its process from `MITDLE_ROLE` (`app` by default, `worker`, or `all`; see `server/start.sh`). With `all`, the container exits if either process dies. You can split the worker into its own microVM later with `MITDLE_ROLE=worker` and the same envs, if Hyades lets two VMs join one network.

The `mitdle` entry lists itself under `expose`, which makes the site public. Without it, visitors off MITnet get a Touchstone login first.

## One-time setup

1. **Hyades account.** `kinit YOU@ATHENA.MIT.EDU`, then `ssh -K YOU@hyades.mit.edu`. Run `editssh` if you want key logins later.
2. **Forgejo.** Log in with `podman login forgejo.mit.edu` (a Forgejo access token with package write access). Push once (step 4) so the `mitdle` package exists. If the package is private, create a read-only token and run `login` in the Hyades console so Hyades can pull it.
3. **Secrets.** `cp deploy/env.hyades.example .env.hyades` (gitignored), then fill it in. `npm run secrets` prints every random value. Set `SMTP_URL` and `MAIL_FROM` to a real mail provider, since sign-in is by magic link. Keep `EMAIL_HASH_SECRET` forever; rotating it orphans every account.
4. **First push.** `npm run deploy` (no update token yet, so it only builds and pushes).
5. **Define the microVMs.** `npm run hyades:config` prints both entries, secrets filled in. In the Hyades console, run `edit` and paste them into the top-level object, next to any microVMs you already have (castlefall). Compare the shape with castlefall's entry and adjust if your config file looks different.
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

## Custom domain

The default URL is `https://mitdle.sipb.cloud`. For another domain, email sipb-hyades-root@mit.edu, then set `APP_URL` to it and regenerate the config. `APP_URL` must match the address people use, because CSRF checks and magic links use it.

## Quotas

Hyades gives each user 10 microVMs, 4 vCPUs, 32 GiB RAM (8 GiB per VM) and 40 GiB disk. These two VMs plus castlefall fit comfortably.

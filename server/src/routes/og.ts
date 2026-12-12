// OG (social share) images, 1200×630 PNG. Mounted at /og (not /api).
//   GET /og/default.png          site card (home and every other page)
//   GET /og/u/:name.png          profile card (?v= is a cache buster from meta.ts; ignored)
//   GET /og/u/:name/roll/:n.png  roll card
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../context';
import { defaultCard, profileCard, rollCard } from '../og/cards';
import { profileCardData, rollCardData } from '../og/data';
import { renderPng, type Node } from '../og/render';
import { HttpError } from '../lib/errors';

const routes = new Hono<AppEnv>();

/** Small LRU of rendered PNGs, keyed by the card's input, so a burst of unfurls renders once. */
const MAX_CACHED = 200;
const cache = new Map<string, Buffer>();

async function cached(key: string, build: () => Node): Promise<Buffer> {
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const png = await renderPng(build());
  cache.set(key, png);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return png;
}

function png(c: Context<AppEnv>, body: Buffer, maxAge: number) {
  return c.body(new Uint8Array(body), 200, {
    'Content-Type': 'image/png',
    'Cache-Control': `public, max-age=${maxAge}`,
  });
}

const notFound = (c: Context<AppEnv>) => c.text('Not found', 404);

routes.get('/default.png', async (c) => png(c, await cached('default', defaultCard), 86_400));

routes.get('/u/:file', async (c) => {
  const m = /^([A-Za-z0-9_]{1,20})\.png$/.exec(c.req.param('file'));
  if (!m) return notFound(c);
  try {
    const data = await profileCardData(c.var.db, m[1]);
    return png(c, await cached(`u:${JSON.stringify(data)}`, () => profileCard(data)), 3_600);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return notFound(c);
    throw e;
  }
});

routes.get('/u/:name/roll/:file', async (c) => {
  const m = /^(\d{1,9})\.png$/.exec(c.req.param('file'));
  if (!m) return notFound(c);
  try {
    const data = await rollCardData(c.var.db, c.req.param('name'), Number(m[1]));
    return png(c, await cached(`r:${JSON.stringify(data)}`, () => rollCard(data)), 86_400);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return notFound(c);
    throw e;
  }
});

routes.all('*', notFound);

export default routes;

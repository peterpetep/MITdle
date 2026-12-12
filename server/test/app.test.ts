// App wiring without a database: SPA fallback, /unlimited/, CSRF, API 404s, meta tags.
import { beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import type { DB } from '../src/db/client';
import { cursorRoundTrip } from './helpers';

const html = (tag: string) => `<!doctype html><html><head><title>MITdle</title></head><body>${tag}</body></html>`;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  const dist = mkdtempSync(join(tmpdir(), 'mitdle-dist-'));
  mkdirSync(join(dist, 'assets'));
  mkdirSync(join(dist, 'unlimited'));
  writeFileSync(join(dist, 'index.html'), html('daily'));
  writeFileSync(join(dist, 'unlimited', 'index.html'), html('unlimited'));
  writeFileSync(join(dist, 'assets', 'main-abc.js'), 'console.log(1)');
  // No route here touches the DB.
  app = createApp({ db: {} as DB, distDir: dist });
});

const get = (p: string, init?: RequestInit) => app.request(p, init);

describe('SPA serving', () => {
  it('serves index.html with meta tags at / and SPA routes', async () => {
    for (const p of ['/', '/u/beaver', '/u/beaver/roll/3', '/leaderboard']) {
      const r = await get(p);
      expect(r.status).toBe(200);
      const body = await r.text();
      expect(body).toContain('daily');
      expect(body).toContain('og:title');
    }
  });

  it('serves the unlimited page at /unlimited/', async () => {
    const r = await get('/unlimited/');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('unlimited');
  });

  it('serves assets with immutable caching and 404s missing files', async () => {
    const a = await get('/assets/main-abc.js');
    expect(a.status).toBe(200);
    expect(a.headers.get('cache-control')).toContain('immutable');
    expect((await get('/assets/nope.js')).status).toBe(404);
  });
});

describe('API envelope', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    const r = await get('/api/definitely-not-a-route');
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('refuses non-JSON and cross-origin writes', async () => {
    const plain = await get('/api/rolls', { method: 'POST', body: '{}', headers: { origin: 'http://localhost:8080' } });
    expect(plain.status).toBe(415);
    const cross = await get('/api/rolls', {
      method: 'POST',
      body: '{}',
      headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    });
    expect(cross.status).toBe(403);
    const ok = await get('/api/rolls', {
      method: 'POST',
      body: '{}',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:8080' },
    });
    expect(ok.status).toBe(401); // passes CSRF, then needs a signed-in user
  });

  it('round-trips keyset cursors', () => {
    expect(cursorRoundTrip()).toBe(true);
  });
});

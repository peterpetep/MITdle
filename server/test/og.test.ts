// OG share images: card rendering, routes and the meta tags that point at them.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { DB } from '../src/db/client';
import { injectMeta } from '../src/spa';
import { DEFAULT_META, metaFor } from '../src/routes/meta';
import { renderPng, twemojiName } from '../src/og/render';
import { profileCard, rollCard } from '../src/og/cards';
import { gameData } from '../src/game/classes';
import { hasDb, testDb, type TestDb } from './db';
import { makeRoll, makeUser } from './fixtures';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

/** Width and height from a PNG's IHDR chunk. */
function pngSize(buf: Uint8Array): [number, number] {
  const v = new DataView(buf.buffer, buf.byteOffset);
  return [v.getUint32(16), v.getUint32(20)];
}

describe('OG rendering', () => {
  it('maps emoji to twemoji file names', () => {
    expect(twemojiName('🎓')).toBe('1f393');
    expect(twemojiName('❄️')).toBe('2744');
    expect(twemojiName('👩‍💻')).toBe('1f469-200d-1f4bb');
  });

  it('renders a 1200×630 roll card from real badge data', async () => {
    const { meta, classes } = gameData();
    const byId = new Map(meta.badges.map((b) => [b.id, b]));
    const cls = classes.find((c) => c.tr === 'mythic') ?? classes[0];
    const png = await renderPng(
      rollCard({
        displayName: 'beaver',
        rollNumber: 3,
        day: '2026-12-11',
        classId: cls.id,
        title: cls.t,
        tier: cls.tr,
        ep: cls.ep,
        rk: cls.rk,
        pc: cls.pc,
        bp: cls.bp,
        badges: cls.b.map((id) => byId.get(id)!).filter(Boolean),
      }),
    );
    expect([...png.subarray(0, 4)]).toEqual(PNG_MAGIC);
    expect(pngSize(png)).toEqual([1200, 630]);
  }, 30_000);

  it('renders a profile card with no rolls yet', async () => {
    const png = await renderPng(
      profileCard({ displayName: 'newbie', title: null, lifetimeEp: 0, rollCount: 0, badgeCount: 0, best: null }),
    );
    expect(pngSize(png)).toEqual([1200, 630]);
  }, 30_000);
});

describe('OG routes without a database', () => {
  const app = createApp({ db: {} as DB, distDir: '/nonexistent' });

  it('serves the default card as a cacheable PNG', async () => {
    const r = await app.request('/og/default.png');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toContain('public');
    expect(pngSize(new Uint8Array(await r.arrayBuffer()))).toEqual([1200, 630]);
  }, 30_000);

  it('404s malformed paths before touching the database', async () => {
    for (const p of ['/og/u/no-dashes.png', '/og/u/beaver.jpg', '/og/u/beaver/roll/x.png', '/og/nope']) {
      expect((await app.request(p)).status, p).toBe(404);
    }
  });
});

describe('meta tags', () => {
  it('points every page at an absolute 1200×630 image', () => {
    const html = injectMeta('<html><head><title>x</title></head></html>', DEFAULT_META, 'https://mitdle.com/about');
    expect(html).toContain('<meta property="og:image" content="https://mitdle.com/og/default.png">');
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain('<meta name="twitter:image" content="https://mitdle.com/og/default.png">');
  });

  it('uses the default for non-profile paths', async () => {
    expect(await metaFor('/leaderboard', {} as DB)).toBeNull();
  });
});

describe.skipIf(!hasDb)('OG with a database', () => {
  let t: TestDb;
  let app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    t = await testDb();
    app = createApp({ db: t.db, distDir: '/nonexistent' });
  }, 60_000);
  afterAll(() => t?.drop());
  beforeEach(() => t.truncate());

  it('renders roll and profile cards and 404s unknown ones', async () => {
    const u = await makeUser(t.db, { displayName: 'beaver' });
    await makeRoll(t.db, u.id, { rollNumber: 1 });

    const roll = await app.request('/og/u/beaver/roll/1.png');
    expect(roll.status).toBe(200);
    expect(roll.headers.get('content-type')).toBe('image/png');
    const profile = await app.request('/og/u/beaver.png?v=1-0');
    expect(profile.status).toBe(200);

    expect((await app.request('/og/u/beaver/roll/2.png')).status).toBe(404);
    expect((await app.request('/og/u/nobody_here.png')).status).toBe(404);
  }, 30_000);

  it('builds roll and profile meta', async () => {
    const u = await makeUser(t.db, { displayName: 'beaver' });
    await makeRoll(t.db, u.id, { rollNumber: 1, classId: '18.701', title: 'Algebra I', tier: 'rare', ep: 1234, rk: 600 });

    const r = await metaFor('/u/beaver/roll/1', t.db);
    expect(r?.title).toBe("18.701 · Rare · beaver's MITdle roll #1");
    expect(r?.description).toContain('Algebra I.');
    expect(r?.description).toContain('1,234 EP');
    expect(r?.image).toBe('/og/u/beaver/roll/1.png');

    const p = await metaFor('/u/beaver/badges', t.db);
    expect(p?.title).toBe('beaver on MITdle');
    expect(p?.description).toContain('1,234 EP from 1 roll');
    expect(p?.image).toBe('/og/u/beaver.png?v=1-0');

    await expect(metaFor('/u/ghost/roll/1', t.db)).rejects.toThrow();
  });
});

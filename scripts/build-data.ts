// Build public/data/classes.json + meta.json from the cached catalog (§4.4–4.5).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadClasses } from './lib/load';
import { score, toMeta, toRecords } from './lib/score';
import { badgeDefinitions } from '../badges/index';

const MIN_CLASSES = 4000;

const { classes, blocks, catalogDate } = loadClasses();
console.log(`parsed ${blocks} courseblocks → ${classes.length} classes`);
if (classes.length < MIN_CLASSES) {
  console.error(`FAIL: only ${classes.length} classes parsed (< ${MIN_CLASSES}).`);
  process.exit(1);
}
const defs = badgeDefinitions(classes);
const s = score(classes, defs);
if (s.dropped.length) console.log(`dropped badges (count 0 or N): ${s.dropped.map((d) => `${d.id}=${d.count}`).join(', ')}`);

const out = join(process.cwd(), 'public/data');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'classes.json'), JSON.stringify(toRecords(s)));
writeFileSync(join(out, 'meta.json'), JSON.stringify(toMeta(classes, s, catalogDate), null, 1));

// Snapshot of real classes used by badge tests: 2 matches + 2 rejects per badge.
const fixture: Record<string, { match: unknown[]; reject: unknown[] }> = {};
for (const d of defs) {
  if (s.dropped.some((x) => x.id === d.id)) continue;
  const pick = (want: boolean) => classes.filter((c) => d.check(c) === want);
  const m = pick(true), r = pick(false);
  fixture[d.id] = { match: [m[0], m[m.length - 1]], reject: [r[0], r[r.length - 1]] };
}
mkdirSync(join(process.cwd(), 'tests/fixtures'), { recursive: true });
writeFileSync(join(process.cwd(), 'tests/fixtures/badge-classes.json'), JSON.stringify(fixture));

const dist: Record<string, number> = {};
for (const r of s.results) dist[r.tier] = (dist[r.tier] ?? 0) + 1;
console.log(`badges: ${s.badges.length}  tiers: ${JSON.stringify(dist)}`);

// Write data/report.md: N, badge table, card-tier distribution, top/bottom 10 (§9).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadClasses } from './lib/load';
import { score } from './lib/score';
import { badgeDefinitions } from '../badges/index';
import { TIERS } from '../src/shared/types';

const TARGET: Record<string, number> = { trash: 1, common: 49, uncommon: 25, rare: 15, epic: 5, anomaly: 4, mythic: 1 };

const { classes, blocks, catalogDate } = loadClasses();
const N = classes.length;
const s = score(classes, badgeDefinitions(classes));
const L: string[] = [];
L.push(`# MITdle data report`, ``, `Catalog snapshot: ${catalogDate} · generated ${new Date().toISOString()}`, ``);
L.push(`- Courseblocks parsed: **${blocks}**`, `- Distinct classes (N): **${N}** ${N >= 4500 && N <= 6500 ? '✅' : '⚠️ outside 4,500–6,500'}`, `- Badges kept: **${s.badges.length}**`);
L.push(`- Dropped (count 0 or N): ${s.dropped.length ? s.dropped.map((d) => `${d.id} (${d.count})`).join(', ') : 'none'}`, ``);

L.push(`## Card tier distribution`, ``, `| Tier | Count | Share | Target |`, `|---|---:|---:|---:|`);
for (const t of TIERS) {
  const n = s.results.filter((r) => r.tier === t).length;
  const share = (100 * n) / N;
  const flag = n === 0 || share > 3 * TARGET[t] ? ' ⚠️' : '';
  L.push(`| ${t} | ${n} | ${share.toFixed(1)}%${flag} | ~${TARGET[t]}% |`);
}
L.push(``);

L.push(`## Badges`, ``, `| Badge | Label | Family | Count | p | EP | Tier |`, `|---|---|---|---:|---:|---:|---|`);
for (const b of [...s.badges].sort((a, b) => a.score - b.score)) {
  L.push(`| ${b.emoji} ${b.id} | ${b.label} | ${b.family ?? ''} | ${b.count} | ${(b.p * 100).toFixed(2)}% | ${b.score.toLocaleString('en-US')} | ${b.tier} |`);
}
L.push(``);

const row = (r: (typeof s.results)[number]) => `| ${r.rk} | ${r.c.id} | ${r.c.title.replace(/\|/g, '/')} | ${r.total.toLocaleString('en-US')} | ${r.tier} | ${r.scoring.join(', ')} |`;
const byTotal = [...s.results].sort((a, b) => b.total - a.total);
L.push(`## Top 10`, ``, `| Rank | Id | Title | EP | Tier | Scoring badges |`, `|---:|---|---|---:|---|---|`, ...byTotal.slice(0, 10).map(row), ``);
L.push(`## Bottom 10 (Trash)`, ``, `| Rank | Id | Title | EP | Tier | Scoring badges |`, `|---:|---|---|---:|---|---|`, ...byTotal.slice(-10).reverse().map(row), ``);

mkdirSync(join(process.cwd(), 'data'), { recursive: true });
writeFileSync(join(process.cwd(), 'data/report.md'), L.join('\n'));
console.log(`wrote data/report.md (N=${N})`);

import type { BadgeMeta, ClassRecord, FactKey, Meta, Tier } from '../../src/shared/types';
import { badgeTier, cardTier } from '../../src/shared/tiers';
import type { BadgeDef, MitClass } from '../../badges/types';

export interface Scored {
  badges: (BadgeMeta & { count: number })[];
  dropped: { id: string; count: number }[];
  results: { c: MitClass; earned: string[]; scoring: string[]; total: number; pc: number; bp: number; rk: number; tier: Tier }[];
}

/** No single badge may pay more than this, so one tiny badge can't decide the board. */
export const BADGE_SCORE_CAP = 25_000;

const round2 = (x: number) => Math.round(x * 100) / 100;

export function score(classes: MitClass[], defs: BadgeDef[]): Scored {
  const N = classes.length;
  const earnedBy = classes.map(() => [] as string[]);
  const kept: (BadgeMeta & { count: number; def: BadgeDef })[] = [];
  const dropped: { id: string; count: number }[] = [];
  for (const def of defs) {
    const hits: number[] = [];
    classes.forEach((c, i) => { if (def.check(c)) hits.push(i); });
    if (hits.length === 0 || hits.length === N) { dropped.push({ id: def.id, count: hits.length }); continue; }
    const p = hits.length / N;
    const s = def.fixedScore ?? Math.min(Math.round(100 / p), BADGE_SCORE_CAP);
    const sample = def.contributors(classes[hits[0]]);
    kept.push({
      id: def.id, label: def.label, description: def.description, emoji: def.emoji,
      ...(def.family ? { family: def.family } : {}),
      score: s, p: Math.round(p * 1e6) / 1e6, tier: badgeTier(p), count: hits.length,
      contributor: sample.type, ...(sample.type === 'fact' ? { factKey: sample.key } : {}), def,
    });
    for (const i of hits) earnedBy[i].push(def.id);
  }
  const byId = new Map(kept.map((b) => [b.id, b]));
  const totals: number[] = [];
  const pre = classes.map((c, i) => {
    const earned = [...earnedBy[i]].sort((a, b) => byId.get(b)!.score - byId.get(a)!.score || a.localeCompare(b));
    const bestInFamily = new Map<string, string>();
    for (const id of earned) {
      const f = byId.get(id)!.family;
      if (f && !bestInFamily.has(f)) bestInFamily.set(f, id); // earned is score-desc
    }
    const scoring = earned.filter((id) => { const f = byId.get(id)!.family; return !f || bestInFamily.get(f) === id; });
    const total = scoring.reduce((s, id) => s + byId.get(id)!.score, 0);
    totals.push(total);
    return { c, earned, scoring, total };
  });
  const sorted = [...totals].sort((a, b) => a - b);
  const lowerBound = (x: number) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; } return lo; };
  const upperBound = (x: number) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m + 1; else hi = m; } return lo; };
  const results = pre.map((r) => {
    const below = lowerBound(r.total), atOrBelow = upperBound(r.total);
    const pc = (100 * below) / N;
    return { ...r, pc: round2(pc), bp: round2((100 * atOrBelow) / N), rk: 1 + (N - atOrBelow), tier: cardTier(pc) };
  });
  return { badges: kept.map(({ def: _d, ...b }) => b), dropped, results };
}

export function facts(c: MitClass): Partial<Record<FactKey, string>> {
  const f: Partial<Record<FactKey, string>> = {};
  f.units = c.units ? `${c.units.lec}-${c.units.lab}-${c.units.prep}` : 'Arranged';
  if (c.pdf) f.units += ' P/D/F';
  const seasons = (['fall', 'iap', 'spring', 'summer'] as const).filter((k) => c.terms[k])
    .map((k) => ({ fall: 'Fall', iap: 'IAP', spring: 'Spring', summer: 'Summer' })[k]);
  let terms = seasons.join(', ') || 'Not scheduled';
  if (c.halfTerm) terms += ' (half term)';
  if (c.notOffered) terms += ' · Not offered';
  f.terms = terms;
  if (c.level) f.level = c.level;
  if (c.gir) f.gir = c.gir;
  if (c.hass) f.hass = `HASS-${c.hass}`;
  if (c.ci) f.ci = c.ci;
  f.dept = c.deptName;
  f.prereq = c.prereqNone ? 'None' : c.prereqPermissionOnly ? 'Permission' : `${c.prereqCount} subject${c.prereqCount === 1 ? '' : 's'}`;
  f.title = c.title;
  return f;
}

export function toRecords(s: Scored): ClassRecord[] {
  return s.results.map((r) => ({
    id: r.c.id, al: r.c.aliases, d: r.c.dept, t: r.c.title, x: r.c.desc,
    b: r.earned, s: r.scoring, f: facts(r.c), ep: r.total, pc: r.pc, bp: r.bp, rk: r.rk, tr: r.tier,
  }));
}

export function toMeta(classes: MitClass[], s: Scored, catalogDate: string): Meta {
  const deptNames: Record<string, string> = {};
  for (const c of classes) deptNames[c.dept] ??= c.deptName;
  return {
    generatedAt: new Date().toISOString(),
    N: classes.length,
    sources: { catalog: catalogDate, hydrant: null },
    badges: s.badges.map(({ count: _c, ...b }) => b),
    deptNames,
  };
}

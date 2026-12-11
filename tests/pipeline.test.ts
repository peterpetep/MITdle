import { describe, expect, it } from 'vitest';
import * as cheerio from 'cheerio';
import { parseBlock, parseHours, parseTerms, parsePrereq, firstSentence } from '../scripts/lib/parse';
import { mergeBlocks, canonicalCompare } from '../scripts/lib/merge';
import { BADGE_SCORE_CAP, score } from '../scripts/lib/score';
import type { BadgeDef, MitClass } from '../badges/types';
import { cardTier } from '../src/shared/tiers';

const block = (inner: string) => {
  const $ = cheerio.load(`<div class="courseblock">${inner}</div>`);
  return parseBlock($, $('div.courseblock')[0], 'Test Dept')!;
};
const extra = (title: string, spans: string, desc = 'Does things. More.') =>
  `<h4 class="courseblocktitle"><span><strong>${title}</strong></span></h4><p class="courseblockextra">${spans}</p><p class="courseblockdesc">${desc}</p>`;

describe('parser fixtures', () => {
  it('joint [J] subject with Same subject as + meets with', () => {
    const r = block(extra('1.C03[J] Computational Methods',
      '<span class="courseblockcluster">Same subject as <a title="IDS.C03[J]">IDS.C03[J]</a><br/>Subject meets with 1.C53J</span><br/><span class="courseblockprereq">Prereq: <a title="6.100A">6.100A</a>, <a title="18.03">18.03</a> </span><br/><span class="courseblockterms">U (Spring)</span><br/><span class="courseblockhours">4-0-8 units</span>'));
    expect(r.id).toBe('1.C03');
    expect(r.sameAs).toEqual(['IDS.C03']);
    expect(r.cls.meetsWith).toBe(true);
    expect(r.cls.prereqCount).toBe(2);
    expect(r.cls.units).toEqual({ lec: 4, lab: 0, prep: 8 });
    expect(r.cls.level).toBe('U');
    expect(r.cls.desc).toBe('Does things.');
    expect(r.cls.descFull).toBe('Does things. More.');
  });
  it('units arranged + P/D/F', () => {
    expect(parseHours('Units arranged [P/D/F]')).toMatchObject({ units: null, unitsArranged: true, pdf: true, gir: null });
  });
  it('half term', () => {
    expect(parseTerms('U (Spring; second half of term)')).toMatchObject({ halfTerm: true, terms: { spring: true, fall: false } });
  });
  it('not offered (academic-year form)', () => {
    const t = parseTerms('Acad Year 2027-2028: Not offered Acad Year 2028-2029: G (Fall)');
    expect(t).toMatchObject({ level: 'G', notOffered: true, terms: { fall: true, spring: false } });
  });
  it('not offered regularly', () => {
    expect(parseTerms('U (IAP) Not offered regularly; consult department')).toMatchObject({ notOffered: true, terms: { iap: true } });
  });
  it('all terms', () => {
    expect(parseTerms('G (Fall, IAP, Spring, Summer)').terms).toEqual({ fall: true, iap: true, spring: true, summer: true });
  });
  it('HASS + CI', () => {
    expect(parseHours('3-0-9 units. HASS-H; CI-H')).toMatchObject({ hass: 'H', ci: 'CI-H', gir: null });
    expect(parseHours('3-0-9 units. HASS-A, HASS-H; CI-HW')).toMatchObject({ hass: 'A', ci: 'CI-HW' });
  });
  it('GIRs', () => {
    expect(parseHours('5-0-7 units. CALC II').gir).toBe('CALC II');
    expect(parseHours('3-2-7 units. PHYSICS I').gir).toBe('PHYS I');
    expect(parseHours('3-0-9 units. REST').gir).toBe('REST');
    expect(parseHours('2-4-6 units. Institute LAB').gir).toBe('LAB');
  });
  it('range id and letter department', () => {
    const r = block(extra('11.S950-11.S957 Special Studies', '<span class="courseblockprereq">Prereq: Permission of instructor</span><br/><span class="courseblockterms">G (Fall)</span><br/><span class="courseblockhours">Units arranged</span>'));
    expect(r.id).toBe('11.S950-11.S957');
    expect(r.cls.dept).toBe('11');
    expect(r.cls.prereqPermissionOnly).toBe(true);
    const l = block(extra('21M.301 Harmony', '<span class="courseblockprereq">Prereq: None</span><br/><span class="courseblockterms">U (Fall, Spring)</span><br/><span class="courseblockhours">3-3-6 units. HASS-A</span>'));
    expect(l.cls).toMatchObject({ dept: '21M', prereqNone: true, hass: 'A' });
  });
  it('repeatable + credit exclusion', () => {
    const r = block(extra('6.S041 Special', '<span class="courseblockprereq">Prereq: None</span><br/><span class="courseblockterms">U (Fall)</span><br/><span class="courseblockhours">Units arranged</span><br/><span class="courseblockoptional">Can be repeated for credit. Credit cannot also be received for 6.S042</span>'));
    expect(r.cls).toMatchObject({ repeatable: true, creditExclusion: true });
  });
  it('prereq counting', () => {
    expect(parsePrereq('Prereq: None', [])).toMatchObject({ prereqNone: true, prereqCount: 0 });
    expect(parsePrereq('Prereq: 18.03 and (8.02 or 8.022)', [])).toMatchObject({ prereqCount: 3 });
  });
  it('ellipsizes long first sentences', () => {
    expect(firstSentence('a '.repeat(100) + '.').length).toBeLessThanOrEqual(140);
  });
});

describe('cross-list merging', () => {
  it('group of 3 → one class, canonical id, 2 aliases', () => {
    const mk = (id: string, sameAs: string[]) => block(extra(`${id} X`, `<span class="courseblockcluster">Same subject as ${sameAs.join(', ')}</span><br/><span class="courseblockterms">U (Fall)</span><br/><span class="courseblockhours">3-0-9 units</span>`));
    const out = mergeBlocks([mk('21H.001', ['11.001J', 'STS.001J']), mk('11.001', ['21H.001J', 'STS.001J']), mk('STS.001', ['11.001J', '21H.001J'])]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('11.001');
    expect(out[0].aliases).toEqual(['21H.001', 'STS.001']);
  });
  it('canonical order', () => {
    expect(['CMS.1', '21M.1', '6.1', '18.1'].sort(canonicalCompare)).toEqual(['6.1', '18.1', '21M.1', 'CMS.1']);
  });
});

describe('scoring', () => {
  const cls = (id: string) => ({ id } as MitClass);
  const classes = ['a', 'b', 'c', 'd'].map(cls);
  const def = (id: string, ids: string[], family?: string): BadgeDef => ({
    id, label: id, description: '', emoji: '', family, tests: { match: [], reject: [] },
    check: (c) => ids.includes(c.id), contributors: () => ({ type: 'whole' }),
  });
  const s = score(classes, [def('HALF', ['a', 'b']), def('F1', ['a'], 'F'), def('F2', ['a', 'b'], 'F'), def('NONE', []), def('ALL', ['a', 'b', 'c', 'd'])]);
  it('score = round(100/p), drops 0/N badges', () => {
    expect(s.badges.find((b) => b.id === 'HALF')!.score).toBe(200);
    expect(s.badges.find((b) => b.id === 'F1')!.score).toBe(400);
    expect(s.dropped.map((d) => d.id).sort()).toEqual(['ALL', 'NONE']);
  });
  it('caps a single badge at BADGE_SCORE_CAP', () => {
    const many = Array.from({ length: 2000 }, (_, i) => cls(`c${i}`));
    const r = score(many, [def('RARE', ['c0'])]);
    expect(r.badges[0].score).toBe(BADGE_SCORE_CAP);
    expect(r.badges[0].tier).toBe('mythic');
  });
  it('fixedScore overrides the formula and the cap, but tier still follows rarity', () => {
    const many = Array.from({ length: 100 }, (_, i) => cls(`c${i}`));
    const common = { ...def('FAMOUS', many.slice(0, 50).map((c) => c.id)), fixedScore: 40_000 };
    const r = score(many, [common]);
    expect(r.badges[0].score).toBe(40_000);
    expect(r.badges[0].tier).toBe('common');
  });
  it('family max; non-scoring excluded', () => {
    const a = s.results.find((r) => r.c.id === 'a')!;
    expect(a.earned).toEqual(['F1', 'F2', 'HALF']);
    expect(a.scoring).toEqual(['F1', 'HALF']);
    expect(a.total).toBe(600);
  });
  it('percentile monotonic; ties share rank', () => {
    const [a, b, c, d] = s.results;
    expect(a.pc).toBeGreaterThan(b.pc);
    expect(c.rk).toBe(d.rk);
    expect(c.rk).toBe(3);
    expect(a.rk).toBe(1);
    expect(c.pc).toBe(0);
    expect(c.bp).toBe(50);
  });
  it('card tier boundaries', () => {
    expect([0.99, 1, 49.9, 50, 74.9, 75, 89.9, 90, 94.9, 95, 98.9, 99].map(cardTier)).toEqual(
      ['trash', 'common', 'common', 'uncommon', 'uncommon', 'rare', 'rare', 'epic', 'epic', 'anomaly', 'anomaly', 'mythic']);
  });
});

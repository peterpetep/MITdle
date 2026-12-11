// Achievement rules, fold and titles (§8.4). No database.
import { describe, expect, it } from 'vitest';
import {
  endingDigit,
  isNeighbor,
  isOnThisDay,
  isRemix,
  isYearbook,
  parseSubject,
  tailValue,
  wysiLevel,
} from '../src/achievements/numbers';
import { emptyState, foldRoll, parseState, STATE_VERSION, type FoldRoll } from '../src/achievements/state';
import { DEFINITIONS, DEFINITIONS_BY_ID, tierFor, toDefinitionView, type EvalContext } from '../src/achievements/definitions';
import { evaluate } from '../src/achievements/engine';
import { parseTitleAward, resolveTitle } from '../src/achievements/titles';
import { achievementPushText, toAwardView } from '../src/achievements/views';
import { BADGE_SETS } from '../src/badges/sets';
import { loadGameData } from '../src/game/classes';

const p = parseSubject;
const ctx = (over: Partial<EvalContext> = {}): EvalContext => ({
  badgeTiers: new Map(loadGameData().meta.badges.map((b) => [b.id, b.tier])),
  invites: 0,
  ...over,
});
const fold = { lowestEpClassId: '15.274' };
let n = 0;
const roll = (classId: string, tier = 'common', over: Partial<FoldRoll> = {}): FoldRoll => ({
  rollNumber: ++n,
  day: '2026-12-10',
  classId,
  tier,
  ep: 1000,
  badges: [],
  ...over,
});
const run = (rolls: FoldRoll[], c = ctx()) => {
  let s = emptyState();
  for (const r of rolls) s = foldRoll(s, r, fold);
  const tiers = new Map(evaluate(s, c).map((e) => [`${e.definitionId}|${e.scope}`, e]));
  return { s, tier: (id: string, scope = 'lifetime') => tiers.get(`${id}|${scope}`)!.tier, get: (id: string) => tiers.get(`${id}|lifetime`)! };
};

describe('subject numbers', () => {
  it('parses courses, tails, digits, ranges and lists', () => {
    expect(p('18.701')).toEqual({ course: '18', tail: '701', digits: '18701' });
    expect(p('21M.301')).toEqual({ course: '21M', tail: '301', digits: '21301' });
    expect(p('2.S790-2.S792')).toEqual({ course: '2', tail: 'S790', digits: '2790' });
    expect(p('8.381, 8.382').tail).toBe('381');
    expect(tailValue(p('8.01'))).toBe(1);
    expect(tailValue(p('6.100A'))).toBe(100);
    expect(endingDigit(p('18.06'))).toBe('6');
    expect(endingDigit(p('6.100A'))).toBeNull();
  });

  it('remix, neighbors, date and 727 rules', () => {
    expect(isRemix(p('18.06'), p('16.08'))).toBe(true);
    expect(isRemix(p('18.06'), p('18.06'))).toBe(false);
    expect(isRemix(p('18.06'), p('18.065'))).toBe(false);
    expect(isNeighbor(p('18.701'), p('18.702'))).toBe(true);
    expect(isNeighbor(p('18.701'), p('18.703'))).toBe(false);
    expect(isNeighbor(p('18.701'), p('8.702'))).toBe(false);
    expect(isOnThisDay(p('12.901'), '2026-12-09')).toBe(true);
    expect(isOnThisDay(p('12.091'), '2026-12-09')).toBe(true);
    expect(isOnThisDay(p('12.801'), '2026-12-09')).toBe(false);
    expect(isOnThisDay(p('11.901'), '2026-12-09')).toBe(false);
    expect(isYearbook(p('6.2600'), '2026-12-10')).toBe(true);
    expect(isYearbook(p('6.2500'), '2026-12-10')).toBe(false);
    expect(wysiLevel(p('7.27'))).toBe(2);
    expect(wysiLevel(p('17.27'))).toBe(1);
    expect(wysiLevel(p('18.701'))).toBe(0);
  });
});

describe('fold + evaluate', () => {
  it('counts rolls, EP, months and tiers', () => {
    const { s, tier, get } = run([
      roll('18.01', 'common', { day: '2026-10-01', ep: 60_000 }),
      roll('18.02', 'common', { day: '2026-11-01', ep: 50_000 }),
      roll('18.03', 'common', { day: '2026-12-01' }),
    ]);
    expect(s.rolls).toBe(3);
    expect(tier('roller')).toBe(1);
    expect(tier('lifetime-ep')).toBe(1);
    expect(tier('regular')).toBe(1);
    expect(get('common-ground')).toMatchObject({ value: 3, current: 3, tier: 1 });
  });

  it('tracks runs with current and best', () => {
    const { get } = run([roll('1.1', 'rare'), roll('1.2', 'epic'), roll('1.3', 'mythic'), roll('1.4', 'common'), roll('1.5', 'rare')]);
    expect(get('hot-streak')).toMatchObject({ value: 3, current: 1, tier: 2 });
  });

  it('pairwise rules: whiplash, double trash/mythic, remix, neighbors, déjà vu', () => {
    const r = run([
      roll('18.06', 'trash'),
      roll('16.08', 'epic'),
      roll('16.09', 'mythic'),
      roll('3.091', 'mythic'),
      roll('2.001', 'trash'),
      roll('2.002', 'trash'),
      roll('18.06', 'common'),
    ]);
    for (const id of ['whiplash', 'remix', 'neighbors', 'double-mythic', 'double-trash', 'deja-vu']) expect(r.tier(id), id).toBe(1);
    expect(r.tier('trash-debut')).toBe(1);
    expect(r.tier('mythic')).toBe(1);
  });

  it('min-direction Small Numbers, endings, prismatic, bottom of the barrel, legends', () => {
    const tiers = ['trash', 'common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic'];
    const rolls = Array.from({ length: 10 }, (_, i) => roll(`5.1${i}`, tiers[i % 7]!));
    rolls.push(roll('8.01', 'common', { badges: ['LEGEND'] }), roll('15.274', 'trash'));
    const r = run(rolls);
    expect(r.get('small-numbers')).toMatchObject({ value: 1, tier: 3 });
    expect(r.tier('ten-endings')).toBe(1);
    expect(r.tier('color-wheel')).toBe(1);
    expect(r.tier('bottom-of-the-barrel')).toBe(1);
    expect(r.tier('legend-hunter')).toBe(1);
    expect(run([roll('5.150')]).get('small-numbers').tier).toBe(0);
    expect(run([]).get('small-numbers')).toMatchObject({ value: null, tier: 0 });
  });

  it('badge collector, specialist per rarity, set collector, plus one', () => {
    const badgeRolls = Array.from({ length: 4 }, () => roll('6.100A', 'rare', { badges: ['LEVEL_U', 'LEVEL_G'] }));
    const r = run(badgeRolls, ctx({ invites: 3 }));
    const levelTier = loadGameData().meta.badges.find((b) => b.id === 'LEVEL_U')!.tier;
    expect(r.tier('badge-specialist', levelTier)).toBe(1); // 4 earns → Lv.3 ≥ Lv.2
    expect(r.tier('set-collector')).toBe(1);
    expect(r.tier('plus-one')).toBe(2);
    expect(r.tier('collector')).toBe(0);
  });

  it('a stored state of another version is rebuilt', () => {
    expect(parseState(STATE_VERSION, { rolls: 3 })?.rolls).toBe(3);
    expect(parseState(STATE_VERSION + 1, { rolls: 3 })).toBeNull();
    expect(parseState(STATE_VERSION, null)).toBeNull();
  });
});

describe('definitions', () => {
  it('ids are unique, tiers are monotonic, poems and ranked are out', () => {
    expect(new Set(DEFINITIONS.map((d) => d.id)).size).toBe(DEFINITIONS.length);
    const c = ctx();
    for (const d of DEFINITIONS) {
      const v = toDefinitionView(d, c).tiers.map((t) => t.value);
      for (let i = 1; i < v.length; i++) {
        if (d.direction === 'min') expect(v[i]!, d.id).toBeLessThan(v[i - 1]!);
        else expect(v[i]!, d.id).toBeGreaterThan(v[i - 1]!);
      }
    }
    expect(DEFINITIONS.some((d) => /poe|ranked/.test(d.id))).toBe(false);
  });

  it('"all" tiers resolve from the dataset', () => {
    const c = ctx();
    expect(toDefinitionView(DEFINITIONS_BY_ID.get('collector')!, c).tiers.at(-1)!.value).toBe(c.badgeTiers.size);
    expect(toDefinitionView(DEFINITIONS_BY_ID.get('set-collector')!, c).tiers.at(-1)!.value).toBe(BADGE_SETS.length);
  });

  it('tierFor stops at the first unmet tier', () => {
    const d = DEFINITIONS_BY_ID.get('roller')!;
    expect(tierFor(d, { value: 0 }, ctx())).toBe(0);
    expect(tierFor(d, { value: 30 }, ctx())).toBe(3);
    expect(tierFor(d, { value: null }, ctx())).toBe(0);
  });
});

describe('titles and award views', () => {
  it('resolves titles only for tiers that have one', () => {
    expect(parseTitleAward('roller:5')).toEqual({ definitionId: 'roller', tier: 5 });
    expect(parseTitleAward('bad')).toBeNull();
    expect(resolveTitle('roller:5')).toEqual({ definitionId: 'roller', tier: 5, label: 'Lifer', symbol: '🎲' });
    expect(resolveTitle('roller:1')).toBeNull();
    expect(resolveTitle('nope:1')).toBeNull();
    expect(resolveTitle(null)).toBeNull();
  });

  it('builds award views and push text', () => {
    const at = new Date('2026-12-10T00:00:00Z');
    expect(toAwardView({ definitionId: 'badge-specialist', scope: 'rare', tier: 4, awardedAt: at })).toMatchObject({
      name: 'Badge Specialist (Rare)',
      tierLabel: 'Lv.10',
      title: 'Specialist',
    });
    expect(toAwardView({ definitionId: 'gone', scope: 'lifetime', tier: 1, awardedAt: at })).toBeNull();
    expect(achievementPushText({ definitionId: 'deja-vu', scope: 'lifetime', tier: 1 }).body).toContain('Déjà Vu');
  });
});

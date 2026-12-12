// Incremental achievement state (§8.4): a versioned JSON of counters and runs, folded one
// roll at a time in roll_number order. Stored in achievement_progress.state.
import type { Tier } from '../types';
import {
  endingDigit,
  isNeighbor,
  isOnThisDay,
  isRemix,
  isYearbook,
  parseSubject,
  tailValue,
  wysiLevel,
} from './numbers';

/** Bump when the fold changes; stored progress with another version is rebuilt from all rolls. */
export const STATE_VERSION = 1;

export interface Run {
  cur: number;
  best: number;
}

export interface AchievementState {
  lastRollNumber: number;
  rolls: number;
  ep: number;
  /** `YYYY-MM` with a roll. */
  months: string[];
  /** Earned badge id → times earned. */
  badgeCounts: Record<string, number>;
  /** Distinct class ids rolled. */
  classes: string[];
  dejaVu: boolean;
  remix: boolean;
  neighbors: boolean;
  whiplash: boolean;
  doubleTrash: boolean;
  doubleMythic: boolean;
  bottom: boolean;
  onThisDay: boolean;
  yearbook: boolean;
  wysi: number;
  commonRun: Run;
  hotRun: Run;
  trash: number;
  mythic: number;
  tiers: Tier[];
  /** Smallest subject-number tail, or null. */
  minTail: number | null;
  endings: string[];
  legends: string[];
  lastRoll: { classId: string; tier: Tier } | null;
}

export function emptyState(): AchievementState {
  return {
    lastRollNumber: 0,
    rolls: 0,
    ep: 0,
    months: [],
    badgeCounts: {},
    classes: [],
    dejaVu: false,
    remix: false,
    neighbors: false,
    whiplash: false,
    doubleTrash: false,
    doubleMythic: false,
    bottom: false,
    onThisDay: false,
    yearbook: false,
    wysi: 0,
    commonRun: { cur: 0, best: 0 },
    hotRun: { cur: 0, best: 0 },
    trash: 0,
    mythic: 0,
    tiers: [],
    minTail: null,
    endings: [],
    legends: [],
    lastRoll: null,
  };
}

/** Parses stored JSON; anything malformed or from another version yields null (rebuild). */
export function parseState(version: number | null | undefined, raw: unknown): AchievementState | null {
  if (version !== STATE_VERSION || !raw || typeof raw !== 'object') return null;
  return { ...emptyState(), ...(raw as Partial<AchievementState>) };
}

export interface FoldRoll {
  rollNumber: number;
  day: string;
  classId: string;
  tier: string;
  ep: number;
  badges: string[];
}

export interface FoldContext {
  lowestEpClassId: string;
}

const HOT: ReadonlySet<string> = new Set(['rare', 'epic', 'anomaly', 'mythic']);
const EPIC_PLUS: ReadonlySet<string> = new Set(['epic', 'anomaly', 'mythic']);

const addUnique = <T>(arr: T[], v: T) => (arr.includes(v) ? arr : [...arr, v]);
const step = (run: Run, hit: boolean): Run => {
  const cur = hit ? run.cur + 1 : 0;
  return { cur, best: Math.max(run.best, cur) };
};

/** Returns a new state with `roll` folded in. Pure. */
export function foldRoll(prev: AchievementState, roll: FoldRoll, ctx: FoldContext): AchievementState {
  const s: AchievementState = structuredClone(prev);
  const tier = roll.tier as Tier;
  const num = parseSubject(roll.classId);
  const last = s.lastRoll;
  const lastNum = last ? parseSubject(last.classId) : null;

  s.lastRollNumber = Math.max(s.lastRollNumber, roll.rollNumber);
  s.rolls += 1;
  s.ep += roll.ep;
  s.months = addUnique(s.months, roll.day.slice(0, 7));
  for (const b of new Set(roll.badges)) s.badgeCounts[b] = (s.badgeCounts[b] ?? 0) + 1;

  if (s.classes.includes(roll.classId)) s.dejaVu = true;
  else s.classes.push(roll.classId);

  if (last && lastNum) {
    if (isRemix(lastNum, num)) s.remix = true;
    if (isNeighbor(lastNum, num)) s.neighbors = true;
    if ((last.tier === 'trash' && EPIC_PLUS.has(tier)) || (tier === 'trash' && EPIC_PLUS.has(last.tier))) s.whiplash = true;
    if (last.tier === 'trash' && tier === 'trash') s.doubleTrash = true;
    if (last.tier === 'mythic' && tier === 'mythic') s.doubleMythic = true;
  }

  s.commonRun = step(s.commonRun, tier === 'common');
  s.hotRun = step(s.hotRun, HOT.has(tier));
  if (tier === 'trash') s.trash += 1;
  if (tier === 'mythic') s.mythic += 1;
  s.tiers = addUnique(s.tiers, tier);

  if (roll.classId === ctx.lowestEpClassId) s.bottom = true;
  if (isOnThisDay(num, roll.day)) s.onThisDay = true;
  if (isYearbook(num, roll.day)) s.yearbook = true;
  s.wysi = Math.max(s.wysi, wysiLevel(num));

  const t = tailValue(num);
  if (t !== null && (s.minTail === null || t < s.minTail)) s.minTail = t;
  const end = endingDigit(num);
  if (end) s.endings = addUnique(s.endings, end);
  if (roll.badges.includes('LEGEND')) s.legends = addUnique(s.legends, roll.classId);

  s.lastRoll = { classId: roll.classId, tier };
  return s;
}

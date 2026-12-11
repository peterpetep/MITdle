// Shared contract for all agents. Change only with lead's sign-off.

export type Tier = 'trash' | 'common' | 'uncommon' | 'rare' | 'epic' | 'anomaly' | 'mythic';

export const TIERS: readonly Tier[] = ['trash', 'common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic'];

/** Keys usable by 'fact' contributors and in ClassRecord.f */
export type FactKey =
  | 'units' | 'terms' | 'level' | 'gir' | 'hass' | 'ci' | 'dept' | 'prereq' | 'title' | 'stats';

/** Compact per-class record in public/data/classes.json (§4.5). */
export interface ClassRecord {
  id: string;                               // canonical subject number, e.g. "18.701"
  al: string[];                             // aliases (cross-listed numbers)
  d: string;                                // dept code, e.g. "18", "21M"
  t: string;                                // title
  x: string;                                // description snippet ≤140 chars
  b: string[];                              // all earned badge ids, score desc
  s: string[];                              // scoring subset of b
  f: Partial<Record<FactKey, string>>;      // fact strings for fact chips
  ep: number;                               // total EP
  pc: number;                               // percentile (0–100), "Top" = 100 − pc
  bp: number;                               // bottom percentile
  rk: number;                               // rank (1 = best, ties share)
  tr: Tier;                                 // card tier
}

export type ContributorType = 'chars' | 'fact' | 'whole';

export interface BadgeMeta {
  id: string;
  label: string;
  description: string;
  emoji: string;
  family?: string;
  score: number;        // EP = min(round(100 / p), 25,000), or the badge's hand-set fixedScore
  p: number;            // fraction 0–1
  tier: Tier;           // badge tier (rescaled thresholds, shared/tiers.ts)
  contributor: ContributorType;
  factKey?: FactKey;    // present when contributor === 'fact'
}

export interface Meta {
  generatedAt: string;
  N: number;
  sources?: { catalog: string; hydrant: string | null };
  badges: BadgeMeta[];
  deptNames: Record<string, string>;
}

export interface RollView {
  cls: ClassRecord;
  meta: Meta;
  lifetimeEp: number;
  msUntilNext: number;
}

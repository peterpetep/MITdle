// Evaluates every rule against a folded state (§8.4). Pure; the DB side is in process.ts.
import { gameData } from '../game/classes';
import { DEFINITIONS, scopesOf, tierFor, type EvalContext } from './definitions';
import type { AchievementState } from './state';

export interface Evaluation {
  definitionId: string;
  scope: string;
  /** Tiers reached, 0 = none. */
  tier: number;
  value: number | null;
  current: number | null;
}

export function evaluate(s: AchievementState, ctx: EvalContext): Evaluation[] {
  const out: Evaluation[] = [];
  for (const d of DEFINITIONS) {
    for (const scope of scopesOf(d)) {
      const m = d.measure(s, ctx, scope);
      out.push({
        definitionId: d.id,
        scope,
        tier: tierFor(d, m, ctx),
        value: m.value,
        current: m.current ?? m.value,
      });
    }
  }
  return out;
}

export const awardKey = (definitionId: string, scope: string) => `${definitionId}|${scope}`;

/** Badge rarities from the loaded meta.json. */
export function badgeTierMap(): Map<string, string> {
  return new Map(gameData().meta.badges.map((b) => [b.id, b.tier]));
}

export function evalContext(invites: number): EvalContext {
  return { badgeTiers: badgeTierMap(), invites };
}

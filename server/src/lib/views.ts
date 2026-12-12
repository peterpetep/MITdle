// Row → API view mappers shared by every route module, so a UserRef or RollView looks
// the same everywhere.
import type { Roll, User } from '../db/schema';
import type { RollView, Tier, UserRef } from '../types';
import { LIMITS } from '../types';
import { resolveTitle } from '../achievements/titles';

export function permalink(displayName: string, rollNumber: number): string {
  return `/u/${encodeURIComponent(displayName)}/roll/${rollNumber}`;
}

type UserLike = Pick<User, 'id' | 'displayName' | 'titleAward' | 'favoriteBadges'>;

export function toUserRef(u: UserLike): UserRef {
  return {
    id: u.id,
    displayName: u.displayName,
    title: resolveTitle(u.titleAward),
    favoriteBadges: u.favoriteBadges.slice(0, LIMITS.MAX_VISIBLE_FAVORITE_BADGES),
  };
}

export function toRollView(r: Roll, ownerDisplayName: string): RollView {
  return {
    id: r.id,
    rollNumber: r.rollNumber,
    day: r.day,
    classId: r.classId,
    title: r.title,
    ep: r.ep,
    tier: r.tier as Tier,
    pc: r.pc,
    bp: r.bp,
    rk: r.rk,
    badges: r.badges,
    scoring: r.scoring,
    dataVersion: r.dataVersion,
    createdAt: r.createdAt.toISOString(),
    permalink: permalink(ownerDisplayName, r.rollNumber),
  };
}

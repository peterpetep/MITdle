// OWNER: agent D. Stub shipped by agent A so PUT /api/user/profile can call it today;
// agent D replaces the body with real validation against earned awards.
import type { DB, Tx } from '../db/client';
import type { User } from '../db/schema';
import { HttpError } from '../lib/errors';

export interface ShowcasePatch {
  featuredAchievements?: string[];
  titleAward?: string | null;
}

/**
 * Validate `{ featured?, title? }` from PUT /api/user/profile and return the column
 * patch. Throws a 400 `validation` HttpError when invalid.
 * STUB: nothing is earned yet, so any non-empty selection is rejected.
 */
export async function applyShowcase(
  _db: DB | Tx,
  _user: User,
  input: { featured?: string[]; title?: string | null },
): Promise<ShowcasePatch> {
  const patch: ShowcasePatch = {};
  if (input.featured !== undefined) {
    if (input.featured.length) throw new HttpError(400, 'validation', 'You can only feature achievements you have earned');
    patch.featuredAchievements = [];
  }
  if (input.title !== undefined) {
    if (input.title !== null) throw new HttpError(400, 'validation', 'You can only pick a title you have earned');
    patch.titleAward = null;
  }
  return patch;
}

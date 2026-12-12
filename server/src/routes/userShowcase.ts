// OWNER: agent D. The signed-in user's badges, achievements and favorite badges, mounted
// from routes/user.ts. (Featured achievements + title go through PUT /api/user/profile,
// validated by achievements/showcase.ts applyShowcase.)
//
//   GET  /user/favorite-badges  → FavoriteBadgesBody
//   PUT  /user/favorite-badges  FavoriteBadgesBody → FavoriteBadgesBody (ids must be earned; order kept)
//   GET  /user/badges           → BadgeCollectionResponse
//   GET  /user/achievements     → AchievementsResponse
//   GET  /user/dex              → DexResponse
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { currentUser, requireUser } from '../auth/middleware';
import { users } from '../db/schema';
import { loadCollection, userBadgeRows } from '../badges/collection';
import { loadAchievements } from '../achievements/collection';
import { loadDex } from '../dex/collection';
import { HttpError, readJson } from '../lib/errors';
import type { AchievementsResponse, BadgeCollectionResponse, DexResponse, FavoriteBadgesBody } from '../types';

/** Most favorite badges a profile can pin (2 show in social views). */
export const MAX_FAVORITE_BADGES = 12;

const routes = new Hono<AppEnv>();
routes.use('/user/favorite-badges', requireUser);
routes.use('/user/badges', requireUser);
routes.use('/user/dex', requireUser);
routes.use('/user/achievements', requireUser);

routes.get('/user/favorite-badges', (c) => c.json<FavoriteBadgesBody>({ badgeIds: currentUser(c).favoriteBadges }));

const favoritesSchema = z.object({ badgeIds: z.array(z.string().min(1).max(64)).max(MAX_FAVORITE_BADGES) });

routes.put('/user/favorite-badges', async (c) => {
  const user = currentUser(c);
  const { badgeIds } = await readJson(c, favoritesSchema);
  if (new Set(badgeIds).size !== badgeIds.length) throw new HttpError(400, 'validation', 'Favorite badges must be different');
  const earned = new Set((await userBadgeRows(c.var.db, user.id)).map((b) => b.badgeId));
  const missing = badgeIds.filter((id) => !earned.has(id));
  if (missing.length) throw new HttpError(400, 'validation', `Badge not earned: ${missing.join(', ')}`);
  await c.var.db.update(users).set({ favoriteBadges: badgeIds }).where(eq(users.id, user.id));
  return c.json<FavoriteBadgesBody>({ badgeIds });
});

routes.get('/user/badges', async (c) => c.json<BadgeCollectionResponse>(await loadCollection(c.var.db, currentUser(c))));

routes.get('/user/achievements', async (c) =>
  c.json<AchievementsResponse>(await loadAchievements(c.var.db, currentUser(c))),
);

routes.get('/user/dex', async (c) => c.json<DexResponse>(await loadDex(c.var.db, currentUser(c))));

export default routes;

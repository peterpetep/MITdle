// OWNER: agent D. Public profile routes (§8.1, §8.2, §8.4), mounted from routes/users.ts.
//
//   GET /users/:name                      → PublicProfileResponse
//   GET /users/:name/rolls?cursor=        → Page<RollView>
//   GET /users/:name/roll/:n              → RollActivity
//   GET /users/:name/badges               → BadgeCollectionResponse
//   GET /users/:name/badges/:badgeId?cursor= → BadgeDetailResponse
//   GET /users/:name/achievements         → AchievementsResponse
//   GET /users/:name/dex                  → DexResponse
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../context';
import { loadCollection, toUserBadgeView, userBadgeRow } from '../badges/collection';
import { nextLevelAt } from '../badges/levels';
import { featuredAwards, loadAchievements, loadAwards } from '../achievements/collection';
import { loadDex } from '../dex/collection';
import { gameData } from '../game/classes';
import { dayKey } from '../game/day';
import { notFound, readQuery } from '../lib/errors';
import { toUserRef } from '../lib/views';
import { userBadgeRows } from '../badges/collection';
import {
  calendar,
  hasBadge,
  relationship,
  rollByNumber,
  rollPage,
  rollTotals,
  toRollActivity,
  userByName,
} from '../profiles/queries';
import type {
  AchievementsResponse,
  BadgeCollectionResponse,
  BadgeDetailResponse,
  DexResponse,
  Page,
  PublicProfileResponse,
  RollActivity,
  RollView,
} from '../types';

const routes = new Hono<AppEnv>();
const cursorQuery = z.object({ cursor: z.string().optional() });

routes.get('/users/:name', async (c) => {
  const db = c.var.db;
  const user = await userByName(db, c.req.param('name'));
  const [totals, rel, badges, awards, cal, recent] = await Promise.all([
    rollTotals(db, user.id),
    relationship(db, c.var.user?.id, user.id),
    userBadgeRows(db, user.id),
    loadAwards(db, user.id),
    calendar(db, user.id, dayKey().slice(0, 4)),
    rollPage(db, user, undefined),
  ]);
  const body: PublicProfileResponse = {
    user: { ...toUserRef(user), createdAt: user.createdAt.toISOString() },
    relationship: rel,
    lifetimeEp: totals.lifetimeEp,
    rollCount: totals.rollCount,
    badgeCount: badges.length,
    favoriteBadges: user.favoriteBadges,
    featuredAchievements: featuredAwards(user.featuredAchievements, awards),
    calendar: cal,
    recentRolls: recent,
  };
  return c.json(body);
});

routes.get('/users/:name/rolls', async (c) => {
  const { cursor } = readQuery(c, cursorQuery);
  const user = await userByName(c.var.db, c.req.param('name'));
  return c.json<Page<RollView>>(await rollPage(c.var.db, user, cursor));
});

routes.get('/users/:name/roll/:n', async (c) => {
  const n = Number(c.req.param('n'));
  if (!Number.isInteger(n) || n < 1) throw notFound('No such roll');
  const user = await userByName(c.var.db, c.req.param('name'));
  const roll = await rollByNumber(c.var.db, user.id, n);
  return c.json<RollActivity>(await toRollActivity(c.var.db, roll, user, c.var.user?.id));
});

routes.get('/users/:name/badges', async (c) => {
  const user = await userByName(c.var.db, c.req.param('name'));
  return c.json<BadgeCollectionResponse>(await loadCollection(c.var.db, user));
});

routes.get('/users/:name/badges/:badgeId', async (c) => {
  const { cursor } = readQuery(c, cursorQuery);
  const badgeId = c.req.param('badgeId');
  if (!gameData().meta.badges.some((b) => b.id === badgeId)) throw notFound('No such badge');
  const user = await userByName(c.var.db, c.req.param('name'));
  const [row, rolls] = await Promise.all([
    userBadgeRow(c.var.db, user.id, badgeId),
    rollPage(c.var.db, user, cursor, hasBadge(badgeId)),
  ]);
  const body: BadgeDetailResponse = {
    user: toUserRef(user),
    badgeId,
    earned: row ? toUserBadgeView(row) : null,
    nextLevelAt: nextLevelAt(row?.earnCount ?? 0),
    rolls,
  };
  return c.json(body);
});

routes.get('/users/:name/achievements', async (c) => {
  const user = await userByName(c.var.db, c.req.param('name'));
  return c.json<AchievementsResponse>(await loadAchievements(c.var.db, user));
});

routes.get('/users/:name/dex', async (c) => {
  const user = await userByName(c.var.db, c.req.param('name'));
  return c.json<DexResponse>(await loadDex(c.var.db, user));
});

export default routes;

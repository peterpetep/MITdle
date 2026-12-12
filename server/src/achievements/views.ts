// Award → AwardView, and push text for achievement_unlocked.
// OWNER: agent D. STUB from agent C so the feed and push worker can import it now;
// agent D replaces this file with the real definitions-backed version.
import type { AchievementAward } from '../db/schema';
import type { AwardView, NotificationData } from '../types';

/** The award as shown in the feed and on profiles, or null for an unknown definition (skip it). */
export function toAwardView(_row: AchievementAward): AwardView | null {
  return null;
}

/** Title/body for an achievement_unlocked push notification. */
export function achievementPushText(data: NotificationData['achievement_unlocked']): { title: string; body: string } {
  return { title: 'Achievement unlocked', body: `${data.definitionId} · tier ${data.tier}` };
}

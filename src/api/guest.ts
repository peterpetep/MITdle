// Guest-roll claim (§6.3), only used when the server has GUEST_ROLL_CLAIMING_ENABLED.
// The sign-in modal passes getGuestClaim() as `guestClaim` to POST /api/auth.
import { dayKey } from '../game/day';

const KEY = 'mitdle_guest_claim';

export function saveGuestClaim(day: string, claim: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day, claim }));
  } catch {
    /* storage unavailable: the roll just can't be claimed */
  }
}

/** Today's guest claim, or null (none, or from an earlier day). */
export function getGuestClaim(today: string = dayKey()): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day?: string; claim?: string } | null;
    return v?.day === today && typeof v.claim === 'string' ? v.claim : null;
  } catch {
    return null;
  }
}

export function clearGuestClaim(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

// Guest rolls never carry over to an account when someone signs in or signs up (owner's
// decision, overrides §6.3). Kept as a no-op so the signup call site stays harmless even if
// GUEST_ROLL_CLAIMING_ENABLED is set.
import type { Tx } from '../db/client';

export async function claimGuestRoll(_tx: Tx, _userId: string, _claim: string): Promise<null> {
  return null;
}

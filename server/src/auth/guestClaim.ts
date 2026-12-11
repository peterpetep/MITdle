// OWNER: agent B (rolls). Stub shipped by agent A. Called inside the signup transaction
// (POST /api/user/profile) when GUEST_ROLL_CLAIMING_ENABLED and the magic link carried a
// guest claim (§6.3). Verify the claim and, if valid and from today, insert it as the
// new user's roll for today. Must not throw for an invalid/stale claim: just ignore it.
import type { Tx } from '../db/client';

export async function claimGuestRoll(_tx: Tx, _userId: string, _claim: string): Promise<void> {}

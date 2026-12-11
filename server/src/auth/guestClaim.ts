// Called inside the signup transaction (POST /api/user/profile) when the magic link carried a
// guest claim (§6.3). Implemented in game/roll.ts (agent B): a no-op unless
// GUEST_ROLL_CLAIMING_ENABLED and the claim is authentic and from today.
export { claimGuestRoll } from '../game/roll';

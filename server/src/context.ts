// Hono environment shared by every route module.
import type { DB } from './db/client';
import type { Session, User } from './db/schema';

export type AppEnv = {
  Variables: {
    db: DB;
    /** Full account, or null when signed out / pending onboarding. Set by auth/middleware.loadSession. */
    user: User | null;
    /** Current session row (full or pending), or null. */
    session: Session | null;
  };
};

// Server-side meta tags for SPA routes (§9). OWNER: lead (S8); agents may add routes.
// spa.ts calls metaFor() for every index.html it serves.
import type { DB } from '../db/client';

export interface PageMeta {
  title: string;
  description: string;
  /** Absolute or root-relative OG image URL. */
  image?: string;
}

export const DEFAULT_META: PageMeta = {
  title: 'MITdle',
  description: 'Roll a random MIT class every day. Collect badges, chase Mythics, and compare with friends.',
};

/** Returns meta for a path, or null for the default. STUB: only the default for now. */
export async function metaFor(_path: string, _db: DB): Promise<PageMeta | null> {
  return null;
}

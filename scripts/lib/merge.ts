import type { MitClass } from '../../badges/types';
import type { RawBlock } from './parse';

/** Canonical order: numeric dept first, then lowest dept number, then lexicographic. */
export function canonicalCompare(a: string, b: string): number {
  const da = a.split('.')[0], db = b.split('.')[0];
  const na = /^\d+$/.test(da) ? parseInt(da, 10) : NaN;
  const nb = /^\d+$/.test(db) ? parseInt(db, 10) : NaN;
  const aNum = !Number.isNaN(na), bNum = !Number.isNaN(nb);
  if (aNum !== bNum) return aNum ? -1 : 1;
  if (aNum && na !== nb) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Dedupe blocks by number and merge "Same subject as" groups (union-find). */
export function mergeBlocks(blocks: RawBlock[]): MitClass[] {
  const byId = new Map<string, RawBlock>();
  for (const b of blocks) if (!byId.has(b.id)) byId.set(b.id, b);
  const resolve = (n: string): string | null => {
    if (byId.has(n)) return n;
    if (n.endsWith('J') && byId.has(n.slice(0, -1))) return n.slice(0, -1);
    return null;
  };
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const id of byId.keys()) parent.set(id, id);
  for (const b of byId.values()) {
    for (const raw of b.sameAs) {
      const o = resolve(raw);
      if (o && o !== b.id) parent.set(find(o), find(b.id));
    }
  }
  const groups = new Map<string, string[]>();
  for (const id of byId.keys()) {
    const r = find(id);
    (groups.get(r) ?? groups.set(r, []).get(r)!).push(id);
  }
  const out: MitClass[] = [];
  for (const ids of groups.values()) {
    ids.sort(canonicalCompare);
    const [canon, ...aliases] = ids;
    out.push({ ...byId.get(canon)!.cls, aliases });
  }
  out.sort((a, b) => canonicalCompare(a.id, b.id));
  return out;
}

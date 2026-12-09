// "Open in Hydrant" link for the rolled class (hydrant.mit.edu, sipb/hydrant).
// Hydrant's share links are ?s=<base64(msgpack(state))>, where state is
// [classes, customActivities, selectedOption, peClasses] and each class is [number, ...].
// Opening one loads an unsaved schedule holding just this class; saved schedules are untouched.

export const HYDRANT_BASE = 'https://hydrant.mit.edu/';

/** public/data/hydrant.json, written by scripts/fetch-hydrant.ts. */
export interface HydrantData {
  term: string;      // Hydrant urlName, e.g. "s27"
  termName: string;  // e.g. "Spring 2027"
  fetchedAt: string; // ISO date
  ids: string[];     // every subject number in that term (cross-listed numbers included)
}

/** MessagePack bytes for [[[subject]], null, 0, []]. */
export function packOneClass(subject: string): Uint8Array {
  const str = new TextEncoder().encode(subject);
  if (str.length > 255) throw new Error('subject number too long');
  const strHeader = str.length < 32 ? [0xa0 | str.length] : [0xd9, str.length];
  return Uint8Array.from([0x94, 0x91, 0x91, ...strHeader, ...str, 0xc0, 0x00, 0x90]);
}

/** Hydrant share link that opens a schedule holding only `subject`, in Hydrant's latest term. */
export function hydrantUrl(subject: string): string {
  const b64 = btoa(String.fromCharCode(...packOneClass(subject)));
  const url = new URL(HYDRANT_BASE);
  url.searchParams.set('s', b64);
  return url.href;
}

/** First of the class's numbers (canonical, then aliases) that Hydrant lists this term. */
export function pickHydrantSubject(id: string, aliases: string[], offered: ReadonlySet<string>): string | null {
  for (const n of [id, ...aliases]) {
    const first = n.split('-')[0].trim(); // range ids like "11.S950-11.S957" use the first number
    if (offered.has(first)) return first;
  }
  return null;
}

export interface HydrantIndex { term: string; termName: string; offered: Set<string> }

let hydrantPromise: Promise<HydrantIndex | null> | null = null;

/** Loads hydrant.json once. Resolves null when it is missing, so the button stays hidden. */
export function loadHydrant(): Promise<HydrantIndex | null> {
  hydrantPromise ??= fetch(`${import.meta.env.BASE_URL}data/hydrant.json`)
    .then((r) => (r.ok ? (r.json() as Promise<HydrantData>) : null))
    .then((d) => (d && Array.isArray(d.ids) ? { term: d.term, termName: d.termName, offered: new Set(d.ids) } : null))
    .catch(() => null);
  return hydrantPromise;
}

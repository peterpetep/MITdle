// Fetch Hydrant's current-term data (§4.2) → public/data/hydrant.json (subject numbers for the
// "Open in Hydrant" button) and data/raw/hydrant-latest.json (raw copy for later stats badges).
// Order: (a) https://hydrant.mit.edu/latest.json, (b) a manually saved data/raw/hydrant-latest.json,
// (c) warn and exit 0. Never fails the build.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL_LATEST = 'https://hydrant.mit.edu/latest.json';
const root = process.cwd();
const rawPath = join(root, 'data/raw/hydrant-latest.json');
const outPath = join(root, 'public/data/hydrant.json');

interface Latest { termInfo: { urlName: string }; lastUpdated?: string; classes: Record<string, unknown> }

const SEMESTERS: Record<string, string> = { f: 'Fall', i: 'IAP', s: 'Spring', m: 'Summer' };
export function termName(urlName: string): string {
  return `${SEMESTERS[urlName[0]] ?? urlName[0]} 20${urlName.slice(1)}`;
}

async function fromUrl(): Promise<Latest | null> {
  try {
    const r = await fetch(URL_LATEST, { headers: { 'User-Agent': 'MITdle data build' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    const data = JSON.parse(text) as Latest;
    mkdirSync(join(root, 'data/raw'), { recursive: true });
    writeFileSync(rawPath, text);
    return data;
  } catch (e) {
    console.warn(`hydrant: could not fetch ${URL_LATEST} (${(e as Error).message})`);
    return null;
  }
}

function fromFile(): Latest | null {
  if (!existsSync(rawPath)) return null;
  console.log(`hydrant: using ${rawPath}`);
  return JSON.parse(readFileSync(rawPath, 'utf8')) as Latest;
}

const data = (await fromUrl()) ?? fromFile();
if (!data?.classes || !data.termInfo?.urlName) {
  console.warn('hydrant: no data. Save latest.json to data/raw/hydrant-latest.json and rerun. Skipping.');
  process.exit(0);
}
const ids = Object.keys(data.classes).sort();
const term = data.termInfo.urlName;
mkdirSync(join(root, 'public/data'), { recursive: true });
writeFileSync(outPath, JSON.stringify({ term, termName: termName(term), fetchedAt: new Date().toISOString(), ids }));
console.log(`hydrant: ${ids.length} subjects for ${termName(term)} → public/data/hydrant.json`);

// Fetch the MIT subject catalog (index + every department page), caching raw HTML.
// Usage: npm run scrape  (add --force to refetch cached pages)
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as cheerio from 'cheerio';

const BASE = 'https://catalog.mit.edu';
const RAW = join(process.cwd(), 'data/raw/catalog');
const UA = 'MITdle-data-builder/1.0 (student game project; polite sequential scraper)';
const DELAY_MS = 300;
const force = process.argv.includes('--force');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, file: string): Promise<{ html: string; fetched: boolean }> {
  const path = join(RAW, file);
  if (!force && existsSync(path)) return { html: readFileSync(path, 'utf8'), fetched: false };
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      writeFileSync(path, html);
      return { html, fetched: true };
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${(e as Error).message}`);
      await sleep(1000 * attempt);
    }
  }
}

export function deptLinks(indexHtml: string): string[] {
  const $ = cheerio.load(indexHtml);
  const codes = new Set<string>();
  $('a[href]').each((_, a) => {
    const m = /^\/subjects\/([a-z0-9]+)\/$/i.exec($(a).attr('href') ?? '');
    if (m) codes.add(m[1].toLowerCase());
  });
  return [...codes];
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  const { html } = await get(`${BASE}/subjects/`, 'index.html');
  const codes = deptLinks(html);
  console.log(`index: ${codes.length} department pages`);
  if (codes.length < 30) throw new Error('Too few department links; catalog layout changed?');
  for (const code of codes) {
    const { fetched } = await get(`${BASE}/subjects/${code}/`, `${code}.html`);
    process.stdout.write(`${code}${fetched ? '' : '(cached)'} `);
    if (fetched) await sleep(DELAY_MS);
  }
  console.log('\ndone');
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });

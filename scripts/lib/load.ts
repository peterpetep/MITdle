import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseDeptPage } from './parse';
import { mergeBlocks } from './merge';
import type { MitClass } from '../../badges/types';

export const RAW_DIR = join(process.cwd(), 'data/raw/catalog');

export function loadClasses(dir = RAW_DIR): { classes: MitClass[]; blocks: number; catalogDate: string } {
  const files = readdirSync(dir).filter((f) => f.endsWith('.html') && f !== 'index.html').sort();
  if (files.length === 0) throw new Error(`No cached catalog pages in ${dir}. Run: npm run scrape`);
  const blocks = files.flatMap((f) => parseDeptPage(readFileSync(join(dir, f), 'utf8')));
  const catalogDate = statSync(join(dir, files[0])).mtime.toISOString().slice(0, 10);
  return { classes: mergeBlocks(blocks), blocks: blocks.length, catalogDate };
}

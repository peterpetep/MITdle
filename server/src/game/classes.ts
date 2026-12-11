// Loads public/data/classes.json + meta.json at boot (§6.1). Reloaded on SIGHUP.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../env';
import type { ClassRecord, Meta } from '../../../src/shared/types';

export interface GameData {
  classes: ClassRecord[];
  byId: Map<string, ClassRecord>;
  meta: Meta;
  /** meta.generatedAt; stored on each roll as data_version. */
  dataVersion: string;
  /** Lowest-EP class id (for Bottom of the Barrel); computed, never hard-coded. */
  lowestEpClassId: string;
}

let data: GameData | null = null;

export function loadGameData(dir: string = env.DATA_DIR): GameData {
  const read = <T>(f: string): T => JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as T;
  const classes = read<ClassRecord[]>('classes.json');
  const meta = read<Meta>('meta.json');
  if (!classes.length) throw new Error(`No classes in ${dir}/classes.json`);
  let lowest = classes[0];
  for (const c of classes) if (c.ep < lowest.ep) lowest = c;
  data = {
    classes,
    byId: new Map(classes.map((c) => [c.id, c])),
    meta,
    dataVersion: meta.generatedAt,
    lowestEpClassId: lowest.id,
  };
  return data;
}

/** Current dataset; loads lazily on first use. */
export function gameData(): GameData {
  return data ?? loadGameData();
}

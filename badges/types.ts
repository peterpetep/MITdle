import type { FactKey } from '../src/shared/types';

export type Level = 'U' | 'G';

/** Normalized class (§4.3). Pure data; safe to import in the client bundle. */
export interface MitClass {
  id: string;
  aliases: string[];
  dept: string;
  deptName: string;
  title: string;
  /** First sentence, for display (shipped in classes.json). */
  desc: string;
  /** Whole catalog description, for badge checks only (not shipped). */
  descFull: string;
  level: Level | null;
  terms: { fall: boolean; spring: boolean; iap: boolean; summer: boolean };
  halfTerm: boolean;
  notOffered: boolean;
  units: { lec: number; lab: number; prep: number } | null;
  unitsArranged: boolean;
  pdf: boolean;
  gir: string | null;
  hass: 'H' | 'A' | 'S' | 'E' | null;
  ci: 'CI-H' | 'CI-HW' | null;
  prereqNone: boolean;
  prereqPermissionOnly: boolean;
  prereqCount: number;
  meetsWith: boolean;
  creditExclusion: boolean;
  repeatable: boolean;
  stats?: { rating?: number; hours?: number; size?: number };
}

export type Contributors =
  /** indices count the id's characters excluding '.' (see charIndices). */
  | { type: 'chars'; indices: number[] }
  | { type: 'fact'; key: FactKey }
  | { type: 'whole' };

export interface BadgeDef {
  id: string;
  label: string;
  description: string;
  emoji: string;
  family?: string;
  /**
   * Hand-set EP that replaces round(100 / p) and ignores the cap. Used for badges that
   * should matter more than their rarity says (famous classes, GIRs). The badge's
   * rarity tier still comes from how many classes actually earn it.
   */
  fixedScore?: number;
  check(c: MitClass): boolean;
  contributors(c: MitClass): Contributors;
  /** Real subject ids from the snapshot. */
  tests: { match: string[]; reject: string[] };
}

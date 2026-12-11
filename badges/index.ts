import type { FactKey } from '../src/shared/types';
import type { BadgeDef, Contributors, MitClass } from './types';
import { NUMBER_BADGES, numParts, deptIndices } from './number';
import { departmentBadges } from './department';
import { LORE_BADGES } from './lore';

export type { BadgeDef, MitClass, Contributors } from './types';

const fact = (key: FactKey) => (): Contributors => ({ type: 'fact', key });
const whole = (): Contributors => ({ type: 'whole' });
const totalUnits = (c: MitClass) => (c.units ? c.units.lec + c.units.lab + c.units.prep : null);
const T = (match: string[] = [], reject: string[] = []) => ({ match, reject });

type Simple = Omit<BadgeDef, 'contributors' | 'tests'> & { contributors?: BadgeDef['contributors']; tests?: BadgeDef['tests'] };
function defs(key: FactKey | null, list: Simple[]): BadgeDef[] {
  return list.map((b) => ({ contributors: key ? fact(key) : whole, tests: T(), ...b }));
}

const STEM_DEPT = /^(1|2|3|5|6|7|8|10|12|16|18|20|22)$/;
const allDepts = (c: MitClass) => new Set([c.dept, ...c.aliases.map((a) => a.split('.')[0])]);
const title = (re: RegExp) => (c: MitClass) => re.test(c.title);

export const STATIC_BADGES: BadgeDef[] = [
  ...defs('level', [
    { id: 'LEVEL_G', label: 'Graduate', emoji: '🎓', family: 'LEVEL', description: 'Graduate subject.', check: (c) => c.level === 'G' },
    { id: 'LEVEL_U', label: 'Undergrad', emoji: '🎒', family: 'LEVEL', description: 'Undergraduate subject.', check: (c) => c.level === 'U' },
  ]),
  ...defs('terms', [
    { id: 'TERMS_FALL', label: 'Fall Only', emoji: '🍂', family: 'TERMS', description: 'Offered in fall, not spring.', check: (c) => c.terms.fall && !c.terms.spring },
    { id: 'TERMS_SPRING', label: 'Spring Only', emoji: '🌸', family: 'TERMS', description: 'Offered in spring, not fall.', check: (c) => c.terms.spring && !c.terms.fall },
    { id: 'TERMS_BOTH', label: 'Year-Round', emoji: '🔁', family: 'TERMS', description: 'Offered fall and spring.', check: (c) => c.terms.fall && c.terms.spring },
    { id: 'ALL_SEASONS', label: 'Never Sleeps', emoji: '🌀', family: 'TERMS', description: 'Offered fall, IAP, spring and summer.', check: (c) => c.terms.fall && c.terms.spring && c.terms.iap && c.terms.summer },
    { id: 'IAP_ONLY', label: 'Winter Only', emoji: '⛄', family: 'TERMS', description: 'Offered in IAP, not fall or spring.', check: (c) => c.terms.iap && !c.terms.fall && !c.terms.spring },
    { id: 'SUMMER_ONLY', label: 'Summer Only', emoji: '🏖️', family: 'TERMS', description: 'Offered only in summer.', check: (c) => c.terms.summer && !c.terms.fall && !c.terms.spring && !c.terms.iap },
    { id: 'IAP', label: 'IAP', emoji: '❄️', description: 'Offered during IAP.', check: (c) => c.terms.iap },
    { id: 'SUMMER', label: 'Summer', emoji: '☀️', description: 'Offered in summer.', check: (c) => c.terms.summer },
    { id: 'HALF_TERM', label: 'Half-Term', emoji: '⏱️', description: 'Runs for half a term.', check: (c) => c.halfTerm },
    { id: 'DORMANT', label: 'Dormant', emoji: '💤', description: 'Not offered this year or regularly.', check: (c) => c.notOffered },
  ]),
  ...defs(null, [
    { id: 'RANGE', label: 'Range', emoji: '↔️', description: 'Number covers a range of subjects.', check: (c) => c.id.includes('-'),
      tests: { match: ['7.340-7.344', '11.S950-11.S957'], reject: ['18.701', '6.100A'] } },
  ]),
  ...defs(null, [
    { id: 'REPEATABLE', label: 'Groundhog Day', emoji: '🔂', description: 'Can be repeated for credit.', check: (c) => c.repeatable },
  ]),
  ...defs('units', [
    { id: 'UNITS_SNACK', label: 'Snack', emoji: '🍪', family: 'UNITS', description: '3 units or fewer.', check: (c) => (totalUnits(c) ?? 99) <= 3 },
    { id: 'UNITS_HALF', label: 'Half Load', emoji: '🥪', family: 'UNITS', description: 'Exactly 6 units.', check: (c) => totalUnits(c) === 6 },
    { id: 'UNITS_STANDARD', label: 'Standard Issue', emoji: '📦', family: 'UNITS', description: 'Exactly 12 units.', check: (c) => totalUnits(c) === 12 },
    { id: 'UNITS_OVERLOAD', label: 'Overload', emoji: '🏋️', family: 'UNITS', description: '15 units or more.', check: (c) => (totalUnits(c) ?? 0) >= 15 },
    { id: 'UNITS_MARATHON', label: 'Marathon', emoji: '🏃', family: 'UNITS', description: '18 units or more.', check: (c) => (totalUnits(c) ?? 0) >= 18 },
    { id: 'UNITS_ARRANGED', label: 'Choose Your Own', emoji: '🎛️', family: 'UNITS', description: 'Units arranged.', check: (c) => c.unitsArranged },
    { id: 'LAB_HEAVY', label: 'Lab Rat', emoji: '🧪', description: 'At least as much lab as lecture.', check: (c) => !!c.units && c.units.lab > 0 && c.units.lab >= c.units.lec },
    { id: 'NO_PREP', label: 'No Homework', emoji: '🛋️', description: 'Zero prep hours.', check: (c) => !!c.units && c.units.prep === 0 },
    { id: 'PREP_HEAVY', label: 'Pset Factory', emoji: '📚', description: '10 or more prep hours a week.', check: (c) => !!c.units && c.units.prep >= 10 },
    { id: 'GHOST_LECTURE', label: 'Ghost Lecture', emoji: '👻', description: 'No lecture or lab hours, only prep.', check: (c) => !!c.units && c.units.lec === 0 && c.units.lab === 0 && c.units.prep > 0 },
    { id: 'PDF', label: 'Safety Net', emoji: '🪂', description: 'Graded P/D/F.', check: (c) => c.pdf },
  ]),
  ...defs('gir', [
    { id: 'GIR', label: 'GIR', emoji: '🏛️', family: 'GIR', fixedScore: 30_000, description: 'Satisfies a science core GIR.', check: (c) => !!c.gir && /^(CALC|PHYS|CHEM|BIOL)/.test(c.gir) },
    { id: 'GIR_REST', label: 'REST', emoji: '🧩', family: 'GIR', fixedScore: 20_000, description: 'Satisfies the REST requirement.', check: (c) => c.gir === 'REST' },
    { id: 'GIR_LAB', label: 'Institute Lab', emoji: '🔬', family: 'GIR', fixedScore: 20_000, description: 'Satisfies the Institute Lab requirement.', check: (c) => c.gir === 'LAB' || c.gir === 'Partial Lab' },
  ]),
  ...defs('hass', [
    { id: 'HASS_H', label: 'HASS-H', emoji: '📜', family: 'HASS', description: 'Humanities.', check: (c) => c.hass === 'H' },
    { id: 'HASS_A', label: 'HASS-A', emoji: '🎨', family: 'HASS', description: 'Arts.', check: (c) => c.hass === 'A' },
    { id: 'HASS_S', label: 'HASS-S', emoji: '🌍', family: 'HASS', description: 'Social sciences.', check: (c) => c.hass === 'S' },
    { id: 'HASS_E', label: 'HASS-E', emoji: '🧭', family: 'HASS', description: 'HASS elective.', check: (c) => c.hass === 'E' },
    { id: 'ENGINEER_HASS', label: "Engineer's HASS", emoji: '🔧', description: 'A HASS subject from a science or engineering course.', check: (c) => !!c.hass && STEM_DEPT.test(c.dept) },
  ]),
  ...defs('ci', [
    { id: 'CI_H', label: 'CI-H', emoji: '✍️', family: 'CI', description: 'Communication intensive (HASS).', check: (c) => c.ci === 'CI-H' },
    { id: 'CI_HW', label: 'CI-HW', emoji: '🖋️', family: 'CI', description: 'Communication intensive (writing).', check: (c) => c.ci === 'CI-HW' },
  ]),
  ...defs('prereq', [
    { id: 'OPEN_DOOR', label: 'Open Door', emoji: '🚪', family: 'PREREQ', description: 'No prerequisites.', check: (c) => c.prereqNone },
    { id: 'PERMISSION_ONLY', label: 'Ask Nicely', emoji: '🔑', family: 'PREREQ', description: 'Only needs permission of instructor.', check: (c) => c.prereqPermissionOnly },
    { id: 'PREREQ_CHAIN', label: 'Prereq Chain', emoji: '⛓️', family: 'PREREQ', description: 'Four or more prerequisite subjects.', check: (c) => c.prereqCount >= 4 },
  ]),
  ...defs(null, [
    { id: 'CROSS_LISTED', label: 'Cross-Listed', emoji: '🔀', family: 'CROSSLIST', description: 'Listed under two numbers.', check: (c) => c.aliases.length === 1 },
    { id: 'TRIPLE_LISTED', label: 'Triple Threat', emoji: '🔱', family: 'CROSSLIST', description: 'Listed under three numbers.', check: (c) => c.aliases.length === 2 },
    { id: 'HYDRA', label: 'Hydra', emoji: '🐉', family: 'CROSSLIST', description: 'Listed under four or more numbers.', check: (c) => c.aliases.length >= 3 },
    { id: 'MEETS_WITH', label: 'Meets With', emoji: '🤝', description: 'Meets with another subject.', check: (c) => c.meetsWith },
    { id: 'SIX_MEETS_EIGHTEEN', label: '6 meets 18', emoji: '🤝', description: 'Cross-listed between Course 6 and Course 18.', check: (c) => { const d = allDepts(c); return d.has('6') && d.has('18'); } },
    { id: 'EXCLUSIVE', label: 'Mutually Exclusive', emoji: '🚫', description: 'Credit cannot also be received for another subject.', check: (c) => c.creditExclusion },
  ]),
  ...defs('title', [
    { id: 'SEMINAR', label: 'Seminar', emoji: '🗣️', description: 'Title says Seminar.', check: title(/\bSeminar/i) },
    { id: 'INTRO', label: 'Baby Steps', emoji: '🐣', description: 'Title says Introduction.', check: title(/\bIntro(duction|ductory)?\b/i) },
    { id: 'ADVANCED', label: 'Big Brain', emoji: '🧠', description: 'Title says Advanced.', check: title(/\bAdvanced\b/i) },
    { id: 'THESIS', label: 'Thesis Grind', emoji: '📝', description: 'Title says Thesis.', check: title(/\bThesis\b/i) },
    { id: 'LAB_TITLE', label: 'Lab Coat', emoji: '🥼', description: 'Title says Laboratory.', check: title(/\bLab(oratory)?\b/i) },
    { id: 'WORDY', label: 'Wordy', emoji: '🦜', description: 'Title is eight words or more.', check: (c) => c.title.split(/\s+/).length >= 8 },
    { id: 'QUESTION', label: 'Asking Questions', emoji: '❓', description: 'Title asks a question.', check: (c) => c.title.includes('?') },
    { id: 'TERSE', label: 'Terse', emoji: '🤐', description: 'Title is one word.', check: (c) => c.title.trim().split(/\s+/).length === 1 },
  ]),
];

export const NUMBER_BADGE_DEFS: BadgeDef[] = NUMBER_BADGES.map((n) => ({
  id: n.id, label: n.label, description: n.description, emoji: n.emoji, family: n.family, tests: n.tests,
  check: (c) => n.match(numParts(c.id)) !== null,
  contributors: (c) => ({ type: 'chars', indices: charIndices(n.id, c.id) }),
}));

/** All badge definitions. Department badges are generated from the class list. */
export function badgeDefinitions(classes: MitClass[]): BadgeDef[] {
  return [...departmentBadges(classes), ...STATIC_BADGES, ...NUMBER_BADGE_DEFS, ...LORE_BADGES];
}

/**
 * Converts indices into the raw id string (which include the '.') into chip
 * indices: positions among the id's characters with every '.' removed, which is
 * how the UI's ChipRow counts. E.g. in "20.005" raw index 3 (the first 0 after
 * the dot) is chip index 2.
 */
export function toChipIndices(id: string, rawIndices: number[]): number[] {
  return rawIndices.map((i) => i - [...id.slice(0, i)].filter((ch) => ch === '.').length);
}

/**
 * Highlighted chip indices for a 'chars' badge (client-safe: needs only the id).
 * Indices count the id's characters excluding '.', matching ChipRow.
 */
export function charIndices(badgeId: string, id: string): number[] {
  if (badgeId.startsWith('DEPT_')) return toChipIndices(id, deptIndices(id));
  const n = NUMBER_BADGES.find((b) => b.id === badgeId);
  return n ? toChipIndices(id, n.match(numParts(id)) ?? []) : [];
}

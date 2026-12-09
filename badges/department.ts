import type { BadgeDef, MitClass } from './types';
import { deptIndices } from './number';

export const DEPT_EMOJI: Record<string, string> = {
  '1': '🌉', '2': '⚙️', '3': '🧱', '4': '🏛️', '5': '⚗️', '6': '💻', '7': '🧬', '8': '⚛️', '9': '🧠',
  '10': '🏭', '11': '🏙️', '12': '🌋', '14': '📈', '15': '💼', '16': '✈️', '17': '🗳️', '18': '🧮',
  '20': '🦠', '21': '📖', '21A': '🗿', '21G': '🗣️', '21H': '🏺', '21L': '📚', '21M': '🎵', '21T': '🎭',
  '21W': '✒️', '22': '☢️', '24': '🤔', AS: '🛩️', CC: '🌐', CMS: '📺', CSB: '🔬', CSE: '🖥️', EC: '🌍',
  EM: '🛠️', ES: '🧑‍🏫', HST: '🩺', IDS: '🔗', MAS: '🎨', MS: '🎖️', NS: '⚓', SCM: '🚚', SP: '🎓',
  STS: '🔭', WGS: '⚧️', MAD: '🖌️',
};

export function departmentBadges(classes: MitClass[]): BadgeDef[] {
  const names = new Map<string, string>();
  const examples = new Map<string, string[]>();
  for (const c of classes) {
    if (!names.has(c.dept)) names.set(c.dept, c.deptName);
    const ex = examples.get(c.dept) ?? [];
    if (ex.length < 2) ex.push(c.id);
    examples.set(c.dept, ex);
  }
  const allDepts = [...names.keys()];
  return allDepts.map((d) => ({
    id: `DEPT_${d}`,
    label: /^\d+$/.test(d) ? `Course ${d}` : d,
    description: names.get(d)!,
    emoji: DEPT_EMOJI[d] ?? '🏫',
    family: 'DEPT',
    check: (c: MitClass) => c.dept === d,
    contributors: (c: MitClass) => ({ type: 'chars' as const, indices: deptIndices(c.id) }),
    tests: { match: examples.get(d)!, reject: allDepts.filter((o) => o !== d).slice(0, 2).map((o) => examples.get(o)![0]) },
  }));
}

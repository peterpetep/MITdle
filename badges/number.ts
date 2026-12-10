// Subject-number pattern badges (§5.7). Pure functions of the id string, so the
// client can compute highlight indices (charIndices) without the full class.

export interface NumParts {
  shown: string;               // first number of a range, e.g. "11.S950"
  dept: string;
  tail: string;
  tailStart: number;           // index of the first tail char in the id string
  digits: { ch: string; i: number }[];      // all digits with indices
  tailDigits: { ch: string; i: number }[];
}

export function numParts(id: string): NumParts {
  const shown = id.split('-')[0];
  const dot = shown.indexOf('.');
  const dept = dot >= 0 ? shown.slice(0, dot) : shown;
  const tail = dot >= 0 ? shown.slice(dot + 1) : '';
  const tailStart = dot + 1;
  const digits: { ch: string; i: number }[] = [];
  for (let i = 0; i < shown.length; i++) if (/\d/.test(shown[i])) digits.push({ ch: shown[i], i });
  return { shown, dept, tail, tailStart, digits, tailDigits: digits.filter((d) => d.i >= tailStart) };
}

const range = (a: number, n: number) => Array.from({ length: n }, (_, k) => a + k);

/** Longest run where digits[k+1] - digits[k] satisfies pred; returns indices of first run ≥ min. */
function findRun(d: { ch: string; i: number }[], min: number, step: (a: number, b: number) => boolean): number[] | null {
  for (let s = 0; s < d.length; s++) {
    let e = s;
    while (e + 1 < d.length && step(+d[e].ch, +d[e + 1].ch)) e++;
    if (e - s + 1 >= min) return d.slice(s, e + 1).map((x) => x.i);
  }
  return null;
}

function repeatRun(p: NumParts, n: number) {
  return findRun(p.digits, n, (a, b) => a === b);
}
function straightRun(p: NumParts, n: number) {
  return findRun(p.digits, n, (a, b) => b === a + 1) ?? findRun(p.digits, n, (a, b) => b === a - 1);
}
function substr(p: NumParts, s: string): number[] | null {
  const str = p.digits.map((d) => d.ch).join('');
  const k = str.indexOf(s);
  return k < 0 ? null : p.digits.slice(k, k + s.length).map((d) => d.i);
}
function trailingZeros(p: NumParts, n: number): number[] | null {
  return new RegExp(`0{${n}}$`).test(p.tail) && /^\d*$/.test(p.tail.slice(-n)) ? range(p.shown.length - n, n) : null;
}

export interface NumberBadge {
  id: string; label: string; description: string; emoji: string; family?: string;
  /** Returns highlighted indices when earned, null otherwise. */
  match(p: NumParts): number[] | null;
  tests: { match: string[]; reject: string[] };
}

const tailIdx = (p: NumParts) => range(p.tailStart, p.tail.length);
const deptIdx = (p: NumParts) => range(0, p.dept.length);

export const NUMBER_BADGES: NumberBadge[] = [
  { id: 'SPECIAL', label: 'Special Subject', emoji: '🎁', description: 'Number starts with S after the dot.',
    match: (p) => (/^S\d/.test(p.tail) ? [p.tailStart] : null), tests: { match: ['6.S041', '18.S096'], reject: ['18.701', '6.100A'] } },
  { id: 'LETTER_DEPT', label: 'Letter Course', emoji: '🔤', description: 'Department code has letters.',
    match: (p) => (/^\d+$/.test(p.dept) ? null : deptIdx(p)), tests: { match: ['21M.301', 'CMS.100'], reject: ['18.701', '8.01'] } },
  { id: 'VARIANT', label: 'Variant', emoji: '🅰️', description: 'Ends in a letter after digits.',
    match: (p) => (/\d[A-Z]$/.test(p.tail) ? [p.shown.length - 1] : null), tests: { match: ['6.100A', '10.00A'], reject: ['18.701', '8.01'] } },
  { id: 'CODENAME', label: 'Codename', emoji: '🕵️', description: 'Only letters after the dot.',
    match: (p) => (/^[A-Z]+$/.test(p.tail) ? tailIdx(p) : null), tests: { match: ['1.THG', '1.EPE'], reject: ['18.701', '8.01'] } },
  { id: 'CLASSIC', label: 'Classic', emoji: '✂️', family: 'NUMLEN', description: 'Two characters or fewer after the dot.',
    match: (p) => (p.tail.length > 0 && p.tail.length <= 2 ? tailIdx(p) : null), tests: { match: ['8.01', '18.06'], reject: ['18.701', '6.100A'] } },
  { id: 'LONG_NUMBER', label: 'Long Number', emoji: '📏', family: 'NUMLEN', description: 'Four or more digits after the dot.',
    match: (p) => (p.tailDigits.length >= 4 ? tailIdx(p) : null), tests: { match: ['6.1210', '6.3900'], reject: ['18.701', '8.01'] } },
  { id: 'PALINDROME', label: 'Palindrome', emoji: '🪞', family: 'SYMMETRY', description: 'Digits read the same both ways.',
    match: (p) => { const s = p.digits.map((d) => d.ch).join(''); return s.length >= 3 && s === [...s].reverse().join('') ? p.digits.map((d) => d.i) : null; },
    tests: { match: ['1.001', '1.771'], reject: ['18.701', '8.01'] } },
  { id: 'PAIR', label: 'Pair', emoji: '👯', family: 'REPEAT', description: 'Two of the same digit in a row.',
    match: (p) => repeatRun(p, 2), tests: { match: ['18.100A', '2.002'], reject: ['18.701', '8.01'] } },
  { id: 'TRIPLE', label: 'Triple', emoji: '🎰', family: 'REPEAT', description: 'Three of the same digit in a row.',
    match: (p) => repeatRun(p, 3), tests: { match: ['2.000', '1.000'], reject: ['18.701', '2.002'] } },
  { id: 'QUAD', label: 'Quad', emoji: '💰', family: 'REPEAT', description: 'Four of the same digit in a row.',
    match: (p) => repeatRun(p, 4), tests: { match: ['6.2222', '11.111'], reject: ['18.701', '2.000'] } },
  { id: 'STRAIGHT_3', label: 'Staircase', emoji: '🪜', family: 'STRAIGHT', description: 'Three digits counting up or down.',
    match: (p) => straightRun(p, 3), tests: { match: ['1.231', '4.567'], reject: ['18.701', '8.01'] } },
  { id: 'STRAIGHT_4', label: 'Liftoff', emoji: '🚀', family: 'STRAIGHT', description: 'Four digits counting up or down.',
    match: (p) => straightRun(p, 4), tests: { match: ['4.321', '4.567'], reject: ['18.701', '1.231'] } },
  { id: 'ROUND_0', label: 'Round', emoji: '⭕', family: 'ROUND', description: 'Ends in a 0.',
    match: (p) => trailingZeros(p, 1), tests: { match: ['1.010', '1.10'], reject: ['18.701', '6.100A'] } },
  { id: 'ROUND_00', label: 'Rounder', emoji: '💯', family: 'ROUND', description: 'Ends in 00.',
    match: (p) => trailingZeros(p, 2), tests: { match: ['1.200', '1.000'], reject: ['18.701', '1.010'] } },
  { id: 'ROUND_000', label: 'Roundest', emoji: '🛞', family: 'ROUND', description: 'Ends in 000.',
    match: (p) => trailingZeros(p, 3), tests: { match: ['1.000', '10.000'], reject: ['1.200', '18.701'] } },
  { id: 'ECHO', label: 'Echo', emoji: '🔁', description: 'The number after the dot repeats the course.',
    match: (p) => (/^\d+$/.test(p.dept) && new RegExp(`^0*${p.dept}$`).test(p.tail) ? tailIdx(p) : null),
    tests: { match: ['2.002', '10.10'], reject: ['18.701', '2.020'] } },
  { id: 'ONE_OH_ONE', label: '101', emoji: '🎓', family: 'SYMMETRY', description: 'The number after the dot is 101.',
    match: (p) => (p.tail === '101' ? tailIdx(p) : null), tests: { match: ['1.101', '18.101'], reject: ['18.701', '1.1010'] } },
  { id: 'BINARY', label: 'Binary', emoji: '💾', family: 'SYMMETRY', description: 'Every digit is a 0 or a 1.',
    match: (p) => (p.digits.length >= 3 && p.digits.every((d) => d.ch === '0' || d.ch === '1') ? p.digits.map((d) => d.i) : null),
    tests: { match: ['1.001', '10.110'], reject: ['18.701', '1.01A2'] } },
  { id: 'JACKPOT', label: 'Jackpot', emoji: '🎲', family: 'REPEAT', description: 'Every digit is the same.',
    match: (p) => (p.digits.length >= 3 && p.digits.every((d) => d.ch === p.digits[0].ch) ? p.digits.map((d) => d.i) : null),
    tests: { match: ['2.22', '5.55'], reject: ['18.701', '2.220'] } },
  { id: 'NUMBER_ONE', label: 'Number One', emoji: '🥇', description: 'The first subject in its course.',
    match: (p) => (/^0*1$/.test(p.tail) ? tailIdx(p) : null), tests: { match: ['8.01', '18.01'], reject: ['18.701', '8.02'] } },
  { id: 'NICE', label: 'Nice', emoji: '😏', family: 'MEME', description: 'Contains 69.',
    match: (p) => substr(p, '69'), tests: { match: ['1.69', '1.692'], reject: ['18.701', '8.01'] } },
  { id: 'MEANING', label: 'Meaning of Life', emoji: '🌌', family: 'MEME', description: 'Contains 42.',
    match: (p) => substr(p, '42'), tests: { match: ['2.42', '1.142'], reject: ['18.701', '8.01'] } },
  { id: 'DOUBLE_O', label: 'Double-O', emoji: '🕶️', family: 'MEME', description: 'Contains 007.',
    match: (p) => substr(p, '007'), tests: { match: ['2.007', '10.07'], reject: ['18.701', '8.01'] } },
  { id: 'SIX_SEVEN', label: '6-7', emoji: '🤷', family: 'MEME', description: 'Contains 67.',
    match: (p) => substr(p, '67'), tests: { match: ['1.067', '2.670'], reject: ['18.701', '8.01'] } },
  { id: 'NOT_FOUND', label: '404', emoji: '🚫', family: 'MEME', description: 'Contains 404.',
    match: (p) => substr(p, '404'), tests: { match: ['11.404', '4.041'], reject: ['18.701', '8.01'] } },
  { id: 'PI', label: 'Pi', emoji: '🥧', family: 'MEME', description: 'Contains 314.',
    match: (p) => substr(p, '314'), tests: { match: ['3.14', '4.314'], reject: ['18.701', '8.01'] } },
];

export const deptIndices = (id: string) => deptIdx(numParts(id));

// OG card layouts (1200×630, light theme). Colors follow the number card and tier pill
// styling in MITdle-PLAN §7.2–7.3, so a shared link looks like the result screen.
import type { BadgeMeta, Tier } from '../../../src/shared/types';
import { TIER_LABEL } from '../../../src/shared/tiers';
import { TIER_HEX } from '../../../src/shared/palette';
import { sharePercentile } from '../../../src/game/share';
import { h, OG_HEIGHT, OG_WIDTH, type Node } from './render';

const nf = new Intl.NumberFormat('en-US');

const C = {
  bg: '#fafafa',
  surface: '#ffffff',
  outline: '#e5e7eb',
  prose: '#111827',
  prose2: '#4b5563',
  prose3: '#9ca3af',
  epText: '#b45309',
  epSurface: '#fffbeb',
  epOutline: '#fde68a',
};

/** Number card colors (§7.3, light): gradient stops, border, text, glow. */
const CARD: Record<Tier, { stops: string[]; border: string; text: string; glow: string }> = {
  trash: { stops: ['#fffbeb', '#ffffff', '#fffbeb'], border: '#fcd34d', text: '#92400e', glow: 'rgba(251,191,36,.45)' },
  common: { stops: ['#f3f4f6', '#ffffff', '#f3f4f6'], border: '#9ca3af', text: '#374151', glow: 'rgba(156,163,175,.35)' },
  uncommon: { stops: ['#d1fae5', '#f0fdf4', '#d1fae5'], border: '#6ee7b7', text: '#065f46', glow: 'rgba(16,185,129,.4)' },
  rare: { stops: ['#dbeafe', '#f0f9ff', '#dbeafe'], border: '#93c5fd', text: '#1e40af', glow: 'rgba(59,130,246,.4)' },
  epic: { stops: ['#f3e8ff', '#fdf4ff', '#f3e8ff'], border: '#d8b4fe', text: '#6b21a8', glow: 'rgba(168,85,247,.4)' },
  anomaly: { stops: ['#ffedd5', '#fffbeb', '#ffedd5'], border: '#fdba74', text: '#9a3412', glow: 'rgba(249,115,22,.45)' },
  mythic: { stops: ['#ffe4e6', '#faf5ff', '#cffafe'], border: '#f9a8d4', text: '#111827', glow: 'rgba(236,72,153,.4)' },
};

/** Tier pill colors (§7.3, light): text, background, border. */
const PILL: Record<Tier, { text: string; bg: string; border: string }> = {
  trash: { text: '#713f12', bg: '#fffbeb', border: '#fcd34d' },
  common: { text: '#374151', bg: '#f9fafb', border: '#d1d5db' },
  uncommon: { text: '#047857', bg: '#ecfdf5', border: '#6ee7b7' },
  rare: { text: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd' },
  epic: { text: '#7e22ce', bg: '#faf5ff', border: '#d8b4fe' },
  anomaly: { text: '#c2410c', bg: '#fff7ed', border: '#fdba74' },
  mythic: { text: '#b91c1c', bg: '#fef2f2', border: '#f9a8d4' },
};

const MONO = 'Space Mono';
const UI = 'Inter';

function frame(tier: Tier | null, ...children: Node[]): Node {
  const tint = tier ? CARD[tier].glow.replace(/[\d.]+\)$/, '0.16)') : 'rgba(156,163,175,0.12)';
  return h(
    'div',
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      boxSizing: 'border-box',
      flexDirection: 'column',
      padding: '48px 60px',
      backgroundColor: C.bg,
      backgroundImage: `radial-gradient(circle at 25% 55%, ${tint}, rgba(250,250,250,0) 60%)`,
      fontFamily: UI,
      color: C.prose,
    },
    ...children,
  );
}

function header(right: string | null): Node {
  return h(
    'div',
    { justifyContent: 'space-between', alignItems: 'center' },
    h('div', { fontSize: 40, fontWeight: 800, letterSpacing: '-0.02em' }, 'MITdle'),
    right ? h('div', { fontFamily: MONO, fontSize: 26, color: C.prose2 }, right) : null,
  );
}

function footer(left: string | null): Node {
  return h(
    'div',
    { justifyContent: 'space-between', alignItems: 'center', fontFamily: MONO, fontSize: 24, color: C.prose3 },
    h('div', null, left ?? ''),
    h('div', null, 'mitdle.com'),
  );
}

/** Font size so the id fits `maxWidth` (Space Mono advance ≈ 0.6em, plus tracking). */
function idFontSize(id: string, maxWidth: number, max: number): number {
  return Math.min(max, Math.floor(maxWidth / (Math.max(id.length, 3) * 0.7)));
}

export function numberCard(id: string, tier: Tier, fontSize: number): Node {
  const s = CARD[tier];
  return h(
    'div',
    {
      padding: `${Math.round(fontSize * 0.28)}px ${Math.round(fontSize * 0.45)}px`,
      borderRadius: Math.round(fontSize * 0.22),
      border: `${fontSize >= 80 ? 4 : 3}px solid ${s.border}`,
      backgroundImage: `linear-gradient(135deg, ${s.stops[0]}, ${s.stops[1]}, ${s.stops[2]})`,
      boxShadow: `0 0 ${Math.round(fontSize * 0.4)}px ${Math.round(fontSize * 0.12)}px ${s.glow}`,
      fontFamily: MONO,
      fontWeight: 700,
      fontSize,
      lineHeight: 1,
      letterSpacing: '0.05em',
      color: s.text,
    },
    id,
  );
}

function pill(text: string, colors: { text: string; bg: string; border: string }, mono = false): Node {
  return h(
    'div',
    {
      alignItems: 'center',
      padding: '8px 20px',
      borderRadius: 999,
      border: `2px solid ${colors.border}`,
      backgroundColor: colors.bg,
      color: colors.text,
      fontSize: 26,
      fontWeight: 700,
      fontFamily: mono ? MONO : UI,
      letterSpacing: mono ? '0' : '0.06em',
    },
    text,
  );
}

const tierPill = (tier: Tier) => pill(TIER_LABEL[tier].toUpperCase(), PILL[tier]);
const epPill = (ep: number) => pill(`${nf.format(ep)} EP`, { text: C.epText, bg: C.epSurface, border: C.epOutline }, true);

function badgeRow(b: BadgeMeta): Node {
  const t = TIER_HEX[b.tier];
  return h(
    'div',
    {
      alignItems: 'center',
      gap: 18,
      padding: '14px 20px',
      borderRadius: 16,
      border: `2px solid ${t.highlight.primary}`,
      borderLeft: `8px solid ${t.highlight.border}`,
      backgroundColor: C.surface,
    },
    h('div', { fontSize: 40, width: 48, justifyContent: 'center' }, b.emoji),
    h(
      'div',
      { flexDirection: 'column', flex: 1, minWidth: 0 },
      h('div', { display: 'block', fontSize: 28, fontWeight: 700, color: C.prose, lineClamp: 1 }, b.label),
      h('div', { fontSize: 18, fontWeight: 600, letterSpacing: '0.08em', color: t.highlight.border }, TIER_LABEL[b.tier].toUpperCase()),
    ),
  );
}

export interface RollCardInput {
  displayName: string;
  rollNumber: number;
  day: string;
  classId: string;
  title: string;
  tier: Tier;
  ep: number;
  rk: number;
  pc: number;
  bp: number;
  /** Badge metadata for the roll, any order. Unknown ids already dropped. */
  badges: BadgeMeta[];
}

export function rollCard(r: RollCardInput): Node {
  const badges = [...r.badges].sort((a, b) => b.score - a.score);
  const shown = badges.slice(0, 3);
  const pct = sharePercentile(r.pc, r.bp);
  const leftWidth = shown.length ? 640 : 1080;
  return frame(
    r.tier,
    header(`${r.displayName} · Roll #${nf.format(r.rollNumber)}`),
    h(
      'div',
      { flex: 1, alignItems: 'center', gap: 40 },
      h(
        'div',
        { flexDirection: 'column', width: leftWidth, gap: 28, alignItems: 'flex-start' },
        numberCard(r.classId, r.tier, idFontSize(r.classId, leftWidth - 80, 112)),
        h('div', { display: 'block', fontSize: 38, fontWeight: 600, lineHeight: 1.25, color: C.prose, lineClamp: 2, maxWidth: leftWidth }, r.title),
        h(
          'div',
          { alignItems: 'center', gap: 16, flexWrap: 'wrap' },
          tierPill(r.tier),
          pct ? h('div', { fontSize: 28, fontWeight: 600, color: C.prose2 }, pct) : null,
          epPill(r.ep),
        ),
      ),
      shown.length
        ? h(
            'div',
            { flexDirection: 'column', flex: 1, gap: 14 },
            ...shown.map(badgeRow),
            badges.length > 3
              ? h('div', { fontSize: 24, fontWeight: 600, color: C.prose3, paddingLeft: 8 }, `+${badges.length - 3} more`)
              : null,
          )
        : null,
    ),
    footer(`Rank #${nf.format(r.rk)} · ${r.day}`),
  );
}

export interface ProfileCardInput {
  displayName: string;
  title: { label: string; symbol: string } | null;
  lifetimeEp: number;
  rollCount: number;
  badgeCount: number;
  best: { classId: string; title: string; tier: Tier; ep: number } | null;
}

function stat(label: string, value: string): Node {
  return h(
    'div',
    {
      flexDirection: 'column',
      gap: 6,
      padding: '18px 26px',
      borderRadius: 18,
      border: `2px solid ${C.outline}`,
      backgroundColor: C.surface,
    },
    h('div', { fontFamily: MONO, fontSize: 44, fontWeight: 700, color: C.prose }, value),
    h('div', { fontSize: 18, fontWeight: 600, letterSpacing: '0.1em', color: C.prose2 }, label),
  );
}

export function profileCard(p: ProfileCardInput): Node {
  const nameSize = p.displayName.length > 14 ? 72 : 92;
  return frame(
    p.best?.tier ?? null,
    header(null),
    h(
      'div',
      { flex: 1, alignItems: 'center', gap: 48 },
      h(
        'div',
        { flexDirection: 'column', flex: 1, gap: 18 },
        h('div', { fontSize: nameSize, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.05 }, p.displayName),
        p.title ? h('div', { fontSize: 32, fontWeight: 600, color: C.prose2 }, `${p.title.symbol} ${p.title.label}`) : null,
        h(
          'div',
          { gap: 18, marginTop: 18 },
          stat('LIFETIME EP', nf.format(p.lifetimeEp)),
          stat(p.rollCount === 1 ? 'ROLL' : 'ROLLS', nf.format(p.rollCount)),
          stat(p.badgeCount === 1 ? 'BADGE' : 'BADGES', nf.format(p.badgeCount)),
        ),
      ),
      p.best
        ? h(
            'div',
            { flexDirection: 'column', width: 380, gap: 20, alignItems: 'center' },
            h('div', { fontSize: 20, fontWeight: 700, letterSpacing: '0.12em', color: C.prose3 }, 'BEST ROLL'),
            numberCard(p.best.classId, p.best.tier, idFontSize(p.best.classId, 320, 84)),
            h(
              'div',
              { display: 'block', fontSize: 26, fontWeight: 600, color: C.prose, lineClamp: 2, textAlign: 'center', maxWidth: 380 },
              p.best.title,
            ),
            h('div', { gap: 12, alignItems: 'center' }, tierPill(p.best.tier), epPill(p.best.ep)),
          )
        : null,
    ),
    footer(null),
  );
}

const SAMPLE: { id: string; tier: Tier }[] = [
  { id: '18.06', tier: 'common' },
  { id: '6.1210', tier: 'rare' },
  { id: '21M.301', tier: 'epic' },
  { id: '8.01', tier: 'mythic' },
];

export function defaultCard(): Node {
  return frame(
    null,
    h(
      'div',
      { flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28 },
      h('div', { fontSize: 140, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }, 'MITdle'),
      h(
        'div',
        { fontSize: 36, fontWeight: 500, color: C.prose2, textAlign: 'center', maxWidth: 900, justifyContent: 'center' },
        'Roll a random MIT class every day.',
      ),
      h('div', { gap: 28, marginTop: 28, alignItems: 'center' }, ...SAMPLE.map((s) => numberCard(s.id, s.tier, 48))),
    ),
    h('div', { justifyContent: 'center', fontFamily: MONO, fontSize: 26, color: C.prose3 }, 'mitdle.com'),
  );
}

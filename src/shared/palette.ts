import type { Tier } from './types';

/** §7.2 tier hex palette. */
export const TIER_HEX: Record<Tier, { bg: string; text: string; highlight: { primary: string; secondary: string; border: string } }> = {
  trash:    { bg: '#C8A87C', text: '#5C3310', highlight: { primary: '#C8A87C', secondary: '#F0E6D8', border: '#7C5A2E' } },
  common:   { bg: '#E5E7EB', text: '#1F2937', highlight: { primary: '#D1D5DB', secondary: '#F3F4F6', border: '#6B7280' } },
  uncommon: { bg: '#D1FAE5', text: '#065F46', highlight: { primary: '#6EE7B7', secondary: '#D1FAE5', border: '#059669' } },
  rare:     { bg: '#DBEAFE', text: '#1E40AF', highlight: { primary: '#93C5FD', secondary: '#DBEAFE', border: '#2563EB' } },
  epic:     { bg: '#EDE9FE', text: '#6B21A8', highlight: { primary: '#C4B5FD', secondary: '#EDE9FE', border: '#7C3AED' } },
  anomaly:  { bg: '#FED7AA', text: '#9A3412', highlight: { primary: '#FDBA74', secondary: '#FFEDD5', border: '#EA580C' } },
  mythic:   { bg: '#FECACA', text: '#991B1B', highlight: { primary: '#F9A8D4', secondary: '#FCE7F3', border: '#DB2777' } },
};

export interface ArtifactStyle {
  bg: string;      // tailwind gradient classes (light + dark)
  border: string;
  text: string;
  inner: string;   // inner shadow
  glow?: { light: string; dark: string };
  shimmer: boolean;
  holographic?: boolean;
}

/** §7.3 number-card styling per tier (Tailwind class strings; keep literal so Tailwind sees them). */
export const RARITY_ARTIFACT_STYLES: Record<Tier, ArtifactStyle> = {
  trash: {
    bg: 'bg-gradient-to-br from-amber-50 via-white to-amber-50 dark:from-amber-900/60 dark:via-zinc-800 dark:to-amber-900/60',
    border: 'border-amber-300 dark:border-amber-800',
    text: 'text-amber-800 dark:text-amber-300',
    inner: 'shadow-inner shadow-amber-200/60 dark:shadow-amber-900/30',
    shimmer: false,
  },
  common: {
    bg: 'bg-gradient-to-br from-gray-100 via-white to-gray-100 dark:from-zinc-700/50 dark:via-zinc-800 dark:to-zinc-700/50',
    border: 'border-gray-400 dark:border-zinc-600',
    text: 'text-gray-700 dark:text-gray-300',
    inner: 'shadow-inner shadow-gray-200/60 dark:shadow-gray-900/30',
    shimmer: false,
  },
  uncommon: {
    bg: 'bg-gradient-to-br from-emerald-100 via-green-50 to-emerald-100 dark:from-emerald-900/60 dark:via-zinc-800 dark:to-emerald-900/60',
    border: 'border-emerald-300 dark:border-emerald-800',
    text: 'text-emerald-800 dark:text-emerald-400',
    inner: 'shadow-inner shadow-emerald-200/60 dark:shadow-emerald-900/30',
    glow: { light: '0 0 10px rgba(16,185,129,.2)', dark: '0 0 14px rgba(16,185,129,.35)' },
    shimmer: true,
  },
  rare: {
    bg: 'bg-gradient-to-br from-blue-100 via-sky-50 to-blue-100 dark:from-blue-900/60 dark:via-zinc-800 dark:to-blue-900/60',
    border: 'border-blue-300 dark:border-blue-800',
    text: 'text-blue-800 dark:text-blue-400',
    inner: 'shadow-inner shadow-blue-200/60 dark:shadow-blue-900/30',
    glow: { light: '0 0 12px rgba(59,130,246,.25)', dark: '0 0 16px rgba(59,130,246,.4)' },
    shimmer: true,
  },
  epic: {
    bg: 'bg-gradient-to-br from-purple-100 via-fuchsia-50 to-purple-100 dark:from-purple-900/60 dark:via-zinc-800 dark:to-purple-900/60',
    border: 'border-purple-300 dark:border-purple-800',
    text: 'text-purple-800 dark:text-purple-400',
    inner: 'shadow-inner shadow-purple-200/60 dark:shadow-purple-900/30',
    glow: { light: '0 0 15px rgba(168,85,247,.25)', dark: '0 0 20px rgba(168,85,247,.45)' },
    shimmer: true,
  },
  anomaly: {
    bg: 'bg-gradient-to-br from-orange-100 via-amber-50 to-orange-100 dark:from-orange-900/60 dark:via-zinc-800 dark:to-orange-900/60',
    border: 'border-orange-300 dark:border-orange-800',
    text: 'text-orange-800 dark:text-orange-400',
    inner: 'shadow-inner shadow-orange-200/60 dark:shadow-orange-900/30',
    glow: { light: '0 0 18px rgba(249,115,22,.25)', dark: '0 0 22px rgba(249,115,22,.45)' },
    shimmer: true,
  },
  mythic: {
    bg: 'bg-gradient-to-br from-rose-100 via-purple-50 to-cyan-100 dark:from-rose-900/55 dark:via-purple-900/45 dark:to-cyan-900/55',
    border: 'border-pink-300 dark:border-pink-800',
    text: 'text-gray-900 dark:text-gray-100',
    inner: 'shadow-inner shadow-pink-200/60 dark:shadow-pink-900/30',
    glow: { light: '0 0 20px rgba(236,72,153,.25), 0 0 35px rgba(168,85,247,.1)', dark: '0 0 20px rgba(236,72,153,.25), 0 0 35px rgba(168,85,247,.1)' },
    shimmer: true,
    holographic: true,
  },
};

/** Neutral card during reveal (pre-tier). */
export const NEUTRAL_ARTIFACT_STYLE =
  'bg-gradient-to-br from-gray-100 via-white to-gray-100 dark:from-zinc-800 dark:via-zinc-900 dark:to-zinc-800 border-gray-400 dark:border-zinc-600 text-gray-500 dark:text-gray-200 shadow-lg shadow-gray-900/20';

/** Box-shadow pulse when the tier lands. */
export const RARITY_FINALE_GLOW: Record<Tier, string> = {
  trash: '0 0 20px 8px rgba(251,191,36,.45)',
  common: '0 0 20px 8px rgba(156,163,175,.35)',
  uncommon: '0 0 22px 10px rgba(16,185,129,.4)',
  rare: '0 0 22px 10px rgba(59,130,246,.4)',
  epic: '0 0 25px 12px rgba(168,85,247,.4)',
  anomaly: '0 0 25px 12px rgba(249,115,22,.45)',
  mythic: '0 0 30px 14px rgba(236,72,153,.4), 0 0 45px 20px rgba(168,85,247,.2)',
};

/** Tier pill classes (light/dark). */
export const TIER_PILL: Record<Tier, string> = {
  trash: 'text-yellow-900 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60',
  common: 'text-gray-700 dark:text-zinc-400 bg-gray-50 dark:bg-zinc-950/40 border border-gray-300 dark:border-zinc-800/60',
  uncommon: 'text-green-700 dark:text-emerald-400 bg-green-50 dark:bg-emerald-950/40 border border-green-300 dark:border-emerald-800/60',
  rare: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-800/60',
  epic: 'text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-800/60',
  anomaly: 'text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-800/60',
  mythic: 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-pink-300 dark:border-pink-800/60',
};

/** RNGdle getPercentileColor. */
export function percentileColor(pc: number): string {
  if (pc >= 95) return 'text-yellow-500';
  if (pc >= 80) return 'text-green-500';
  if (pc >= 50) return 'text-emerald-500';
  if (pc >= 20) return 'text-orange-500';
  return 'text-red-500';
}

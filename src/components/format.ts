/** Number formatting helpers shared by result-screen components. */
export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-US');

/** Up to 2 significant decimals below 1, integer otherwise (RNGdle formatPercentile). */
export function fmtPct(v: number): string {
  if (v >= 1) return String(Math.round(v));
  if (v <= 0) return '0';
  return String(Number(v.toPrecision(2)));
}

/** "TOP 4%" when pc ≥ 50, otherwise "BOTTOM 32%". */
export function percentileText(pc: number, bp: number): string {
  return pc >= 50 ? `TOP ${fmtPct(100 - pc)}%` : `BOTTOM ${fmtPct(bp)}%`;
}

/** "0H 57M 51S" */
export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}H ${m}M ${s % 60}S`;
}

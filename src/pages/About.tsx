import { CARD_TIER_THRESHOLDS, TIER_LABEL, TIER_SQUARE } from '../shared/tiers';

function range(i: number): string {
  const lo = i === 0 ? 0 : CARD_TIER_THRESHOLDS[i - 1].below;
  const hi = CARD_TIER_THRESHOLDS[i].below;
  const pct = (x: number) => `${x}%`;
  if (hi === Infinity) return `Top ${pct(100 - lo)}`;
  if (lo === 0) return `Bottom ${pct(hi)}`;
  return `${pct(lo)} to ${pct(hi)}`;
}

export default function About() {
  return (
    <div className="mx-auto max-w-md px-[var(--space-page-gutter)] py-10 text-left">
      <h1 className="type-page-title text-prose">About MITdle</h1>
      <p className="mt-4 text-prose-body">
        Once a day you roll one random class from the MIT Course Catalog. Every class earns badges for quirks in its
        subject number, title, units and schedule. Rarer badges are worth more EP, and a class's total EP decides where it
        ranks against every other class and which rarity tier it lands in. Come back tomorrow for another roll, and keep
        adding to your lifetime EP.
      </p>
      <h2 className="type-section-title mt-8 text-prose">Rarity tiers</h2>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="type-meta text-prose-3 uppercase">
            <th className="py-1 text-left font-medium">Tier</th>
            <th className="py-1 text-right font-medium">Percentile of all classes</th>
          </tr>
        </thead>
        <tbody>
          {CARD_TIER_THRESHOLDS.map((t, i) => (
            <tr key={t.tier} className="border-t border-outline-subtle">
              <td className="py-1.5 text-prose">
                {TIER_SQUARE[t.tier]} {TIER_LABEL[t.tier]}
              </td>
              <td className="py-1.5 text-right font-mono text-prose-2">{range(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="type-meta mt-8 text-prose-3">
        Inspired by RNGdle (<a className="underline" href="https://www.rngdle.com" target="_blank" rel="noreferrer">rngdle.com</a>).
        Not affiliated with RNGdle or MIT. Data: MIT Course Catalog.
      </p>
    </div>
  );
}

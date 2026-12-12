import { Heart } from 'lucide-react';

/**
 * Read-only heart count. Agent C's interactive HeartPill (src/components/HeartPill.tsx,
 * `<HeartPill rollId count hearted />`) replaces this once it lands.
 */
export function HeartCount({ count, hearted = false, className = '' }: { count: number; hearted?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-mono text-xs text-prose-2 ${className}`} aria-label={`${count} hearts`}>
      <Heart className={`size-3.5 ${hearted ? 'fill-rose-500 text-rose-500' : ''}`} aria-hidden />
      {count}
    </span>
  );
}

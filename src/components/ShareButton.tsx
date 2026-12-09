import { Share2 } from 'lucide-react';
import { toast } from 'sonner';

export interface ShareButtonProps {
  text: string;
  className?: string;
}

const isTouch = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

export async function shareText(text: string): Promise<void> {
  if (isTouch() && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      // fall through to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    toast.error('Could not copy');
  }
}

/** Bordered SHARE button; icon-only below sm, like RNGdle. */
export function ShareButton({ text, className = '' }: ShareButtonProps) {
  return (
    <button
      type="button"
      onClick={() => void shareText(text)}
      aria-label="Share"
      className={`type-game-action inline-flex items-center gap-2 rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-prose transition hover:scale-[1.02] hover:bg-surface-raised active:scale-[0.98] ${className}`}
    >
      <Share2 className="h-4 w-4" />
      <span className="hidden sm:inline">Share</span>
    </button>
  );
}

export default ShareButton;

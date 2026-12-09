import { useEffect, useState } from 'react';
import { fmtCountdown } from './format';

export interface CountdownProps {
  msUntilNext: number;
  onZero?: () => void;
  className?: string;
}

/** Ticks once a second from msUntilNext; "0H 57M 51S". */
export function Countdown({ msUntilNext, onZero, className = '' }: CountdownProps) {
  const [left, setLeft] = useState(msUntilNext);

  useEffect(() => {
    const end = Date.now() + msUntilNext;
    setLeft(msUntilNext);
    const t = setInterval(() => {
      const l = Math.max(0, end - Date.now());
      setLeft(l);
      if (l === 0) {
        clearInterval(t);
        onZero?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [msUntilNext, onZero]);

  return <span className={`font-mono font-bold tabular-nums text-prose ${className}`}>{fmtCountdown(left)}</span>;
}

export default Countdown;

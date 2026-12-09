import { percentileColor } from '../shared/palette';
import { percentileText } from './format';

export interface PercentileLabelProps {
  pc: number;
  bp: number;
  className?: string;
}

export function PercentileLabel({ pc, bp, className = '' }: PercentileLabelProps) {
  return (
    <span className={`font-mono text-sm font-bold uppercase ${percentileColor(pc)} ${className}`}>
      {percentileText(pc, bp)}
    </span>
  );
}

export default PercentileLabel;

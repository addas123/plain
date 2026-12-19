import { useMemo } from 'react';
import { computeWordDiff } from '../lib/textUtils';

interface DiffViewProps {
  original: string;
  rewritten: string;
}

export function DiffView({ original, rewritten }: DiffViewProps) {
  const segments = useMemo(
    () => computeWordDiff(original, rewritten),
    [original, rewritten],
  );

  return (
    <div className="whitespace-pre-wrap break-words text-[16px] leading-[1.72] text-[#111827] dark:text-[#E8EAED]">
      {segments.map((seg, idx) =>
        seg.type === 'added' ? (
          <mark
            key={idx}
            className="bg-[#DBEAFE] text-[#1E3A8A] dark:bg-[#1E3A8A]/45 dark:text-[#DBEAFE] rounded-[3px] px-[2px] -mx-[1px]"
          >
            {seg.value}
          </mark>
        ) : (
          <span key={idx}>{seg.value}</span>
        ),
      )}
    </div>
  );
}

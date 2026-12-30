import { Info } from 'lucide-react';
import { useState } from 'react';

interface TooltipProps {
  text: string;
}

export function Tooltip({ text }: TooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={text}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border-warm bg-paper-muted text-ink-muted hover:border-vermilion hover:text-vermilion"
      >
        <Info className="h-2.5 w-2.5" />
      </button>
      {open && (
        <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 w-60 -translate-x-1/2 rounded-lg border border-border-warm bg-ink px-2.5 py-2 text-[11px] font-normal leading-relaxed text-paper shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}

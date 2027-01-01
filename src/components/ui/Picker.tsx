import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@/core/i18n';
import { fold } from '@/core/handbook';

export interface PickerOption {
  value: string;
  label: string;
  help?: string;
}

interface PickerProps {
  label: string;
  options: PickerOption[];
  onPick: (value: string) => void;
}

/** A button that opens a searchable list, for choices too long for a drop-down. */
export function Picker({ label, options, onPick }: PickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const found = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const matches = (text: string) => words.every((w) => fold(text).includes(w));
    const byName = options.filter((o) => matches(`${o.label} ${o.value}`));
    return words.length === 0 ? options : [...byName, ...options.filter((o) => !byName.includes(o) && matches(o.help ?? ''))];
  }, [options, query]);

  if (options.length === 0) return null;
  return (
    <div
      ref={box}
      className={open ? 'w-full' : ''}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setQuery('');
        }}
        className="inline-flex items-center gap-1 rounded-md border border-dashed border-jade/50 bg-jade/5 px-2 py-1 text-[11px] font-semibold text-jade hover:bg-jade/10"
      >
        <Plus className="h-3 w-3" /> {label}
      </button>
      {open && (
        <div className="mt-1 rounded-lg border border-border-warm bg-white p-2 shadow-xs">
          <input
            autoFocus
            className="field-input text-xs"
            value={query}
            aria-label={t('Tìm', 'Search')}
            placeholder={t(`Tìm trong ${options.length} mục`, `Search ${options.length} choices`)}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="mt-1.5 max-h-60 space-y-0.5 overflow-auto">
            {found.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(o.value);
                    setOpen(false);
                  }}
                  className="w-full rounded px-2 py-1 text-left text-xs hover:bg-paper-muted"
                >
                  <span className="font-semibold text-ink">{o.label}</span>
                  {o.label !== o.value && <span className="ml-1.5 font-mono text-[10px] text-ink-muted">{o.value}</span>}
                  {o.help && <span className="block text-[11px] leading-snug text-ink-muted">{o.help}</span>}
                </button>
              </li>
            ))}
            {found.length === 0 && <li className="px-2 py-1 text-xs text-ink-muted">{t('Không có mục nào khớp.', 'Nothing matches.')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

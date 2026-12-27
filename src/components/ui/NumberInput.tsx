import { useEffect, useState } from 'react';

interface NumberInputProps {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/** Number field that lets the user clear it or type "0." before the value counts. */
export function NumberInput({ id, value, onChange, min = 0, max, step = 1, disabled }: NumberInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft((current) => (current.trim() !== '' && Number(current) === value ? current : String(value)));
  }, [value]);

  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      className="field-input font-mono disabled:bg-paper-muted disabled:text-ink-muted"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() === '' || !Number.isFinite(n)) return;
        if (n >= min && (max === undefined || n <= max)) onChange(n);
      }}
      onBlur={() => {
        const n = Number(draft);
        const valid = draft.trim() !== '' && Number.isFinite(n);
        const next = valid ? Math.min(max ?? Infinity, Math.max(min, n)) : value;
        setDraft(String(next));
        if (next !== value) onChange(next);
      }}
    />
  );
}

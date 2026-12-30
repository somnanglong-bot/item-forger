import { type Text, pick } from '@/core/i18n';

interface SelectProps {
  id?: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: Text | string }>;
  onChange: (value: string) => void;
}

/** Drop-down that keeps showing a value from an opened mod even when it is not one of the options. */
export function Select({ id, value, options, onChange }: SelectProps) {
  return (
    <select id={id} className="field-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {!options.some((o) => o.value === value) && <option value={value}>{value}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {typeof o.label === 'string' ? o.label : pick(o.label)}
        </option>
      ))}
    </select>
  );
}

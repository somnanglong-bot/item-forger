import { type ReactElement, cloneElement, useId } from 'react';
import { Tooltip } from './Tooltip';

interface FieldProps {
  label: string;
  /** Longer explanation behind the info button. */
  tip?: string;
  /** Limit or note shown under the input. */
  hint?: string | null;
  /** Marks the hint as a broken limit. */
  bad?: boolean;
  className?: string;
  /** One input element; it receives the id that ties it to the label. */
  children: ReactElement<{ id?: string }>;
}

export function Field({ label, tip, hint, bad = false, className = '', children }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {tip && <Tooltip text={tip} />}
      </div>
      {cloneElement(children, { id })}
      {hint && (
        <p className={`mt-0.5 text-[11px] leading-snug ${bad ? 'font-semibold text-vermilion' : 'text-ink-muted'}`}>
          {hint}
        </p>
      )}
    </div>
  );
}

import { createContext, useContext, useEffect, useId, useState } from 'react';
import yaml from 'js-yaml';
import { ArrowUp, X } from 'lucide-react';
import { t } from '@/core/i18n';
import type { Entry } from '@/core/modFiles';
import { isObject } from '@/core/modFiles';
import { CATALOG, EFFECT_MODIFIERS, type Fields, MAIN_EFFECTS, type Shape, helpFor, mainEffectOf } from '@/core/content/catalog';
import type { Finding } from '@/core/content/contentRules';
import { blankValue } from '@/core/content/kinds';
import { effectLabel, fieldLabel, valueLabel } from '@/core/content/labels';
import { fieldsOfShape, pickShape, refKindOf } from '@/core/content/walk';
import { Picker } from '../ui/Picker';
import { Tooltip } from '../ui/Tooltip';

/** Findings of the entry being edited, by path. Kinds of ids have suggestions in `<datalist id="ids-<kind>">`. */
export const FindingsContext = createContext<Finding[]>([]);

const LONG_TEXT = new Set(
  'text description bio wish secret letter log lines hint meeting_line invitation rumor_line on_start_text explanation situation reason meaning lore story'.split(' '),
);

const isScalar = (shape: Shape) => shape === 'string' || shape === 'number' || shape === 'boolean' || (typeof shape === 'object' && 'e' in shape);

function shapeTitle(shape: Shape): string {
  if (shape === 'effect') return t('Hiệu ứng', 'Effect');
  if (shape === 'condition') return t('Điều kiện', 'Condition');
  if (shape === 'any') return 'YAML';
  if (typeof shape === 'object' && 'a' in shape) return shape.n ? t(`${shape.n} giá trị`, `${shape.n} values`) : t('Danh sách', 'List');
  if (typeof shape === 'object' && 'm' in shape) return t('Theo tên', 'By name');
  if (typeof shape === 'object' && 'o' in shape) {
    const fields = fieldsOfShape(shape)!.fields;
    return Object.keys(fields).slice(0, 2).map(fieldLabel).join(', ') + (Object.keys(fields).length > 2 ? '…' : '');
  }
  return t('Một giá trị', 'One value');
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Groups of fields                                                                                                    */
/* ------------------------------------------------------------------------------------------------------------------ */

interface FieldsProps {
  /** Name of the structure, which decides what ids a field takes. */
  owner: string;
  fields: Fields;
  value: Entry;
  path: string;
  skip?: string[];
  /** Nothing is required when only a few fields of an existing entry change. */
  patch?: boolean;
  onChange: (value: Entry) => void;
}

/** The required fields and those in use, with a menu for the rest. */
export function FieldsEditor({ owner, fields, value, path, skip = [], patch, onChange }: FieldsProps) {
  const shown = [
    ...Object.keys(fields).filter((k) => k in value || (fields[k].r && !patch)),
    ...Object.keys(value).filter((k) => !(k in fields)),
  ].filter((k) => !skip.includes(k));
  const rest = Object.keys(fields).filter((k) => !shown.includes(k) && !skip.includes(k));
  const label = owner === 'condition' ? effectLabel : fieldLabel;

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {shown.map((key) => (
          <FieldRow
            key={key}
            name={key}
            owner={owner}
            label={label(key)}
            help={helpFor(key, fields[key])}
            shape={fields[key]?.t ?? 'any'}
            value={value[key]}
            path={path ? `${path}.${key}` : key}
            onChange={(next) => onChange({ ...value, [key]: next })}
            onRemove={
              fields[key]?.r && !patch
                ? undefined
                : () => {
                    const { [key]: _, ...others } = value;
                    onChange(others);
                  }
            }
          />
        ))}
      </div>
      <Picker
        label={owner === 'condition' ? t('Thêm điều kiện', 'Add a condition') : t('Thêm trường', 'Add a field')}
        options={rest.map((key) => ({ value: key, label: label(key), help: helpFor(key, fields[key]) }))}
        onPick={(key) => onChange({ ...value, [key]: blankValue(fields[key].t) })}
      />
    </div>
  );
}

interface RowProps {
  name: string;
  owner: string;
  label: string;
  help: string;
  shape: Shape;
  value: unknown;
  path: string;
  onChange: (value: unknown) => void;
  onRemove?: () => void;
}

function FieldRow({ name, owner, label, help, shape, value, path, onChange, onRemove }: RowProps) {
  const id = useId();
  const own = useContext(FindingsContext).filter((f) => f.path === path);
  const picked = pickShape(shape, value);
  const wide = !isScalar(picked) || LONG_TEXT.has(name) || (typeof value === 'string' && value.length > 40);
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {label !== name && <span className="font-mono text-[10px] font-normal opacity-70">{name}</span>}
        {help && <Tooltip text={help} />}
        <Variants shape={shape} picked={picked} onChange={onChange} />
        {onRemove && <RemoveButton label={t(`Bỏ ${label}`, `Remove ${label}`)} onClick={onRemove} />}
      </div>
      <ValueInput id={id} name={name} owner={owner} shape={picked} whole={shape} value={value} path={path} onChange={onChange} />
      {own.map((f, i) => (
        <p key={i} className={`mt-0.5 text-[11px] leading-snug ${f.hard ? 'font-semibold text-vermilion' : 'text-ink-muted'}`}>
          {f.message}
        </p>
      ))}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="ml-auto rounded p-0.5 text-ink-muted hover:text-vermilion">
      <X className="h-3.5 w-3.5" />
    </button>
  );
}

/** Switch between the ways a value may be written, such as one id or a list of ids. */
function Variants({ shape, picked, onChange }: { shape: Shape; picked: Shape; onChange: (value: unknown) => void }) {
  if (typeof shape !== 'object' || !('u' in shape)) return null;
  const scalars = shape.u.filter(isScalar);
  const ways: Shape[] = [...(scalars.length > 0 ? [scalars[0]] : []), ...shape.u.filter((s) => !isScalar(s) && s !== 'any')];
  if (ways.length < 2) return null;
  const now = isScalar(picked) ? 0 : ways.findIndex((s) => JSON.stringify(s) === JSON.stringify(picked));
  return (
    <select
      aria-label={t('Cách ghi', 'Written as')}
      className="max-w-40 rounded border border-border-warm bg-paper px-1 py-0.5 text-[10px] font-medium text-ink-muted"
      value={now}
      onChange={(e) => onChange(startOf(ways[Number(e.target.value)]))}
    >
      {ways.map((s, i) => (
        <option key={i} value={i}>
          {shapeTitle(s)}
        </option>
      ))}
    </select>
  );
}

/** A starting value that is recognised as its own way of writing. */
function startOf(shape: Shape): unknown {
  const value = blankValue(shape);
  const fields = typeof shape === 'object' && 'o' in shape ? fieldsOfShape(shape)!.fields : null;
  if (!fields || Object.keys(value as object).length > 0) return value;
  const first = Object.keys(fields)[0];
  return first ? { [first]: blankValue(fields[first].t) } : value;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Values                                                                                                              */
/* ------------------------------------------------------------------------------------------------------------------ */

interface ValueProps {
  id?: string;
  name: string;
  owner: string;
  /** The shape the value has now, and everything it may be. */
  shape: Shape;
  whole: Shape;
  value: unknown;
  path: string;
  label?: string;
  onChange: (value: unknown) => void;
}

function ValueInput({ id, name, owner, shape, whole, value, path, label, onChange }: ValueProps) {
  if (shape === 'effect') return <EffectEditor value={isObject(value) ? value : {}} path={path} onChange={onChange} />;
  const known = fieldsOfShape(shape);
  if (known) {
    return (
      <div className="rounded-lg border border-border-warm/80 bg-paper/60 p-2.5">
        <FieldsEditor owner={known.name} fields={known.fields} value={isObject(value) ? value : {}} path={path} onChange={onChange} />
      </div>
    );
  }
  if (typeof shape === 'object' && 'a' in shape) {
    return <ListEditor id={id} name={name} owner={owner} shape={shape} value={value} path={path} onChange={onChange} />;
  }
  if (typeof shape === 'object' && 'm' in shape) {
    return <MapEditor name={name} inner={shape.m} value={isObject(value) ? value : {}} path={path} onChange={onChange} />;
  }
  if (shape === 'any' && !(typeof value !== 'object' && whole !== 'any')) return <YamlInput id={id} value={value} onChange={onChange} label={label} />;
  return <ScalarInput id={id} name={name} owner={owner} whole={whole} value={value} label={label} onChange={onChange} />;
}

function ScalarInput({ id, name, owner, whole, value, label, onChange }: Omit<ValueProps, 'shape' | 'path'>) {
  const listId = useId();
  const ways = typeof whole === 'object' && 'u' in whole ? whole.u : [whole];
  const text = value === undefined || value === null ? '' : String(value);
  const numeric = ways.includes('number');
  const aria = label ? { 'aria-label': label } : {};

  const choices = ways.flatMap((s) => (typeof s === 'object' && 'e' in s ? s.e : s === 'boolean' ? ['true', 'false'] : []));
  if (choices.length > 0 && !ways.includes('string') && !numeric) {
    const typed = (raw: string) => (raw === 'true' ? true : raw === 'false' ? false : (choices.find((c) => String(c) === raw) ?? raw));
    return (
      <select id={id} {...aria} className="field-input" value={text} onChange={(e) => onChange(typed(e.target.value))}>
        {!choices.some((c) => String(c) === text) && <option value={text}>{text}</option>}
        {choices.map((c) => (
          <option key={c} value={String(c)}>
            {c === 'true' ? t('Có', 'Yes') : c === 'false' ? t('Không', 'No') : valueLabel(name, c)}
          </option>
        ))}
      </select>
    );
  }

  if (LONG_TEXT.has(name) && !numeric) {
    return <textarea id={id} {...aria} rows={text.length > 120 ? 4 : 2} className="field-input" value={text} onChange={(e) => onChange(e.target.value)} />;
  }
  if (numeric) return <LooseInput id={id} label={label} text={text} booleans={ways.includes('boolean')} onChange={onChange} />;
  const ref = refKindOf(owner, name);
  // Values the game's docs name for this field; others are allowed.
  const known = ref ? [] : [...new Set([...choices, ...(CATALOG.values[name] ?? [])])];
  return (
    <>
      <input
        id={id}
        {...aria}
        list={ref ? `ids-${ref}` : known.length > 0 ? listId : undefined}
        className={`field-input ${ref ? 'font-mono text-xs' : ''}`}
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
      {known.length > 0 && (
        <datalist id={listId}>
          {known.map((v) => (
            <option key={v} value={v}>
              {valueLabel(name, v)}
            </option>
          ))}
        </datalist>
      )}
    </>
  );
}

/** A number, or text where the game also takes an expression such as `{x}`, `>= 2` or `+1`. */
function LooseInput({ id, label, text, booleans, onChange }: { id?: string; label?: string; text: string; booleans: boolean; onChange: (value: unknown) => void }) {
  const [draft, setDraft] = useState(text);
  const read = (raw: string): unknown => {
    const trimmed = raw.trim();
    // `+1` is a difficulty relative to the place, not the number 1.
    if (/^-?\d*\.?\d+$/.test(trimmed)) return Number(trimmed);
    return booleans && /^(true|false)$/.test(trimmed) ? trimmed === 'true' : raw;
  };
  useEffect(() => {
    setDraft((now) => (String(read(now)) === text ? now : text));
  }, [text]);
  return (
    <input
      id={id}
      aria-label={label}
      className="field-input font-mono"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(read(e.target.value));
      }}
    />
  );
}

function YamlInput({ id, value, label, onChange }: { id?: string; value: unknown; label?: string; onChange: (value: unknown) => void }) {
  const show = (v: unknown) => (v === undefined || v === '' ? '' : yaml.dump(v, { lineWidth: 100, noRefs: true }).trimEnd());
  const [draft, setDraft] = useState(() => show(value));
  const [error, setError] = useState('');
  const text = show(value);
  useEffect(() => {
    setDraft((now) => {
      try {
        return JSON.stringify(yaml.load(now) ?? '') === JSON.stringify(value ?? '') ? now : text;
      } catch {
        return now;
      }
    });
  }, [text]);
  return (
    <>
      <textarea
        id={id}
        aria-label={label}
        rows={Math.min(12, Math.max(2, draft.split('\n').length))}
        className="field-input font-mono text-xs"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          try {
            onChange(yaml.load(e.target.value) ?? '');
            setError('');
          } catch (err) {
            setError((err as Error).message.split('\n')[0]);
          }
        }}
      />
      {error && <p className="mt-0.5 text-[11px] font-semibold text-vermilion">{t(`YAML chưa đúng: ${error}`, `Not valid YAML yet: ${error}`)}</p>}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Lists and maps                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------------ */

function ListEditor({ id, name, owner, shape, value, path, onChange }: Omit<ValueProps, 'shape' | 'whole'> & { shape: { a: Shape; n?: number } }) {
  const list: unknown[] = Array.isArray(value) ? value : value === undefined || value === '' ? [] : [value];
  const inner = shape.a;
  const replace = (index: number, next: unknown) => onChange(list.map((v, i) => (i === index ? next : v)));
  const title = fieldLabel(name);

  if (typeof inner === 'object' && 'e' in inner && shape.n === undefined) {
    const options = [...inner.e, ...(list as Array<string | number>).filter((v) => typeof v !== 'object' && !inner.e.includes(v))];
    return (
      <div className="flex flex-wrap gap-1" role="group" aria-label={title}>
        {options.map((option) => {
          const on = list.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? list.filter((v) => v !== option) : [...list, option])}
              className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? 'border-ink bg-ink text-paper' : 'border-border-warm bg-white text-ink-muted hover:border-gold'}`}
            >
              {valueLabel(name, option)}
            </button>
          );
        })}
      </div>
    );
  }

  const tuple = shape.n !== undefined;
  const simple = isScalar(inner) || (typeof inner === 'object' && 'u' in inner && inner.u.every(isScalar));
  if (tuple && simple) {
    return (
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: shape.n! }, (_, i) => (
          <div key={i} className="w-24">
            <ScalarInput id={i === 0 ? id : undefined} name={name} owner={owner} whole={inner} value={list[i]} label={`${title} ${i + 1}`} onChange={(next) => onChange(Array.from({ length: shape.n! }, (__, j) => (j === i ? next : (list[j] ?? 0))))} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {list.map((one, i) => {
        const picked = pickShape(inner, one);
        const flat = isScalar(picked);
        return (
          <div key={i} className={`flex min-w-0 gap-1.5 ${flat ? 'items-start' : 'flex-col rounded-lg border-l-2 border-gold/60 pl-2'}`}>
            {!flat && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
                {title} {i + 1}
                <Variants shape={inner} picked={picked} onChange={(next) => replace(i, next)} />
                <ListButtons index={i} title={title} list={list} onChange={onChange} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <ValueInput name={name} owner={owner} shape={picked} whole={inner} value={one} path={`${path}[${i + 1}]`} label={`${title} ${i + 1}`} onChange={(next) => replace(i, next)} />
            </div>
            {flat && <ListButtons index={i} title={title} list={list} onChange={onChange} />}
          </div>
        );
      })}
      {!tuple && (
        <button
          type="button"
          onClick={() => onChange([...list, blankValue(inner)])}
          className="rounded-md border border-dashed border-jade/50 bg-jade/5 px-2 py-1 text-[11px] font-semibold text-jade hover:bg-jade/10"
        >
          + {inner === 'effect' ? t('Hiệu ứng', 'Effect') : title}
        </button>
      )}
    </div>
  );
}

function ListButtons({ index, title, list, onChange }: { index: number; title: string; list: unknown[]; onChange: (value: unknown) => void }) {
  const up = t(`Đưa ${title} ${index + 1} lên`, `Move ${title} ${index + 1} up`);
  return (
    <span className="ml-auto flex shrink-0 items-center pt-1">
      {index > 0 && (
        <button
          type="button"
          aria-label={up}
          title={up}
          onClick={() => {
            const next = [...list];
            [next[index - 1], next[index]] = [next[index], next[index - 1]];
            onChange(next);
          }}
          className="rounded p-0.5 text-ink-muted hover:text-ink"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
      )}
      <RemoveButton label={t(`Bỏ ${title} ${index + 1}`, `Remove ${title} ${index + 1}`)} onClick={() => onChange(list.filter((_, i) => i !== index))} />
    </span>
  );
}

function MapEditor({ name, inner, value, path, onChange }: { name: string; inner: Shape; value: Entry; path: string; onChange: (value: unknown) => void }) {
  const title = fieldLabel(name);
  const keys = Object.keys(value);
  const freeKey = () => {
    if (name === 'steps') return String(keys.length + 1);
    for (let n = keys.length + 1; ; n++) if (!keys.includes(`${name === 'scenes' ? 'canh' : 'x'}${n}`)) return `${name === 'scenes' ? 'canh' : 'x'}${n}`;
  };
  return (
    <div className="space-y-2">
      {keys.map((key, i) => {
        const picked = pickShape(inner, value[key]);
        return (
          // By position, so typing a new name does not lose the focus.
          <div key={i} className="min-w-0 space-y-1 rounded-lg border-l-2 border-gold/60 pl-2">
            <div className="flex items-center gap-1.5">
              <KeyInput
                label={t(`Tên của ${title} ${i + 1}`, `Name of ${title} ${i + 1}`)}
                value={key}
                taken={keys}
                onChange={(next) => onChange(Object.fromEntries(Object.entries(value).map(([k, v]) => [k === key ? next : k, v])))}
              />
              <Variants shape={inner} picked={picked} onChange={(next) => onChange({ ...value, [key]: next })} />
              <RemoveButton
                label={t(`Bỏ ${key}`, `Remove ${key}`)}
                onClick={() => {
                  const { [key]: _, ...others } = value;
                  onChange(others);
                }}
              />
            </div>
            <ValueInput name={key} owner="" shape={picked} whole={inner} value={value[key]} path={`${path}.${key}`} label={key} onChange={(next) => onChange({ ...value, [key]: next })} />
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange({ ...value, [freeKey()]: blankValue(inner) })}
        className="rounded-md border border-dashed border-jade/50 bg-jade/5 px-2 py-1 text-[11px] font-semibold text-jade hover:bg-jade/10"
      >
        + {title}
      </button>
    </div>
  );
}

function KeyInput({ label, value, taken, onChange }: { label: string; value: string; taken: string[]; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    const next = draft.trim();
    if (next && next !== value && !taken.includes(next)) onChange(next);
    else setDraft(value);
  };
  return (
    <input
      aria-label={label}
      className="field-input w-40! py-1! font-mono text-xs"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Effects                                                                                                             */
/* ------------------------------------------------------------------------------------------------------------------ */

const effectHelp = (key: string) => [helpFor(key), CATALOG.example[key] ? t(`Ví dụ: ${CATALOG.example[key]}`, `Example: ${CATALOG.example[key]}`) : ''].filter(Boolean).join(' ');

function EffectEditor({ value, path, onChange }: { value: Entry; path: string; onChange: (value: unknown) => void }) {
  const { fields } = fieldsOfShape('effect')!;
  const main = mainEffectOf(value);
  const keys = Object.keys(value);
  const rest = [...EFFECT_MODIFIERS, 'if'].filter((k, i, all) => !keys.includes(k) && all.indexOf(k) === i);
  return (
    <div className="space-y-2 rounded-lg border border-border-warm/80 bg-paper/60 p-2.5">
      {keys.map((key) => (
        <FieldRow
          key={key}
          name={key}
          owner="effect"
          label={effectLabel(key)}
          help={effectHelp(key)}
          shape={fields[key]?.t ?? 'any'}
          value={value[key]}
          path={`${path}.${key}`}
          onChange={(next) => onChange({ ...value, [key]: next })}
          onRemove={() => {
            const { [key]: _, ...others } = value;
            onChange(others);
          }}
        />
      ))}
      {main && value[main] === '' && (
        <p className="text-[11px] text-ink-muted">{t('Còn trống nên hiệu ứng này chưa được xuất.', 'Still empty, so this effect is not exported yet.')}</p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {!main && (
          <Picker
            label={t('Chọn hiệu ứng', 'Choose an effect')}
            options={MAIN_EFFECTS.map((key) => ({ value: key, label: effectLabel(key), help: effectHelp(key) }))}
            onPick={(key) => onChange({ [key]: blankValue(fields[key].t), ...value })}
          />
        )}
        {main && (
          <Picker
            label={t('Thêm tùy chọn', 'Add an option')}
            options={rest.map((key) => ({ value: key, label: effectLabel(key), help: effectHelp(key) }))}
            onPick={(key) => onChange({ ...value, [key]: blankValue(fields[key]?.t ?? 'any') })}
          />
        )}
      </div>
    </div>
  );
}

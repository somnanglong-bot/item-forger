import { type Text, getLang } from '../i18n';
import { CATALOG_JSON } from './catalogData';

/** What a value may be. `e` one of, `a` list (`n` fixed length), `m` map with free keys, `o` object of a named shape, `u` any of. */
export type Shape =
  | 'string'
  | 'number'
  | 'boolean'
  | 'any'
  | 'effect'
  | 'condition'
  | { e: Array<string | number> }
  | { a: Shape; n?: number }
  | { m: Shape }
  | { o: string }
  | { u: Shape[] };

export interface FieldSpec {
  t: Shape;
  /** Required. */
  r?: 1;
  /** Explanation in Vietnamese, from the game's own types. */
  d?: string;
}

export type Fields = Record<string, FieldSpec>;

interface Catalog {
  /** Game version the catalog was read from. */
  version: string;
  /** Entries of each kind in the base game. */
  counts: Record<string, number>;
  types: Record<string, string>;
  shapes: Record<string, Fields>;
  effects: Record<string, Shape>;
  conditions: Record<string, Shape>;
  modifiers: string[];
  meaning: Record<string, string>;
  example: Record<string, string>;
  values: Record<string, string[]>;
  valueMeaning: Record<string, Record<string, string>>;
  valueLabel: Record<string, string>;
  /** Original (Vietnamese) key → English key. */
  original: Record<string, string>;
}

export const CATALOG = JSON.parse(CATALOG_JSON) as Catalog;

const TWO_PARTS = new Set(Object.keys(CATALOG.types).filter((p) => p.includes('.')));

/** `item.x` → `item`, `bc.khuon.x` → `bc.khuon`. */
export function kindOf(id: string): string {
  const [a, b] = id.split('.');
  return TWO_PARTS.has(`${a}.${b}`) ? `${a}.${b}` : a;
}

export const isKnownKind = (kind: string) => Object.hasOwn(CATALOG.types, kind);
export const fieldsOfKind = (kind: string): Fields => CATALOG.shapes[CATALOG.types[kind]] ?? {};
export const fieldsOf = (shape: string): Fields => CATALOG.shapes[shape] ?? {};

/** A key may also be written with the game's original name. */
export const isOriginalKey = (key: string) => Object.hasOwn(CATALOG.original, key);

const MODIFIERS = new Set(CATALOG.modifiers);
/** Effects that do something on their own; the others adjust the effect they stand next to. */
export const MAIN_EFFECTS = Object.keys(CATALOG.effects).filter((k) => !MODIFIERS.has(k));
export const EFFECT_MODIFIERS = Object.keys(CATALOG.effects).filter((k) => MODIFIERS.has(k));
export const mainEffectOf = (effect: Record<string, unknown>) => Object.keys(effect).find((k) => !MODIFIERS.has(k));

export const isObjectShape = (shape: Shape): shape is { o: string } => typeof shape === 'object' && 'o' in shape;

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** `skill_power` → `Skill power`. */
export const humanize = (key: string) => sentence(key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase());

/** What a field means, in the interface language when the game has a text in it. */
export function helpFor(key: string, field?: FieldSpec): string {
  const english = sentence((CATALOG.meaning[key] ?? '').replace(/^(?:condition \/ )?effects?: /, ''));
  return (getLang() === 'vi' ? field?.d || english : english || field?.d) || '';
}

export type { Text };

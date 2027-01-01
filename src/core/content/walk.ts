import { type Entry, isObject } from '../modFiles';
import { CATALOG, type FieldSpec, type Shape, fieldsOf, fieldsOfKind } from './catalog';

/** Kinds an id may belong to, by the field it stands in. Used to suggest ids and to catch `combat: item.x`. */
const REF_KIND: Record<string, string> = {
  add_item: 'item', remove_item: 'item', rare_drop: 'item', buy: 'item', sell: 'item', produces: 'item', rare_output: 'item', beast_core_item: 'item', product: 'item',
  consumables: 'item', puppet_relic: 'item', combat: 'enemy', ally: 'enemy', reinforcements: 'enemy', creature_template: 'enemy', start_chain: 'chain', fail_chain: 'chain', advance_chain: 'chain',
  goto_encounter: 'ev', encounter: 'ev', learn_a_recipe: 'dp', teach: 'dp', template: 'bc.khuon', map: 'ban_do', lore: 'lore', enemy_family: 'ho_quai', drop_table: 'loot',
  person_template: 'npc', set_items: 'item', needs: 'mo_khoa',
};

/** Same key, other meaning, depending on the structure around it. */
const REF_KIND_IN: Record<string, Record<string, string>> = {
  EnemyDef: { skills: 'chieu' },
  enemy_pack: { id: 'enemy' },
  k_escorts: { id: 'enemy' },
  dp_main_materials: { id: 'item' },
  RoiTocDef: { id: 'item' },
  k_add_item: { id: 'item' },
  AuctionLotDef: { id: 'item' },
  brew_output: { item: 'item' },
  BrewInputDef: { item: 'item' },
  RealmTemplateDef: { type: 'ev', core: 'ev' },
  NpcDef: { enemy: 'enemy' },
  k_advance_chain: { id: 'chain' },
  TalismanPayloadDef: { skills: 'chieu' },
  PuppetPartDef: { skill: 'chieu' },
};

const NOT_A_REF: Record<string, string[]> = { CheckDef: ['encounter'], the_luc_relations: ['needs'] };

export const refKindOf = (shape: string, key: string): string | undefined =>
  REF_KIND_IN[shape]?.[key] ?? (NOT_A_REF[shape]?.includes(key) ? undefined : REF_KIND[key]);

/** The alternative of a union that a value is written as. */
export function pickShape(shape: Shape, value: unknown): Shape {
  if (typeof shape !== 'object' || !('u' in shape)) return shape;
  const fits = (s: Shape): number => {
    if (s === 'any') return 0.5;
    if (Array.isArray(value)) return typeof s === 'object' && 'a' in s ? 2 : 0;
    if (isObject(value)) {
      if (s === 'effect' || s === 'condition') return 1;
      if (typeof s !== 'object') return 0;
      if ('o' in s) return 1 + Object.keys(value).filter((k) => k in fieldsOf(s.o)).length;
      return 'm' in s ? 1 : 0;
    }
    if (typeof s === 'object' && 'e' in s) return s.e.includes(value as string) ? 3 : 0;
    return s === typeof value ? 2 : 0;
  };
  const flat = shape.u.map((s) => pickShape(s, value));
  return flat.reduce((best, s) => (fits(s) > fits(best) ? s : best), flat[0]);
}

export interface Visit {
  /** Called for every object, before its fields. `shape` is the name of the structure, `effect` or `condition`. */
  object?: (value: Entry, shape: string, path: string) => void;
  /** Called for every field of every object. */
  value?: (value: unknown, shape: Shape, key: string, owner: { value: Entry; shape: string }, path: string) => void;
}

/** Walks an entry along its structure. The visitor may change objects in place. */
export function walkEntry(kind: string, entry: Entry, visit: Visit): void {
  walkObject(entry, CATALOG.types[kind] ?? '', fieldsOfKind(kind), '', visit);
}

function walkObject(value: Entry, name: string, fields: Record<string, FieldSpec>, path: string, visit: Visit) {
  visit.object?.(value, name, path);
  for (const key of Object.keys(value)) walkValue(value[key], fields[key]?.t ?? 'any', key, { value, shape: name }, path ? `${path}.${key}` : key, visit);
}

const shapesAsFields = (table: Record<string, Shape>): Record<string, FieldSpec> => Object.fromEntries(Object.entries(table).map(([k, t]) => [k, { t }]));
export const EFFECT_FIELDS = shapesAsFields(CATALOG.effects);
export const CONDITION_FIELDS = shapesAsFields(CATALOG.conditions);
// `if` runs an effect only when a condition holds.
EFFECT_FIELDS.if = { t: { u: ['condition', 'string'] } };
CONDITION_FIELDS.any = { t: { a: 'condition' } };
CONDITION_FIELDS.all = { t: { a: 'condition' } };

export function fieldsOfShape(shape: Shape): { name: string; fields: Record<string, FieldSpec> } | null {
  if (shape === 'effect') return { name: 'effect', fields: EFFECT_FIELDS };
  if (shape === 'condition') return { name: 'condition', fields: CONDITION_FIELDS };
  if (typeof shape === 'object' && 'o' in shape) return { name: shape.o, fields: fieldsOf(shape.o) };
  return null;
}

function walkValue(value: unknown, declared: Shape, key: string, owner: { value: Entry; shape: string }, path: string, visit: Visit) {
  const shape = pickShape(declared, value);
  visit.value?.(value, shape, key, owner, path);
  if (Array.isArray(value)) {
    const inner: Shape = typeof shape === 'object' && 'a' in shape ? shape.a : shape;
    value.forEach((v, i) => walkValue(v, inner, key, owner, `${path}[${i + 1}]`, visit));
    return;
  }
  if (!isObject(value)) return;
  const known = fieldsOfShape(shape);
  if (known) return walkObject(value, known.name, known.fields, path, visit);
  const inner: Shape = typeof shape === 'object' && 'm' in shape ? shape.m : 'any';
  for (const [k, v] of Object.entries(value)) walkValue(v, inner, k, { value, shape: '' }, `${path}.${k}`, visit);
}

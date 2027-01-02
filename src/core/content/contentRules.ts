import { t } from '../i18n';
import { type Entry, hasModPrefix, isObject } from '../modFiles';
import { type Say, type Span, fitSkill } from '../rules/skillRules';
import { applyItemRules } from '../validator/balance';
import { CATALOG, type Shape, isKnownKind, isOriginalKey, kindOf, mainEffectOf } from './catalog';
import { fieldLabel, valueLabel } from './labels';
import { fieldsOfShape, refKindOf, walkEntry } from './walk';

/*
 * What an entry of any kind may look like. The structure (fields, required fields, allowed values) comes from the game's own
 * types in the catalog; the limits below come from the comments in those types and from docs/balance.md of the mod template.
 */

export interface Finding {
  code: string;
  /** The game refuses the entry, and with it all content of the mod. */
  hard: boolean;
  path: string;
  message: string;
}

interface Limit {
  span: Span;
  whole?: boolean;
  /** Outside the limit the number works but is unlike the game's own. */
  soft?: boolean;
}

const REALM: Limit = { span: [0, 5], whole: true };
const CHANCE: Limit = { span: [0, 1] };
const COUNT: Limit = { span: [1, 9999], whole: true };
const POSITIVE: Limit = { span: [0, 1e9] };

/** Number limits by structure and key. Lists of numbers are checked one by one. */
export const LIMITS: Record<string, Record<string, Limit>> = {
  EnemyDef: {
    realm: REALM,
    minor_stage: { span: [0, 3], whole: true },
    actions: { span: [1, 3], whole: true },
    combo: { span: [0, 0.3] },
    body_guard: { span: [0, 0.6] },
    flee: CHANCE,
    agility_stat: POSITIVE,
  },
  enemy_strength_factors: { max_hp: { span: [0.5, 1.5] }, damage: { span: [0.5, 1.5] } },
  enemy_pack: { number: { span: [1, 11], whole: true } },
  EnemySkillDef: { skill_power: { span: [0, 10] }, cooldown: { span: [0, 99], whole: true } },
  ItemDef: { grade_level: { span: [1, 8], whole: true }, realm: REALM, price: POSITIVE, storage: COUNT, draw_weight: POSITIVE, exotic_flame: POSITIVE },
  item_skills: { skill_power: { span: [0.7, 1.4], soft: true } },
  CombatPillDef: { max_hp: CHANCE, in_favor: CHANCE, burst: { span: [1, 9], whole: true }, control: { span: [1, 3], whole: true }, spiritual_power: POSITIVE },
  BreakthroughPillDef: { realm: REALM, max_realm: REALM, rate: CHANCE, grade_up: CHANCE },
  CultivationPillDef: { realm: REALM, years: POSITIVE, cultivation_speed: POSITIVE },
  RefineDef: { realm: { span: [1, 5], whole: true }, years: POSITIVE },
  EncounterDef: { job_level: REALM, weight: POSITIVE, restock_years: POSITIVE, deadline_years: POSITIVE },
  ev_limits: { per_life: COUNT, cooldown_years: POSITIVE },
  Tags: { realm: REALM, base_level: REALM },
  VarSpec: { realm: { span: [-5, 5], whole: true }, nth: { span: [0, 99], whole: true } },
  ChoiceDef: { job_level: REALM, in_stock: CHANCE, stock: COUNT, restock_years: POSITIVE },
  CheckDef: { max_rate: { span: [0.05, 0.95] } },
  ShelfDef: { in_stock: CHANCE, price_factor: { span: [0.1, 10] }, number: { span: [0, 99], whole: true }, grade: { span: [1, 8], whole: true }, realm: { span: [-5, 5], whole: true } },
  LootLineDef: { pick_weight: POSITIVE, grade: { span: [1, 8], whole: true }, realm: { span: [-5, 5], whole: true } },
  AuctionLotDef: { in_stock: CHANCE },
  BountyDef: { deadline: POSITIVE },
  dp_main_materials: { number: COUNT },
  SideMaterialDef: { number: COUNT, grade: { span: [1, 8], whole: true } },
  RecipeDef: { number: COUNT, spirit_stones: POSITIVE },
  TribeDropDef: { rate: CHANCE, realm: REALM },
  NpcDef: { realm: REALM, minor_stage: { span: [0, 3], whole: true }, age: POSITIVE },
  PersonRoleDef: { realm: REALM, cultivator: CHANCE, well_informed: CHANCE, age: POSITIVE },
  RealmTemplateDef: { zone_count: COUNT, day_limit: COUNT, time_ratio: { span: [0.01, 1000] }, tomb_raiders: CHANCE },
  WorldAffairDef: { lasts_years: POSITIVE, cycle_years: POSITIVE, per_century: POSITIVE },
  ChainStep: { delay_years: POSITIVE },
  TheChatDef: { rate: POSITIVE },
  AchievementDef: { points: POSITIVE },
  BrewRecipeDef: { brew_years: { span: [0.1, 1000] } },
  BrewInputDef: { count: COUNT, herb_grade: { span: [1, 8], whole: true } },
  brew_output: { count: COUNT },
  MapAirLookDef: { volume: CHANCE },
};

/** Lists and maps that cannot be empty. */
const NOT_EMPTY = new Set('choices lines steps main_materials inputs versions council_choices unlock_levels insights surname male_names female_names set_items'.split(' '));

/** Structures whose number pairs are coordinates or factors, not [lowest, highest]. */
const NOT_RANGES = /^(MapP|MapS|ban_do|bc_khuon|PlaceSet|Brush|Settle|SeaPoint|MapAir|weather)/;

const show = (value: unknown) => (typeof value === 'string' ? `"${value}"` : JSON.stringify(value));
const listify = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const choicesOf = (entry: Entry): Entry[] =>
  [...listify(entry.choices), ...Object.values(isObject(entry.scenes) ? entry.scenes : {}).flatMap((s) => listify(isObject(s) ? s.choices : undefined))].filter(isObject);

/** Names an effect or text refers to as `{name}`. */
const variableIn = (value: unknown) => (typeof value === 'string' ? /^\{([^{}.]+)\}$/.exec(value)?.[1] : undefined);

/* ------------------------------------------------------------------------------------------------------------------ */
/* Corrections                                                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Moves an entry inside the rules where there is one clear way to do it. `say` hears of each change and decides on it. */
export function fitContent(raw: Entry, kind: string, say: Say, options: { patch?: boolean } = {}): Entry {
  let entry = structuredClone(raw);

  walkEntry(kind, entry, {
    value: (value, shape, key, owner, path) => {
      if (owner.value[key] !== value) return;
      if (typeof shape === 'object' && 'a' in shape && value !== null && !Array.isArray(value) && shape.n === undefined && !isObject(value)) {
        owner.value[key] = [value]; // `element: wood`, which the game's types write as a list
        return;
      }
      const limit = LIMITS[owner.shape]?.[key];
      const fit = (n: unknown) => {
        if (!limit || typeof n !== 'number') return n;
        const next = Math.min(limit.span[1], Math.max(limit.span[0], limit.whole ? Math.round(n) : n));
        return next;
      };
      let next: unknown = Array.isArray(value) ? value.map(fit) : fit(value);
      const isRange =
        Array.isArray(next) && next.length === 2 && next.every((n) => typeof n === 'number') && typeof shape === 'object' && 'a' in shape && shape.n === 2 && !NOT_RANGES.test(owner.shape);
      if (isRange && (next as number[])[0] > (next as number[])[1]) next = [...(next as number[])].reverse();
      if (JSON.stringify(next) === JSON.stringify(value)) return;
      if (say('CONTENT_RANGE', !limit?.soft, `${path}: ${show(value)} thành ${show(next)}.`, `${path}: ${show(value)} becomes ${show(next)}.`)) owner.value[key] = next;
    },
  });

  if (!options.patch) entry = (LOGIC[kind] ?? ((e: Entry) => e))(entry, say);
  return entry;
}

const LOGIC: Record<string, (entry: Entry, say: Say) => Entry> = {
  ev: (entry, say) => {
    const tags = isObject(entry.tags) ? entry.tags : {};
    if (listify(tags.place).includes('secret_realm') && entry.kind !== 'secret_realm' && entry.weight !== 0) {
      if (say('REALM_EVENT_WEIGHT', true, 'sự kiện trong bí cảnh cần weight 0, nếu không nó xuất hiện cả bên ngoài.', 'an event inside a secret realm needs weight 0, otherwise it also appears outside.')) entry.weight = 0;
    }
    for (const key of ['shelves', 'ghost_market', 'auction']) {
      if (entry[key] !== undefined && entry.kind !== 'shop' && say('SHOP_ONLY', true, `${key} chỉ dùng cho cửa hàng, nên kind đổi thành shop.`, `${key} only works in a shop, so kind becomes shop.`)) entry.kind = 'shop';
    }
    if (entry.auction !== undefined && entry.interface !== 'auction' && say('AUCTION_SCREEN', true, 'auction cần interface: auction.', 'auction needs interface: auction.')) entry.interface = 'auction';
    if (entry.restock_years !== undefined && entry.refresh !== 'once') {
      if (say('RESTOCK', false, 'restock_years chỉ có tác dụng cùng refresh: once.', 'restock_years only works with refresh: once.')) delete entry.restock_years;
    }
    if (entry.rotation !== undefined && entry.utility !== true) {
      if (say('ROTATION', true, 'rotation chỉ đi với utility: true.', 'rotation only works with utility: true.')) delete entry.rotation;
    }
    for (const choice of choicesOf(entry)) {
      if (choice.check !== undefined) continue;
      for (const key of ['success', 'partial', 'failure']) {
        if (choice[key] === undefined) continue;
        if (say('CHECK_MISSING', true, `lựa chọn "${String(choice.text ?? '')}" có ${key} nhưng không có phép thử (check).`, `the choice "${String(choice.text ?? '')}" has ${key} but no check.`)) delete choice[key];
      }
    }
    return entry;
  },

  enemy: (entry, say) => {
    if (entry.type === 'cultivator' && entry.tribe !== undefined && entry.creature_race !== 'yeu') {
      if (say('ENEMY_TRIBE', true, 'tribe chỉ dùng cho yêu thú.', 'tribe only works on demon beasts.')) delete entry.tribe;
    }
    if (entry.overlord === true && entry.enemy_rank !== 'boss') {
      if (say('OVERLORD', false, 'overlord chỉ có nghĩa với enemy_rank: boss.', 'overlord only means something with enemy_rank: boss.')) entry.enemy_rank = 'boss';
    }
    const traits = listify(entry.innate_traits);
    if (entry.reinforcements !== undefined && !traits.some((x) => x === 'call_for_help' || x === 'cau_vien')) {
      if (say('REINFORCEMENTS', false, 'reinforcements cần đặc tính call_for_help.', 'reinforcements needs the trait call_for_help.')) entry.innate_traits = [...traits, 'call_for_help'];
    }
    return entry;
  },

  chieu: (entry, say) => {
    // Enemy skills have no grade: only what the game refuses applies, and their cooldown has no upper limit of its own.
    const { cooldown } = entry;
    const fitted = fitSkill(entry, { label: t('chiêu', 'skill'), grade: 7, evil: false }, (code, hard, vi, en) => code !== 'COOLDOWN' && hard && say(code, hard, vi, en));
    if (cooldown !== undefined) fitted.cooldown = cooldown;
    for (const key of ['body', 'treasure_break']) {
      if (fitted[key] === undefined || fitted.skill_type === 'attack') continue;
      if (say('SKILL_KEY', true, `${key} chỉ dùng cho chiêu công.`, `${key} only works on attack skills.`)) delete fitted[key];
    }
    return fitted;
  },

  item: (entry, say) => {
    const gear = entry.type === 'artifact' || entry.type === 'technique';
    if (gear) entry = applyItemRules(entry, say);
    if (isObject(entry.battle_stats) && entry.type !== 'talisman') {
      const stats = { ...entry.battle_stats };
      for (const key of ['skills', 'in_favor', 'control', 'flee']) {
        if (stats[key] === undefined) continue;
        if (say('TALISMAN_ONLY', true, `battle_stats.${key} chỉ dùng cho phù lục.`, `battle_stats.${key} only works on talismans.`)) delete stats[key];
      }
      entry.battle_stats = stats;
    }
    const ONLY_FOR: Record<string, string> = { exotic_flame_style: 'exotic_flame', fusion_skill_name: 'exotic_flame', teach: 'recipe', formations: 'formation_plate', part: 'puppet_part', carries: 'formation_glyph' };
    for (const [key, type] of Object.entries(ONLY_FOR)) {
      if (entry[key] === undefined || entry.type === type) continue;
      if (say('ITEM_KEY', true, `${key} chỉ dùng cho loại ${type}.`, `${key} only works on items of type ${type}.`)) delete entry[key];
    }
    return entry;
  },

  chain: (entry, say) => {
    for (const [name, step] of Object.entries(isObject(entry.steps) ? entry.steps : {})) {
      if (!isObject(step)) continue;
      const places = ['at_place', 'at_place_kind', 'at_event'].filter((key) => step[key] !== undefined);
      for (const key of places.slice(1)) {
        if (say('CHAIN_PLACE', true, `bước ${name}: ${key} không đi cùng ${places[0]}.`, `step ${name}: ${key} cannot stand next to ${places[0]}.`)) delete step[key];
      }
    }
    return entry;
  },
};

/* ------------------------------------------------------------------------------------------------------------------ */
/* Checks                                                                                                              */
/* ------------------------------------------------------------------------------------------------------------------ */

export interface CheckContext {
  modId: string;
  /** Ids the mod itself adds. */
  known: ReadonlySet<string>;
  /** Changes a few fields of an existing entry, so nothing is required. */
  patch?: boolean;
  /** Type of an item the mod adds. */
  itemType?: (id: string) => unknown;
  eventOf?: (id: string) => Entry | undefined;
}

const fitsType = (value: unknown, shape: Shape): boolean => {
  if (shape === 'any' || value === null) return true;
  if (shape === 'string') return typeof value === 'string' || typeof value === 'number';
  // Numbers may come from a variable or a comparison, such as "{dich}", ">= 2" or "+1".
  if (shape === 'number') return typeof value === 'number' || (typeof value === 'string' && /[{<>=+\d-]/.test(value));
  if (shape === 'boolean') return typeof value === 'boolean';
  if (shape === 'effect' || shape === 'condition') return isObject(value);
  if ('e' in shape) return typeof value !== 'object';
  if ('a' in shape) return Array.isArray(value) ? shape.n === undefined || value.length === shape.n : shape.n === undefined;
  if ('u' in shape) return shape.u.some((s) => fitsType(value, s));
  return isObject(value);
};

const shapeName = (shape: Shape): string => {
  if (typeof shape === 'string') {
    return { string: t('chữ', 'text'), number: t('số', 'a number'), boolean: 'true / false', any: '', effect: t('hiệu ứng', 'an effect'), condition: t('điều kiện', 'a condition') }[shape];
  }
  if ('e' in shape) return shape.e.join(', ');
  if ('a' in shape) return shape.n ? t(`danh sách ${shape.n} giá trị`, `a list of ${shape.n} values`) : t('danh sách', 'a list');
  return t('nhóm trường', 'a group of fields');
};

const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

/** Variables that exist without being declared, because the game sets them for this sort of event. */
const ENGINE_DRIVEN = ['incident', 'connections', 'life_event', 'bounty', 'letter', 'fruit_of', 'manor_seat', 'person_role', 'sub_place', 'keeper'];

export function checkContent(entry: Entry, kind: string, ctx: CheckContext): Finding[] {
  const found: Finding[] = [];
  const add = (code: string, hard: boolean, path: string, vi: string, en: string) => found.push({ code, hard, path, message: t(vi, en) });
  if (!isKnownKind(kind)) {
    add('UNKNOWN_KIND', false, 'id', `"${kind}." không phải tiền tố nào trong tài liệu của game.`, `"${kind}." is not a prefix in the game's docs.`);
    return found;
  }

  walkEntry(kind, entry, {
    object: (value, shape, path) => {
      const fields = shape === 'effect' || shape === 'condition' ? fieldsOfShape(shape)!.fields : (CATALOG.shapes[shape] ?? {});
      const at = (key: string) => (path ? `${path}.${key}` : key);
      for (const [key, field] of Object.entries(fields)) {
        if (!field.r || (ctx.patch && path === '')) continue;
        if (shape === 'ChoiceDef' && key === 'text' && value.source !== undefined) continue;
        if (key === 'id' && path === '') continue;
        const empty = NOT_EMPTY.has(key) && value[key] !== undefined && Object.keys(Object(value[key])).length === 0;
        if (Object.keys(value).some((k) => CATALOG.original[k] === key)) continue;
        if (isBlank(value[key]) || empty) add('REQUIRED', true, at(key), `Còn thiếu "${fieldLabel(key)}".`, `"${fieldLabel(key)}" is missing.`);
      }
      if (Object.keys(fields).length === 0) return;
      for (const key of Object.keys(value)) {
        if (key in fields || isOriginalKey(key) || key.startsWith('$') || (ctx.patch && /^\d+$/.test(key))) continue;
        const where = shape === 'effect' ? t('hiệu ứng', 'effect') : shape === 'condition' ? t('điều kiện', 'condition') : t('trường', 'field');
        add('UNKNOWN_FIELD', false, at(key), `Game không có ${where} "${key}".`, `The game has no ${where} "${key}".`);
      }
      if (shape === 'effect' && Object.keys(value).length > 0 && !mainEffectOf(value)) {
        add('EFFECT_EMPTY', false, path, 'Hiệu ứng này chỉ có tùy chọn, chưa có việc để làm.', 'This effect only has options and nothing to do.');
      }
    },
    value: (value, shape, key, owner, path) => {
      if (key === 'id' && owner.value === entry) return;
      if (isBlank(value) || ctx.patch && (value === null || (isObject(value) && '$append' in value))) return;
      if (!fitsType(value, shape)) {
        add('WRONG_TYPE', owner.shape !== 'effect' && owner.shape !== 'condition', path, `"${fieldLabel(key)}" phải là ${shapeName(shape)}.`, `"${fieldLabel(key)}" must be ${shapeName(shape)}.`);
        return;
      }
      const inner = typeof shape === 'object' && 'a' in shape ? shape.a : shape;
      if (typeof inner === 'object' && 'e' in inner) {
        for (const v of listify(value)) {
          if (typeof v === 'object' || inner.e.includes(v as string) || (typeof v === 'string' && v in CATALOG.valueLabel)) continue;
          add('UNKNOWN_VALUE', false, path, `${show(v)} không có trong ${inner.e.join(', ')}.`, `${show(v)} is not one of ${inner.e.join(', ')}.`);
        }
      }
      const want = refKindOf(owner.shape, key);
      for (const ref of listify(value)) {
        if (typeof ref !== 'string' || !/^[a-z_]+\.[a-z0-9_.:]+$/.test(ref)) continue;
        const has = kindOf(ref);
        if (want && isKnownKind(has) && has !== want) {
          add('WRONG_REF', true, path, `"${fieldLabel(key)}" cần id ${want}.…, không phải ${ref}.`, `"${fieldLabel(key)}" needs an id ${want}.…, not ${ref}.`);
        } else if (isKnownKind(has) && hasModPrefix(ref, ctx.modId) && !ctx.known.has(ref)) {
          add('MISSING_REF', true, path, `Mod không có "${ref}".`, `The mod has no "${ref}".`);
        }
      }
    },
  });

  if (!ctx.patch) CHECKS[kind]?.(entry, add, ctx);
  return found;
}

type Add = (code: string, hard: boolean, path: string, vi: string, en: string) => void;

const PRODUCES: Record<string, string[]> = {
  alchemy: ['pill'],
  talisman_making: ['talisman'],
  forging: ['artifact', 'tool', 'storage'],
  formations: ['formation_plate'],
};

const ITEM_NEEDS: Record<string, string> = { recipe: 'teach', storage: 'storage', tool: 'tool', formation_plate: 'formations', formation_glyph: 'carries', beast_egg: 'creature_template', puppet_part: 'part' };

const CHECKS: Record<string, (entry: Entry, add: Add, ctx: CheckContext) => void> = {
  ev: (entry, add) => {
    const scenes = new Set(['start', ...Object.keys(isObject(entry.scenes) ? entry.scenes : {})]);
    const vars = new Set(Object.keys(isObject(entry.vars) ? entry.vars : {}));
    const driven = ENGINE_DRIVEN.some((key) => entry[key] !== undefined) || (isObject(entry.tags) && listify(entry.tags.place).includes('secret_realm'));
    walkEntry('ev', entry, {
      value: (value, _shape, key, owner, path) => {
        if (owner.shape !== 'effect') return;
        if (key === 'goto_scene' && typeof value === 'string' && !scenes.has(value)) {
          add('MISSING_SCENE', true, path, `Không có cảnh "${value}".`, `There is no scene "${value}".`);
        }
        const ref = key === 'combat' || key === 'add_item' || key === 'rare_drop' || key === 'remove_item' ? variableIn(isObject(value) ? value.id : value) : undefined;
        if (ref && !vars.has(ref) && !driven) {
          add('MISSING_VAR', true, path, `Biến {${ref}} chưa khai báo trong "Biến".`, `The variable {${ref}} is not declared under "Vars".`);
        }
      },
    });
    for (const choice of choicesOf(entry)) {
      if (choice.check !== undefined && choice.success === undefined && choice.failure === undefined) {
        add('CHECK_RESULT', true, 'choices', `Lựa chọn "${String(choice.text ?? '')}" có phép thử nhưng chưa có kết quả.`, `The choice "${String(choice.text ?? '')}" has a check but no result.`);
      }
    }
  },

  item: (entry, add) => {
    const gear = entry.type === 'artifact' || entry.type === 'technique';
    if (entry.grade_level === undefined) add('REQUIRED', true, 'grade_level', 'Mọi vật phẩm cần phẩm (grade_level) từ 1 đến 8.', 'Every item needs a grade_level from 1 to 8.');
    if (entry.grade_level === 8 && isBlank(entry.hint)) add('REQUIRED', true, 'hint', 'Vật phẩm bậc 8 cần gợi ý (hint).', 'A grade 8 item needs a hint.');
    if (gear && isBlank(entry.shape)) add('REQUIRED', true, 'shape', 'Pháp khí và công pháp cần hình (shape).', 'Artifacts and techniques need a shape.');
    const need = ITEM_NEEDS[String(entry.type)];
    if (need && isBlank(entry[need])) {
      const type = valueLabel('type', String(entry.type));
      add('REQUIRED', true, need, `Loại "${type}" cần trường "${fieldLabel(need)}".`, `An item of type "${type}" needs "${fieldLabel(need)}".`);
    }
    if (!gear && (entry.skills !== undefined || entry.passives !== undefined)) {
      add('ITEM_KEY', false, 'skills', 'Chỉ pháp khí và công pháp đặt lên kinh mạch, nên skills và passives ở đây không có tác dụng.', 'Only artifacts and techniques go on the meridians, so skills and passives do nothing here.');
    }
  },

  dp: (entry, add, ctx) => {
    const type = typeof entry.produces === 'string' ? ctx.itemType?.(entry.produces) : undefined;
    const allowed = PRODUCES[String(entry.profession)];
    if (typeof type === 'string' && allowed && !allowed.includes(type)) {
      const names = allowed.map((x) => valueLabel('type', x)).join(', ');
      add('RECIPE_OUTPUT', true, 'produces', `Nghề này chỉ làm ra: ${names}.`, `This profession only makes: ${names}.`);
    }
  },

  chain: (entry, add) => {
    for (const [name, step] of Object.entries(isObject(entry.steps) ? entry.steps : {})) {
      if (!/^\d+[a-z]?$/.test(name)) add('CHAIN_STEP', true, `steps.${name}`, `Bước "${name}" phải tên là 1, 2, 3, 4a, 4b…`, `Step "${name}" must be named 1, 2, 3, 4a, 4b…`);
      if (!isObject(step)) add('CHAIN_STEP', true, `steps.${name}`, 'Bước chưa có nội dung.', 'The step is empty.');
    }
  },

  'bc.khuon': (entry, add, ctx) => {
    const entrance = typeof entry.type === 'string' ? ctx.eventOf?.(entry.type) : undefined;
    if (entrance && entrance.kind !== 'secret_realm') {
      add('REALM_ENTRANCE', true, 'type', 'Sự kiện dẫn vào bí cảnh phải có kind: secret_realm.', 'The entrance event must have kind: secret_realm.');
    }
  },
};

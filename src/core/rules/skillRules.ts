import type { SkillEffect } from '../types';
import { type Text, t } from '../i18n';

/*
 * What a battle skill, its effects and the traits of an item may be. Two sources:
 *  - hard rules: the game refuses the content otherwise (docs/modding/content.md of the mod template);
 *  - usual ranges: the lowest and highest numbers of the skills and traits in the 1,200 techniques and artifacts of game
 *    version 0.3.7e. The game does not check these, but a number outside them makes an item unlike any other.
 *
 * Every rule is written once, as a correction. Checking a mod runs the corrections and lists what they would change.
 */

export type Loose = Record<string, unknown>;
export type Span = readonly [min: number, max: number];

/** Called for each broken rule. The correction is made when it returns true. */
export type Say = (code: string, hard: boolean, vi: string, en: string) => boolean;

export interface SkillContext {
  /** Where the skill stands in messages. */
  label: string;
  grade: number;
  evil: boolean;
  /** A set's combo skill has no cooldown and no item around it. */
  combo?: boolean;
}

export const isLoose = (value: unknown): value is Loose =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

export interface EffectRule {
  kind: string;
  label: Text;
  /** Works against the enemy, so it only fits attack and control skills. */
  harm: boolean;
  turns: Span;
  /** Null when the game gives the effect no strength. */
  ratio: Span | null;
  chance: Span;
  /** Usual numbers: turns, ratio, chance. */
  usual: readonly [turns: number, ratio: number, chance: number];
  /** May place several stacks at once (`stacks`). */
  stacks?: boolean;
  /** May take or remove two effects (`count`). */
  count?: boolean;
  /** May go to the whole side (`scope: allies`). */
  allies?: boolean;
}

const ALWAYS: Span = [1, 1];

export const EFFECT_RULES: EffectRule[] = [
  { kind: 'bleed', label: { vi: 'bleed (Xuất Huyết)', en: 'bleed' }, harm: true, turns: [2, 3], ratio: [0.1, 0.45], chance: [0.25, 0.7], usual: [2, 0.2, 0.6], stacks: true },
  { kind: 'burn', label: { vi: 'burn (Thiêu Đốt)', en: 'burn' }, harm: true, turns: [1, 3], ratio: [0.1, 0.45], chance: [0.4, 0.75], usual: [2, 0.2, 0.5], stacks: true },
  { kind: 'poison', label: { vi: 'poison (Trúng Độc)', en: 'poison' }, harm: true, turns: [2, 3], ratio: [0.1, 0.45], chance: [0.4, 0.85], usual: [3, 0.2, 0.6], stacks: true },
  { kind: 'chill', label: { vi: 'chill (Hàn Khí, địch đánh yếu đi, 3 tầng thì đóng băng)', en: 'chill (the enemy hits weaker, 3 stacks freeze it)' }, harm: true, turns: [2, 3], ratio: [0.08, 0.16], chance: [0.4, 0.85], usual: [2, 0.1, 0.5], stacks: true },
  { kind: 'sunder', label: { vi: 'sunder (Phá Giáp)', en: 'sunder (armor break)' }, harm: true, turns: [2, 3], ratio: [0.1, 0.15], chance: [0.4, 0.75], usual: [2, 0.1, 0.5], stacks: true },
  { kind: 'decay', label: { vi: 'decay (Tuyệt Hồi, giảm hồi phục)', en: 'decay (reduces healing)' }, harm: true, turns: [2, 3], ratio: [0.2, 0.3], chance: [0.4, 0.75], usual: [2, 0.25, 0.6], stacks: true },
  { kind: 'shieldBreak', label: { vi: 'shieldBreak (Phá Thuẫn)', en: 'shieldBreak (tears shields)' }, harm: true, turns: [2, 2], ratio: [0.3, 0.5], chance: [0.5, 0.75], usual: [2, 0.4, 0.6] },
  { kind: 'illuminated', label: { vi: 'illuminated (Chiếu Rọi, địch không nhận thêm hiệu ứng tốt)', en: 'illuminated (the enemy gains no new buffs)' }, harm: true, turns: [2, 2], ratio: null, chance: [0.6, 0.65], usual: [2, 0, 0.6] },
  { kind: 'slow', label: { vi: 'slow (Chậm Chiêu)', en: 'slow (delays skills)' }, harm: true, turns: [1, 1], ratio: null, chance: [0.4, 0.75], usual: [1, 0, 0.5] },
  { kind: 'steal', label: { vi: 'steal (Đoạt Linh, cướp hiệu ứng tốt)', en: 'steal (takes a buff)' }, harm: true, turns: [1, 1], ratio: null, chance: [0.4, 0.7], usual: [1, 0, 0.6], count: true },
  { kind: 'mark', label: { vi: 'mark (đặt Ấn ký)', en: 'mark (places a mark)' }, harm: true, turns: [2, 3], ratio: [0.2, 0.5], chance: [0.35, 0.75], usual: [2, 0.3, 0.7] },
  { kind: 'detonate', label: { vi: 'detonate (Dẫn Bạo)', en: 'detonate' }, harm: true, turns: [1, 1], ratio: [0.6, 1], chance: [0.85, 1], usual: [1, 0.8, 1] },
  { kind: 'afterimage', label: { vi: 'afterimage (Tàn Ảnh)', en: 'afterimage (Lingering Echo)' }, harm: false, turns: [1, 1], ratio: [0.3, 0.5], chance: ALWAYS, usual: [1, 0.3, 1] },
  { kind: 'regen', label: { vi: 'regen (Hồi Xuân, hồi mỗi lượt)', en: 'regen (heals each turn)' }, harm: false, turns: [2, 3], ratio: [0.2, 0.3], chance: ALWAYS, usual: [2, 0.2, 1], allies: true },
  { kind: 'endure', label: { vi: 'endure (Bất Khuất, tăng hộ thể)', en: 'endure (raises body guard, survives a deadly hit)' }, harm: false, turns: [2, 2], ratio: [0.05, 0.3], chance: ALWAYS, usual: [2, 0.25, 1], allies: true },
  { kind: 'empower', label: { vi: 'empower (Cường Hóa quyền cước)', en: 'empower (stronger fists)' }, harm: false, turns: [2, 2], ratio: [0.15, 0.3], chance: ALWAYS, usual: [2, 0.3, 1], allies: true },
  { kind: 'charge', label: { vi: 'charge (Tụ Thế, chiêu sau mạnh hơn)', en: 'charge (the next skill hits harder)' }, harm: false, turns: [2, 2], ratio: [0.3, 0.5], chance: ALWAYS, usual: [2, 0.35, 1] },
  { kind: 'reflect', label: { vi: 'reflect (Phản Đòn)', en: 'reflect (returns damage)' }, harm: false, turns: [2, 3], ratio: [0.12, 0.3], chance: ALWAYS, usual: [2, 0.25, 1] },
  { kind: 'cleanse', label: { vi: 'cleanse (Tịnh Hóa, gỡ hiệu ứng xấu)', en: 'cleanse (removes harmful effects)' }, harm: false, turns: [1, 1], ratio: null, chance: ALWAYS, usual: [1, 0, 1], count: true, allies: true },
  { kind: 'haste', label: { vi: 'haste (Ngự Phong)', en: 'haste (speeds up skills)' }, harm: false, turns: [1, 2], ratio: null, chance: ALWAYS, usual: [1, 0, 1], allies: true },
  { kind: 'righteous', label: { vi: 'righteous (Chính Khí)', en: 'righteous (Righteous Qi)' }, harm: false, turns: [3, 3], ratio: null, chance: ALWAYS, usual: [3, 0, 1], allies: true },
];

const RULE_OF = new Map(EFFECT_RULES.map((rule) => [rule.kind, rule]));
export const effectRule = (kind: unknown): EffectRule | undefined => RULE_OF.get(String(kind));

/** Kinds of older versions of this app that the game does not know. */
export const UNKNOWN_EFFECTS = ['stun', 'shield'];

export const effectHasRatio = (kind: string) => effectRule(kind)?.ratio !== null;

/** A skill carries at most two effects in the game's items. */
export const MAX_EFFECTS = 2;

/** Highest `ratio` the game accepts for `reflect`. */
export const REFLECT_RATIO_MAX = 0.5;

/** Highest `heal` of `endure` (`ENDURE_HEAL_MAX`). */
export const ENDURE_HEAL_MAX = 0.5;

/** Statuses the game lets `detonate` burst. */
export const DETONATE_STATUSES = ['bleed', 'burn', 'poison'] as const;

/** Effects that accept `kinds`, with the statuses each may name. The game drops an item that breaks this. */
export const EFFECT_STATUSES: Record<string, readonly string[]> = {
  detonate: DETONATE_STATUSES,
  steal: ['empower', 'regen', 'endure', 'afterimage', 'charge', 'righteous'],
};

/** Effects whose `turns` the game fixes. Any other number makes it drop the content. */
export const FIXED_EFFECT_TURNS: Record<string, number> = { afterimage: 1 };

/** English name, original name and label of each combat mark. */
const MARK_NAMES: Array<[string, string, string]> = [
  ['thunder', 'loi_an', 'Lôi ấn'],
  ['soul', 'hon_an', 'Hồn ấn'],
  ['blood', 'huyet_an', 'Huyết ấn'],
  ['sword', 'kiem_manh', 'Kiếm ấn'],
  ['charm', 'mi_an', 'Mị ấn'],
  ['damp', 'am', 'Ẩm ấn'],
  ['bell', 'chung_an', 'Chung ấn'],
  ['soul_suppressing', 'tran_phach', 'Trấn phách'],
  ['peach_talisman', 'dao_phu', 'Đào phù'],
  ['metal_talisman', 'kim_phu', 'Kim phù'],
  ['wood_talisman', 'moc_phu', 'Mộc phù'],
  ['water_talisman', 'thuy_phu', 'Thủy phù'],
  ['jade_talisman', 'ngoc_phu', 'Ngọc phù'],
  ['star_talisman', 'tinh_phu', 'Tinh phù'],
  ['carved_seal', 'carved_seal', 'Khắc ấn'],
];
export const MARKS = MARK_NAMES.map(([value, , vi]) => ({ value, label: { vi: `${vi} (${value})`, en: value } }));
const KNOWN_MARKS = new Set(MARK_NAMES.flatMap(([en, original]) => [en, original]));

/** Values of `targetMark` that name no single mark. `phu` is the original name of `talisman`. */
const MARK_GROUPS = ['any', 'talisman', 'phu'];

/** Marks the game has no name for: the effect brings it along as `markName`. */
const NAMED_BY_EFFECT: Record<string, string> = { carved_seal: 'Khắc ấn' };

/** A mark effect placing another mark. */
export function withMark(effect: SkillEffect, mark: string): SkillEffect {
  const { markName: _, ...rest } = effect;
  return { ...rest, mark, ...(NAMED_BY_EFFECT[mark] ? { markName: NAMED_BY_EFFECT[mark] } : {}) };
}

/** An effect with the numbers usual in the game's items. */
export function newEffect(kind: string): SkillEffect {
  const rule = effectRule(kind);
  if (!rule) return { kind };
  const [turns, ratio, chance] = rule.usual;
  return {
    kind,
    turns,
    ...(rule.ratio ? { ratio } : {}),
    chance,
    ...(kind === 'detonate' ? { kinds: ['bleed'] } : {}),
    ...(kind === 'mark' ? { mark: 'thunder' } : {}),
  };
}

// ---------------------------------------------------------------------------
// Special skill keys
// ---------------------------------------------------------------------------

/** Skill keys edited as "special rules" of the skill. */
export const SPECIAL_KEYS = [
  'pierce',
  'devour',
  'markTriggers',
  'consume',
  'bonusIf',
  'first',
  'shieldTurns',
  'demonize',
  'blood_essence_cost',
  'blood_sacrifice',
  'edict',
  'command',
  'capture',
] as const;
export type SpecialKey = (typeof SPECIAL_KEYS)[number];

/** Special keys that also make sense on the combo skill of a set. */
export const COMBO_SPECIAL_KEYS: SpecialKey[] = ['pierce', 'devour', 'markTriggers', 'shieldTurns'];

const HITS = ['attack', 'crowd_control'];

/** Skill types each key works with. Keys not listed fit every type. */
export const SPECIAL_TYPES: Partial<Record<SpecialKey, string[]>> = {
  pierce: HITS,
  devour: ['attack'],
  markTriggers: HITS,
  consume: ['attack'],
  shieldTurns: ['defense'],
  blood_essence_cost: HITS,
  blood_sacrifice: HITS,
  edict: HITS,
};

export const COMMANDS: Record<string, { type: string; label: Text }> = {
  joint_strike: { type: 'attack', label: { vi: 'joint_strike (Hợp Kích: mỗi đệ đánh theo)', en: 'joint_strike (every familiar strikes too)' } },
  guard: { type: 'defense', label: { vi: 'guard (Thúc: đệ mạnh thêm)', en: 'guard (familiars grow stronger)' } },
  offer: { type: 'healing', label: { vi: 'offer (Hiến: đệ hiến khí huyết)', en: 'offer (a familiar gives its vitality)' } },
};

export const EDICT_RULES: Array<{ value: string; label: Text }> = [
  { value: 'no_heal', label: { vi: 'no_heal (Cấm hồi)', en: 'no_heal' } },
  { value: 'no_shield', label: { vi: 'no_shield (Cấm thuẫn)', en: 'no_shield' } },
  { value: 'no_evil', label: { vi: 'no_evil (Cấm tà)', en: 'no_evil' } },
];

export const CONSUME_STATUSES = ['chill', 'decay', 'sunder', 'bleed', 'righteous'];

/** Usual numbers of skill keys, by the lowest and highest value in the game's items. */
export const SKILL_SPANS = {
  charge: [3, 5],
  burn: [10, 20],
  pierce: [0.1, 0.4],
  shieldTurns: [1, 3],
  bloodEssence: [10, 20],
  controlTurns: [1, 2],
  consumeRatio: [0.15, 0.35],
  righteousRatio: [0.05, 0.15],
  bleedMin: [2, 5],
  bleedHpPct: [0.02, 0.04],
  frozen: [1, 1.5],
  markTriggerRatio: [0.2, 0.5],
  markTriggerChance: [0.35, 1],
  edictTurns: [2, 3],
  hpBelow: [0.3, 0.5],
  perAdd: [0.03, 0.15],
  perMax: [1, 4],
} satisfies Record<string, Span>;

export const controlChanceSpan = (scope: unknown): Span => (scope === 'all' || scope === 'spread' ? [0.5, 0.85] : [0.5, 0.8]);

/** Longest cooldown of the game's skills at a grade. */
export const cooldownLimit = (grade: number) => (grade <= 3 ? 1 : grade <= 5 ? 3 : 4);

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

type ConditionInput = 'status' | 'mark' | 'hp' | 'race' | 'flag' | 'count' | 'any';

export interface ConditionRule {
  key: string;
  label: Text;
  input: ConditionInput;
  span?: Span;
  /** Only read by traits. */
  traitOnly?: boolean;
  /** Only works with this event. */
  on?: string;
}

export const CONDITIONS: ConditionRule[] = [
  { key: 'targetStatus', label: { vi: 'mục tiêu đang có hiệu ứng', en: 'the target has a status' }, input: 'status' },
  { key: 'targetMark', label: { vi: 'mục tiêu đang bị đặt ấn', en: 'the target has a mark' }, input: 'mark' },
  { key: 'targetHpBelow', label: { vi: 'mục tiêu còn dưới % khí huyết', en: 'the target is below a share of its vitality' }, input: 'hp' },
  { key: 'targetControlled', label: { vi: 'mục tiêu đang bị khống chế', en: 'the target is held' }, input: 'flag' },
  { key: 'targetHeld', label: { vi: 'mục tiêu đang hoặc vừa bị khống chế, hoặc bị làm chậm', en: 'the target is or was just held, chilled or slowed' }, input: 'flag' },
  { key: 'targetFrozen', label: { vi: 'mục tiêu đang đóng băng', en: 'the target is frozen' }, input: 'flag' },
  { key: 'targetNoShield', label: { vi: 'mục tiêu không còn hộ thuẫn', en: 'the target has no shield' }, input: 'flag' },
  { key: 'targetShield', label: { vi: 'mục tiêu còn hộ thuẫn', en: 'the target has a shield' }, input: 'flag' },
  { key: 'targetRace', label: { vi: 'mục tiêu thuộc chủng tộc', en: 'the target is of a race' }, input: 'race' },
  { key: 'targetEvil', label: { vi: 'mục tiêu là kẻ tà', en: 'the target is evil' }, input: 'flag' },
  { key: 'selfStatus', label: { vi: 'bản thân đang có hiệu ứng', en: 'you have a status' }, input: 'status' },
  { key: 'selfHpBelow', label: { vi: 'bản thân còn dưới % khí huyết', en: 'you are below a share of your vitality' }, input: 'hp' },
  { key: 'selfShield', label: { vi: 'bản thân còn hộ thuẫn', en: 'you have a shield' }, input: 'flag' },
  { key: 'selfSword', label: { vi: 'bản thân có từ N Kiếm thế', en: 'you have at least N Sword Momentum' }, input: 'count', span: [1, 4] },
  { key: 'ownEdict', label: { vi: 'phe mình đang có giới ngôn', en: 'your side has an edict' }, input: 'flag' },
  { key: 'ownFormation', label: { vi: 'phe mình đang bày trận', en: 'your side has a formation' }, input: 'any' },
  { key: 'ownFormations', label: { vi: 'phe mình đang bày từ N trận', en: 'your side has at least N formations' }, input: 'count', span: [1, 3] },
  { key: 'targetDebuffs', label: { vi: 'mục tiêu chịu từ N loại hiệu ứng xấu', en: 'the target has at least N kinds of harmful effects' }, input: 'count', span: [2, 5] },
  { key: 'targetSlowed', label: { vi: 'mục tiêu đang bị Chậm Chiêu', en: 'the target is slowed' }, input: 'flag', traitOnly: true },
  { key: 'fastest', label: { vi: 'thân pháp cao hơn mọi kẻ địch', en: 'you are faster than every enemy' }, input: 'flag', traitOnly: true },
  { key: 'selfGuardUp', label: { vi: 'bản thân đang có Bất Khuất tăng hộ thể', en: 'your body guard is raised by endure' }, input: 'flag' },
  { key: 'foeFrozen', label: { vi: 'có kẻ địch đang đóng băng', en: 'an enemy is frozen' }, input: 'flag', traitOnly: true },
  { key: 'nthTalisman', label: { vi: 'đây là tờ phù thứ N dùng trong lượt', en: 'this is the Nth talisman of the turn' }, input: 'count', span: [2, 5], traitOnly: true, on: 'talisman' },
];
const CONDITION_OF = new Map(CONDITIONS.map((c) => [c.key, c]));
export const conditionRule = (key: string) => CONDITION_OF.get(key);

/** The game has no English name for humans. */
export const RACES: Array<{ value: string; original?: string; label: Text }> = [
  { value: 'nhan', label: { vi: 'Nhân (nhan)', en: 'human (nhan)' } },
  { value: 'demon_beast', original: 'yeu', label: { vi: 'Yêu (demon_beast)', en: 'demon beast' } },
  { value: 'devil', original: 'ma', label: { vi: 'Ma (devil)', en: 'devil' } },
  { value: 'ghost', original: 'quy', label: { vi: 'Quỷ (ghost)', en: 'ghost' } },
  { value: 'corpse', original: 'thi', label: { vi: 'Thi (corpse)', en: 'corpse' } },
];
const raceOf = (name: unknown) => RACES.find((race) => race.value === name || race.original === name);
/** The name this app writes for a race, whichever of its names was used. */
export const raceValue = (name: unknown) => raceOf(name)?.value ?? String(name);

export const CONDITION_STATUSES = EFFECT_RULES.map((rule) => rule.kind).filter((k) => !['steal', 'cleanse', 'detonate', 'mark', 'haste'].includes(k));
const KNOWN_STATUSES = new Set(EFFECT_RULES.map((rule) => rule.kind));

export function newCondition(key: string): Loose {
  const rule = conditionRule(key);
  if (!rule) return {};
  const value = { status: 'bleed', mark: 'any', hp: 0.4, race: ['devil', 'ghost', 'corpse'], flag: true, count: rule.span?.[0] ?? 1, any: 'any' }[rule.input];
  return { [key]: value };
}

/** Part of the skill a `bonusIf` raises, with the usual size of the bonus. */
export const BONUS_TARGETS: Record<string, { types: string[]; add: Span; label: Text }> = {
  uy: { types: [...HITS, 'defense'], add: [0.15, 0.5], label: { vi: 'uy lực (sát thương hoặc thuẫn)', en: 'power (damage or shield)' } },
  heal: { types: ['healing'], add: [0.25, 1], label: { vi: 'lượng hồi', en: 'healing' } },
  control: { types: ['crowd_control'], add: [0.15, 0.6], label: { vi: 'tỉ lệ khống chế', en: 'chance to hold' } },
  turns: { types: ['crowd_control'], add: [1, 1], label: { vi: 'số lượt khống chế', en: 'turns held' } },
  stacks: { types: HITS, add: [1, 2], label: { vi: 'số tầng hiệu ứng xấu', en: 'stacks of harmful effects' } },
};
export const BONUS_PER = ['talismans', 'formations', 'edicts'];
export const defaultBonusTarget = (skillType: string) => (skillType === 'healing' ? 'heal' : 'uy');

export function newBonus(skillType: string): Loose {
  const to = defaultBonusTarget(skillType);
  return { when: newCondition('targetHpBelow'), ...(to === 'uy' ? {} : { to }), add: to === 'uy' ? 0.3 : 0.4 };
}

/** First value written when a special key is switched on. */
export function newSpecial(key: SpecialKey, skillType: string): unknown {
  switch (key) {
    case 'pierce':
      return 0.3;
    case 'markTriggers':
      return [{ mark: 'thunder', ratio: 0.4, chance: 1 }];
    case 'consume':
      return { status: 'chill', ratio: 0.25 };
    case 'bonusIf':
      return newBonus(skillType);
    case 'shieldTurns':
      return 2;
    case 'blood_essence_cost':
      return 15;
    case 'edict':
      return { rules: ['no_heal'], turns: 2 };
    case 'command':
      return Object.keys(COMMANDS).find((c) => COMMANDS[c].type === skillType);
    default:
      return true;
  }
}

export const specialFits = (key: SpecialKey, skillType: string) =>
  key === 'command' ? Object.values(COMMANDS).some((c) => c.type === skillType) : (SPECIAL_TYPES[key]?.includes(skillType) ?? true);

/** Whether an effect goes with a skill type. Every effect may stand in a trait (null). */
export function effectFits(kind: string, skillType: string | null): boolean {
  if (skillType === null || !effectRule(kind)?.harm) return true;
  return (kind === 'detonate' ? ['attack'] : HITS).includes(skillType);
}

/** Usual `ratio` of an effect, or null when it takes none. */
export function effectRatioSpan(effect: Loose): Span | null {
  const span = effectRule(effect.kind)?.ratio ?? null;
  return span && effect.kind === 'regen' && effect.scope === 'allies' ? [span[0], 0.4] : span;
}

// ---------------------------------------------------------------------------
// Corrections
// ---------------------------------------------------------------------------

/** Moves `obj[key]` into a range. Values left out keep the game's default. */
function clampKey(obj: Loose, key: string, [min, max]: Span, say: Say, code: string, label: string, options: { hard?: boolean; whole?: boolean } = {}): void {
  if (obj[key] === undefined) return;
  const raw = Number(obj[key]);
  let next = Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : min;
  if (options.whole) next = Math.round(next);
  if (Math.abs(raw - next) < 1e-9 && typeof obj[key] === 'number') return;
  const shown = String(obj[key]);
  const range = min === max ? String(min) : t(`${min} đến ${max}`, `${min} to ${max}`);
  if (say(code, options.hard ?? false, `${label}: ${key} ${shown}, mức đúng là ${range}.`, `${label}: ${key} is ${shown}, it should be ${range}.`)) obj[key] = round3(next);
}

function dropKey(obj: Loose, key: string, say: Say, code: string, hard: boolean, vi: string, en: string): void {
  if (key in obj && say(code, hard, vi, en)) delete obj[key];
}

/** Clamps to what the game accepts, then to what its items use. */
function clampBoth(obj: Loose, key: string, hard: Span, usual: Span, say: Say, code: string, label: string, whole = false): void {
  const n = Number(obj[key]);
  if (obj[key] !== undefined && (!(n >= hard[0] - 1e-9) || n > hard[1] + 1e-9)) clampKey(obj, key, usual, say, code, label, { hard: true, whole });
  else clampKey(obj, key, usual, say, code, label, { whole });
}

/** A number above 0. */
const ABOVE_0 = 1e-6;

function fitKinds(effect: Loose, say: Say, label: string): void {
  if (effect.kinds === undefined) return;
  const allowed = EFFECT_STATUSES[String(effect.kind)];
  const kinds = (Array.isArray(effect.kinds) ? effect.kinds : [effect.kinds]).map(String);
  if (!allowed) {
    dropKey(effect, 'kinds', say, 'EFFECT_KINDS', true, `${label}: hiệu ứng này không dùng được kinds.`, `${label}: this effect cannot have kinds.`);
    return;
  }
  const kept = [...new Set(kinds)].filter((k) => allowed.includes(k));
  if (kept.length === kinds.length && kept.length > 0) return;
  const list = allowed.join(', ');
  if (say('EFFECT_KINDS', true, `${label}: kinds "${kinds.join(', ')}", chỉ dùng ${list}, không lặp.`, `${label}: kinds is "${kinds.join(', ')}"; use only ${list}, each once.`)) {
    effect.kinds = kept.length > 0 ? kept : [allowed[0]];
  }
}

/** Corrects one effect. Null means the skill should lose it. */
export function fitEffect(raw: Loose, skillType: string | null, say: Say, where: string): Loose | null {
  const kind = String(raw.kind ?? '');
  const rule = effectRule(kind);
  const label = `${where} ${kind}`.trim();
  if (!rule) {
    // Later versions of the game may add kinds. Only the ones known to be wrong are removed.
    if (kind && !UNKNOWN_EFFECTS.includes(kind)) return raw;
    return say('EFFECT_KIND', true, `${label}: game không có hiệu ứng này.`, `${label}: the game has no such effect.`) ? null : raw;
  }
  if (!effectFits(kind, skillType)) {
    if (say('EFFECT_SKILL_TYPE', false, `${label}: hiệu ứng hại địch không đi với chiêu ${String(skillType)}.`, `${label}: an effect against the enemy does not fit a ${String(skillType)} skill.`)) return null;
  }

  const effect = { ...raw };
  const [turns, , chance] = rule.usual;
  const fixedTurns = FIXED_EFFECT_TURNS[kind];
  if (fixedTurns !== undefined) clampKey(effect, 'turns', [fixedTurns, fixedTurns], say, 'EFFECT_TURNS', label, { hard: true, whole: true });
  else clampBoth(effect, 'turns', [1, 99], rule.turns, say, 'EFFECT_TURNS', label, true);
  if (effect.turns === undefined && rule.turns[0] > 1 && say('EFFECT_TURNS', false, `${label}: thiếu turns.`, `${label}: turns is missing.`)) effect.turns = turns;

  if (rule.ratio === null) {
    dropKey(effect, 'ratio', say, 'EFFECT_OPTION', false, `${label}: hiệu ứng này không có ratio.`, `${label}: this effect has no ratio.`);
  } else if (kind === 'endure' && effect.heal !== undefined && Number(effect.ratio) === 0) {
    // Rebirth: 0 is allowed together with `heal`.
  } else {
    const span = effectRatioSpan(effect)!;
    const top = kind === 'reflect' ? REFLECT_RATIO_MAX : 1;
    clampBoth(effect, 'ratio', [ABOVE_0, top], span, say, kind === 'reflect' && Number(effect.ratio) > top ? 'REFLECT_RATIO' : 'EFFECT_RATIO', label);
  }
  if (skillType === null) clampKey(effect, 'chance', [0.01, 1], say, 'EFFECT_CHANCE', label, { hard: true });
  else clampBoth(effect, 'chance', [ABOVE_0, 1], rule.chance, say, 'EFFECT_CHANCE', label);
  if (effect.chance === undefined && skillType !== null && rule.harm && chance < 1 && say('EFFECT_CHANCE', false, `${label}: thiếu chance.`, `${label}: chance is missing.`)) effect.chance = chance;

  if (effect.stacks !== undefined) {
    if (!rule.stacks) dropKey(effect, 'stacks', say, 'EFFECT_OPTION', true, `${label}: hiệu ứng này không dùng được stacks.`, `${label}: this effect cannot have stacks.`);
    else clampBoth(effect, 'stacks', [2, 3], [2, 2], say, 'EFFECT_OPTION', label, true);
  }
  if (effect.count !== undefined) {
    if (!rule.count) dropKey(effect, 'count', say, 'EFFECT_OPTION', false, `${label}: hiệu ứng này không dùng count.`, `${label}: this effect has no count.`);
    else clampKey(effect, 'count', [1, 2], say, 'EFFECT_OPTION', label, { whole: true });
  }
  if (effect.scope !== undefined && effect.scope !== 'self' && !(effect.scope === 'allies' && rule.allies)) {
    dropKey(
      effect,
      'scope',
      say,
      kind === 'reflect' ? 'REFLECT_SCOPE' : 'EFFECT_OPTION',
      kind === 'reflect',
      `${label}: không dùng được với scope: ${String(effect.scope)}.`,
      `${label}: does not work with scope: ${String(effect.scope)}.`,
    );
  }
  for (const key of ['whileShield', 'fullHit']) {
    if (kind !== 'reflect') dropKey(effect, key, say, 'EFFECT_OPTION', false, `${label}: chỉ reflect có ${key}.`, `${label}: only reflect has ${key}.`);
  }
  if (effect.whileShield && effect.fullHit) {
    dropKey(effect, 'fullHit', say, 'EFFECT_OPTION', true, `${label}: whileShield và fullHit không đi cùng nhau.`, `${label}: whileShield and fullHit exclude each other.`);
  }
  if (effect.heal !== undefined) {
    if (kind !== 'endure') dropKey(effect, 'heal', say, 'EFFECT_OPTION', false, `${label}: chỉ endure có heal.`, `${label}: only endure has heal.`);
    else clampKey(effect, 'heal', [0.05, ENDURE_HEAL_MAX], say, 'EFFECT_OPTION', label, { hard: true });
  }
  if (kind === 'mark' && !KNOWN_MARKS.has(String(effect.mark)) && !(effect.mark && effect.markName) && say('EFFECT_MARK', true, `${label}: "${String(effect.mark ?? '')}" không phải ấn của game.`, `${label}: "${String(effect.mark ?? '')}" is not a mark of the game.`)) {
    effect.mark = 'thunder';
  }
  if (kind !== 'mark') dropKey(effect, 'mark', say, 'EFFECT_OPTION', false, `${label}: chỉ mark có khóa mark.`, `${label}: only the effect mark has the key mark.`);
  fitKinds(effect, say, label);
  return effect;
}

function fitEffects(raw: unknown, skillType: string, say: Say, where: string): unknown {
  if (raw === undefined || raw === null) return raw;
  const list = (Array.isArray(raw) ? raw : [raw]).filter(isLoose);
  let next = list.map((effect) => fitEffect(effect, skillType, say, where)).filter((e): e is Loose => e !== null);
  const nameOf = (e: Loose) => `${String(e.kind)} ${String(e.mark ?? '')}`;
  const unique = next.filter((e, i) => next.findIndex((other) => nameOf(other) === nameOf(e)) === i);
  if (unique.length < next.length && say('EFFECT_TWICE', false, `${where}: một hiệu ứng ghi hai lần.`, `${where}: the same effect is written twice.`)) next = unique;
  if (next.length > MAX_EFFECTS && say('TOO_MANY_EFFECTS', false, `${where}: có hơn ${MAX_EFFECTS} hiệu ứng.`, `${where}: has more than ${MAX_EFFECTS} effects.`)) {
    next = next.slice(0, MAX_EFFECTS);
  }
  return Array.isArray(raw) ? next : next[0];
}

/** Corrects a condition. Null means it cannot be used. */
function fitCondition(raw: unknown, inTrait: boolean, say: Say, where: string): Loose | null {
  const keys = isLoose(raw) ? Object.keys(raw).filter((k) => k !== 'minStacks') : [];
  const rule = keys.length === 1 ? conditionRule(keys[0]) : undefined;
  if (!isLoose(raw) || !rule || (rule.traitOnly && !inTrait)) {
    return say('CONDITION', true, `${where}: điều kiện "${keys.join(', ')}" không dùng được, cần đúng một điều kiện game có.`, `${where}: the condition "${keys.join(', ')}" cannot be used; it takes exactly one the game knows.`) ? null : (raw as Loose);
  }
  const when = { ...raw };
  const { key } = rule;
  const bad = (vi: string, en: string, value: unknown) => {
    if (say('CONDITION', true, `${where}: ${key} ${vi}`, `${where}: ${key} ${en}`)) when[key] = value;
  };
  if (rule.input === 'hp') clampBoth(when, key, [ABOVE_0, 1], SKILL_SPANS.hpBelow, say, 'CONDITION', where);
  if (rule.input === 'count') clampKey(when, key, rule.span!, say, 'CONDITION', where, { hard: true, whole: true });
  if (rule.input === 'flag' && when[key] !== true) bad('chỉ nhận true.', 'only takes true.', true);
  if (rule.input === 'status' && !KNOWN_STATUSES.has(String(when[key]))) bad('cần tên một hiệu ứng.', 'needs the name of an effect.', 'bleed');
  if (rule.input === 'mark' && !MARK_GROUPS.includes(String(when[key])) && !KNOWN_MARKS.has(String(when[key]))) bad('cần tên một ấn.', 'needs the name of a mark.', 'any');
  if (rule.input === 'race') {
    const list = (Array.isArray(when[key]) ? when[key] : [when[key]]).map(String);
    const kept = list.filter(raceOf);
    if (!Array.isArray(when[key]) || kept.length !== list.length || kept.length === 0) {
      const names = RACES.map((x) => x.value).join(', ');
      bad(`cần danh sách ${names}.`, `needs a list of ${names}.`, kept.length > 0 ? kept : ['devil', 'ghost', 'corpse']);
    }
  }
  if (when.minStacks !== undefined) {
    if (key !== 'targetStatus') dropKey(when, 'minStacks', say, 'CONDITION', true, `${where}: minStacks chỉ đi với targetStatus.`, `${where}: minStacks only goes with targetStatus.`);
    else clampKey(when, 'minStacks', [1, 5], say, 'CONDITION', where, { hard: true, whole: true });
  }
  return when;
}

function fitBonus(raw: unknown, skill: Loose, type: string, say: Say, where: string): Loose | undefined {
  const label = `${where} bonusIf`;
  if (!isLoose(raw)) return say('BONUS_IF', true, `${label}: sai dạng.`, `${label}: has the wrong form.`) ? undefined : (raw as undefined);
  const bonus = { ...raw };
  const perCount = bonus.per !== undefined;
  if (perCount && !BONUS_PER.includes(String(bonus.per))) {
    dropKey(bonus, 'per', say, 'BONUS_IF', true, `${label}: per chỉ nhận ${BONUS_PER.join(', ')}.`, `${label}: per only takes ${BONUS_PER.join(', ')}.`);
  }
  if (bonus.when !== undefined || bonus.per === undefined) {
    const when = fitCondition(bonus.when, false, say, label);
    if (when) bonus.when = when;
    else if (bonus.per !== undefined) delete bonus.when;
    else return undefined;
  }
  const to = String(bonus.to ?? 'uy');
  const stackable = (Array.isArray(skill.effects) ? skill.effects : [skill.effects]).some((e) => isLoose(e) && effectRule(e.kind)?.stacks);
  const target = BONUS_TARGETS[to];
  if (!target || !target.types.includes(type) || (to === 'stacks' && !stackable)) {
    const next = defaultBonusTarget(type);
    if (say('BONUS_IF', true, `${label}: to: ${to} không đi với chiêu này.`, `${label}: to: ${to} does not fit this skill.`)) {
      bonus.to = next;
      if (Number(bonus.add) >= 1) bonus.add = BONUS_TARGETS[next].add[0];
    }
  }
  const { add } = BONUS_TARGETS[String(bonus.to ?? 'uy')] ?? BONUS_TARGETS.uy;
  if (bonus.add === undefined && say('BONUS_IF', true, `${label}: thiếu add.`, `${label}: add is missing.`)) bonus.add = add[0];
  const whole = add[1] === 1 && add[0] === 1 || String(bonus.to) === 'stacks';
  if (bonus.per !== undefined) {
    clampBoth(bonus, 'add', [ABOVE_0, 1], whole ? add : SKILL_SPANS.perAdd, say, 'BONUS_IF', label, whole);
    clampKey(bonus, 'max', SKILL_SPANS.perMax, say, 'BONUS_IF', label, { whole: true });
    if (bonus.max === undefined && say('BONUS_IF', false, `${label}: thiếu max nên không có trần.`, `${label}: has no max, so no upper limit.`)) bonus.max = 3;
  } else {
    clampBoth(bonus, 'add', [ABOVE_0, whole ? add[1] : 1], add, say, 'BONUS_IF', label, whole);
    dropKey(bonus, 'max', say, 'BONUS_IF', false, `${label}: max chỉ đi với per.`, `${label}: max only goes with per.`);
  }
  return bonus;
}

function fitConsume(raw: unknown, say: Say, where: string): Loose | undefined {
  const label = `${where} consume`;
  if (!isLoose(raw) || !CONSUME_STATUSES.includes(String(raw.status))) {
    return say('CONSUME', true, `${label}: status chỉ nhận ${CONSUME_STATUSES.join(', ')}.`, `${label}: status only takes ${CONSUME_STATUSES.join(', ')}.`) ? undefined : (raw as Loose);
  }
  const out = { ...raw };
  const { status } = out;
  const only = (key: string, owner: string) => {
    if (status !== owner) dropKey(out, key, say, 'CONSUME', true, `${label}: ${key} chỉ đi với ${owner}.`, `${label}: ${key} only goes with ${owner}.`);
  };
  only('frozen', 'chill');
  only('min', 'bleed');
  only('hpPct', 'bleed');
  only('from', 'righteous');
  if (status === 'righteous') {
    if (out.from !== 'allies' && say('CONSUME', true, `${label}: righteous cần from: allies.`, `${label}: righteous needs from: allies.`)) out.from = 'allies';
    if (out.ratio === undefined) out.ratio = 0.12;
    clampBoth(out, 'ratio', [ABOVE_0, 0.2], SKILL_SPANS.righteousRatio, say, 'CONSUME', label);
  } else if (status === 'bleed') {
    if (out.hpPct === undefined && say('CONSUME', true, `${label}: bleed cần hpPct.`, `${label}: bleed needs hpPct.`)) out.hpPct = 0.03;
    clampBoth(out, 'hpPct', [ABOVE_0, 0.06], SKILL_SPANS.bleedHpPct, say, 'CONSUME', label);
    clampBoth(out, 'min', [1, 5], SKILL_SPANS.bleedMin, say, 'CONSUME', label, true);
    clampBoth(out, 'ratio', [ABOVE_0, 0.5], SKILL_SPANS.consumeRatio, say, 'CONSUME', label);
  } else {
    if (out.ratio === undefined && say('CONSUME', true, `${label}: thiếu ratio.`, `${label}: ratio is missing.`)) out.ratio = 0.25;
    clampBoth(out, 'ratio', [ABOVE_0, 0.5], SKILL_SPANS.consumeRatio, say, 'CONSUME', label);
    clampBoth(out, 'frozen', [1, 3], SKILL_SPANS.frozen, say, 'CONSUME', label);
  }
  return out;
}

function fitEdict(raw: unknown, say: Say, where: string): Loose | undefined {
  const label = `${where} edict`;
  const rules = isLoose(raw) ? (Array.isArray(raw.rules) ? raw.rules : [raw.rules]).map(String) : [];
  const kept = [...new Set(rules)].filter((r) => EDICT_RULES.some((x) => x.value === r)).slice(0, 2);
  const wrong = kept.length !== rules.length || kept.length === 0;
  if (wrong && say('EDICT', true, `${label}: cần một hoặc hai trong ${EDICT_RULES.map((r) => r.value).join(', ')}.`, `${label}: needs one or two of ${EDICT_RULES.map((r) => r.value).join(', ')}.`)) {
    if (kept.length === 0) return undefined;
    raw = { ...(raw as Loose), rules: kept };
  }
  if (!isLoose(raw)) return raw as undefined;
  const out = { ...raw };
  if (out.turns === undefined) out.turns = 2;
  clampKey(out, 'turns', SKILL_SPANS.edictTurns, say, 'EDICT', label, { hard: true, whole: true });
  return out;
}

function fitMarkTriggers(raw: unknown, say: Say, where: string): unknown {
  const label = `${where} markTriggers`;
  const list = (Array.isArray(raw) ? raw : [raw]).filter(isLoose);
  const next = list
    .filter((m) => KNOWN_MARKS.has(String(m.mark)) || !say('MARK_TRIGGERS', true, `${label}: "${String(m.mark ?? '')}" không phải ấn của game.`, `${label}: "${String(m.mark ?? '')}" is not a mark of the game.`))
    .map((m) => {
      const out = { ...m };
      clampBoth(out, 'ratio', [ABOVE_0, 0.5], SKILL_SPANS.markTriggerRatio, say, 'MARK_TRIGGERS', label);
      clampBoth(out, 'chance', [ABOVE_0, 1], SKILL_SPANS.markTriggerChance, say, 'MARK_TRIGGERS', label);
      return out;
    });
  return next.length > 0 ? next : undefined;
}

const SCOPE_TYPES: Record<string, string[]> = {
  spread: HITS,
  all: HITS,
  self: ['defense', 'healing'],
  allies: ['defense', 'healing'],
  weakest: ['defense', 'healing'],
};

/** Corrects everything about a skill except its power and fee, which depend on the result. */
export function fitSkill(raw: Loose, ctx: SkillContext, say: Say): Loose {
  const skill = { ...raw };
  const type = String((Array.isArray(skill.skill_type) ? skill.skill_type[0] : skill.skill_type) ?? 'attack');
  const { label } = ctx;
  const drop = (key: string, code: string, hard: boolean, vi: string, en: string) => dropKey(skill, key, say, code, hard, `${label}: ${vi}`, `${label}: ${en}`);

  const scope = skill.scope === undefined ? undefined : String(skill.scope);
  if (scope !== undefined && SCOPE_TYPES[scope] && !SCOPE_TYPES[scope].includes(type)) {
    drop('scope', 'SKILL_SCOPE', true, `scope: ${scope} không đi với chiêu ${type}.`, `scope: ${scope} does not fit a ${type} skill.`);
  }
  if (!ctx.combo) clampKey(skill, 'cooldown', [0, cooldownLimit(ctx.grade)], say, 'COOLDOWN', label, { whole: true });
  clampKey(skill, 'charge', SKILL_SPANS.charge, say, 'INTENT', label, { whole: true });
  clampKey(skill, 'burn', SKILL_SPANS.burn, say, 'INTENT', label, { whole: true });

  if (type === 'crowd_control') {
    clampBoth(skill, 'controlChance', [ABOVE_0, 1], controlChanceSpan(skill.scope), say, 'CONTROL', label);
    clampKey(skill, 'controlTurns', SKILL_SPANS.controlTurns, say, 'CONTROL', label, { whole: true });
  } else {
    for (const key of ['controlChance', 'controlTurns']) {
      drop(key, 'CONTROL', false, `${key} chỉ dùng cho chiêu crowd_control.`, `${key} only works on crowd_control skills.`);
    }
  }

  for (const key of SPECIAL_KEYS) {
    if (!(key in skill)) continue;
    const types = SPECIAL_TYPES[key];
    if (types && !types.includes(type)) drop(key, 'SKILL_KEY', true, `${key} chỉ dùng cho chiêu ${types.join(', ')}.`, `${key} only works on ${types.join(' and ')} skills.`);
    else if (ctx.combo && !COMBO_SPECIAL_KEYS.includes(key) && ['command', 'capture', 'first'].includes(key)) {
      drop(key, 'SKILL_KEY', false, `${key} không dùng cho chiêu hợp kích.`, `${key} does nothing on a combo skill.`);
    }
  }
  for (const key of ['devour', 'first', 'demonize', 'blood_sacrifice', 'capture']) {
    if (key in skill && skill[key] !== true) drop(key, 'SKILL_KEY', false, `${key} chỉ nhận true.`, `${key} only takes true.`);
  }

  // Effects first: a bonus may depend on them.
  if (skill.effects !== undefined) {
    skill.effects = fitEffects(skill.effects, type, say, label);
    if (skill.effects === undefined || (Array.isArray(skill.effects) && skill.effects.length === 0)) delete skill.effects;
  }

  clampBoth(skill, 'pierce', [ABOVE_0, 0.6], SKILL_SPANS.pierce, say, 'PIERCE', label);
  clampKey(skill, 'shieldTurns', SKILL_SPANS.shieldTurns, say, 'SHIELD_TURNS', label, { whole: true });
  clampBoth(skill, 'blood_essence_cost', [5, 20], SKILL_SPANS.bloodEssence, say, 'BLOOD_ESSENCE', label, true);
  const redo = (key: string, fit: () => unknown) => {
    if (skill[key] === undefined) return;
    const next = fit();
    if (next === undefined) delete skill[key];
    else skill[key] = next;
  };
  redo('markTriggers', () => fitMarkTriggers(skill.markTriggers, say, label));
  redo('consume', () => fitConsume(skill.consume, say, label));
  redo('bonusIf', () => fitBonus(skill.bonusIf, skill, type, say, label));
  redo('edict', () => fitEdict(skill.edict, say, label));
  if (skill.edict !== undefined && ctx.evil) {
    drop('edict', 'EDICT', true, 'người đi đường tà không đặt được giới ngôn.', 'the evil path cannot lay edicts.');
  }
  if (skill.command !== undefined && COMMANDS[String(skill.command)]?.type !== type) {
    drop('command', 'COMMAND', true, `lệnh ${String(skill.command)} không đi với chiêu ${type}.`, `the command ${String(skill.command)} does not fit a ${type} skill.`);
  }
  return skill;
}

/** Tags an item needs for the keys of its skill. */
export function tagsForSkill(skill: Loose): string[] {
  const tags = new Set<string>();
  const consume = isLoose(skill.consume) ? skill.consume : {};
  if ('blood_essence_cost' in skill || 'blood_sacrifice' in skill || consume.status === 'bleed') tags.add('demonic');
  if ('edict' in skill) tags.add('confucian');
  if ('command' in skill || 'capture' in skill) tags.add('familiar');
  return [...tags];
}

/** Whether an item has a tag, or one that stands for it. */
export const hasTag = (tags: string[], tag: string) => tags.includes(tag) || (tag === 'familiar' && tags.includes('beast_taming'));

// ---------------------------------------------------------------------------
// School passives and weapon power
// ---------------------------------------------------------------------------

interface SchoolPassive {
  tag: string;
  /** The only type of item that carries it. */
  type?: 'technique' | 'artifact';
  label: Text;
}

export const SCHOOL_PASSIVES: Record<string, SchoolPassive> = {
  talisman_power: { tag: 'talisman', label: { vi: 'talisman_power (phù mạnh hơn)', en: 'talisman_power (stronger talismans)' } },
  talisman_thrift: { tag: 'talisman', label: { vi: 'talisman_thrift (kích phù rẻ hơn)', en: 'talisman_thrift (cheaper talismans)' } },
  array_mastery: { tag: 'formation', label: { vi: 'array_mastery (trận nhãn bền hơn)', en: 'array_mastery (sturdier formation eyes)' } },
  blood_sac: { tag: 'demonic', label: { vi: 'blood_sac (trữ thêm huyết nguyên)', en: 'blood_sac (stores more blood essence)' } },
  talisman_array: { tag: 'talisman', type: 'technique', label: { vi: 'talisman_array (trận đang đứng làm phù mạnh hơn, đủ số phù thì kích trận)', en: 'talisman_array (standing formations strengthen talismans, enough talismans trigger them)' } },
  talisman_case: { tag: 'talisman', type: 'artifact', label: { vi: 'talisman_case (mỗi trận, mấy tờ phù đầu không mất)', en: 'talisman_case (the first talismans of a battle are not used up)' } },
  blade_vengeance: { tag: 'blade', type: 'technique', label: { vi: 'blade_vengeance (Phục Cừu: chiêu đao đầu lượt đòi lại khí huyết đã mất)', en: 'blade_vengeance (the first saber attack of a turn collects the vitality you lost)' } },
  hidden_needles: { tag: 'hidden_weapon', type: 'technique', label: { vi: 'hidden_needles (Lê Hoa Vũ: giấu đòn ám khí, bắn trước khi địch đánh)', en: 'hidden_needles (held hidden weapon attacks fly out before an enemy strikes)' } },
  mountain_shaker: { tag: 'heavy_weapon', type: 'technique', label: { vi: 'mountain_shaker (Hám Sơn: trọng binh dồn lực tới khi địch quỵ)', en: 'mountain_shaker (heavy weapons build force until the enemy kneels)' } },
  curse: { tag: 'curse', type: 'technique', label: { vi: 'curse (Yểm Thắng: yểm một địch, hết hạn thì nó mất thêm khí huyết)', en: 'curse (hexes one enemy, which loses more vitality when the curse ends)' } },
};
/** Lowest grade of an item with a school passive. */
export const SCHOOL_PASSIVE_GRADE = 2;

/** School passives an item of a type can carry. */
export const schoolPassivesFor = (itemType: unknown): string[] =>
  Object.keys(SCHOOL_PASSIVES).filter((key) => (SCHOOL_PASSIVES[key].type ?? itemType) === itemType);

export const schoolPassivesOf = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw]).map(String);

/** Highest value of one weapon kind in `weapon_power`. */
export const WEAPON_POWER_MAX = 0.3;

// ---------------------------------------------------------------------------
// Traits
// ---------------------------------------------------------------------------

/** `PERK_MAX_LINES`. */
export const MAX_TRAITS = 3;

export const TRAIT_EVENTS: Array<{ value: string; label: Text }> = [
  { value: 'cast', label: { vi: 'khi ra chiêu', en: 'when you use a skill' } },
  { value: 'hit', label: { vi: 'khi đánh trúng', en: 'when you hit' } },
  { value: 'struck', label: { vi: 'khi bị đánh trúng', en: 'when you are hit' } },
  { value: 'allyStruck', label: { vi: 'khi đồng đội bị đánh', en: 'when an ally is hit' } },
  { value: 'dodge', label: { vi: 'khi Tàn Ảnh đỡ đòn', en: 'when afterimage takes a hit' } },
  { value: 'battleStart', label: { vi: 'lúc vào trận', en: 'at the start of the battle' } },
  { value: 'turnStart', label: { vi: 'đầu mỗi lượt', en: 'at the start of your turn' } },
  { value: 'quietTurn', label: { vi: 'nếu lượt trước không tấn công', en: 'after a turn without attacking' } },
  { value: 'kill', label: { vi: 'khi có kẻ địch ngã', en: 'when an enemy falls' } },
  { value: 'shieldBroken', label: { vi: 'khi hộ thuẫn của mình vỡ', en: 'when your shield breaks' } },
  { value: 'breakShield', label: { vi: 'khi đánh vỡ thuẫn địch', en: 'when you break a shield' } },
  { value: 'heal', label: { vi: 'khi được hồi khí huyết', en: 'when you are healed' } },
  { value: 'healOverflow', label: { vi: 'khi hồi khí huyết bị dư', en: 'when healing overflows' } },
  { value: 'markTriggered', label: { vi: 'sau khi kích nổ ấn', en: 'after a mark bursts' } },
  { value: 'consume', label: { vi: 'sau khi dùng hết các tầng hiệu ứng', en: 'after stacks are consumed' } },
  { value: 'detonate', label: { vi: 'sau khi Dẫn Bạo nổ', en: 'after detonate goes off' } },
  { value: 'controlled', label: { vi: 'khi bị khống chế mất lượt', en: 'when you lose a turn' } },
  { value: 'swordRelease', label: { vi: 'sau khi phát kiếm khí', en: 'after a sword release' } },
  { value: 'talisman', label: { vi: 'khi dùng phù', en: 'when you use a talisman' } },
  { value: 'talismanMark', label: { vi: 'sau khi kích nổ ấn phù', en: 'after a talisman mark bursts' } },
  { value: 'eyeStruck', label: { vi: 'khi trận nhãn phe mình bị đánh', en: 'when your formation eye is hit' } },
  { value: 'steal', label: { vi: 'sau khi cướp được hiệu ứng tốt', en: 'after you take a buff' } },
  { value: 'pill', label: { vi: 'khi dùng đan trong trận', en: 'when you take a pill' } },
  { value: 'edictBroken', label: { vi: 'khi địch làm trái giới ngôn', en: 'when a foe breaks your edict' } },
];

interface TraitAction {
  value: string;
  label: Text;
  /** Usual `ratio`; for heal, shield and damage it depends on `base`. */
  ratio?: Span;
  bases?: Record<string, Span>;
  to?: string[];
  max?: Span;
  n?: Span;
  turns?: Span;
  mark?: boolean;
  status?: boolean;
  usual: Loose;
}

export const TRAIT_ACTIONS: TraitAction[] = [
  { value: 'effect', label: { vi: 'gây hoặc nhận một hiệu ứng', en: 'give an effect' }, to: ['target', 'self', 'otherFoe', 'foes', 'allies'], usual: { to: 'target', effect: { kind: 'bleed', turns: 2, ratio: 0.2, chance: 1 } } },
  { value: 'nextUy', label: { vi: 'chiêu kế tiếp mạnh hơn', en: 'the next skill hits harder' }, ratio: [0.15, 0.5], usual: { ratio: 0.25 } },
  { value: 'stackUy', label: { vi: 'mỗi lần dùng chiêu mạnh thêm', en: 'more power with every use' }, ratio: [0.06, 0.15], max: [3, 5], usual: { ratio: 0.1, max: 3 } },
  { value: 'heal', label: { vi: 'hồi khí huyết', en: 'heal' }, bases: { maxHp: [0.02, 0.05], dealt: [0.15, 0.6], taken: [0.1, 0.2], skill: [0.2, 1], essence: [0.5, 1] }, to: ['self', 'allies', 'mates', 'eyes'], usual: { ratio: 0.03 } },
  { value: 'shield', label: { vi: 'tạo hộ thuẫn', en: 'raise a shield' }, bases: { maxHp: [0.02, 0.12], dealt: [0.1, 1], taken: [0.1, 0.4], overflow: [0.5, 1], skill: [0.4, 1], talisman: [0.3, 0.4], foeBurn: [0.3, 0.5], essence: [0.5, 1.5] }, to: ['self', 'allies', 'mates', 'eyes'], usual: { ratio: 0.05 } },
  { value: 'damage', label: { vi: 'gây sát thương', en: 'deal damage' }, bases: { dealt: [0.2, 0.3], taken: [0.15, 0.4], overflow: [0.5, 0.8] }, to: ['target', 'otherFoe', 'foes'], usual: { base: 'dealt', ratio: 0.2, to: 'target' } },
  { value: 'spirit', label: { vi: 'hồi linh lực', en: 'restore spiritual power' }, ratio: [0.02, 0.08], usual: { ratio: 0.05 } },
  { value: 'loseHp', label: { vi: 'tự mất khí huyết', en: 'lose vitality' }, ratio: [0.03, 0.05], usual: { ratio: 0.03 } },
  { value: 'extend', label: { vi: 'kéo dài một hiệu ứng', en: 'make a status last longer' }, turns: [1, 1], status: true, to: ['target', 'foes'], usual: { status: 'burn', turns: 1 } },
  { value: 'cooldown', label: { vi: 'chiêu hồi nhanh hơn', en: 'shorten cooldowns' }, n: [1, 2], usual: { n: 1 } },
  { value: 'gatherBurn', label: { vi: 'dồn Thiêu Đốt của phe mình sang địch', en: 'move the burns of your side to the target' }, ratio: [0.8, 1], usual: { ratio: 0.8 } },
  { value: 'momentum', label: { vi: 'tích Thổ / Thủy / Kiếm thế', en: 'build earth, tide or sword momentum' }, ratio: [0.12, 0.15], max: [3, 5], n: [1, 2], usual: { momentum: 'sword', n: 1 } },
  { value: 'moveMark', label: { vi: 'chuyển ấn sang địch khác', en: 'move a mark to another enemy' }, mark: true, usual: { mark: 'thunder' } },
  { value: 'triggerMark', label: { vi: 'kích nổ một ấn', en: 'burst a mark' }, ratio: [0.5, 1], mark: true, usual: { mark: 'sword', ratio: 1 } },
  { value: 'releaseUy', label: { vi: 'kiếm khí kế tiếp mạnh hơn', en: 'the next sword release hits harder' }, ratio: [0.1, 0.5], max: [1, 3], usual: { ratio: 0.3, max: 1 } },
  { value: 'keepSword', label: { vi: 'giữ Kiếm thế khi bị khống chế', en: 'keep sword momentum when held' }, usual: {} },
  { value: 'essence', label: { vi: 'thêm huyết nguyên', en: 'gain blood essence' }, ratio: [0.05, 0.15], usual: { ratio: 0.05 } },
  { value: 'bloodDrain', label: { vi: 'rút khí huyết đồng đội thành huyết nguyên', en: 'drain allies for blood essence' }, ratio: [0.03, 0.05], usual: { ratio: 0.05 } },
];
const ACTION_OF = new Map(TRAIT_ACTIONS.map((a) => [a.value, a]));
export const traitAction = (value: unknown) => ACTION_OF.get(String(value));

/** Events that give a meaning to a `base`. Bases not listed work with every event. */
const BASE_EVENTS: Record<string, string[]> = {
  dealt: ['hit', 'detonate', 'markTriggered', 'swordRelease'],
  taken: ['struck', 'allyStruck', 'eyeStruck'],
  overflow: ['healOverflow'],
  talisman: ['talisman'],
  skill: ['cast', 'hit'],
};
/** Bases of heal, shield or damage that work with an event. */
export const basesFor = (action: unknown, event: unknown): string[] =>
  Object.keys(traitAction(action)?.bases ?? {}).filter((base) => BASE_EVENTS[base]?.includes(String(event)) ?? true);

export const KILL_CAUSES = ['hit', 'detonate', 'dot', 'poison', 'burn', 'bleed'];
export const MOMENTUM_KINDS = ['sword', 'earth', 'tide'];
const SKILL_EVENTS = ['cast', 'hit'];
const TARGET_EVENTS = ['cast', 'hit', 'struck', 'dodge', 'markTriggered', 'consume', 'breakShield', 'detonate', 'swordRelease', 'talisman', 'talismanMark', 'eyeStruck', 'edictBroken', 'steal'];

export const newTrait = (): Loose => ({ on: 'hit', own: true, chance: 0.5, do: 'effect', ...structuredClone(traitAction('effect')!.usual) });

/** Span of `ratio` for a trait line. */
export function traitRatioSpan(line: Loose): Span | undefined {
  const action = traitAction(line.do);
  if (!action) return undefined;
  if (action.bases) {
    const base = String(line.base ?? 'maxHp');
    // Formation eyes are healed for more.
    if (action.value === 'heal' && base === 'maxHp' && line.to === 'eyes') return [0.02, 0.1];
    return action.bases[base];
  }
  // Bonuses for the opening move and for a kill are larger in the game.
  if (action.value === 'nextUy' && ['battleStart', 'kill'].includes(String(line.on))) return [0.15, 0.8];
  if (action.value === 'momentum' && line.momentum === 'sword') return undefined;
  return action.ratio;
}

function fitTrait(raw: Loose, say: Say, where: string): Loose | null {
  const action = traitAction(raw.do);
  const known = TRAIT_EVENTS.some((e) => e.value === raw.on);
  if (!action || !known) {
    // `standUp` and other events exist in the game without a description.
    const name = !action ? `do: ${String(raw.do ?? '')}` : `on: ${String(raw.on ?? '')}`;
    if (raw.do !== undefined && raw.on !== undefined) return raw;
    return say('TRAIT', true, `${where}: thiếu ${name}`, `${where}: is missing ${name}`) ? null : raw;
  }
  const line = { ...raw };
  const drop = (key: string, vi: string, en: string) => dropKey(line, key, say, 'TRAIT', true, `${where}: ${vi}`, `${where}: ${en}`);
  const on = String(line.on);

  if (line.when !== undefined) {
    const when = fitCondition(line.when, true, say, where);
    if (when) line.when = when;
    else delete line.when;
    for (const key of Object.keys(when ?? {})) {
      const event = conditionRule(key)?.on;
      if (event && event !== on) drop('when', `${key} chỉ đi với ${event}.`, `${key} only goes with ${event}.`);
    }
  }
  for (const key of ['own', 'minCooldown', 'weapon', 'element', 'skill_type']) {
    // On other events these say which skill gets the bonus.
    const reused = (key === 'weapon' || key === 'element') && ['nextUy', 'cooldown'].includes(action.value);
    if (SKILL_EVENTS.includes(on) || reused || (on === 'talisman' && ['element', 'skill_type'].includes(key))) continue;
    if (key === 'own' && action.value === 'stackUy') continue;
    drop(key, `${key} chỉ lọc được cast và hit.`, `${key} only filters cast and hit.`);
  }
  if (on !== 'cast') drop('minTargets', 'minTargets chỉ đi với cast.', 'minTargets only goes with cast.');
  else clampKey(line, 'minTargets', [2, 5], say, 'TRAIT', where, { hard: true, whole: true });
  if (on !== 'kill') drop('by', 'by chỉ đi với kill.', 'by only goes with kill.');
  if (on !== 'turnStart') drop('every', 'every chỉ đi với turnStart.', 'every only goes with turnStart.');
  else clampKey(line, 'every', [1, 5], say, 'TRAIT', where, { whole: true });
  drop('nthTalisman', 'nthTalisman phải nằm trong when.', 'nthTalisman belongs inside when.');

  if (action.value === 'keepSword' && on !== 'controlled') {
    if (say('TRAIT', true, `${where}: keepSword chỉ đi với on: controlled.`, `${where}: keepSword only goes with on: controlled.`)) return null;
  }

  if (action.bases) {
    const base = String(line.base ?? 'maxHp');
    const usable = basesFor(action.value, on);
    if (!usable.includes(base) && say('TRAIT', true, `${where}: base ${base} không dùng được ở đây.`, `${where}: base ${base} cannot be used here.`)) {
      if (usable.length === 0) return null;
      line.base = usable[0];
    }
  }

  const effect = isLoose(line.effect) ? line.effect : null;
  const harm = effect ? effectRule(effect.kind)?.harm : ['damage'].includes(action.value);
  if (action.to) {
    let targets = action.to;
    if (effect) targets = harm ? ['target', 'otherFoe', 'foes'] : ['self', 'allies'];
    const fallback = harm && !TARGET_EVENTS.includes(on) ? 'otherFoe' : targets[0];
    // Left out, the game takes the target of the event for harm and yourself for the rest.
    if (line.to === undefined) {
      if (harm && !TARGET_EVENTS.includes(on) && say('TRAIT', true, `${where}: thiếu to, vì lúc này không có mục tiêu.`, `${where}: to is missing, and this event has no target.`)) line.to = fallback;
    } else if (!targets.includes(String(line.to)) && say('TRAIT', true, `${where}: to: ${String(line.to)} không đi với hành động này.`, `${where}: to: ${String(line.to)} does not fit this action.`)) {
      line.to = fallback;
    }
  } else {
    drop('to', 'hành động này không có to.', 'this action has no to.');
  }

  if (action.value === 'effect') {
    const next = effect && fitEffect(effect, null, say, where);
    if (!next) return effect || say('TRAIT', true, `${where}: thiếu effect.`, `${where}: effect is missing.`) ? null : line;
    line.effect = next;
  }
  clampBoth(line, 'chance', [ABOVE_0, 1], effect && harm ? [0.1, 0.85] : [0.1, 1], say, 'TRAIT', where);

  const span = traitRatioSpan(line);
  if (span) {
    if (line.ratio === undefined && action.value !== 'triggerMark' && say('TRAIT', true, `${where}: thiếu ratio.`, `${where}: ratio is missing.`)) line.ratio = span[0];
    clampBoth(line, 'ratio', [ABOVE_0, action.value === 'releaseUy' ? 0.5 : 2], span, say, 'TRAIT', where);
  }
  if (action.max && !(action.value === 'momentum' && line.momentum === 'sword')) {
    if (line.max === undefined && action.value !== 'releaseUy' && say('TRAIT', false, `${where}: thiếu max.`, `${where}: max is missing.`)) line.max = action.max[0];
    clampKey(line, 'max', action.max, say, 'TRAIT', where, { whole: true });
  }
  if (action.n) clampKey(line, 'n', action.n, say, 'TRAIT', where, { whole: true });
  if (action.turns) clampKey(line, 'turns', action.turns, say, 'TRAIT', where, { whole: true });
  if (action.mark && !KNOWN_MARKS.has(String(line.mark)) && say('TRAIT', true, `${where}: thiếu tên ấn.`, `${where}: needs the name of a mark.`)) line.mark = 'thunder';
  if (action.status && !KNOWN_STATUSES.has(String(line.status)) && say('TRAIT', true, `${where}: thiếu status.`, `${where}: needs a status.`)) line.status = 'burn';
  if (action.value === 'momentum' && !MOMENTUM_KINDS.concat('kiem', 'dia', 'thuy').includes(String(line.momentum))) {
    if (say('TRAIT', true, `${where}: momentum cần sword, earth hoặc tide.`, `${where}: momentum needs sword, earth or tide.`)) line.momentum = 'sword';
  }
  return line;
}

export function fitTraits(raw: unknown, say: Say): Loose[] | undefined {
  let list = (Array.isArray(raw) ? raw : [raw]).filter(isLoose);
  list = list.map((line, i) => fitTrait(line, say, t(`nét ${i + 1}`, `trait ${i + 1}`))).filter((x): x is Loose => x !== null);
  if (list.length > MAX_TRAITS && say('TRAIT', true, `có ${list.length} nét, game chỉ nhận ${MAX_TRAITS}.`, `has ${list.length} traits; the game accepts ${MAX_TRAITS}.`)) list = list.slice(0, MAX_TRAITS);
  return list.length > 0 ? list : undefined;
}

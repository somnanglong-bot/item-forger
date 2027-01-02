import type {
  ElementKind,
  FamiliarKind,
  ItemCategory,
  ItemDraft,
  PassiveKey,
  TestedStatKey,
  WeaponKind,
} from '../types';
import type { Text } from '../i18n';
import { type Loose, SPECIAL_KEYS, UNKNOWN_EFFECTS, WEAPON_POWER_MAX, fitSkill, isLoose, tagsForSkill } from './skillRules';

/*
 * Balance numbers of the game: docs/balance.md of the official mod template (section `cultivation.*`),
 * checked against the 1,173 techniques and artifacts of game version 0.3.6f in the player wiki.
 * "From the game's items" marks values read from those items because the docs do not state them.
 */

export interface GradeInfo {
  grade: number;
  viName: string;
  enName: string;
  /** Realm that fits the grade. */
  realm: number;
  /** Median price of the game's items of this grade. */
  priceBase: number;
  /** Lowest and highest price the game uses at this grade. */
  priceRange: Range;
  /** `GRADE_STATS.heSo`: relative strength of the grade. */
  strength: number;
  /** Standard skill fee (`skillCostStandard`; grade 8 from the game's items). */
  feeStandard: number;
  canJoinSet: boolean;
}

function grade(
  n: number,
  viName: string,
  enName: string,
  realm: number,
  [min, priceBase, max]: [number, number, number],
  strength: number,
  feeStandard: number,
): GradeInfo {
  return { grade: n, viName, enName, realm, priceBase, priceRange: { min, max }, strength, feeStandard, canJoinSet: n < 8 };
}

export const GRADE_TABLE: Record<number, GradeInfo> = {
  1: grade(1, 'Phàm Phẩm', 'Mortal', 0, [1, 15, 25], 0.5, 1),
  2: grade(2, 'Hoàng Phẩm', 'Yellow', 0, [10, 70, 150], 1, 1),
  3: grade(3, 'Huyền Phẩm', 'Mystic', 1, [50, 260, 450], 1.75, 2),
  4: grade(4, 'Địa Phẩm', 'Earth', 2, [250, 950, 1200], 2.75, 5),
  5: grade(5, 'Thiên Phẩm', 'Heaven', 3, [800, 3200, 4000], 4, 9),
  6: grade(6, 'Tiên Phẩm', 'Immortal', 4, [3000, 8500, 10000], 5.5, 16),
  7: grade(7, 'Thần Phẩm', 'Divine', 5, [8000, 26000, 30000], 7.5, 27),
  8: grade(8, 'Nghịch Thiên', 'Heaven-Defying', 2, [3000, 9000, 30000], 5, 13),
};

/** Grade 8 stands outside the grade scale: the game does not range-check it. */
export const OFF_SCALE_GRADE = 8;

export const REALM_LABELS: Record<number, Text> = {
  0: { vi: '0 — Phàm Nhân', en: '0 — Mortal' },
  1: { vi: '1 — Luyện Khí', en: '1 — Qi Refining' },
  2: { vi: '2 — Trúc Cơ', en: '2 — Foundation Establishment' },
  3: { vi: '3 — Kết Đan', en: '3 — Core Formation' },
  4: { vi: '4 — Nguyên Anh', en: '4 — Nascent Soul' },
  5: { vi: '5 — Hóa Thần', en: '5 — Spirit Transformation' },
};

/** `PASSIVE_BUDGET_TAM_PHAP`: mind art budget = this × grade strength. */
const MIND_ART_BUDGET = 1.3;
/** `PASSIVE_BUDGET_BAO_VAT_RATIO`: a treasure gets this many mind art budgets. */
const TREASURE_BUDGET_RATIO = 2.5;
/** `PASSIVE_BUDGET_BAND`: accepted share of the budget. */
export const PASSIVE_BAND = { min: 0.75, max: 1.25 };
/** `QUALITY_BAND`: accepted share of the standard skill power and spiritual power. */
export const QUALITY_BAND = { min: 0.9, max: 1.15 };
/** Tolerance around the standard fee, from the game's items of grades 1 to 7. */
export const FEE_TOLERANCE = 0.2;
/** `BAO_VAT_LINH_LUC_RATIO`. */
const TREASURE_SPIRIT_RATIO = 0.7;
/** `PASSIVE_BUDGET_LINH_LUC_PER_10`: a full standard spiritual power eats 60% of a treasure's budget. */
const TREASURE_SPIRIT_BUDGET_SHARE = 0.6;
/** `TAM_PHAP_TOC_DO_RATIO`. */
const MIND_ART_SPEED_RATIO = 0.12;
/** Highest spell_power by grade, from the game's items. It comes on top of the shared budget. */
const SPELL_POWER_LIMIT = {
  technique: [0.02, 0.03, 0.04, 0.06, 0.08, 0.11, 0.14, 0.14],
  artifact: [0.02, 0.02, 0.03, 0.04, 0.06, 0.08, 0.1, 0.1],
};
/** `HEIRLOOM_PASSIVE_SCALE_MAX` / `HEIRLOOM_SCALE_MAX`: looser limits for items with `belongs_to`. */
export const HEIRLOOM = { passive: 1.6, quality: 1.25 };
/** `ITEM_SET_BUDGET_PER_PIECE`, `ITEM_SET_SKILL_BUDGET_RATIO`, `ITEM_SET_SURGE_STACKS`. */
const SET_BUDGET_PER_PIECE = 0.4;
const SET_COMBO_SHARE = 0.5;
export const DEFAULT_MOMENTUM_STACKS = 3;

export const ELEMENTS: Array<{ value: ElementKind; label: Text; color: string }> = [
  { value: 'neutral', label: { vi: 'Trung Lập (neutral)', en: 'neutral' }, color: '#78716c' },
  { value: 'metal', label: { vi: 'Kim (metal)', en: 'metal' }, color: '#b48a2c' },
  { value: 'wood', label: { vi: 'Mộc (wood)', en: 'wood' }, color: '#2d6a4f' },
  { value: 'water', label: { vi: 'Thủy (water)', en: 'water' }, color: '#1d6fa5' },
  { value: 'fire', label: { vi: 'Hỏa (fire)', en: 'fire' }, color: '#b83b28' },
  { value: 'earth', label: { vi: 'Thổ (earth)', en: 'earth' }, color: '#8a5a2b' },
  { value: 'lightning', label: { vi: 'Lôi (lightning)', en: 'lightning' }, color: '#6d3fb5' },
  { value: 'ice', label: { vi: 'Băng (ice)', en: 'ice' }, color: '#0e8ea8' },
  { value: 'wind', label: { vi: 'Phong (wind)', en: 'wind' }, color: '#2a8c76' },
  { value: 'dark', label: { vi: 'Ám (dark)', en: 'dark' }, color: '#4c2a6a' },
  { value: 'light', label: { vi: 'Quang (light)', en: 'light' }, color: '#d9a520' },
];

export const WEAPON_KINDS: Array<{ value: WeaponKind; label: Text }> = [
  { value: '', label: { vi: 'Không (None)', en: 'None' } },
  { value: 'sword', label: { vi: 'Kiếm (sword)', en: 'sword' } },
  { value: 'saber', label: { vi: 'Đao (saber)', en: 'saber' } },
  { value: 'heavy_weapon', label: { vi: 'Trọng Binh (heavy_weapon)', en: 'heavy_weapon' } },
  { value: 'hidden_weapon', label: { vi: 'Ám Khí (hidden_weapon)', en: 'hidden_weapon' } },
];

export const FAMILIAR_KINDS: Array<{ value: FamiliarKind; label: Text }> = [
  { value: '', label: { vi: 'Không (None)', en: 'None' } },
  { value: 'soul', label: { vi: 'Quỷ hồn (soul, luyện hồn)', en: 'soul: ghosts (luyện hồn)' } },
  { value: 'puppet', label: { vi: 'Khôi lỗi (puppet, phục chế)', en: 'puppet (khôi lỗi)' } },
  { value: 'corpse', label: { vi: 'Thi khôi (corpse, luyện thi)', en: 'corpse (luyện thi)' } },
  { value: 'beast', label: { vi: 'Yêu thú (beast)', en: 'beast' } },
  { value: 'gu', label: { vi: 'Cổ trùng (gu)', en: 'gu (insects)' } },
];

/** `FAMILIAR_TECHNIQUE_DISCOUNT`: how much cheaper a mind art makes familiars of its kind. It is set by the grade, not by the mod. */
export function mindArtFamiliarDiscount(gradeNumber: number): number {
  return [0, 0.1, 0.2, 0.3][Math.min(gradeNumber, 4) - 1] ?? 0;
}

export interface PassiveSpec {
  key: PassiveKey;
  label: Text;
  /** Budget points of one unit (`PASSIVE_COST`). */
  cost: number;
  step: number;
  placeholder: string;
  tooltip: Text;
}

export const PASSIVE_SPECS: PassiveSpec[] = [
  {
    key: 'max_hp',
    label: { vi: 'max_hp (Khí Huyết)', en: 'max_hp' },
    cost: 50,
    step: 0.005,
    placeholder: '0.015',
    tooltip: {
      vi: 'Tăng khí huyết (HP). Dạng thập phân: 0.015 ≈ 1.5%. Tổng từ trang bị có hiệu lực đầy đủ đến +200%.',
      en: 'Raises vitality (HP). Written as a fraction: 0.015 is about 1.5%. All gear together counts in full up to +200%.',
    },
  },
  {
    key: 'body_guard',
    label: { vi: 'body_guard (Hộ Thể)', en: 'body_guard' },
    cost: 100,
    step: 0.001,
    placeholder: '0.007',
    tooltip: {
      vi: 'Giảm sát thương nhận vào. Tổng từ trang bị có hiệu lực đầy đủ đến 30%, không bao giờ quá 60%.',
      en: 'Body guard: reduces damage taken. All gear together counts in full up to 30% and never passes 60%.',
    },
  },
  {
    key: 'spell_power',
    label: { vi: 'spell_power (Pháp Lực)', en: 'spell_power' },
    cost: 50, // estimate, only used for set bonuses: on items it has its own limit (SPELL_POWER_LIMIT)
    step: 0.005,
    placeholder: '0.02',
    tooltip: {
      vi: 'Tăng uy lực pháp thuật, khiên và hồi phục. 0.02 ≈ 2%. Có trần riêng theo bậc, không tính vào ngân sách chung.',
      en: 'Strengthens technique power, shields and healing. 0.02 is about 2%. It has its own limit per grade, outside the shared budget.',
    },
  },
  {
    key: 'cultivation_speed',
    label: { vi: 'cultivation_speed (Tốc Tu)', en: 'cultivation_speed' },
    cost: 25,
    step: 0.01,
    placeholder: '0.04',
    tooltip: {
      vi: 'Tăng tốc độ tu luyện. Với tâm pháp, khóa này có trần riêng, không tính vào ngân sách chung.',
      en: 'Makes cultivation faster. On a mind art it has its own limit outside the shared budget.',
    },
  },
  {
    key: 'breakthrough',
    label: { vi: 'breakthrough (Đột Phá)', en: 'breakthrough' },
    cost: 50,
    step: 0.005,
    placeholder: '0.02',
    tooltip: {
      vi: 'Cộng tỷ lệ đột phá đại cảnh giới.',
      en: 'Bonus to breaking through to a higher realm.',
    },
  },
  {
    key: 'concealment',
    label: { vi: 'concealment (Liễm Tức)', en: 'concealment' },
    cost: 0.1,
    step: 1,
    placeholder: '5',
    tooltip: { vi: 'Ẩn giấu khí tức trước kẻ khác.', en: 'Hides your aura from others.' },
  },
  {
    key: 'heart_demon_resistance',
    label: { vi: 'heart_demon_resistance (Kháng Tâm Ma)', en: 'heart_demon_resistance' },
    cost: 50,
    step: 0.005,
    placeholder: '0.02',
    tooltip: {
      vi: 'Kháng tâm ma. Tổng trên 40% bị giảm hiệu lực.',
      en: 'Resistance against heart demons. A total above 40% counts for less.',
    },
  },
];

export interface TestedStatSpec {
  key: TestedStatKey;
  label: Text;
  tooltip: Text;
}

const statTip = (vi: string, en: string): Text => ({
  vi: `${vi} Số nguyên, ví dụ 2. Mỗi điểm tốn 1 điểm ngân sách.`,
  en: `${en} A whole number, such as 2. Counts 1 budget point each.`,
});

export const TESTED_STAT_SPECS: TestedStatSpec[] = [
  { key: 'divine_sense', label: { vi: 'divine_sense (Thần Thức)', en: 'divine_sense' }, tooltip: statTip('Thần thức.', 'Thần thức: spiritual senses.') },
  { key: 'comprehension', label: { vi: 'comprehension (Ngộ Tính)', en: 'comprehension' }, tooltip: statTip('Tốc độ lĩnh ngộ.', 'Ngộ tính: how fast you understand things.') },
  { key: 'constitution', label: { vi: 'constitution (Căn Cốt)', en: 'constitution' }, tooltip: statTip('Tư chất thân thể.', 'Căn cốt: physical aptitude.') },
  { key: 'dao_heart', label: { vi: 'dao_heart (Đạo Tâm)', en: 'dao_heart' }, tooltip: statTip('Độ vững tâm cảnh.', 'Đạo tâm: steadiness of mind.') },
  { key: 'luck', label: { vi: 'luck (Khí Vận)', en: 'luck' }, tooltip: statTip('Vận may kỳ ngộ.', 'Khí vận: fortune.') },
  { key: 'agility', label: { vi: 'agility (Thân Pháp)', en: 'agility' }, tooltip: statTip('Thân pháp.', 'Thân pháp: movement.') },
];

/** Usual number of grid cells by grade (1 to 8), from the game's items. */
const CELL_RANGES: Record<ItemRole, Array<[number, number]>> = {
  magic_tool: [[1, 2], [1, 3], [2, 4], [2, 4], [2, 6], [3, 6], [4, 8], [2, 5]],
  battle_art: [[1, 1], [2, 3], [3, 4], [3, 5], [4, 6], [4, 7], [5, 8], [4, 5]],
  treasure: [[1, 1], [1, 2], [2, 3], [1, 4], [3, 4], [3, 5], [3, 6], [1, 4]],
  mind_art: [[1, 2], [2, 3], [3, 4], [3, 5], [3, 6], [4, 7], [4, 8], [5, 7]],
};

export function usualCells(role: ItemRole, gradeNumber: number): Range {
  const [min, max] = CELL_RANGES[role][getGradeInfo(gradeNumber).grade - 1];
  return { min, max };
}

/** A set's combo skill fires on its own, so the game rejects these keys on it, even with the value 0. */
export const COMBO_FORBIDDEN_KEYS = ['fee', 'cooldown'] as const;

/** Keys of `familiar` that only work on treasures, which are artifacts without a skill. */
export const TREASURE_FAMILIAR_KEYS = ['discount', 'heal_familiars', 'familiar_regen', 'coffin_nursing'] as const;

export const SHAPE_PRESETS: Array<{ name: string; rows: string[] }> = [
  { name: '1×1', rows: ['X'] },
  { name: '1×2', rows: ['X', 'X'] },
  { name: '2×1', rows: ['XX'] },
  { name: '1×3', rows: ['X', 'X', 'X'] },
  { name: 'L-3', rows: ['X.', 'XX'] },
  { name: 'T-4', rows: ['XXX', '.X.'] },
  { name: '2×2', rows: ['XX', 'XX'] },
];

export function sanitizeSlug(input: string, fallback = 'vat_pham'): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return cleaned || fallback;
}

export function roundNum(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function getGradeInfo(grade: number): GradeInfo {
  const clamped = Math.min(8, Math.max(1, Math.round(grade || 1)));
  return GRADE_TABLE[clamped];
}

// ---------------------------------------------------------------------------
// Roles and limits
// ---------------------------------------------------------------------------

/**
 * What the game takes an item for. Techniques with a skill are battle arts, without one mind arts;
 * artifacts with a skill are magic tools, without one treasures.
 */
export type ItemRole = 'battle_art' | 'mind_art' | 'magic_tool' | 'treasure';

export function itemRole(type: ItemCategory, hasSkill: boolean): ItemRole {
  if (type === 'technique') return hasSkill ? 'battle_art' : 'mind_art';
  return hasSkill ? 'magic_tool' : 'treasure';
}

export function hasSkill(item: ItemDraft): boolean {
  return !item.noSkill && item.skill.name.trim().length > 0;
}

export function roleOfDraft(item: ItemDraft): ItemRole {
  return itemRole(item.type, hasSkill(item));
}

/**
 * Strength behind the limits of a grade. The game checks no grade 8 item, so it gets the limits of grade 7,
 * which the grade 8 treasures and mind arts of the game all fit in.
 */
const limitStrength = (gradeNumber: number) => getGradeInfo(Math.min(gradeNumber, OFF_SCALE_GRADE - 1)).strength;

const isTechnique = (role: ItemRole) => role === 'mind_art' || role === 'battle_art';

/** Passive budget in points. The game only checks it on items without a skill. */
export function passiveBudget(role: ItemRole, gradeNumber: number): number {
  const base = MIND_ART_BUDGET * limitStrength(gradeNumber);
  return isTechnique(role) ? base : base * TREASURE_BUDGET_RATIO;
}

/** Highest accepted points. The smallest bonus, 1 point, always fits. */
const passivePointLimit = (role: ItemRole, gradeNumber: number) =>
  Math.max(1, passiveBudget(role, gradeNumber) * PASSIVE_BAND.max);

export function spellPowerLimit(role: ItemRole, gradeNumber: number): number {
  return SPELL_POWER_LIMIT[isTechnique(role) ? 'technique' : 'artifact'][getGradeInfo(gradeNumber).grade - 1];
}

/** Passives with a limit of their own, which take nothing from the shared budget. */
export const hasOwnLimit = (role: ItemRole, key: PassiveKey) =>
  key === 'spell_power' || (key === 'cultivation_speed' && isTechnique(role));

export function standardSpiritualPower(role: ItemRole, gradeNumber: number): number {
  const strength = limitStrength(gradeNumber);
  return isTechnique(role) ? strength : strength * TREASURE_SPIRIT_RATIO;
}

/** Accepted spiritual_power of a mind art. Grade 8 has only an upper limit. */
export function spiritRange(role: ItemRole, gradeNumber: number, looser = 1): Range {
  const standard = standardSpiritualPower(role, gradeNumber);
  return { min: gradeNumber >= OFF_SCALE_GRADE ? 0 : standard * QUALITY_BAND.min, max: standard * QUALITY_BAND.max * looser };
}

/** Highest cultivation_speed of a mind art. */
export function mindArtSpeedLimit(gradeNumber: number): number {
  return MIND_ART_SPEED_RATIO * limitStrength(gradeNumber) * QUALITY_BAND.max;
}

/** Truncates instead of rounding, so a limit shown to the user never lands above the real one. */
export function floorNum(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor + 1e-6) / factor;
}

/** Highest value of one passive: its own limit, or what the whole budget buys. */
export function soloPassiveLimit(role: ItemRole, gradeNumber: number, key: PassiveKey | 'tested_stat'): number {
  if (key === 'spell_power') return spellPowerLimit(role, gradeNumber);
  if (key === 'cultivation_speed' && isTechnique(role)) return floorNum(mindArtSpeedLimit(gradeNumber), 3);
  const points = passivePointLimit(role, gradeNumber);
  if (key === 'tested_stat') return Math.floor(points);
  const spec = PASSIVE_SPECS.find((p) => p.key === key)!;
  return floorNum(points / spec.cost, 3);
}

/** Budget points of one unit of `weapon_power`, the same as max_hp. */
export const WEAPON_POWER_COST = 50;

export type WeaponName = Exclude<WeaponKind, ''>;
export const WEAPON_NAMES = WEAPON_KINDS.map((w) => w.value).filter((w): w is WeaponName => w !== '');

export interface PassiveValues {
  passives: Partial<Record<PassiveKey, number>>;
  stats: Partial<Record<TestedStatKey, number>>;
  weapons?: Partial<Record<WeaponName, number>>;
  spiritualPower: number;
}

export interface BudgetSummary {
  role: ItemRole;
  /** False for grade 8 and for items with a skill: the numbers are only a guide there. */
  checkedByGame: boolean;
  /** Share of the highest accepted total: 1 = exactly at the limit. */
  usedFraction: number;
  passiveFraction: number;
  testedStatFraction: number;
  spiritualFraction: number;
  testedStatPoints: number;
  testedStatMax: number;
  isOverBudget: boolean;
  isUnderBudget: boolean;
  /** cultivation_speed of a mind art above its own limit. */
  isOverSpeed: boolean;
  /** spell_power above its own limit. */
  isOverSpell: boolean;
}

export const isOverAnyLimit = (b: BudgetSummary) => b.isOverBudget || b.isOverSpeed || b.isOverSpell;

export function measurePassives(
  role: ItemRole,
  gradeNumber: number,
  values: PassiveValues,
  looser = 1,
): BudgetSummary {
  const limit = passivePointLimit(role, gradeNumber) * looser;
  let passivePoints = 0;
  for (const spec of PASSIVE_SPECS) {
    if (hasOwnLimit(role, spec.key)) continue;
    passivePoints += Math.max(0, values.passives[spec.key] ?? 0) * spec.cost;
  }
  for (const kind of WEAPON_NAMES) passivePoints += Math.max(0, values.weapons?.[kind] ?? 0) * WEAPON_POWER_COST;
  let statPoints = 0;
  for (const spec of TESTED_STAT_SPECS) statPoints += Math.max(0, values.stats[spec.key] ?? 0);

  const spiritualFraction =
    isTechnique(role) || values.spiritualPower <= 0
      ? 0
      : (TREASURE_SPIRIT_BUDGET_SHARE * values.spiritualPower) /
        standardSpiritualPower(role, gradeNumber) /
        (PASSIVE_BAND.max * looser);

  const used = (passivePoints + statPoints) / limit + spiritualFraction;
  const speed = isTechnique(role) ? values.passives.cultivation_speed ?? 0 : 0;

  return {
    role,
    checkedByGame: gradeNumber < OFF_SCALE_GRADE && (role === 'mind_art' || role === 'treasure'),
    usedFraction: roundNum(used, 4),
    passiveFraction: roundNum(passivePoints / limit, 4),
    testedStatFraction: roundNum(statPoints / limit, 4),
    spiritualFraction: roundNum(spiritualFraction, 4),
    testedStatPoints: statPoints,
    testedStatMax: soloPassiveLimit(role, gradeNumber, 'tested_stat'),
    isOverBudget: used > 1.0001,
    isUnderBudget: used * PASSIVE_BAND.max * looser < PASSIVE_BAND.min - 0.0001,
    isOverSpeed: speed > mindArtSpeedLimit(gradeNumber) * looser + 1e-6,
    isOverSpell: (values.passives.spell_power ?? 0) > spellPowerLimit(role, gradeNumber) * looser + 1e-6,
  };
}

function toNumber(raw: string): number {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isFinite(n) ? n : 0;
}

export function draftPassives(item: ItemDraft): PassiveValues {
  const values: PassiveValues = { passives: {}, stats: {}, spiritualPower: toNumber(item.spiritualPower) };
  for (const spec of PASSIVE_SPECS) {
    const n = toNumber(item.passives[spec.key]);
    if (n !== 0) values.passives[spec.key] = n;
  }
  for (const spec of TESTED_STAT_SPECS) {
    const n = toNumber(item.testedStats[spec.key]);
    if (n !== 0) values.stats[spec.key] = n;
  }
  for (const kind of WEAPON_NAMES) {
    const n = toNumber(item.weaponPower[kind]);
    if (n !== 0) values.weapons = { ...values.weapons, [kind]: n };
  }
  return values;
}

export function computePassiveBudget(item: ItemDraft): BudgetSummary {
  return measurePassives(roleOfDraft(item), item.grade, draftPassives(item));
}

/**
 * Brings passives inside the limit. Character stats are whole numbers and are kept first;
 * the fractional passives share what is left.
 */
export function fitPassives(role: ItemRole, gradeNumber: number, values: PassiveValues, looser = 1): PassiveValues {
  const next: PassiveValues = {
    passives: { ...values.passives },
    stats: { ...values.stats },
    ...(values.weapons ? { weapons: { ...values.weapons } } : {}),
    spiritualPower: values.spiritualPower,
  };
  if (isTechnique(role) && next.passives.cultivation_speed) {
    next.passives.cultivation_speed = Math.min(
      next.passives.cultivation_speed,
      floorNum(mindArtSpeedLimit(gradeNumber) * looser, 4),
    );
  }
  if (next.passives.spell_power) {
    next.passives.spell_power = Math.min(next.passives.spell_power, spellPowerLimit(role, gradeNumber) * looser);
  }
  if (!isTechnique(role) && next.spiritualPower > 0) {
    next.spiritualPower = Math.min(
      next.spiritualPower,
      floorNum(standardSpiritualPower(role, gradeNumber) * QUALITY_BAND.max * looser, 2),
    );
  }

  for (const kind of WEAPON_NAMES) {
    if (next.weapons?.[kind]) next.weapons[kind] = Math.min(next.weapons[kind]!, WEAPON_POWER_MAX);
  }

  let summary = measurePassives(role, gradeNumber, next, looser);
  if (!summary.isOverBudget) return next;

  const statRoom = 1 - summary.spiritualFraction;
  if (summary.testedStatFraction > statRoom) {
    const factor = statRoom / summary.testedStatFraction;
    for (const spec of TESTED_STAT_SPECS) {
      const n = next.stats[spec.key];
      if (!n || n < 0) continue;
      const scaled = Math.floor(n * factor + 1e-6);
      if (scaled > 0) next.stats[spec.key] = scaled;
      else delete next.stats[spec.key];
    }
    summary = measurePassives(role, gradeNumber, next, looser);
  }

  const room = Math.max(0, 1 - summary.spiritualFraction - summary.testedStatFraction);
  if (summary.passiveFraction > room) {
    const factor = room / summary.passiveFraction;
    for (const spec of PASSIVE_SPECS) {
      if (hasOwnLimit(role, spec.key)) continue;
      const n = next.passives[spec.key];
      if (!n || n < 0) continue;
      const scaled = floorNum(n * factor, 4);
      if (scaled > 0) next.passives[spec.key] = scaled;
      else delete next.passives[spec.key];
    }
    for (const kind of WEAPON_NAMES) {
      const n = next.weapons?.[kind];
      if (!n || n < 0) continue;
      const scaled = floorNum(n * factor, 4);
      if (scaled > 0) next.weapons![kind] = scaled;
      else delete next.weapons![kind];
    }
  }
  return next;
}

export function autoScaleItemPassives(item: ItemDraft): ItemDraft {
  const role = roleOfDraft(item);
  const fitted = fitPassives(role, item.grade, draftPassives(item));
  const passives = { ...item.passives };
  for (const spec of PASSIVE_SPECS) {
    const n = fitted.passives[spec.key];
    passives[spec.key] = n === undefined ? '' : String(n);
  }
  const testedStats = { ...item.testedStats };
  for (const spec of TESTED_STAT_SPECS) {
    const n = fitted.stats[spec.key];
    testedStats[spec.key] = n === undefined ? '' : String(n);
  }
  const weaponPower = { ...item.weaponPower };
  for (const kind of WEAPON_NAMES) weaponPower[kind] = fitted.weapons?.[kind] === undefined ? '' : String(fitted.weapons[kind]);
  return {
    ...item,
    passives,
    testedStats,
    weaponPower,
    spiritualPower: fitted.spiritualPower > 0 ? String(fitted.spiritualPower) : item.spiritualPower,
  };
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export interface EffectShape {
  kind?: string;
  turns?: number;
  ratio?: number;
  chance?: number;
}

export interface SkillShape {
  skillType: string;
  cooldown: number;
  scope: string;
  effects: EffectShape[];
  /** The skill gains demonic intent on use, which allows more power. */
  gainsIntent?: boolean;
  /** Chance of a crowd_control skill to hold its target. Without it the game uses a chance by realm. */
  controlChance?: number;
  /** The skill hits harder for each harmful effect on the target (`devour`). */
  devours?: boolean;
  /** The skill bursts marks on the target (`markTriggers`). */
  triggersMarks?: boolean;
}

/** A skill with `charge` may be this much stronger than others (`path.NAP_UY`). */
const INTENT_POWER_BONUS = 1.3;

const skillPowerCeiling = (skill: SkillShape) => QUALITY_BAND.max * (skill.gainsIntent ? INTENT_POWER_BONUS : 1);

/** Tags that make an item belong to the evil path. */
export const EVIL_TAGS = ['demonic', 'defiant', 'corpse', 'ghost', 'poison', 'joyful_union'];

/** Skill keys about demonic intent. They only work on evil path items. */
export const EVIL_SKILL_KEYS = ['charge', 'burn', 'demonize'];

/** Corpse and soul familiars make an item evil without a tag. */
export function isEvilItem(tags: string[], familiarKinds: string[]): boolean {
  return tags.some((tag) => EVIL_TAGS.includes(tag)) || familiarKinds.some((kind) => kind === 'corpse' || kind === 'soul');
}

/** A number typed in an optional field, or undefined when it is blank, zero or not a number. */
export function positiveOrBlank(value: string): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

const DOT_KINDS = new Set(['poison', 'burn', 'bleed']);

/** `skillShapeCost`: the more a skill does besides hitting one target, the lower its standard power. */
export function skillShapeCost(skill: SkillShape): number {
  if (skill.skillType === 'defense' || skill.skillType === 'healing') return 1;
  let cost = 1;
  if (skill.skillType === 'crowd_control' && skill.controlChance !== undefined) {
    cost *= 1 + 0.5 * (0.65 - skill.controlChance);
  }
  if (skill.devours) cost *= 0.8;
  if (skill.triggersMarks) cost *= 0.85;
  if (skill.scope === 'spread') cost *= 0.75;
  else if (skill.scope === 'all') cost *= 0.6;
  for (const effect of skill.effects) {
    const chance = effect.chance ?? 1;
    cost *= DOT_KINDS.has(effect.kind ?? '')
      ? 1 / (1 + 0.7 * chance * (effect.ratio ?? 0) * (effect.turns ?? 1) * 1.3)
      : 1 - 0.25 * chance;
  }
  if (skill.cooldown <= 0) cost *= 0.9;
  else if (skill.cooldown === 2) cost *= 1.12;
  else if (skill.cooldown >= 3) cost *= 1.25;
  return cost;
}

export interface Range {
  min: number;
  max: number;
}

/** Accepted skill_power. It depends on the shape of the skill, not on the grade. */
export function skillPowerRange(skill: SkillShape, looser = 1): Range {
  const cost = skillShapeCost(skill);
  return {
    min: roundNum(cost * QUALITY_BAND.min, 2),
    max: roundNum(cost * skillPowerCeiling(skill) * looser, 2),
  };
}

export function standardFee(gradeNumber: number, skillPower: number, skill: SkillShape): number {
  return (getGradeInfo(gradeNumber).feeStandard * skillPower) / skillShapeCost(skill);
}

export function feeRange(gradeNumber: number, skillPower: number, skill: SkillShape): Range {
  const fee = standardFee(gradeNumber, skillPower, skill);
  // The fees of the game's grade 8 items lie further apart.
  const tolerance = gradeNumber >= OFF_SCALE_GRADE ? FEE_TOLERANCE * 2 : FEE_TOLERANCE;
  return { min: roundNum(fee * (1 - tolerance), 2), max: roundNum(fee * (1 + tolerance), 2) };
}

/** Whole-number fee when it stays inside the accepted range, otherwise one decimal. */
export function suggestedFee(gradeNumber: number, skillPower: number, skill: SkillShape): number {
  const fee = standardFee(gradeNumber, skillPower, skill);
  const range = feeRange(gradeNumber, skillPower, skill);
  const whole = Math.max(1, Math.round(fee));
  return whole >= range.min && whole <= range.max ? whole : roundNum(fee, 1);
}

export function clampToRange(value: number, range: Range): number {
  return Math.min(range.max, Math.max(range.min, value));
}

/** Nearest accepted skill_power with two decimals, never outside the exact limits. */
export function fitSkillPower(value: number, skill: SkillShape): number {
  const cost = skillShapeCost(skill);
  return roundNum(
    clampToRange(roundNum(value, 2), {
      min: Math.ceil(cost * QUALITY_BAND.min * 100 - 1e-6) / 100,
      max: floorNum(cost * skillPowerCeiling(skill), 2),
    }),
    2,
  );
}

export const listOf = (value: unknown): Loose[] => (Array.isArray(value) ? value : [value]).filter(isLoose);

const numberOf = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** What makes a skill cheap or dear, read from the skill as the game writes it. */
export function readSkillShape(skill: Loose): SkillShape {
  const type = Array.isArray(skill.skill_type) ? skill.skill_type[0] : skill.skill_type;
  return {
    skillType: String(type ?? 'attack'),
    cooldown: numberOf(skill.cooldown),
    scope: String(skill.scope ?? ''),
    gainsIntent: numberOf(skill.charge) > 0,
    controlChance: skill.controlChance === undefined ? undefined : numberOf(skill.controlChance),
    devours: Boolean(skill.devour),
    triggersMarks: listOf(skill.markTriggers).length > 0,
    effects: listOf(skill.effects).map((e) => ({
      kind: String(e.kind ?? ''),
      turns: e.turns === undefined ? 1 : numberOf(e.turns),
      ratio: numberOf(e.ratio),
      chance: e.chance === undefined ? 1 : numberOf(e.chance),
    })),
  };
}

const splitTags = (tags: string) => tags.split(',').map((x) => sanitizeSlug(x, '')).filter(Boolean);

/** The skill of a draft as the game writes it, except for power and fee, which depend on the grade. */
export function draftSkill(item: ItemDraft): Loose {
  const { skill } = item;
  const controls = skill.skill_type === 'crowd_control';
  const out: Loose = {
    name: skill.name.trim(),
    skill_type: skill.skill_type,
    cooldown: Math.max(0, Math.round(skill.cooldown || 0)),
    charge: positiveOrBlank(skill.charge),
    burn: positiveOrBlank(skill.burn),
    scope: skill.scope || undefined,
    controlChance: controls ? positiveOrBlank(skill.controlChance) : undefined,
    controlTurns: controls ? positiveOrBlank(skill.controlTurns) : undefined,
    effects: skill.effects.length > 0 ? skill.effects : undefined,
    ...skill.special,
  };
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return out;
}

/** Whether a skill only works on evil path items. */
export const isEvilSkill = (skill: Loose) => EVIL_SKILL_KEYS.some((key) => key in skill) || tagsForSkill(skill).includes('demonic');

/** Whether the item is on the evil path by its own tags and familiar, before the skill adds a tag. */
export const isEvilDraft = (item: ItemDraft) => isEvilItem(splitTags(item.tags), [item.familiarKind]);

/** The skill of a draft after the rules of the game have been applied. */
export function fittedDraftSkill(item: ItemDraft): Loose {
  const raw = draftSkill(item);
  return fitSkill(raw, { label: '', grade: item.grade, evil: isEvilDraft(item) || isEvilSkill(raw) }, () => true);
}

export const draftSkillShape = (item: ItemDraft): SkillShape => readSkillShape(fittedDraftSkill(item));

/** Takes the parts of a written skill that the form edits as whole objects. */
export function readSkillParts(skill: Loose): Pick<ItemDraft['skill'], 'effects' | 'special'> {
  const effects = listOf(skill.effects).filter((e) => e.kind && !UNKNOWN_EFFECTS.includes(String(e.kind))) as ItemDraft['skill']['effects'];
  return { effects, special: Object.fromEntries(SPECIAL_KEYS.filter((key) => skill[key] !== undefined).map((key) => [key, skill[key]])) };
}

// ---------------------------------------------------------------------------
// Sets
// ---------------------------------------------------------------------------

export interface SetBudgetInput {
  pieces: number;
  minGrade: number;
  /** Passive points of all tiers together. */
  passivePoints: number;
  combo: { power: number; shape: SkillShape } | null;
  momentumStacks: number;
  /** Share taken by the skill bonus (`chieu_bo`), see setSkillBonusShare. */
  bonusPoints?: number;
}

/** Usual numbers of `chieu_bo`, which raises every skill of the set's items: from the game's 45 sets. */
export const SET_SKILL_BONUS = { uy: { min: 0.1, max: 0.2 }, phi: { min: 0.15, max: 0.25 }, hoi: { min: 1, max: 1 } };

/** Share of the set budget a skill bonus takes. An estimate: the docs give no number for it. */
export const setSkillBonusShare = (bonus: { uy: number; phi: number; hoi: number }) =>
  bonus.uy + bonus.phi * 0.5 + bonus.hoi * 0.1;

/** Set bonus as a share of the highest accepted total (1 = at the limit). */
export function setBudgetFraction(input: SetBudgetInput): number {
  const allowed = SET_BUDGET_PER_PIECE * (input.pieces - 1) * PASSIVE_BAND.max;
  let used = input.passivePoints / passiveBudget('treasure', input.minGrade) + (input.bonusPoints ?? 0);
  if (input.combo) {
    used +=
      SET_COMBO_SHARE *
      (input.combo.power / skillShapeCost(input.combo.shape)) *
      (DEFAULT_MOMENTUM_STACKS / input.momentumStacks);
  }
  return roundNum(used / allowed, 4);
}

// ---------------------------------------------------------------------------
// Upgrade stages
// ---------------------------------------------------------------------------

export interface StageRow extends PassiveValues {
  stage: number;
  suffix: string;
  fullId: string;
  grade: number;
  realm: number;
  price: number;
  fee: number | null;
  skillPower: number | null;
}

const SKILL_POWER_FALLBACK = 0.9;

export function computeUpgradeStages(modId: string, item: ItemDraft, slug = item.slug): StageRow[] {
  const safeMod = sanitizeSlug(modId, 'vi_du');
  const safeSlug = sanitizeSlug(slug, 'vat_pham');
  const role = roleOfDraft(item);
  const shape = draftSkillShape(item);
  const base = draftPassives(item);
  const baseStrength = getGradeInfo(item.grade).strength;
  const steps = Math.min(7, Math.max(0, Math.min(Math.round(item.upgrades) || 0, 8 - item.grade)));

  const rows: StageRow[] = [];
  let strength = baseStrength;
  let previousPrice = 0;

  for (let step = 0; step <= steps; step++) {
    const stageGrade = item.grade + step;
    const info = getGradeInfo(stageGrade);
    // Grade 8 is weaker than grade 7 on paper; an upgrade must never lose strength.
    strength = Math.max(strength, info.strength);
    const mult = item.autoBalance ? strength / baseStrength : Math.pow(item.statMultiplier || 1.15, step);

    let values: PassiveValues = { passives: {}, stats: {}, spiritualPower: 0 };
    for (const spec of PASSIVE_SPECS) {
      const n = base.passives[spec.key];
      if (n !== undefined) values.passives[spec.key] = step === 0 ? n : roundNum(n * mult, 4);
    }
    for (const spec of TESTED_STAT_SPECS) {
      const n = base.stats[spec.key];
      if (n !== undefined) values.stats[spec.key] = step === 0 ? n : Math.floor(n * mult + 1e-6);
    }
    for (const kind of WEAPON_NAMES) {
      const n = base.weapons?.[kind];
      if (n !== undefined) values.weapons = { ...values.weapons, [kind]: step === 0 ? n : roundNum(n * mult, 4) };
    }
    values.spiritualPower = step === 0 ? base.spiritualPower : roundNum(base.spiritualPower * mult, 2);

    let price: number;
    let realm: number;
    let skillPower: number | null = null;
    let fee: number | null = null;

    if (item.autoBalance) {
      realm = info.realm;
      // Grade 8 costs less than grade 7 in the game; an upgrade must never get cheaper.
      price = info.priceBase > previousPrice ? info.priceBase : Math.min(previousPrice + info.priceBase, info.priceRange.max);
      values = fitPassives(role, stageGrade, values);
      if (role === 'mind_art' && values.spiritualPower > 0) {
        values.spiritualPower = roundNum(clampToRange(values.spiritualPower, spiritRange(role, stageGrade)), 2);
      }
      if (hasSkill(item)) {
        skillPower = fitSkillPower(item.skill.skill_power || SKILL_POWER_FALLBACK, shape);
        fee = suggestedFee(stageGrade, skillPower, shape);
      }
    } else {
      realm = stageGrade === 1 ? 0 : item.realm;
      price = roundNum(item.price * (step + 1), 2);
      if (hasSkill(item)) {
        skillPower = step === 0 ? item.skill.skill_power : roundNum(item.skill.skill_power * mult, 2);
        fee = item.skill.fee;
      }
    }
    previousPrice = price;

    const suffix = step === 0 ? '' : `_t${step + 1}`;
    rows.push({
      ...values,
      stage: step + 1,
      suffix,
      fullId: `item.${safeMod}_${safeSlug}${suffix}`,
      grade: stageGrade,
      realm,
      price,
      fee,
      skillPower,
    });
  }
  return rows;
}

function stageSlugs(slug: string, item: ItemDraft): string[] {
  const steps = Math.min(7, Math.max(0, Math.min(item.upgrades, 8 - item.grade)));
  return Array.from({ length: steps + 1 }, (_, i) => (i === 0 ? slug : `${slug}_t${i + 1}`));
}

/** First free slug of the form `base`, `base_2`, `base_3`, … */
export function uniqueSlug(base: string, items: ItemDraft[], ownItem?: ItemDraft): string {
  const taken = new Set<string>();
  for (const other of items) {
    if (other.uid === ownItem?.uid) continue;
    for (const s of stageSlugs(sanitizeSlug(other.slug, 'vat_pham'), other)) taken.add(s);
  }
  const free = (slug: string) => (ownItem ? stageSlugs(slug, ownItem) : [slug]).every((s) => !taken.has(s));
  let candidate = base;
  for (let n = 2; !free(candidate); n++) candidate = `${base}_${n}`;
  return candidate;
}

export interface SlugAssignment {
  /** Item uid to the slug used on export. */
  slugs: Map<string, string>;
  /** Items whose typed id was already taken. */
  clashes: ItemDraft[];
}

/** Gives every item its own slug, so two items with the same id never overwrite each other. */
export function assignSlugs(items: ItemDraft[]): SlugAssignment {
  const slugs = new Map<string, string>();
  const clashes: ItemDraft[] = [];
  const placed: ItemDraft[] = [];
  for (const item of items) {
    const wanted = sanitizeSlug(item.slug, 'vat_pham');
    const slug = uniqueSlug(wanted, placed, item);
    if (slug !== wanted) clashes.push(item);
    slugs.set(item.uid, slug);
    placed.push({ ...item, slug });
  }
  return { slugs, clashes };
}

let uidCounter = 0;

export function newUid(): string {
  uidCounter += 1;
  return `item_${Date.now().toString(36)}_${uidCounter}_${Math.random().toString(36).slice(2, 7)}`;
}

/** A new bảo vật: an artifact without a skill that gives spiritual power each turn and passives. */
export function createDefaultTreasure(index: number): ItemDraft {
  const base = createDefaultItem(index);
  const info = getGradeInfo(2);
  return {
    ...base,
    noSkill: true,
    slug: `bao_vat_${index}`,
    name: `Bảo Vật ${index}`,
    description: 'Miếng ngọc bội đeo sát người, linh khí thu liễm không lộ ra ngoài.',
    hint: 'Bảo vật tu tiên rèn từ Item Forge.',
    grade: info.grade,
    realm: info.realm,
    price: info.priceBase,
    element: 'water',
    shape: ['X'],
    tags: 'artifact',
    weaponKind: '',
    spiritualPower: '0.7',
    passives: { ...base.passives, spell_power: '', concealment: '10' },
    skill: { ...base.skill, name: '' },
  };
}

/** A new tâm pháp: a technique without a skill. It starts as the kind that lets the player refine and field ghosts. */
export function createDefaultMindArt(index: number): ItemDraft {
  const base = createDefaultTreasure(index);
  return {
    ...base,
    type: 'technique',
    slug: `tam_phap_${index}`,
    name: `Tâm Pháp ${index}`,
    description: 'Tâm pháp dưỡng thần thức, giúp người tu gọi và giữ quỷ hồn bên mình.',
    hint: 'Tâm pháp tu tiên rèn từ Item Forge.',
    shape: ['XX', 'XX'],
    tags: 'familiar, ghost',
    familiarKind: 'soul',
    spiritualPower: '1.15',
    passives: { ...base.passives, concealment: '', cultivation_speed: '0.12' },
    testedStats: { ...base.testedStats, divine_sense: '1' },
  };
}

export function createDefaultItem(index = 1): ItemDraft {
  return {
    uid: newUid(),
    type: 'artifact',
    noSkill: false,
    slug: index === 1 ? 'thanh_phong_kiem' : `phap_khi_${index}`,
    name: index === 1 ? 'Thanh Phong Kiếm' : `Pháp Khí ${index}`,
    description:
      index === 1
        ? 'Thanh trường kiếm rèn từ Huyền Thiết, mũi kiếm mang theo dư ảnh gió lạnh.'
        : 'Một món pháp khí mang linh vận cổ xưa.',
    hint: 'Pháp khí tu tiên rèn từ Item Forge.',
    grade: 1,
    realm: 0,
    element: 'wind',
    price: 15,
    shape: ['X', 'X'],
    tags: 'artifact, sword',
    weaponKind: 'sword',
    familiarKind: '',
    spiritualPower: '',
    passives: {
      max_hp: '',
      body_guard: '',
      spell_power: '',
      cultivation_speed: '',
      breakthrough: '',
      concealment: '',
      heart_demon_resistance: '',
    },
    testedStats: {
      divine_sense: '',
      comprehension: '',
      constitution: '',
      dao_heart: '',
      luck: '',
      agility: '',
    },
    weaponPower: { sword: '', saber: '', heavy_weapon: '', hidden_weapon: '' },
    schoolPassives: [],
    traits: [],
    moreKeysYaml: '',
    skill: {
      name: 'Thanh Phong Trảm',
      skill_type: 'attack',
      skill_power: 0.68,
      fee: 1,
      cooldown: 0,
      charge: '',
      burn: '',
      scope: '',
      controlChance: '',
      controlTurns: '',
      effects: [{ kind: 'afterimage', turns: 1, ratio: 0.3, chance: 1 }],
      special: {},
    },
    autoBalance: true,
    upgrades: 0,
    statMultiplier: 1.15,
    includeRecipe: false,
    recipeMaterials: 'item.thiet_khoang: 2',
    icon: null,
  };
}

import type { FixChangeLog, ItemCategory, PassiveKey, TestedStatKey, ValidatorIssue } from '../types';
import { t } from '../i18n';
import {
  COMBO_FORBIDDEN_KEYS,
  EVIL_SKILL_KEYS,
  HEIRLOOM,
  OFF_SCALE_GRADE,
  PASSIVE_SPECS,
  TESTED_STAT_SPECS,
  TREASURE_FAMILIAR_KEYS,
  type PassiveValues,
  DEFAULT_MOMENTUM_STACKS,
  clampToRange,
  feeRange,
  fitPassives,
  getGradeInfo,
  isEvilItem,
  isOverAnyLimit,
  itemRole,
  measurePassives,
  isEvilSkill,
  listOf,
  mindArtSpeedLimit,
  roundNum,
  setBudgetFraction,
  readSkillShape,
  skillPowerRange,
  spellPowerLimit,
  spiritRange,
  SET_SKILL_BONUS,
  WEAPON_NAMES,
  WEAPON_POWER_COST,
  setSkillBonusShare,
  suggestedFee,
} from '../rules/gameRules';
import {
  type Loose,
  type Say,
  SCHOOL_PASSIVES,
  hasTag,
  SCHOOL_PASSIVE_GRADE,
  WEAPON_POWER_MAX,
  fitSkill,
  fitTraits,
  schoolPassivesFor,
  schoolPassivesOf,
  tagsForSkill,
} from '../rules/skillRules';

type Entry = Loose;

function asObject(value: unknown): Entry | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Entry) : null;
}

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export function readPassives(raw: unknown, spiritualPower: unknown = 0): PassiveValues {
  const obj = asObject(raw) ?? {};
  const stats = asObject(obj.tested_stat) ?? {};
  const values: PassiveValues = { passives: {}, stats: {}, spiritualPower: num(spiritualPower) };
  for (const { key } of PASSIVE_SPECS) if (obj[key] !== undefined) values.passives[key] = num(obj[key]);
  for (const { key } of TESTED_STAT_SPECS) if (stats[key] !== undefined) values.stats[key] = num(stats[key]);
  const weapons = asObject(obj.weapon_power) ?? {};
  for (const kind of WEAPON_NAMES) {
    const value = weapons[kind] ?? weapons[ORIGINAL_WEAPON[kind]];
    if (value !== undefined) values.weapons = { ...values.weapons, [kind]: num(value) };
  }
  return values;
}

/** Original names of the weapon kinds, which a mod may use too. */
const ORIGINAL_WEAPON = { sword: 'kiem', saber: 'dao', heavy_weapon: 'trong_binh', hidden_weapon: 'am_khi' };

const tagsOf = (entry: Entry) => (Array.isArray(entry.tag) ? entry.tag : entry.tag === undefined ? [] : [entry.tag]).map(String);

export function isEvilEntry(entry: Entry): boolean {
  const familiars = (Array.isArray(entry.familiar) ? entry.familiar : [entry.familiar]).map((f) => String(asObject(f)?.type ?? f));
  return isEvilItem(tagsOf(entry), familiars);
}

/** Runs `fit` over the skills of an entry or set tier, keeping the list or single form. */
const mapSkills = (raw: unknown, fit: (skill: Entry) => Entry) =>
  Array.isArray(raw) ? raw.map((skill) => (asObject(skill) ? fit(skill as Entry) : skill)) : asObject(raw) ? fit(raw as Entry) : raw;

const skillLabel = (skill: Entry) => t(`chiêu "${String(skill.name ?? '')}"`, `skill "${String(skill.name ?? '')}"`);

/**
 * Corrects what the skills, traits, tags and school passives of an item may not be. `say` hears of each broken rule and
 * decides whether it is corrected. Numbers that depend on the grade are left to rebalanceEntry.
 */
export function applyItemRules(entry: Entry, say: Say): Entry {
  if (!isGearType(entry)) return entry;
  const next: Entry = { ...entry };
  const grade = num(entry.grade_level) || 1;
  const skills = listOf(entry.skills);
  const addTag = (tag: string, code: string, keys: string) => {
    if (say(code, true, `${keys} cần tag ${tag}.`, `${keys} needs the tag ${tag}.`)) next.tag = [...tagsOf(next), tag];
  };

  if (skills.length > 0) {
    const evil = isEvilEntry(entry) || skills.some(isEvilSkill);
    next.skills = mapSkills(entry.skills, (skill) => fitSkill(skill, { label: skillLabel(skill), grade, evil }, say));
    const fitted = listOf(next.skills);
    const intentKeys = EVIL_SKILL_KEYS.filter((key) => fitted.some((skill) => key in skill));
    if (intentKeys.length > 0 && !isEvilEntry(next)) addTag('demonic', 'EVIL_ITEM_ONLY', intentKeys.join(', '));
    for (const tag of new Set(fitted.flatMap(tagsForSkill))) {
      if (!hasTag(tagsOf(next), tag)) addTag(tag, 'TAG_REQUIRED', t('chiêu này', 'this skill'));
    }
  }

  if (entry.school_passive !== undefined) {
    const before = schoolPassivesOf(entry.school_passive);
    const usable = schoolPassivesFor(entry.type);
    const kept = [...new Set(before)].filter((key) => usable.includes(key));
    const allowed = skills.length === 0 && grade >= SCHOOL_PASSIVE_GRADE ? kept : [];
    if (
      allowed.length !== before.length &&
      say(
        'SCHOOL_PASSIVE',
        true,
        `school_passive chỉ dùng cho tâm pháp và bảo vật không có chiêu, từ bậc ${SCHOOL_PASSIVE_GRADE}; loại này nhận ${usable.join(', ')}.`,
        `school_passive only works on items without a skill, from grade ${SCHOOL_PASSIVE_GRADE}; this type takes ${usable.join(', ')}.`,
      )
    ) {
      if (allowed.length > 0) next.school_passive = allowed;
      else delete next.school_passive;
    }
    for (const key of schoolPassivesOf(next.school_passive)) {
      const tag = SCHOOL_PASSIVES[key]?.tag;
      if (tag && !tagsOf(next).includes(tag)) addTag(tag, 'TAG_REQUIRED', key);
    }
  }

  const passives = asObject(entry.passives);
  if (passives?.weapon_power !== undefined) {
    const weapons = Object.entries(asObject(passives.weapon_power) ?? {});
    const known = [...WEAPON_NAMES, ...Object.values(ORIGINAL_WEAPON)] as string[];
    const kept = weapons.filter(([kind, value]) => known.includes(kind) && num(value) > 0);
    if (
      (kept.length !== weapons.length || kept.some(([, value]) => num(value) > WEAPON_POWER_MAX) || kept.length === 0) &&
      say(
        'WEAPON_POWER',
        true,
        `weapon_power cần ${WEAPON_NAMES.join(', ')}, mỗi loại trên 0 và tối đa ${WEAPON_POWER_MAX}.`,
        `weapon_power takes ${WEAPON_NAMES.join(', ')}, each above 0 and at most ${WEAPON_POWER_MAX}.`,
      )
    ) {
      const { weapon_power: _, ...rest } = passives;
      const fitted = kept.map(([kind, value]) => [kind, Math.min(num(value), WEAPON_POWER_MAX)]);
      next.passives = kept.length > 0 ? { ...rest, weapon_power: Object.fromEntries(fitted) } : rest;
    }
  }

  if (entry.familiar !== undefined && (entry.type !== 'artifact' || skills.length > 0)) {
    const unusable = TREASURE_FAMILIAR_KEYS.filter((key) => listOf(entry.familiar).some((f) => key in f));
    const keys = unusable.join(', ');
    if (
      unusable.length > 0 &&
      say(
        'FAMILIAR_TREASURE_ONLY',
        true,
        `familiar.${keys} chỉ có tác dụng trên bảo vật (artifact không có chiêu).`,
        `familiar.${keys} only works on treasures (artifacts without a skill).`,
      )
    ) {
      const strip = (familiar: unknown) =>
        asObject(familiar) ? Object.fromEntries(Object.entries(familiar as Entry).filter(([key]) => !(unusable as string[]).includes(key))) : familiar;
      next.familiar = Array.isArray(entry.familiar) ? entry.familiar.map(strip) : strip(entry.familiar);
    }
  }

  if (entry.traits !== undefined) {
    const traits = fitTraits(entry.traits, say);
    if (traits) next.traits = traits;
    else delete next.traits;
  }
  return next;
}

/** Corrects the skills and skill bonus of a set. */
export function applySetRules(entry: Entry, say: Say): Entry {
  const tiers = asObject(entry.set_tiers);
  if (!tiers) return entry;
  const next: Entry = {};
  for (const [step, tier] of Object.entries(tiers)) {
    const out: Entry | null = asObject(tier) && { ...(tier as Entry) };
    next[step] = out ?? tier;
    if (!out) continue;
    if (out.skills !== undefined) {
      out.skills = mapSkills(out.skills, (raw) => {
        const skill = fitSkill(raw, { label: skillLabel(raw), grade: 1, evil: false, combo: true }, say);
        for (const key of COMBO_FORBIDDEN_KEYS) {
          if (!(key in skill)) continue;
          if (say('COMBO_SKILL_KEY', true, `chiêu hợp kích không được có ${key}, game sẽ bỏ cả bộ.`, `the combo skill cannot have ${key}, so the game drops the set.`)) delete skill[key];
        }
        return skill;
      });
    }
    const bonus = asObject(out.chieu_bo);
    if (bonus) {
      const fitted = { ...bonus };
      for (const [key, range] of Object.entries(SET_SKILL_BONUS)) {
        if (fitted[key] === undefined) continue;
        const value = clampToRange(num(fitted[key]), range);
        if (value !== num(fitted[key]) && say('SET_SKILL_BONUS', false, `chieu_bo.${key} ${String(fitted[key])} thành ${value}.`, `chieu_bo.${key} is ${String(fitted[key])}, it should be ${value}.`)) fitted[key] = value;
      }
      out.chieu_bo = fitted;
    }
  }
  return { ...entry, set_tiers: next };
}

const FIXABLE = () => t('Bật cân bằng, hoặc dùng "Kiểm tra và sửa".', 'Turn on rebalancing, or use "Check and repair".');

/** Lists what a correction would change. */
function listProblems(apply: (say: Say) => unknown, file: string, id: string): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  apply((code, hard, vi, en) => {
    issues.push({
      id: `${code}_${file}_${id}_${issues.length}`,
      severity: hard ? 'error' : 'warning',
      file,
      code,
      message: `${id}: ${t(vi, en)}`,
      fixHint: FIXABLE(),
    });
    return true;
  });
  return issues;
}

/** Corrects only what the game would refuse, and tells `log` what it did. */
export const hardOnly = (log: (message: string) => void): Say => (_, hard, vi, en) => {
  if (hard) log(t(vi, en));
  return hard;
};

/** Rules that make the game drop an item or ignore part of it, at any grade, and numbers unlike any item of the game. */
export function checkItemRules(entry: Entry, file: string): ValidatorIssue[] {
  return listProblems((say) => applyItemRules(entry, say), file, String(entry.id));
}

function isGearType(entry: Entry): boolean {
  return entry.type === 'artifact' || entry.type === 'technique';
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Accepted skill_power of an item. Grade 8 skills are a little stronger and have no lower limit. */
function powerRangeOf(shape: ReturnType<typeof readSkillShape>, offScale: boolean, heirloom: boolean) {
  const range = skillPowerRange(shape, offScale || heirloom ? HEIRLOOM.quality : 1);
  return offScale ? { ...range, min: 0.1 } : range;
}

/** Whether the price falls outside what the game uses at the grade. Items without a price are not for sale. */
function isPriceOut(entry: Entry, grade: number): boolean {
  const price = num(entry.price);
  const { min, max } = getGradeInfo(grade).priceRange;
  return entry.belongs_to === undefined && price > 0 && (price < min || price > max);
}

/** Checks an item against the game's balance ranges. The game does not check grade 8, which gets the upper limits of grade 7. */
export function checkItemBalance(entry: Entry, file: string): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  const id = String(entry.id);
  const grade = num(entry.grade_level);
  if (!isGearType(entry) || grade < 1 || grade > OFF_SCALE_GRADE) return issues;

  const warn = (code: string, message: string, fixHint?: string, severity: ValidatorIssue['severity'] = 'warning') =>
    issues.push({ id: `${code}_${file}_${id}_${issues.length}`, severity, file, code, message: `${id}: ${message}`, fixHint });

  if (isPriceOut(entry, grade)) {
    const { min, max } = getGradeInfo(grade).priceRange;
    warn(
      'PRICE_RANGE',
      t(`giá ${num(entry.price)} nằm ngoài khung ${min} đến ${max} của bậc ${grade}.`, `price ${num(entry.price)} is outside ${min} to ${max}, the range of grade ${grade}.`),
      t(`Giá thường gặp: ${getGradeInfo(grade).priceBase}.`, `The usual price is ${getGradeInfo(grade).priceBase}.`),
    );
  }
  const offScale = grade >= OFF_SCALE_GRADE;
  const heirloom = entry.belongs_to !== undefined;
  const skills = listOf(entry.skills);
  const role = itemRole(entry.type as ItemCategory, skills.length > 0);

  if (grade === 1 && num(entry.realm) !== 0) {
    warn('REALM_GRADE_1', t('vật phẩm bậc 1 phải có realm 0.', 'a grade 1 item must have realm 0.'));
  }

  const values = readPassives(entry.passives, entry.spiritual_power);
  const budget = measurePassives(role, grade, values, heirloom ? HEIRLOOM.passive : 1);
  if (budget.isOverBudget) {
    warn(
      'PASSIVE_OVER_BUDGET',
      budget.checkedByGame
        ? t(
            `nội tại dùng ${percent(budget.usedFraction)} mức tối đa của bậc ${grade}.`,
            `passives use ${percent(budget.usedFraction)} of the grade ${grade} maximum.`,
          )
        : t(
            `nội tại bằng ${percent(budget.usedFraction)} mức tối đa của vật phẩm bậc ${grade} không có chiêu. Game không kiểm tra vật phẩm có chiêu, nhưng món này mạnh bất thường.`,
            `passives reach ${percent(budget.usedFraction)} of what a grade ${grade} item without a skill may have. The game does not check items with a skill, but this one is unusually strong.`,
          ),
      t('Giảm nội tại hoặc bật cân bằng tự động.', 'Lower the passives or turn on rebalancing.'),
    );
  }
  if (budget.isOverSpeed) {
    warn(
      'CULTIVATION_SPEED_OVER',
      t(
        `cultivation_speed vượt trần ${roundNum(mindArtSpeedLimit(grade), 3)} của công pháp bậc ${grade}.`,
        `cultivation_speed is above ${roundNum(mindArtSpeedLimit(grade), 3)}, the limit of a grade ${grade} technique.`,
      ),
    );
  }
  if (budget.isOverSpell) {
    const limit = spellPowerLimit(role, grade);
    warn(
      'SPELL_POWER_OVER',
      t(`spell_power vượt ${limit}, mức cao nhất vật phẩm bậc ${grade} trong game có.`, `spell_power is above ${limit}, the most the game's grade ${grade} items have.`),
      t(`Đặt spell_power tối đa ${limit}.`, `Set spell_power to ${limit} or less.`),
    );
  }
  if (budget.checkedByGame && budget.isUnderBudget && budget.usedFraction > 0) {
    warn(
      'PASSIVE_UNDER_BUDGET',
      t(`nội tại yếu hơn mức thường thấy của bậc ${grade}.`, `passives are weaker than usual for grade ${grade}.`),
      undefined,
      'info',
    );
  }

  if (role === 'mind_art' && values.spiritualPower > 0) {
    const range = spiritRange(role, grade, heirloom ? HEIRLOOM.quality : 1);
    if (values.spiritualPower > range.max + 0.005 || values.spiritualPower < range.min - 0.005) {
      const [min, max] = [roundNum(range.min, 2), roundNum(range.max, 2)];
      warn(
        'SPIRITUAL_POWER_RANGE',
        t(
          `spiritual_power ${values.spiritualPower} nằm ngoài khoảng ${min} đến ${max} của bậc ${grade}.`,
          `spiritual_power ${values.spiritualPower} is outside ${min} to ${max} for grade ${grade}.`,
        ),
      );
    }
  }

  for (const skill of skills) {
    const shape = readSkillShape(skill);
    const power = num(skill.skill_power);
    const name = String(skill.name ?? '');
    const range = powerRangeOf(shape, offScale, heirloom);
    if (power > range.max + 0.005 || power < range.min - 0.005) {
      warn(
        'SKILL_POWER_RANGE',
        t(
          `chiêu "${name}" có skill_power ${power}, khoảng hợp lệ là ${range.min} đến ${range.max}.`,
          `skill "${name}" has skill_power ${power}; the accepted range is ${range.min} to ${range.max}.`,
        ),
        t(
          'Khoảng này phụ thuộc hiệu ứng, mục tiêu và cooldown, không phụ thuộc bậc.',
          'The range depends on effects, targets and cooldown, not on the grade.',
        ),
      );
    } else if (skill.fee !== undefined) {
      const fee = num(skill.fee);
      const fees = feeRange(grade, power, shape);
      if (fee > fees.max + 0.005 || fee < fees.min - 0.005) {
        warn(
          'FEE_RANGE',
          t(
            `chiêu "${name}" có fee ${fee}, nên từ ${fees.min} đến ${fees.max} ở bậc ${grade}.`,
            `skill "${name}" has fee ${fee}; ${fees.min} to ${fees.max} fits grade ${grade}.`,
          ),
        );
      }
    }
  }
  return issues;
}

export function setPassivePoints(tiers: Entry[]): number {
  let points = 0;
  for (const tier of tiers) {
    const values = readPassives(tier.passives);
    for (const spec of PASSIVE_SPECS) points += Math.max(0, values.passives[spec.key] ?? 0) * spec.cost;
    for (const spec of TESTED_STAT_SPECS) points += Math.max(0, values.stats[spec.key] ?? 0);
    for (const kind of WEAPON_NAMES) points += Math.max(0, values.weapons?.[kind] ?? 0) * WEAPON_POWER_COST;
  }
  return points;
}

/** Share of the budget the bonuses of a set use, or null when a member's grade is unknown. */
function setFraction(entry: Entry, grades: Map<string, number>): number | null {
  const members = Array.isArray(entry.set_items) ? entry.set_items.map(String) : [];
  const known = members.map((m) => grades.get(m)).filter((g): g is number => g !== undefined);
  if (known.length !== members.length || members.length < 2 || Math.min(...known) >= OFF_SCALE_GRADE) return null;
  const tierMap = asObject(entry.set_tiers) ?? {};
  const tiers = listOf(Object.values(tierMap));
  const skill = listOf(asObject(tierMap[String(members.length)])?.skills)[0];
  const bonuses = tiers.map((tier) => asObject(tier.chieu_bo)).filter((b): b is Entry => b !== null);
  return setBudgetFraction({
    pieces: members.length,
    minGrade: Math.min(...known),
    passivePoints: setPassivePoints(tiers),
    combo: skill ? { power: num(skill.skill_power), shape: { ...readSkillShape(skill), cooldown: 0 } } : null,
    momentumStacks: num(entry.momentum_stacks) || DEFAULT_MOMENTUM_STACKS,
    bonusPoints: bonuses.reduce((sum, b) => sum + setSkillBonusShare({ uy: num(b.uy), phi: num(b.phi), hoi: num(b.hoi) }), 0),
  });
}

/** Lowest skill_power left on a combo skill; below that the skill goes. */
const COMBO_POWER_MIN = 0.2;

/** Brings a set inside the rules and its budget. Passives and the combo skill shrink together. */
export function fitSet(entry: Entry, file: string, grades: Map<string, number>, changes: FixChangeLog[]): Entry {
  const id = String(entry.id);
  const log = (vi: string, en: string) => changes.push({ file, category: 'set', summary: `${id}: ${t(vi, en)}` });
  const next = applySetRules(entry, (_, __, vi, en) => {
    log(vi, en);
    return true;
  });
  const before = setFraction(next, grades);
  if (before === null || before <= 1.0001) return next;

  const down = (value: number, factor: number, digits: number) => Math.floor(value * factor * 10 ** digits + 1e-6) / 10 ** digits || undefined;
  const scale = (skillFactor: number, passiveFactor: number): Entry => {
    const tiers = Object.entries(asObject(next.set_tiers) ?? {}).map(([step, raw]) => {
      const tier: Entry = { ...(asObject(raw) ?? {}) };
      if (tier.passives !== undefined && passiveFactor < 1) {
        const values = readPassives(tier.passives);
        for (const { key } of PASSIVE_SPECS) values.passives[key] = down(values.passives[key] ?? 0, passiveFactor, 4);
        for (const { key } of TESTED_STAT_SPECS) values.stats[key] = down(values.stats[key] ?? 0, passiveFactor, 0);
        const { weapons } = values;
        if (weapons) for (const kind of WEAPON_NAMES) weapons[kind] = down(weapons[kind] ?? 0, passiveFactor, 4);
        writePassives(tier, values);
      }
      if (tier.skills !== undefined) {
        tier.skills = mapSkills(tier.skills, (skill) => ({ ...skill, skill_power: down(num(skill.skill_power), skillFactor, 2) ?? 0 }));
        if (listOf(tier.skills).some((skill) => num(skill.skill_power) < COMBO_POWER_MIN)) delete tier.skills;
      }
      return [step, tier];
    });
    return { ...next, set_tiers: Object.fromEntries(tiers) };
  };
  const fits = (candidate: Entry) => (setFraction(candidate, grades) ?? 0) <= 1.0001;

  // The combo skill gives way first, since small passives such as one point of a stat cannot shrink.
  const strongest = Math.max(0, ...listOf(Object.values(asObject(next.set_tiers) ?? {})).flatMap((tier) => listOf(tier.skills)).map((skill) => num(skill.skill_power)));
  let fitted = next;
  for (let factor = 1; !fits(fitted) && factor * strongest >= COMBO_POWER_MIN; factor -= 0.01) fitted = scale(factor, 1);
  for (let factor = 1; !fits(fitted) && factor > 0.01; factor -= 0.01) fitted = scale(factor, factor);
  if (!fits(fitted)) fitted = scale(0, 0);
  log(`hạ thưởng bộ từ ${percent(before)} về trong mức tối đa.`, `lowered the set bonus from ${percent(before)} to the maximum.`);
  return fitted;
}

export function checkSet(entry: Entry, file: string, grades: Map<string, number>): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  const id = String(entry.id);
  const add = (severity: ValidatorIssue['severity'], code: string, message: string, fixHint?: string) =>
    issues.push({ id: `${code}_${id}_${issues.length}`, severity, file, code, message, fixHint });

  const members = Array.isArray(entry.set_items) ? entry.set_items.map(String) : [];
  for (const member of members) {
    if ((grades.get(member) ?? 0) >= OFF_SCALE_GRADE) {
      add('error', 'GRADE_8_IN_SET', t(`Vật phẩm bậc 8 (${member}) không được vào bộ.`, `Grade 8 item ${member} cannot join a set.`));
    }
  }

  const tierMap = asObject(entry.set_tiers) ?? {};
  issues.push(...listProblems((say) => applySetRules(entry, say), file, id));
  const steps = Object.keys(tierMap).map(Number).sort((a, b) => a - b);
  if (members.length >= 2) {
    const expected = Array.from({ length: members.length - 1 }, (_, i) => i + 2);
    if (steps.length !== expected.length || steps.some((s, i) => s !== expected[i])) {
      add(
        'error',
        'SET_TIERS',
        t(
          `${id}: set_tiers phải có đủ các mốc ${expected.join(', ')}.`,
          `${id}: set_tiers must have every step ${expected.join(', ')}.`,
        ),
      );
    }
  }

  const fraction = setFraction(entry, grades);
  if (fraction !== null) {
    if (fraction > 1.0001) {
      add(
        'warning',
        'SET_OVER_BUDGET',
        t(
          `${id}: thưởng bộ bằng ${percent(fraction)} mức tối đa cho ${members.length} món.`,
          `${id}: the set bonus is ${percent(fraction)} of the maximum for ${members.length} items.`,
        ),
        t(
          'Thêm món, giảm nội tại, tăng số chiêu cần tích hoặc bỏ chiêu hợp kích.',
          'Add items, lower the passive, require more set skills, or drop the combo skill.',
        ),
      );
    }
  }
  return issues;
}

function writePassives(entry: Entry, values: PassiveValues): void {
  const passives: Entry = { ...(asObject(entry.passives) ?? {}) };
  for (const { key } of PASSIVE_SPECS) setOrDelete(passives, key, values.passives[key as PassiveKey]);
  if (passives.tested_stat !== undefined) {
    const stats: Entry = { ...(asObject(passives.tested_stat) ?? {}) };
    for (const { key } of TESTED_STAT_SPECS) setOrDelete(stats, key, values.stats[key as TestedStatKey]);
    if (Object.keys(stats).length > 0) passives.tested_stat = stats;
    else delete passives.tested_stat;
  }
  if (passives.weapon_power !== undefined) {
    const weapons: Entry = { ...(asObject(passives.weapon_power) ?? {}) };
    for (const kind of WEAPON_NAMES) {
      const key = ORIGINAL_WEAPON[kind] in weapons ? ORIGINAL_WEAPON[kind] : kind;
      setOrDelete(weapons, key, values.weapons?.[kind]);
    }
    if (Object.keys(weapons).length > 0) passives.weapon_power = weapons;
    else delete passives.weapon_power;
  }
  if (Object.keys(passives).length > 0) entry.passives = passives;
  else delete entry.passives;
}

function setOrDelete(obj: Entry, key: string, value: number | undefined): void {
  if (value === undefined) delete obj[key];
  else obj[key] = value;
}

/** Brings an item inside every rule and limit. Returns the same object when nothing changes. */
export function rebalanceEntry(raw: Entry, file: string, changes: FixChangeLog[]): Entry {
  if ([...checkItemRules(raw, file), ...checkItemBalance(raw, file)].every((i) => i.severity === 'info')) return raw;
  const entry = applyItemRules(raw, (_, __, vi, en) => {
    changes.push({ file, category: 'balance', summary: `${String(raw.id)}: ${t(vi, en)}` });
    return true;
  });
  if (!isGearType(entry)) return raw;
  const next: Entry = { ...entry };
  const id = String(entry.id);
  const grade = num(entry.grade_level);
  const skills = listOf(entry.skills);
  const role = itemRole(entry.type as ItemCategory, skills.length > 0);
  const log = (vi: string, en: string) =>
    changes.push({ file, category: 'balance', summary: `${id}: ${t(vi, en)}` });

  if (isPriceOut(entry, grade)) {
    next.price = clampToRange(num(entry.price), getGradeInfo(grade).priceRange);
    log(`giá ${num(entry.price)} thành ${String(next.price)}.`, `price ${num(entry.price)} changed to ${String(next.price)}.`);
  }
  const heirloom = entry.belongs_to !== undefined;
  const before = readPassives(entry.passives, entry.spiritual_power);
  const budget = measurePassives(role, grade, before, heirloom ? HEIRLOOM.passive : 1);
  if (isOverAnyLimit(budget)) {
    const fitted = fitPassives(role, grade, before, heirloom ? HEIRLOOM.passive : 1);
    writePassives(next, fitted);
    if (fitted.spiritualPower !== before.spiritualPower) next.spiritual_power = fitted.spiritualPower;
    log(
      budget.isOverBudget
        ? `hạ nội tại từ ${percent(budget.usedFraction)} về mức tối đa của bậc ${grade}.`
        : `hạ nội tại có trần riêng về mức tối đa của bậc ${grade}.`,
      budget.isOverBudget
        ? `lowered passives from ${percent(budget.usedFraction)} to the grade ${grade} maximum.`
        : `lowered passives that have their own limit to the grade ${grade} maximum.`,
    );
  }
  if (role === 'mind_art' && before.spiritualPower > 0) {
    const fitted = roundNum(clampToRange(before.spiritualPower, spiritRange(role, grade, heirloom ? HEIRLOOM.quality : 1)), 2);
    if (fitted !== before.spiritualPower) {
      next.spiritual_power = fitted;
      log(
        `spiritual_power ${before.spiritualPower} thành ${fitted}.`,
        `spiritual_power ${before.spiritualPower} changed to ${fitted}.`,
      );
    }
  }

  if (skills.length > 0) {
    const fixed = skills.map((skill) => {
      const shape = readSkillShape(skill);
      const out: Entry = { ...skill };
      const power = num(skill.skill_power);
      const range = powerRangeOf(shape, grade >= OFF_SCALE_GRADE, heirloom);
      if (power > range.max + 0.005 || power < range.min - 0.005) {
        out.skill_power = roundNum(clampToRange(power, range), 2);
        log(`skill_power ${power} thành ${out.skill_power}.`, `skill_power ${power} changed to ${out.skill_power}.`);
      }
      const fees = feeRange(grade, num(out.skill_power), shape);
      const fee = num(skill.fee);
      if (skill.fee !== undefined && (fee > fees.max + 0.005 || fee < fees.min - 0.005)) {
        out.fee = suggestedFee(grade, num(out.skill_power), shape);
        log(`fee ${fee} thành ${out.fee}.`, `fee ${fee} changed to ${out.fee}.`);
      }
      return out;
    });
    next.skills = Array.isArray(entry.skills) ? fixed : fixed[0];
  }
  if (grade === 1 && num(entry.realm) !== 0) next.realm = 0;
  return next;
}

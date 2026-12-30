import type { FixChangeLog, ItemCategory, PassiveKey, TestedStatKey, ValidatorIssue } from '../types';
import { t } from '../i18n';
import {
  COMBO_FORBIDDEN_KEYS,
  EFFECT_STATUSES,
  EVIL_SKILL_KEYS,
  EVIL_TAGS,
  FIXED_EFFECT_TURNS,
  HEIRLOOM,
  OFF_SCALE_GRADE,
  PASSIVE_SPECS,
  QUALITY_BAND,
  REFLECT_RATIO_MAX,
  TESTED_STAT_SPECS,
  TREASURE_FAMILIAR_KEYS,
  type PassiveValues,
  type SkillShape,
  DEFAULT_MOMENTUM_STACKS,
  clampToRange,
  feeRange,
  fitPassives,
  fitSkillPower,
  getGradeInfo,
  isEvilItem,
  isOverAnyLimit,
  itemRole,
  measurePassives,
  mindArtSpeedLimit,
  roundNum,
  setBudgetFraction,
  skillExtras,
  skillPowerRange,
  spellPowerLimit,
  standardSpiritualPower,
  suggestedFee,
} from '../rules/gameRules';

type Entry = Record<string, unknown>;

function asObject(value: unknown): Entry | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Entry) : null;
}

export function listOf(value: unknown): Entry[] {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return list.map(asObject).filter((x): x is Entry => x !== null);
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
  return values;
}

export function readSkillShape(skill: Entry): SkillShape {
  const type = Array.isArray(skill.skill_type) ? skill.skill_type[0] : skill.skill_type;
  return {
    skillType: String(type ?? 'attack'),
    cooldown: num(skill.cooldown),
    scope: String(skill.scope ?? ''),
    gainsIntent: num(skill.charge) > 0,
    controlChance: skill.controlChance === undefined ? undefined : num(skill.controlChance),
    ...skillExtras(skill),
    effects: listOf(skill.effects).map((e) => ({
      kind: String(e.kind ?? ''),
      turns: e.turns === undefined ? 1 : num(e.turns),
      ratio: num(e.ratio),
      chance: e.chance === undefined ? 1 : num(e.chance),
    })),
  };
}

type Fail = (code: string, message: string, fixHint: string) => void;

const failInto = (issues: ValidatorIssue[], file: string, id: string): Fail => (code, message, fixHint) =>
  issues.push({ id: `${code}_${file}_${id}_${issues.length}`, severity: 'error', file, code, message: `${id}: ${message}`, fixHint });

/** Effect rules shared by the skills of items and sets. */
function checkEffects(skills: Entry[], fail: Fail): void {
  for (const effect of skills.flatMap((skill) => listOf(skill.effects))) {
    const kind = String(effect.kind);
    const turns = FIXED_EFFECT_TURNS[kind];
    if (turns !== undefined && effect.turns !== undefined && Number(effect.turns) !== turns) {
      fail(
        'EFFECT_TURNS',
        t(`${kind} có turns ${String(effect.turns)}, game chỉ nhận ${turns}.`, `${kind} has turns ${String(effect.turns)}; the game only accepts ${turns}.`),
        t(`Đặt turns: ${turns}.`, `Set turns: ${turns}.`),
      );
    }
    if (kind === 'reflect' && num(effect.ratio) > REFLECT_RATIO_MAX) {
      fail(
        'REFLECT_RATIO',
        t(`reflect có ratio ${String(effect.ratio)}, game chỉ nhận tối đa ${REFLECT_RATIO_MAX}.`, `reflect has ratio ${String(effect.ratio)}; the game accepts at most ${REFLECT_RATIO_MAX}.`),
        t('Giảm ratio.', 'Lower the ratio.'),
      );
    }
    if (kind === 'reflect' && effect.scope === 'allies') {
      fail(
        'REFLECT_SCOPE',
        t('reflect chỉ dùng cho bản thân, không dùng scope: allies.', 'reflect only works on the user, not with scope: allies.'),
        t('Bỏ scope của hiệu ứng.', 'Remove the scope of the effect.'),
      );
    }
    if (effect.kinds === undefined) continue;
    const allowed = EFFECT_STATUSES[kind];
    const kinds = (Array.isArray(effect.kinds) ? effect.kinds : [effect.kinds]).map(String);
    if (allowed && kinds.every((k) => allowed.includes(k)) && new Set(kinds).size === kinds.length) continue;
    fail(
      'EFFECT_KINDS',
      allowed
        ? t(`kinds của ${kind} là "${kinds.join(', ')}", game sẽ bỏ nội dung này.`, `kinds of ${kind} is "${kinds.join(', ')}", so the game drops this content.`)
        : t(`hiệu ứng ${kind} không dùng được kinds, game sẽ bỏ nội dung này.`, `the effect ${kind} cannot have kinds, so the game drops this content.`),
      allowed
        ? t(`Chỉ dùng ${allowed.join(', ')}, không lặp.`, `Use only ${allowed.join(', ')}, each once.`)
        : t('Chỉ detonate và steal có kinds.', 'Only detonate and steal have kinds.'),
    );
  }
}

/** Demonic intent keys used by the skills of an item that is not on the evil path. */
export function misplacedEvilKeys(entry: Entry): string[] {
  const tags = (Array.isArray(entry.tag) ? entry.tag : [entry.tag]).map(String);
  const familiars = (Array.isArray(entry.familiar) ? entry.familiar : [entry.familiar]).map((f) => String(asObject(f)?.type ?? f));
  if (!isGearType(entry) || isEvilItem(tags, familiars)) return [];
  return EVIL_SKILL_KEYS.filter((key) => listOf(entry.skills).some((skill) => key in skill));
}

/** Rules that make the game drop an item or ignore part of it, at any grade. */
export function checkItemRules(entry: Entry, file: string): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  const skills = listOf(entry.skills);
  const fail = failInto(issues, file, String(entry.id));
  checkEffects(skills, fail);

  const evilKeys = misplacedEvilKeys(entry);
  if (evilKeys.length > 0) {
    fail(
      'EVIL_ITEM_ONLY',
      t(`${evilKeys.join(', ')} chỉ dùng cho vật phẩm Tà đạo.`, `${evilKeys.join(', ')} only works on evil path items.`),
      t(`Thêm một tag tà: ${EVIL_TAGS.join(', ')}.`, `Add an evil tag: ${EVIL_TAGS.join(', ')}.`),
    );
  }

  const isTreasure = entry.type === 'artifact' && skills.length === 0;
  const unusable = isTreasure || !isGearType(entry) ? [] : TREASURE_FAMILIAR_KEYS.filter((key) => listOf(entry.familiar).some((f) => key in f));
  if (unusable.length > 0) {
    fail(
      'FAMILIAR_TREASURE_ONLY',
      t(
        `familiar.${unusable.join(', ')} chỉ có tác dụng trên bảo vật (artifact không có chiêu).`,
        `familiar.${unusable.join(', ')} only works on treasures (artifacts without a skill).`,
      ),
      t('Bỏ khóa này hoặc bỏ chiêu.', 'Remove the key or the skill.'),
    );
  }
  return issues;
}

function isGearType(entry: Entry): boolean {
  return entry.type === 'artifact' || entry.type === 'technique';
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Whether the price falls outside what the game uses at the grade. Items without a price are not for sale. */
function isPriceOut(entry: Entry, grade: number): boolean {
  const price = num(entry.price);
  const { min, max } = getGradeInfo(grade).priceRange;
  return entry.belongs_to === undefined && price > 0 && (price < min || price > max);
}

/** Checks an item against the game's balance ranges. Grade 8 is outside the scale: only its price is checked. */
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
  if (grade >= OFF_SCALE_GRADE) return issues;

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
    const standard = standardSpiritualPower(role, grade);
    const max = standard * QUALITY_BAND.max * (heirloom ? HEIRLOOM.quality : 1);
    if (values.spiritualPower > max + 0.005 || values.spiritualPower < standard * QUALITY_BAND.min - 0.005) {
      warn(
        'SPIRITUAL_POWER_RANGE',
        t(
          `spiritual_power ${values.spiritualPower} nằm ngoài khoảng ${roundNum(standard * QUALITY_BAND.min, 2)} đến ${roundNum(max, 2)} của bậc ${grade}.`,
          `spiritual_power ${values.spiritualPower} is outside ${roundNum(standard * QUALITY_BAND.min, 2)} to ${roundNum(max, 2)} for grade ${grade}.`,
        ),
      );
    }
  }

  for (const skill of skills) {
    const shape = readSkillShape(skill);
    const power = num(skill.skill_power);
    const name = String(skill.name ?? '');
    const range = skillPowerRange(shape, heirloom ? HEIRLOOM.quality : 1);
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
    if (shape.effects.length > 2) {
      warn(
        'TOO_MANY_EFFECTS',
        t(`chiêu "${name}" có hơn 2 hiệu ứng.`, `skill "${name}" has more than 2 effects.`),
      );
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
  }
  return points;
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
  const fail = failInto(issues, file, id);
  const comboSkills = listOf(Object.values(tierMap)).flatMap((tier) => listOf(tier.skills));
  checkEffects(comboSkills, fail);
  for (const key of COMBO_FORBIDDEN_KEYS) {
    if (!comboSkills.some((skill) => key in skill)) continue;
    fail(
      'COMBO_SKILL_KEY',
      t(`chiêu hợp kích không được có ${key}, game sẽ bỏ cả bộ.`, `the combo skill cannot have ${key}, so the game drops the set.`),
      t(`Bỏ ${key}: chiêu này tự kích hoạt.`, `Remove ${key}: this skill fires on its own.`),
    );
  }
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

  const known = members.map((m) => grades.get(m)).filter((g): g is number => g !== undefined);
  if (known.length === members.length && members.length >= 2 && Math.min(...known) < OFF_SCALE_GRADE) {
    const skill = listOf(asObject(tierMap[String(members.length)])?.skills)[0];
    const fraction = setBudgetFraction({
      pieces: members.length,
      minGrade: Math.min(...known),
      passivePoints: setPassivePoints(listOf(Object.values(tierMap))),
      combo: skill ? { power: num(skill.skill_power), shape: { ...readSkillShape(skill), cooldown: 0 } } : null,
      momentumStacks: num(entry.momentum_stacks) || DEFAULT_MOMENTUM_STACKS,
    });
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
  if (Object.keys(passives).length > 0) entry.passives = passives;
  else delete entry.passives;
}

function setOrDelete(obj: Entry, key: string, value: number | undefined): void {
  if (value === undefined) delete obj[key];
  else obj[key] = value;
}

/** Moves out-of-range numbers of an item to the nearest accepted value. Returns the same object when nothing changes. */
export function rebalanceEntry(entry: Entry, file: string, changes: FixChangeLog[]): Entry {
  if (checkItemBalance(entry, file).every((i) => i.severity === 'info')) return entry;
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
  if (grade >= OFF_SCALE_GRADE) return next;

  if (entry.belongs_to === undefined) {
    const before = readPassives(entry.passives, entry.spiritual_power);
    const budget = measurePassives(role, grade, before);
    if (isOverAnyLimit(budget)) {
      const fitted = fitPassives(role, grade, before);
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
      const standard = standardSpiritualPower(role, grade);
      const fitted = roundNum(
        Math.min(standard * QUALITY_BAND.max, Math.max(standard * QUALITY_BAND.min, before.spiritualPower)),
        2,
      );
      if (fitted !== before.spiritualPower) {
        next.spiritual_power = fitted;
        log(
          `spiritual_power ${before.spiritualPower} thành ${fitted}.`,
          `spiritual_power ${before.spiritualPower} changed to ${fitted}.`,
        );
      }
    }
  }

  if (skills.length > 0) {
    const fixed = skills.map((skill) => {
      const shape = readSkillShape(skill);
      const out: Entry = { ...skill };
      const power = num(skill.skill_power);
      const range = skillPowerRange(shape, entry.belongs_to === undefined ? 1 : HEIRLOOM.quality);
      if (power > range.max + 0.005 || power < range.min - 0.005) {
        out.skill_power = fitSkillPower(power, shape);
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

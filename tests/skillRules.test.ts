import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import type { ItemDraft, SkillScope, SkillType } from '../src/core/types';
import { analyzeAndFixModZip } from '../src/core/fixer/modFixer';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { WEAPON_NAMES, getGradeInfo } from '../src/core/rules/gameRules';
import {
  COMBO_SPECIAL_KEYS,
  CONDITIONS,
  EFFECT_RULES,
  SCHOOL_PASSIVES,
  SPECIAL_KEYS,
  TRAIT_ACTIONS,
  TRAIT_EVENTS,
  basesFor,
  effectFits,
  fitTraits,
  newCondition,
  newEffect,
  newSpecial,
  schoolPassivesFor,
  specialFits,
} from '../src/core/rules/skillRules';
import { validateModFiles } from '../src/core/validator/modValidator';
import { META, item, setDraft, treasure, zipOf } from './helpers';

const TYPES: SkillType[] = ['attack', 'defense', 'healing', 'crowd_control'];
type Entry = Record<string, any>;

const problems = (files: Record<string, string>) => validateModFiles(files).filter((i) => i.severity !== 'info').map((i) => `${i.code} ${i.message}`);
const entryOf = (files: Record<string, string>, path = 'content/items/x.yaml') => (yaml.load(files[path]) as Entry[])[0];
const withSkill = (skill: Partial<ItemDraft['skill']>, change: Partial<ItemDraft> = {}) => {
  const base = item({ slug: 'x', ...change });
  return { ...base, skill: { ...base.skill, effects: [], ...skill } };
};

describe('what the form offers', () => {
  it('exports every effect and option as chosen', () => {
    for (const rule of EFFECT_RULES) {
      const options: Entry[] = [{}];
      if (rule.stacks) options.push({ stacks: 2 });
      if (rule.count) options.push({ count: 2 });
      if (rule.allies) options.push({ scope: 'allies' });
      if (rule.kind === 'reflect') options.push({ whileShield: true }, { fullHit: true });
      if (rule.kind === 'endure') options.push({ heal: 0.2 });
      for (const option of options) {
        for (const skill_type of TYPES.filter((type) => effectFits(rule.kind, type))) {
          const effect = { ...newEffect(rule.kind), ...option };
          const { files, corrections } = generateModBundle(META, [withSkill({ skill_type, effects: [effect] }, { upgrades: 7 })]);
          expect(problems(files), `${rule.kind} ${skill_type}`).toEqual([]);
          expect(corrections, `${rule.kind} ${skill_type}`).toEqual([]);
          expect(entryOf(files).skills.effects).toEqual([effect]);
        }
      }
    }
  });

  it('exports every special rule as chosen and adds the tag it needs', () => {
    const tags: string[] = [];
    for (const key of SPECIAL_KEYS) {
      for (const skill_type of TYPES.filter((type) => specialFits(key, type))) {
        const special = { [key]: newSpecial(key, skill_type) };
        const { files, corrections } = generateModBundle(META, [withSkill({ skill_type, special }, { grade: 4, realm: 2 })]);
        expect(problems(files), `${key} ${skill_type}`).toEqual([]);
        expect(corrections, `${key} ${skill_type}`).toEqual([]);
        expect(entryOf(files).skills).toMatchObject(special);
        tags.push(...entryOf(files).tag);
      }
    }
    expect(tags).toEqual(expect.arrayContaining(['demonic', 'confucian', 'familiar']));
  });

  it('accepts every condition', () => {
    for (const { key, traitOnly, on = 'hit' } of CONDITIONS) {
      const when = newCondition(key);
      const line = { on, when, do: 'nextUy', ratio: 0.25 };
      const draft = withSkill({ special: traitOnly ? {} : { bonusIf: { when, add: 0.3 } } }, { traits: [line] });
      const { files, corrections } = generateModBundle(META, [draft]);
      expect(corrections, key).toEqual([]);
      expect(entryOf(files).traits).toEqual([line]);
    }
  });

  it('accepts every trait action with every event it works on', () => {
    for (const { value: on } of TRAIT_EVENTS) {
      for (const action of TRAIT_ACTIONS) {
        const line: Entry = { on, do: action.value, ...action.usual };
        if (action.value === 'keepSword' && on !== 'controlled') continue;
        if (action.bases && !basesFor(action.value, on).includes(String(line.base ?? 'maxHp'))) continue;
        const said: string[] = [];
        fitTraits([line], (code) => said.push(code) > 0);
        expect(said, `${on} ${action.value}`).toEqual([]);
      }
    }
  });

  it('exports weapon power and school passives', () => {
    const all = schoolPassivesFor('artifact');
    const base = treasure({ slug: 'x', grade: 5, realm: 3, schoolPassives: all });
    const { files, corrections } = generateModBundle(META, [{ ...base, weaponPower: { ...base.weaponPower, sword: '0.08' } }]);
    expect(problems(files)).toEqual([]);
    expect(corrections).toEqual([]);
    expect(entryOf(files).passives.weapon_power).toEqual({ sword: 0.08 });
    expect(entryOf(files).school_passive).toEqual(all);
    expect(entryOf(files).tag).toEqual(expect.arrayContaining(['talisman', 'formation', 'demonic']));
  });

  it('opens what it exported with the same fields', async () => {
    const draft = withSkill(
      { effects: [newEffect('bleed'), newEffect('mark')], special: { pierce: 0.2, bonusIf: { when: { targetHpBelow: 0.4 }, add: 0.3 } } },
      { traits: [{ on: 'kill', do: 'heal', ratio: 0.03 }] },
    );
    const { files } = generateModBundle(META, [{ ...draft, weaponPower: { ...draft.weaponPower, saber: '0.01' } }]);
    const [opened] = (await analyzeAndFixModZip(await zipOf(files))).parsedItems;
    expect(opened.skill.effects).toEqual(draft.skill.effects);
    expect(opened.skill.special).toEqual(draft.skill.special);
    expect(opened.traits).toEqual(draft.traits);
    expect(opened.weaponPower.saber).toBe('0.01');
  });
});

/** Small repeatable random numbers. */
function dice(seed: number) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  return { next, pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] };
}
const NUMBERS = [-5, 0, 0.004, 0.3, 0.7, 1, 1.5, 2.4, 9, 99, 1e6];

/** An item with numbers and combinations that break rules everywhere. */
function wildItem(seed: number): ItemDraft {
  const { next, pick } = dice(seed);
  const n = () => pick(NUMBERS);
  const text = () => (next() < 0.4 ? String(n()) : '');
  const effect = () => ({
    kind: pick([...EFFECT_RULES.map((r) => r.kind), 'stun']),
    turns: n(),
    ratio: n(),
    chance: n(),
    ...(next() < 0.3 ? { stacks: n() } : {}),
    ...(next() < 0.3 ? { count: n() } : {}),
    ...(next() < 0.3 ? { kinds: [pick(['burn', 'chill', 'charge'])] } : {}),
    ...(next() < 0.3 ? { scope: pick(['self', 'allies', 'all']) } : {}),
    ...(next() < 0.3 ? { whileShield: true, fullHit: true, heal: n() } : {}),
    ...(next() < 0.3 ? { mark: pick(['thunder', 'nothing']) } : {}),
  });
  const wild: Record<string, unknown> = {
    pierce: n(),
    devour: pick([true, 3]),
    markTriggers: [{ mark: pick(['blood', 'nothing']), ratio: n(), chance: n() }],
    consume: { status: pick(['chill', 'bleed', 'righteous', 'burn']), ratio: n(), min: n(), hpPct: n(), frozen: n() },
    bonusIf: { when: pick([newCondition(pick(CONDITIONS).key), { targetHpBelow: n() }, {}]), to: pick([undefined, 'heal', 'control', 'turns', 'stacks', 'x']), add: n(), ...(next() < 0.4 ? { per: pick(['formations', 'x']), max: n() } : {}) },
    first: true,
    shieldTurns: n(),
    demonize: true,
    blood_essence_cost: n(),
    blood_sacrifice: true,
    edict: { rules: [pick(['no_heal', 'x'])], turns: n() },
    command: pick(['joint_strike', 'guard', 'x']),
    capture: true,
  };
  const special = Object.fromEntries(Object.entries(wild).filter(() => next() < 0.25));
  const trait = () => ({
    on: pick(TRAIT_EVENTS).value,
    do: pick(TRAIT_ACTIONS).value,
    ...(next() < 0.4 ? { when: newCondition(pick(CONDITIONS).key) } : {}),
    ...(next() < 0.4 ? { chance: n() } : {}),
    ...(next() < 0.7 ? { ratio: n(), max: n(), n: n(), turns: n() } : {}),
    ...(next() < 0.4 ? { to: pick(['target', 'self', 'allies', 'x']) } : {}),
    ...(next() < 0.4 ? { base: pick(['maxHp', 'dealt', 'taken', 'talisman']) } : {}),
    ...(next() < 0.6 ? { effect: effect() } : {}),
    ...(next() < 0.3 ? { own: true, by: 'burn', every: n(), minTargets: n(), nthTalisman: n() } : {}),
  });
  const grade = 1 + Math.floor(next() * 8);
  const base = item({ slug: `x${seed}`, grade, realm: getGradeInfo(grade).realm });
  const fill = <K extends string>(record: Record<K, string>) => Object.fromEntries(Object.keys(record).map((key) => [key, text()])) as Record<K, string>;
  return {
    ...base,
    type: pick(['artifact', 'technique'] as const),
    noSkill: next() < 0.3,
    autoBalance: next() < 0.4,
    upgrades: Math.floor(next() * (9 - grade)),
    statMultiplier: pick([1, 1.15, 3]),
    price: Math.max(0, n()),
    tags: pick(['', 'sword', 'demonic', 'confucian']),
    spiritualPower: text(),
    passives: fill(base.passives),
    testedStats: fill(base.testedStats),
    weaponPower: fill(base.weaponPower),
    schoolPassives: next() < 0.3 ? [pick([...Object.keys(SCHOOL_PASSIVES), 'x'])] : [],
    traits: Array.from({ length: Math.floor(next() * 5) }, trait),
    skill: {
      ...base.skill,
      skill_type: pick(TYPES),
      skill_power: n(),
      fee: n(),
      cooldown: Math.round(n()),
      charge: text(),
      burn: text(),
      scope: pick(['', 'all', 'spread', 'self', 'allies', 'weakest'] as SkillScope[]),
      controlChance: text(),
      controlTurns: text(),
      effects: Array.from({ length: Math.floor(next() * 4) }, effect),
      special,
    },
  };
}

describe('nothing leaves the forge outside the rules', () => {
  it('brings items with any numbers and combinations inside', { timeout: 30_000 }, () => {
    for (let seed = 1; seed <= 1500; seed++) {
      const { files } = generateModBundle(META, [wildItem(seed)]);
      expect(problems(files), `seed ${seed}`).toEqual([]);
    }
  });

  it('brings sets inside', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { next, pick } = dice(seed);
      const n = () => pick(NUMBERS);
      const items = Array.from({ length: 2 + Math.floor(next() * 4) }, (_, i) => item({ slug: `m${i}`, grade: 1 + Math.floor(next() * 7) }));
      items.forEach((x) => (x.realm = getGradeInfo(x.grade).realm));
      const { skill } = wildItem(seed);
      const draft = setDraft({
        setId: 'bo',
        selectedItemIds: items.map((x) => `${x.uid}#0`),
        twoPieceStat: pick(['divine_sense', 'max_hp', 'luck']),
        twoPieceValue: n(),
        middleTierHp: n(),
        comboSkillName: pick(['', 'Hợp Kích', 'Hợp Kích']),
        comboSkillPower: n(),
        comboType: skill.skill_type,
        comboScope: skill.scope,
        comboControlChance: skill.controlChance,
        comboEffects: skill.effects,
        comboSpecial: Object.fromEntries(Object.entries(skill.special).filter(([key]) => (COMBO_SPECIAL_KEYS as string[]).includes(key))),
        skillBonusPower: n(),
        skillBonusFee: n(),
        skillBonusCooldown: n(),
        momentumStacks: n(),
      });
      const { files } = generateModBundle(META, items, draft);
      expect(problems(files), `seed ${seed}`).toEqual([]);
    }
  });

  it('repairs an opened mod to the same rules', async () => {
    const files = generateModBundle(META, [withSkill({ effects: [newEffect('bleed')] })]).files;
    const path = 'content/items/x.yaml';
    const [entry] = yaml.load(files[path]) as Entry[];
    entry.skills = { ...entry.skills, skill_power: 40, cooldown: 9, pierce: 5, effects: [{ kind: 'bleed', turns: 50, ratio: 9, chance: 1 }] };
    entry.passives = { weapon_power: Object.fromEntries(WEAPON_NAMES.map((w) => [w, 2])) };
    entry.traits = Array(5).fill({ on: 'hit', do: 'nextUy', ratio: 9 });
    const report = await analyzeAndFixModZip(await zipOf({ ...files, [path]: yaml.dump([entry]) }), '', { rebalance: true });
    expect(report.afterIssues).toEqual([]);
    const fixed = entryOf(report.fixedFiles);
    expect(fixed.traits).toHaveLength(3);
    expect(fixed.skills).toMatchObject({ cooldown: 1, pierce: 0.4, effects: [{ kind: 'bleed', turns: 3, ratio: 0.45, chance: 0.7 }] });
  });
});

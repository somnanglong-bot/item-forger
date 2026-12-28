import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import {
  type SkillShape,
  autoScaleItemPassives,
  computePassiveBudget,
  computeUpgradeStages,
  feeRange,
  getGradeInfo,
  skillPowerRange,
  soloPassiveLimit,
} from '../src/core/rules/gameRules';
import { generateModBundle, listSetCandidates, buildSetFiles } from '../src/core/generators/modGenerator';
import { validateModFiles } from '../src/core/validator/modValidator';
import { META, item, setDraft, treasure } from './helpers';

const hit = (change: Partial<SkillShape> = {}): SkillShape => ({
  skillType: 'attack',
  cooldown: 0,
  scope: '',
  effects: [],
  ...change,
});

describe('limits of the game', () => {
  it('gives the known grade 1 limits of a treasure', () => {
    const limit = (key: Parameters<typeof soloPassiveLimit>[2]) => soloPassiveLimit('treasure', 1, key);
    expect(limit('max_hp')).toBe(0.04);
    expect(limit('body_guard')).toBe(0.02);
    expect(limit('spell_power')).toBe(0.04);
    expect(limit('cultivation_speed')).toBe(0.081);
    expect(limit('breakthrough')).toBe(0.04);
    expect(limit('concealment')).toBe(20.312);
    expect(limit('heart_demon_resistance')).toBe(0.04);
    expect(limit('tested_stat')).toBe(2);
  });

  it('grows passive limits with grade strength and gives techniques a smaller budget', () => {
    expect(soloPassiveLimit('treasure', 2, 'max_hp')).toBe(0.081);
    expect(soloPassiveLimit('treasure', 7, 'tested_stat')).toBe(30);
    expect(soloPassiveLimit('mind_art', 2, 'max_hp')).toBe(0.032);
  });

  it('derives skill power from the shape of the skill, not from the grade', () => {
    expect(skillPowerRange(hit({ effects: [{ kind: 'decay', turns: 2, ratio: 0.25, chance: 0.6 }] }))).toEqual({ min: 0.69, max: 0.88 });
    expect(skillPowerRange(hit({ cooldown: 1 }))).toEqual({ min: 0.9, max: 1.15 });
    expect(skillPowerRange(hit({ cooldown: 1, scope: 'all' })).max).toBe(0.69);
    expect(skillPowerRange(hit({ skillType: 'healing' }))).toEqual({ min: 0.9, max: 1.15 });
    expect(skillPowerRange(hit({ cooldown: 1, gainsIntent: true }))).toEqual({ min: 0.9, max: 1.5 });
  });

  it('gives the known fee range at grade 1 and higher fees at higher grades', () => {
    expect(feeRange(1, 0.9, hit())).toEqual({ min: 0.8, max: 1.2 });
    expect(feeRange(6, 1.12, hit({ cooldown: 2 }))).toEqual({ min: 12.8, max: 19.2 });
  });

  it('maps grades to realms and keeps grade 8 out of sets', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((g) => getGradeInfo(g).realm)).toEqual([0, 0, 1, 2, 3, 4, 5, 2]);
    expect(getGradeInfo(8).canJoinSet).toBe(false);
  });
});

describe('passive budget', () => {
  it('lowers over-budget passives to the limit and keeps whole stats', () => {
    const over = treasure();
    over.passives = { ...over.passives, max_hp: '0.04', spell_power: '0.04' };
    over.testedStats = { ...over.testedStats, divine_sense: '1' };
    expect(computePassiveBudget(over).isOverBudget).toBe(true);

    const fitted = autoScaleItemPassives(over);
    const budget = computePassiveBudget(fitted);
    expect(budget.isOverBudget).toBe(false);
    expect(budget.usedFraction).toBeGreaterThan(0.95);
    expect(fitted.testedStats.divine_sense).toBe('1');
  });

  it('lets the spiritual power of a treasure use part of the budget', () => {
    const withSpirit = treasure({ spiritualPower: '0.35' });
    expect(computePassiveBudget(withSpirit).usedFraction).toBeCloseTo(0.48, 2);
  });

  it('keeps every auto-balanced stage inside the limits at all grades', () => {
    for (const type of ['artifact', 'technique'] as const) {
      const strong = treasure({ type, upgrades: 7, spiritualPower: '3' });
      strong.passives = { ...strong.passives, max_hp: '0.04', cultivation_speed: '0.5' };
      strong.testedStats = { ...strong.testedStats, luck: '2' };
      const bundle = generateModBundle(META, [strong]);
      expect(bundle.itemIds).toHaveLength(8);
      expect(validateModFiles(bundle.files).filter((i) => i.severity !== 'info')).toEqual([]);
    }
    const sword = generateModBundle(META, [item({ upgrades: 7 })]);
    expect(validateModFiles(sword.files)).toEqual([]);
  });

  it('reports passives far above the budget', () => {
    const absurd = treasure({ autoBalance: false });
    absurd.passives = { ...absurd.passives, max_hp: '99' };
    const codes = validateModFiles(generateModBundle(META, [absurd]).files).map((i) => i.code);
    expect(codes).toContain('PASSIVE_OVER_BUDGET');

    const withSkill = item({ autoBalance: false });
    withSkill.passives = { ...withSkill.passives, max_hp: '99' };
    expect(validateModFiles(generateModBundle(META, [withSkill]).files).map((i) => i.code)).toContain('PASSIVE_OVER_BUDGET');
  });

  it('never makes an upgrade weaker or cheaper than the stage before', () => {
    const base = treasure({ upgrades: 7 });
    base.passives = { ...base.passives, max_hp: '0.03' };
    const stages = computeUpgradeStages('demo', base);
    for (let i = 1; i < stages.length; i++) {
      expect(stages[i].price).toBeGreaterThan(stages[i - 1].price);
      expect(stages[i].passives.max_hp!).toBeGreaterThanOrEqual(stages[i - 1].passives.max_hp!);
    }
  });

  it('trims an upgrade to grade 8 like grade 7', () => {
    const base = treasure({ upgrades: 7 });
    base.passives = { ...base.passives, max_hp: '1' };
    const stages = computeUpgradeStages('demo', base);
    expect(stages[7].passives.max_hp).toBe(stages[6].passives.max_hp);
  });

  it('uses the typed numbers when auto-balance is off', () => {
    const manual = item({ autoBalance: false, price: 500, upgrades: 2, grade: 3, realm: 1 });
    manual.skill = { ...manual.skill, skill_power: 1, fee: 3 };
    const stages = computeUpgradeStages('demo', manual);
    expect(stages.map((s) => s.price)).toEqual([500, 1000, 1500]);
    expect(stages.map((s) => s.fee)).toEqual([3, 3, 3]);
    expect(stages.map((s) => s.skillPower)).toEqual([1, 1.15, 1.32]);
  });
});

describe('sets', () => {
  const build = (grades: number[], change = {}) => {
    const items = grades.map((grade, i) => item({ grade, realm: getGradeInfo(grade).realm, slug: `mon_${i}` }));
    const candidates = listSetCandidates(META, items, []);
    const draft = setDraft({ selectedItemIds: candidates.map((c) => c.ref), ...change });
    return { items, draft, built: buildSetFiles(META, draft, candidates) };
  };
  const tiersOf = (contentYaml: string) =>
    (yaml.load(contentYaml) as Array<{ set_tiers: Record<string, Record<string, unknown>> }>)[0].set_tiers;

  it('uses max_hp at grade 1 and leaves grade 8 out', () => {
    const { built } = build([1, 2, 8]);
    expect(built!.droppedGrade8Ids).toEqual(['item.demo_mon_2']);
    expect(built!.effectiveTwoPieceStat).toBe('max_hp');
    expect(built!.effectiveTwoPieceValue).toBe(0.01);
  });

  it('keeps both the passive and the combo skill of a two-item set', () => {
    const tiers = tiersOf(build([2, 2]).built!.contentYaml);
    expect(Object.keys(tiers)).toEqual(['2']);
    expect(tiers['2']).toMatchObject({ passives: { tested_stat: { divine_sense: 1 } }, skills: { skill_power: 0.7 } });
  });

  it('writes every step up to the full set', () => {
    const tiers = tiersOf(build([2, 2, 2, 2, 2]).built!.contentYaml);
    expect(Object.keys(tiers)).toEqual(['2', '3', '4', '5']);
    expect(tiers['5'].skills).toBeDefined();
    expect(tiers['3'].passives).toEqual({ max_hp: 0.005 });
  });

  it('accepts the default bonus for three items and warns when two items get the same bonus', () => {
    const codes = (grades: number[]) => {
      const { items, draft } = build(grades);
      return validateModFiles(generateModBundle(META, items, draft).files).map((i) => i.code);
    };
    expect(codes([1, 1, 1])).toEqual([]);
    expect(codes([2, 2, 2])).toEqual([]);
    expect(codes([2, 2])).toContain('SET_OVER_BUDGET');
  });
});

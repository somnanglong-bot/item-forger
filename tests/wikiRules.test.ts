import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import {
  GRADE_TABLE,
  computeUpgradeStages,
  feeRange,
  measurePassives,
  skillPowerRange,
  type SkillShape,
} from '../src/core/rules/gameRules';
import { EFFECT_RULES, newEffect } from '../src/core/rules/skillRules';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { checkItemBalance, checkItemRules, rebalanceEntry } from '../src/core/validator/balance';
import type { FixChangeLog } from '../src/core/types';
import { META, item, treasure } from './helpers';

const entry = (change: Record<string, unknown>) => ({ id: 'item.demo_x', type: 'artifact', grade_level: 2, realm: 0, price: 70, ...change });
const codes = (change: Record<string, unknown>) => checkItemBalance(entry(change), 'x.yaml').map((i) => i.code);
const skillOf = (yamlText: string) => (yaml.load(yamlText) as Array<{ skills: Record<string, unknown> }>)[0].skills;

describe('prices', () => {
  it('warns outside the range of the grade, also at grade 8', () => {
    expect(codes({ price: 10 })).toEqual([]);
    expect(codes({ price: 151 })).toEqual(['PRICE_RANGE']);
    expect(codes({ grade_level: 8, price: 50 })).toEqual(['PRICE_RANGE']);
  });

  it('leaves items that are not for sale and heirlooms alone', () => {
    expect(codes({ price: 0 })).toEqual([]);
    expect(codes({ price: 9999, belongs_to: 'npc.a' })).toEqual([]);
  });

  it('moves a price to the nearest accepted one and brings a grade 8 skill inside the grade 7 limits', () => {
    const changes: FixChangeLog[] = [];
    const skills = { name: 'A', skill_type: 'attack', skill_power: 9, fee: 99 };
    const fixed = rebalanceEntry(entry({ grade_level: 8, price: 50, skills }), 'x.yaml', changes);
    expect(fixed).toEqual(entry({ grade_level: 8, price: 3000, skills: { ...skills, skill_power: 1.29, fee: 19 } }));
    expect(changes).toHaveLength(3);
  });

  it('keeps every balanced stage inside the range and dearer than the one before', () => {
    for (let grade = 1; grade <= 8; grade++) {
      const stages = computeUpgradeStages('demo', item({ grade, upgrades: 8 - grade }));
      stages.forEach((stage, i) => {
        const { min, max } = GRADE_TABLE[stage.grade].priceRange;
        expect(stage.price).toBeGreaterThanOrEqual(min);
        expect(stage.price).toBeLessThanOrEqual(max);
        if (i > 0) expect(stage.price).toBeGreaterThan(stages[i - 1].price);
      });
    }
  });
});

describe('spell_power', () => {
  // A grade 7 mind art of the game: 14% spell_power on top of a full budget.
  const values = { passives: { spell_power: 0.14, heart_demon_resistance: 0.18 }, stats: {}, spiritualPower: 7.5 };

  it('has its own limit outside the shared budget', () => {
    const budget = measurePassives('mind_art', 7, values);
    expect(budget).toMatchObject({ isOverBudget: false, isOverSpell: false });
    expect(measurePassives('mind_art', 6, values).isOverSpell).toBe(true);
  });

  it('is reported and lowered above the limit', () => {
    const over = { grade_level: 7, realm: 5, price: 26000, passives: { max_hp: 0.3, spell_power: 0.2 } };
    expect(codes(over)).toContain('SPELL_POWER_OVER');
    const fixed = rebalanceEntry(entry(over), 'x.yaml', []);
    expect(fixed.passives).toEqual({ max_hp: 0.3, spell_power: 0.1 });
  });

  it('is limited in balanced items', () => {
    const strong = treasure({ upgrades: 7 });
    strong.passives = { ...strong.passives, spell_power: '0.5' };
    expect(computeUpgradeStages('demo', strong).map((s) => s.passives.spell_power)).toEqual([0.02, 0.02, 0.03, 0.04, 0.06, 0.08, 0.1, 0.1]);
  });
});

it('accepts one point of passives on a grade 1 mind art', () => {
  const budget = measurePassives('mind_art', 1, { passives: { max_hp: 0.02 }, stats: {}, spiritualPower: 0.5 });
  expect(budget.isOverBudget).toBe(false);
});

describe('skills', () => {
  const hit = (change: Partial<SkillShape>): SkillShape => ({ skillType: 'attack', cooldown: 1, scope: '', effects: [], ...change });

  it('allows less power for a surer hold, soul devouring and mark bursts', () => {
    expect(skillPowerRange(hit({ skillType: 'crowd_control' })).max).toBe(1.15);
    expect(skillPowerRange(hit({ skillType: 'crowd_control', controlChance: 0.8 })).max).toBe(1.06);
    expect(skillPowerRange(hit({ skillType: 'crowd_control', controlChance: 0.3, scope: 'spread' })).max).toBe(1.01);
    expect(skillPowerRange(hit({ devours: true })).max).toBe(0.92);
    expect(skillPowerRange(hit({ triggersMarks: true })).max).toBe(0.98);
  });

  it('uses the grade 8 fee of the game', () => {
    expect(feeRange(8, 1, hit({}))).toEqual({ min: 7.8, max: 18.2 });
  });

  it('exports the hold of control skills only', () => {
    const base = item();
    const skill = { ...base.skill, controlChance: '0.7', controlTurns: '1' };
    const out = (skill_type: 'attack' | 'crowd_control') =>
      skillOf(generateModBundle(META, [{ ...base, skill: { ...skill, skill_type } }]).files['content/items/thanh_phong_kiem.yaml']);
    expect(out('crowd_control')).toMatchObject({ controlChance: 0.7, controlTurns: 1 });
    expect(out('attack')).not.toHaveProperty('controlChance');
  });
});

describe('effects', () => {
  it('exports every effect without problems, and a ratio only where the game has one', () => {
    for (const rule of EFFECT_RULES) {
      const base = item();
      const usual = newEffect(rule.kind);
      const bundle = generateModBundle(META, [
        { ...base, skill: { ...base.skill, skill_type: rule.harm ? 'attack' : 'defense', effects: [usual] } },
      ]);
      const text = bundle.files['content/items/thanh_phong_kiem.yaml'];
      const [effect] = skillOf(text).effects as Array<Record<string, unknown>>;
      expect(effect).toEqual(usual);
      expect('ratio' in effect).toBe(rule.ratio !== null);
      expect(bundle.corrections).toEqual([]);
      const [exported] = yaml.load(text) as Array<Record<string, unknown>>;
      expect([...checkItemRules(exported, 'x'), ...checkItemBalance(exported, 'x')]).toEqual([]);
    }
  });

  it('reports a reflect the game refuses', () => {
    const rules = (effect: Record<string, unknown>) =>
      checkItemRules(entry({ skills: { skill_type: 'defense', effects: [{ kind: 'reflect', turns: 2, ...effect }] } }), 'x').map((i) => i.code);
    expect(rules({ ratio: 0.3 })).toEqual([]);
    expect(rules({ ratio: 0.5 })).toEqual(['EFFECT_RATIO']);
    expect(rules({ ratio: 0.6, scope: 'allies' })).toEqual(['REFLECT_RATIO', 'REFLECT_SCOPE']);
  });
});

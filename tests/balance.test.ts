import { describe, expect, it } from 'vitest';
import {
  autoScaleItemPassives,
  computePassiveBudget,
  createDefaultItem,
  getGradeInfo,
} from '../src/core/rules/gameRules';
import { buildSetFiles, generateModBundle } from '../src/core/generators/modGenerator';
import { validateModFiles } from '../src/core/validator/modValidator';

describe('Game Balance & Set Rules', () => {
  it('enforces Grade 1-8 realm mapping and Grade 8 set exclusion', () => {
    expect(getGradeInfo(1).realm).toBe(0);
    expect(getGradeInfo(8).realm).toBe(2);
    expect(getGradeInfo(8).canJoinSet).toBe(false);
  });

  it('auto-scales over-budget passives back under 100%', () => {
    const item = createDefaultItem(1);
    item.grade = 1;
    item.passives.max_hp = '0.04';
    item.passives.spell_power = '0.04';
    item.testedStats.divine_sense = '2';

    const before = computePassiveBudget(item);
    expect(before.isOverBudget).toBe(true);

    const scaled = autoScaleItemPassives(item);
    const after = computePassiveBudget(scaled);
    expect(after.isOverBudget).toBe(false);
  });

  it('forces max_hp on 2-piece set passive when a Grade 1 item is included and drops Grade 8 items', () => {
    const lookup = new Map([
      ['item.demo_a', { grade: 1, name: 'Kiếm A' }],
      ['item.demo_b', { grade: 2, name: 'Kiếm B' }],
      ['item.demo_c', { grade: 8, name: 'Nghịch Thiên C' }],
    ]);

    const built = buildSetFiles(
      { id: 'demo', name: 'Demo', version: '1.0.0', author: 'me', upgradeYears: 5 },
      {
        setId: 'bo_demo',
        name: 'Bộ Demo',
        description: 'Test',
        selectedItemIds: ['item.demo_a', 'item.demo_b', 'item.demo_c'],
        twoPieceStat: 'divine_sense',
        twoPieceValue: 1,
        comboSkillName: 'Hợp Kích',
        comboSkillPower: 0.75,
        momentumStacks: 3,
        comboEffectKind: 'decay',
        comboEffectTurns: 2,
        comboEffectRatio: 0.25,
        comboEffectChance: 0.6,
      },
      lookup,
    );

    expect(built).not.toBeNull();
    expect(built!.droppedGrade8Ids).toEqual(['item.demo_c']);
    expect(built!.effectiveTwoPieceStat).toBe('max_hp');
  });

  it('generates a clean default mod that passes full validator checks with 0 issues', () => {
    const item = createDefaultItem(1);
    const bundle = generateModBundle(
      { id: 'vi_du', name: 'My Item Mod', version: '1.0.0', author: 'me', upgradeYears: 5 },
      [item],
    );
    const issues = validateModFiles(bundle.files);
    expect(issues).toHaveLength(0);
  });
});

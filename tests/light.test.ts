import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { CATALOG } from '../src/core/content/catalog';
import { checkContent } from '../src/core/content/contentRules';
import { analyzeAndFixModZip } from '../src/core/fixer/modFixer';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { ELEMENTS } from '../src/core/rules/gameRules';
import { newEffect } from '../src/core/rules/skillRules';
import { applyItemRules } from '../src/core/validator/balance';
import { validateModFiles } from '../src/core/validator/modValidator';
import { META, item, zipOf } from './helpers';

/** Night Pearl Lamp, as game version 0.3.7e writes it. */
const LAMP = {
  id: 'item.demo_lamp', name: 'Dạ Minh Đăng', type: 'artifact', grade_level: 3, realm: 1, price: 240, element: ['light'], shape: ['XX'], description: 'Đèn.',
  skills: { name: 'Dạ Minh Phổ Chiếu', fee: 2, cooldown: 0, skill_power: 0.74, skill_type: 'attack', effects: [{ kind: 'illuminated', turns: 2, chance: 0.6 }] },
};

describe('the Light element', () => {
  it('can be chosen and is exported under the name the game uses', () => {
    expect(ELEMENTS.map((e) => e.value)).toContain('light');
    const bundle = generateModBundle(META, [item({ element: 'light' })], null, [], null);
    const entries = Object.entries(bundle.files).filter(([p]) => p.startsWith('content/items/')).flatMap(([, text]) => yaml.load(text) as Array<{ element: string[] }>);
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) expect(entry.element).toEqual(['light']);
    expect(validateModFiles(bundle.files)).toEqual([]);
  });

  it('leaves an item of the game as it is', () => {
    const said: string[] = [];
    const out = applyItemRules(structuredClone(LAMP), (code) => { said.push(String(code)); return true; });
    expect(said).toEqual([]);
    expect(out).toEqual(LAMP);
  });

  it('starts illuminated with the usual numbers and no strength', () => {
    expect(newEffect('illuminated')).toEqual({ kind: 'illuminated', turns: 2, chance: 0.6 });
  });

  it('is not turned into neutral when a mod is checked', async () => {
    const zip = await zipOf({ 'mod.yaml': yaml.dump({ id: 'demo', name: 'Demo', version: '1.0.0', api_version: 1, content_keys: 'en' }), 'content/items/lamp.yaml': yaml.dump([LAMP]) });
    const result = await analyzeAndFixModZip(zip);
    expect(JSON.stringify(result)).toContain('light');
    expect(JSON.stringify(result)).not.toContain('neutral');
  });

  it('is accepted on enemies and their skills, and a made-up element is not', () => {
    const found = (element: string) =>
      checkContent({ id: 'enemy.demo_x', name: 'X', type: 'cultivator', realm: 1, element: [element] }, 'enemy', { modId: 'demo', known: new Set() }).map((f) => f.code);
    expect(found('light')).toEqual([]);
    expect(found('lumen')).toContain('UNKNOWN_VALUE');
    expect(JSON.stringify(CATALOG.shapes.EnemySkillDef.element)).toContain('"light"');
  });
});

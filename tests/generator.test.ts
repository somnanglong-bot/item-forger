import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import type { ImportedModItem } from '../src/core/types';
import { generateModBundle, importedRef, parseMaterials } from '../src/core/generators/modGenerator';
import { inspectMainJsAst } from '../src/core/validator/mainJsAst';
import { validateModFiles } from '../src/core/validator/modValidator';
import { META, item, setDraft } from './helpers';

const load = (text: string) => (yaml.load(text) as Array<Record<string, any>>)[0];

describe('export', () => {
  it('writes a default mod without problems', () => {
    const bundle = generateModBundle(META, [item()]);
    expect(validateModFiles(bundle.files)).toEqual([]);
    expect(bundle.issues).toEqual([]);
  });

  it('keeps items that share an id and says so', () => {
    const bundle = generateModBundle(META, [item({ slug: 'kiem', upgrades: 1 }), item({ slug: 'kiem' }), item({ slug: 'kiem_t2' })]);
    expect(new Set(bundle.itemIds).size).toBe(4);
    expect(bundle.itemIds).toEqual(['item.demo_kiem', 'item.demo_kiem_t2', 'item.demo_kiem_2', 'item.demo_kiem_t2_2']);
    expect(bundle.issues.map((i) => i.code)).toEqual(['DUPLICATE_SLUG', 'DUPLICATE_SLUG']);
  });

  it('reports broken extra keys and adds valid ones without replacing form fields', () => {
    expect(generateModBundle(META, [item({ moreKeysYaml: 'a: [1' })]).issues[0].code).toBe('MORE_KEYS_YAML');
    const entry = load(generateModBundle(META, [item({ slug: 'k', moreKeysYaml: 'across_lives: true\nname: Other' })]).files['content/items/k.yaml']);
    expect(entry.across_lives).toBe(true);
    expect(entry.name).toBe('Thanh Phong Kiếm');
  });

  it('raises a chance the game would refuse and says so', () => {
    const draft = item({ slug: 'k' });
    draft.skill = { ...draft.skill, effects: [{ kind: 'bleed', turns: 2, ratio: 0.2, chance: 0 }] };
    const { files, corrections } = generateModBundle(META, [draft]);
    expect(load(files['content/items/k.yaml']).skills.effects[0].chance).toBe(0.25);
    expect(corrections.map((c) => c.summary).join()).toContain('chance 0');
  });

  it('writes a valid script for names with quotes and backslashes', () => {
    const name = `Kiếm "A" 'B' \\`;
    const { files } = generateModBundle({ ...META, name }, [item({ name })]);
    expect(inspectMainJsAst(files['main.js'], 'demo').issues).toEqual([]);
  });

  it('adds a recipe only with materials', () => {
    expect(parseMaterials('item.a: 2\nitem.b x 3, item.c')).toEqual([
      { id: 'item.a', number: 2 },
      { id: 'item.b', number: 3 },
      { id: 'item.c', number: 1 },
    ]);
    const entries = (materials: string) =>
      yaml.load(generateModBundle(META, [item({ slug: 'k', includeRecipe: true, recipeMaterials: materials })]).files['content/items/k.yaml']) as any[];
    expect(entries('')).toHaveLength(1);
    expect(entries('item.a: 2')[1]).toMatchObject({ id: 'dp.demo_k', produces: 'item.demo_k', main_materials: [{ id: 'item.a', number: 2 }] });
  });
});

describe('sets in the export', () => {
  const imported: ImportedModItem = {
    fullId: 'item.other_ao',
    name: 'Áo',
    grade: 2,
    sourceModId: 'other',
    sourceZipName: 'other.zip',
    rawEntry: { id: 'item.other_ao', name: 'Áo', type: 'artifact', grade_level: 2, realm: 0, element: ['fire'], price: 40, shape: ['X'] },
    i18n: { en: { name: 'Robe' } },
    icon: { base64: btoa('icon'), ext: 'webp' },
  };

  it('follows renamed mods and items', () => {
    const items = [item({ slug: 'a', grade: 2 }), item({ slug: 'b', grade: 2 }), item({ slug: 'c', grade: 2 })];
    const draft = setDraft({ selectedItemIds: items.map((i) => `${i.uid}#0`) });
    items[0] = { ...items[0], slug: 'renamed' };
    const { files } = generateModBundle({ ...META, id: 'moi' }, items, draft);
    expect(load(files['content/sets/thanh_phong_bo.yaml']).set_items).toEqual(['item.moi_renamed', 'item.moi_b', 'item.moi_c']);
  });

  it('copies an imported item under an id of this mod, with translation, icon and panel entry', () => {
    const items = [item({ slug: 'a', grade: 2 }), item({ slug: 'b', grade: 2 })];
    const draft = setDraft({ selectedItemIds: [`${items[0].uid}#0`, `${items[1].uid}#0`, importedRef(imported)] });
    const bundle = generateModBundle(META, items, draft, [imported]);
    expect(load(bundle.files['content/items/ao.yaml']).id).toBe('item.demo_ao');
    expect(yaml.load(bundle.files['i18n/en/items/ao.yaml'])).toEqual({ 'item.demo_ao': { name: 'Robe' } });
    expect(bundle.binaryAssets['img/items/demo_ao.webp']).toBeDefined();
    expect(bundle.files['main.js']).toContain('"item.demo_ao"');
    expect(validateModFiles(bundle.files)).toEqual([]);
  });
});

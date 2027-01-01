import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { analyzeAndFixModZip, createDemoBrokenMod, importItemsFromModZip } from '../src/core/fixer/modFixer';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { inspectMainJsAst } from '../src/core/validator/mainJsAst';
import { zipOf } from './helpers';

const MOD = 'id: demo\nname: Demo # my note\nversion: 1.0.0\napi_version: 1\ncontent_keys: en\n';
const SCRIPT = `// hand written\nconst MOD_ID = 'demo';\n(window.tuTienMods ??= []).push({ id: MOD_ID, boot(tt, mod) {}, ready(tt, mod) {} });\n`;
const SWORD = `# my sword
- id: item.demo_kiem
  name: Kiếm
  type: artifact
  grade_level: 5
  realm: 3
  element: [metal, fire]
  price: 3200
  shape: [X, X]
  across_lives: true
  weapon_kind: sword
  passives: { weapon_power: { sword: 0.1 }, max_hp: 0.01 }
  skills:
    name: Trảm
    skill_type: attack
    skill_power: 0.7
    fee: 9
    cooldown: 1
    pierce: 0.2
    effects:
      - { kind: detonate, turns: 1, ratio: 0.6, chance: 1, kinds: [poison] }
      - { kind: bleed, turns: 2, ratio: 0.1, chance: 0.5 }
`;

describe('repairing the known broken mod', () => {
  it('leaves no problems behind', async () => {
    const { zipBytes, validatorLog } = await createDemoBrokenMod();
    const report = await analyzeAndFixModZip(zipBytes, validatorLog, { rebalance: true });

    expect(report.modId).toBe('u_anh_ma_kiem');
    expect(report.beforeIssues.length).toBeGreaterThan(5);
    expect(report.afterIssues).toEqual([]);

    const script = inspectMainJsAst(report.fixedFiles['main.js'], 'u_anh_ma_kiem');
    expect(script.registeredIds).toEqual(['u_anh_ma_kiem']);
    expect(report.fixedFiles['main.original.js']).toContain('initMod');
    expect(report.fixedFiles['content/items/u_anh_ma_kiem.yaml']).toMatch(/^- id: item\.u_anh_ma_kiem/);
    expect(yaml.load(report.fixedFiles['i18n/vi/items/u_anh_ma_kiem_t2.yaml'])).toEqual({
      'item.u_anh_ma_kiem_u_anh_ma_kiem_t2': { name: 'U Ảnh Ma Kiếm +1', 'skills.name': 'U Ảnh Trảm' },
    });
  });

  it('changes balance numbers only when asked', async () => {
    const { zipBytes } = await createDemoBrokenMod();
    const report = await analyzeAndFixModZip(zipBytes);
    expect(report.changes.some((c) => c.category === 'balance')).toBe(false);
    expect(report.afterIssues.every((i) => i.severity === 'warning')).toBe(true);
    expect(report.afterIssues.map((i) => i.code)).toContain('SKILL_POWER_RANGE');
  });
});

describe('leaving working files alone', () => {
  it('returns a healthy mod byte for byte', async () => {
    const files = {
      'mod.yaml': MOD,
      'main.js': SCRIPT,
      'content/items/kiem.yaml': SWORD,
      'content/patch/easy.yaml': 'item.thiet_kiem: { price: 14 }\n',
      'content/enemies/e.yaml': '- id: enemy.demo_soi\n  name: Sói\n  type: demon_beast\n  realm: 1\n',
      'content/bang/gia.csv': 'id,price\nitem.thiet_khoang,6\n',
      'i18n/vi/items/kiem.yaml': 'item.demo_kiem:\n  name: Kiếm\n  skills.description: Mô tả\n',
      'i18n/zh/items/kiem.yaml': 'item.demo_kiem:\n  name: 剑\n',
      'i18n/zh/_ui.yaml': 'menu.play: 开始\n',
      'i18n/zh/items/base.yaml': 'item.thiet_kiem:\n  name: 铁剑\n',
    };
    const report = await analyzeAndFixModZip(await zipOf(files));
    expect(report.changes).toEqual([]);
    expect(report.fixedFiles).toEqual(files);
    expect(report.afterIssues).toEqual([]);
  });

  it('keeps a script under another name', async () => {
    const report = await analyzeAndFixModZip(
      await zipOf({ 'mod.yaml': `${MOD}script: src/mod.js\n`, 'src/mod.js': SCRIPT, 'content/items/kiem.yaml': SWORD }),
    );
    expect(report.fixedFiles['src/mod.js']).toBe(SCRIPT);
    expect(report.fixedFiles['main.js']).toBeUndefined();
  });

  it('keeps and reports a content file it cannot read', async () => {
    const broken = '- id: item.demo_x\n  name: "open\n  price: 3\n';
    const report = await analyzeAndFixModZip(await zipOf({ 'mod.yaml': MOD, 'content/items/x.yaml': broken }));
    expect(report.fixedFiles['content/items/x.yaml']).toBe(broken);
    expect(report.afterIssues.map((i) => i.code)).toEqual(['YAML_PARSE_ERROR']);
  });

  it('does not touch content with Vietnamese keys', async () => {
    const files = {
      'mod.yaml': 'id: demo\nname: Demo\nversion: 1.0.0\napi_version: 1\n',
      'content/items/kiem.yaml': '- id: item.demo_kiem\n  ten: Kiếm\n  loai: phap_khi\n  pham_cap: 2\n  gia: 40\n',
    };
    const report = await analyzeAndFixModZip(await zipOf(files));
    expect(report.fixedFiles).toEqual(files);
    expect(report.editable).toBe(false);
  });

  it('leaves the type of pills and other items alone', async () => {
    const pill = '- id: item.demo_dan\n  name: Đan\n  type: pill\n  grade_level: 2\n  price: 10\n';
    const report = await analyzeAndFixModZip(await zipOf({ 'mod.yaml': MOD, 'content/items/dan.yaml': pill }));
    expect(report.fixedFiles['content/items/dan.yaml']).toBe(pill);
    expect(report.afterIssues).toEqual([]);
  });
});

describe('repairs', () => {
  it('corrects a wrong id in place and keeps the rest of the script', async () => {
    const report = await analyzeAndFixModZip(
      await zipOf({ 'mod.yaml': MOD, 'main.js': SCRIPT.replace("= 'demo'", "= 'old'"), 'content/items/kiem.yaml': SWORD }),
    );
    expect(report.fixedFiles['main.js']).toBe(SCRIPT.replace("'demo'", '"demo"'));
    expect(report.afterIssues).toEqual([]);
  });

  it('merges repeated translations inside one language only', async () => {
    const report = await analyzeAndFixModZip(
      await zipOf({
        'mod.yaml': MOD,
        'content/items/kiem.yaml': SWORD,
        'i18n/vi/a.yaml': 'item.demo_kiem: { name: Một, hint: Gợi ý }\n',
        'i18n/vi/b.yaml': 'item.demo_kiem: { name: Hai }\nitem.demo_gone: { name: Mất }\n',
        'i18n/zh/a.yaml': 'item.demo_kiem: { name: 剑 }\n',
      }),
    );
    expect(yaml.load(report.fixedFiles['i18n/vi/a.yaml'])).toEqual({ 'item.demo_kiem': { name: 'Hai', hint: 'Gợi ý' } });
    expect(report.fixedFiles['i18n/vi/b.yaml']).toBeUndefined();
    expect(report.fixedFiles['i18n/zh/a.yaml']).toContain('剑');
    expect(report.afterIssues).toEqual([]);
  });

  it('gives a missing id the right prefix', async () => {
    const report = await analyzeAndFixModZip(
      await zipOf({
        'mod.yaml': MOD,
        'content/recipes/ren.yaml': '- name: Rèn\n  produces: item.demo_kiem\n',
        'content/encounters/gap.yaml': '- name: Gặp\n  kind: event\n',
        'content/items/kiem.yaml': SWORD,
      }),
    );
    expect(report.fixedFiles['content/recipes/ren.yaml']).toContain('id: dp.demo_ren');
    expect(report.afterIssues.map((i) => [i.file, i.code])).toContainEqual(['content/encounters/gap.yaml', 'MISSING_ENTRY_ID']);
  });

  it('adds missing set steps and removes grade 8 members', async () => {
    const plain = (slug: string, grade: number) =>
      `- { id: item.demo_${slug}, name: ${slug}, type: artifact, grade_level: ${grade}, realm: 2, element: [fire], price: 5, shape: [X] }\n`;
    const report = await analyzeAndFixModZip(
      await zipOf({
        'mod.yaml': MOD,
        'content/items/all.yaml': plain('a', 4) + plain('b', 4) + plain('c', 4) + plain('d', 8),
        'content/sets/bo.yaml':
          '- id: bo.demo_bo\n  name: Bộ\n  set_items: [item.demo_a, item.demo_b, item.demo_c, item.demo_d]\n  set_tiers:\n    2: { passives: { max_hp: 0.01 } }\n    4: { skills: { name: Hợp, skill_type: attack, skill_power: 0.9 } }\n',
      }),
    );
    const [set] = yaml.load(report.fixedFiles['content/sets/bo.yaml']) as any[];
    expect(set.set_items).toEqual(['item.demo_a', 'item.demo_b', 'item.demo_c']);
    expect(Object.keys(set.set_tiers)).toEqual(['2', '3']);
    expect(set.set_tiers['3'].skills.name).toBe('Hợp');
    expect(report.afterIssues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('reports ids the game would refuse', async () => {
    const wrong = SWORD.replace('item.demo_kiem', 'item.kiem');
    const report = await analyzeAndFixModZip(await zipOf({ 'mod.yaml': MOD, 'content/items/k.yaml': wrong }));
    expect(report.afterIssues.map((i) => i.code)).toEqual(['ID_WITHOUT_MOD_PREFIX']);
    const allowed = await analyzeAndFixModZip(
      await zipOf({ 'mod.yaml': `${MOD}overrides: [item.kiem]\n`, 'content/items/k.yaml': wrong }),
    );
    expect(allowed.afterIssues).toEqual([]);
  });
});

describe('opening a mod in the forge', () => {
  const files = {
    'demo/mod.yaml': `${MOD}options: [{ key: x, type: bool }]\n`,
    'demo/main.js': SCRIPT,
    'demo/content/items/kiem.yaml': SWORD,
    'demo/content/enemies/e.yaml': '- id: enemy.demo_soi\n  name: Sói\n  type: demon_beast\n  realm: 1\n',
    'demo/i18n/vi/items/kiem.yaml': 'item.demo_kiem: { name: Kiếm, skills.description: Mô tả }\n',
    'demo/i18n/zh/items/kiem.yaml': 'item.demo_kiem: { name: 剑 }\n',
    'demo/img/items/demo_kiem.webp': new Uint8Array([1, 2, 3]),
    'demo/img/enemies/demo_soi.webp': new Uint8Array([4]),
  };

  it('exports the same mod again', async () => {
    const report = await analyzeAndFixModZip(await zipOf(files));
    const bundle = generateModBundle(report.parsedMeta, report.parsedItems, null, [], report.carried, report.parsedContents);
    expect(yaml.load(bundle.files['content/items/kiem.yaml'])).toEqual(yaml.load(SWORD));
    expect(yaml.load(bundle.files['mod.yaml'])).toMatchObject({ id: 'demo', options: [{ key: 'x', type: 'bool' }] });
    expect(bundle.files['main.js']).toBe(SCRIPT);
    expect(bundle.files['content/enemies/e.yaml']).toBe(files['demo/content/enemies/e.yaml']);
    expect(bundle.files['i18n/zh/items/kiem.yaml']).toBe(files['demo/i18n/zh/items/kiem.yaml']);
    expect(yaml.load(bundle.files['i18n/vi/items/kiem.yaml'])).toEqual({
      'item.demo_kiem': { name: 'Kiếm', 'skills.name': 'Trảm', 'skills.description': 'Mô tả' },
    });
    expect([...bundle.binaryAssets['img/items/demo_kiem.webp']]).toEqual([1, 2, 3]);
    expect([...bundle.binaryAssets['img/enemies/demo_soi.webp']]).toEqual([4]);
  });

  it('follows a new mod id through the kept files', async () => {
    const report = await analyzeAndFixModZip(await zipOf(files));
    const bundle = generateModBundle({ ...report.parsedMeta, id: 'moi' }, report.parsedItems, null, [], report.carried, report.parsedContents);
    expect(bundle.files['content/enemies/e.yaml']).toContain('enemy.moi_soi');
    expect(bundle.files['i18n/zh/items/kiem.yaml']).toContain('item.moi_kiem');
    expect(bundle.files['main.js']).toContain("MOD_ID = 'moi'");
    expect(bundle.binaryAssets['img/enemies/moi_soi.webp']).toBeDefined();
  });

  it('keeps the upgrade panel of a mod made here', async () => {
    const report = await analyzeAndFixModZip(await zipOf(files));
    const first = generateModBundle(
      { ...report.parsedMeta, upgradeYears: 8 },
      [{ ...report.parsedItems[0], upgrades: 1 }],
    );
    const again = await analyzeAndFixModZip(await zipOf(first.files));
    expect(again.parsedMeta.upgradeYears).toBe(8);
    const second = generateModBundle(again.parsedMeta, again.parsedItems, null, [], again.carried, again.parsedContents);
    expect(second.files['main.js']).toBe(first.files['main.js']);
  });
});

describe('importing items for a set', () => {
  it('reads translations and icons', async () => {
    const [sword] = await importItemsFromModZip(
      await zipOf({
        'mod.yaml': MOD,
        'content/items/kiem.yaml': SWORD,
        'i18n/zh/items/kiem.yaml': 'item.demo_kiem: { name: 剑 }\n',
        'img/items/demo_kiem.webp': new Uint8Array([1]),
      }),
      'demo.zip',
    );
    expect(sword).toMatchObject({ fullId: 'item.demo_kiem', sourceModId: 'demo', i18n: { zh: { name: '剑' } }, icon: { ext: 'webp' } });
  });
});

describe('reading main.js', () => {
  it('flags calls that only work in boot, but accepts addAction in ready', () => {
    const code = (call: string) =>
      `(window.tuTienMods = window.tuTienMods || []).push({ id: 'demo', boot() {}, ready(tt, mod) { ${call} } });`;
    expect(inspectMainJsAst(code("mod.addContent('items', [])"), 'demo').issues.map((i) => i.code)).toEqual(['BOOT_API_IN_READY']);
    expect(inspectMainJsAst(code("mod.addAction('x', () => {})"), 'demo').issues).toEqual([]);
  });
});

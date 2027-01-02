import { describe, expect, it, vi } from 'vitest';
import yaml from 'js-yaml';
import { CATALOG, kindOf } from '../src/core/content/catalog';
import { LIMITS, checkContent, fitContent } from '../src/core/content/contentRules';
import { draftsFrom, patchDraft, showEntry, storeEntry } from '../src/core/content/drafts';
import { KINDS, PRESETS, blankEntry } from '../src/core/content/kinds';
import { analyzeAndFixModZip } from '../src/core/fixer/modFixer';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { Handbook, readPackEntries } from '../src/core/handbook';
import { validateModFiles } from '../src/core/validator/modValidator';
import type { ContentDraft } from '../src/core/types';
import { META, item, zipOf } from './helpers';
import { upgradeSavedData, useForgeStore } from '../src/store/useForgeStore';

const draft = (data: Record<string, unknown>, more: Partial<ContentDraft> = {}): ContentDraft => ({ uid: String(data.id), data: storeEntry(data, 'demo'), ...more });
const preset = (key: string) => draftsFrom(PRESETS.find((p) => p.key === key)!, 'demo', new Set());
const build = (contents: ContentDraft[], items = [] as ReturnType<typeof item>[]) => generateModBundle(META, items, null, [], null, contents);
const entriesOf = (files: Record<string, string>) => new Map(readPackEntries(files).map((e) => [String(e.id), e]));

const ENEMY = { id: 'enemy.demo_soi', name: 'Sói', type: 'demon_beast', realm: 1 };
const EVENT = { id: 'ev.demo_gap', kind: 'battle', name: 'Gặp', text: 'Gặp sói.', choices: [{ text: 'Đánh', effects: [{ combat: 'enemy.demo_soi' }] }] };

describe('the catalog', () => {
  it('has a place in the forge for every kind of the game', () => {
    expect(KINDS.map((k) => k.kind).sort()).toEqual(Object.keys(CATALOG.types).sort());
  });

  it('only limits fields that exist', () => {
    const wrong = Object.entries(LIMITS).flatMap(([shape, keys]) => Object.keys(keys).filter((k) => !CATALOG.shapes[shape]?.[k]).map((k) => `${shape}.${k}`));
    expect(wrong).toEqual([]);
  });

  it('can start every kind with its required fields', () => {
    for (const { kind } of KINDS) {
      const entry = blankEntry(kind, `${kind}.demo_x`);
      const missing = Object.entries(CATALOG.shapes[CATALOG.types[kind]]).filter(([k, f]) => f.r && !(k in entry));
      expect(missing, kind).toEqual([]);
    }
  });
});

describe('starting points', () => {
  it.each(PRESETS.map((p) => [p.key]))('%s exports without any problem', (key) => {
    const contents = preset(key);
    const bundle = build(contents);
    expect(bundle.issues).toEqual([]);
    expect(bundle.corrections).toEqual([]);
    expect(bundle.contentIds).toHaveLength(contents.length);
    expect(validateModFiles(bundle.files)).toEqual([]);
  });
});

describe('exporting other kinds', () => {
  it('leaves the script out of a mod without forged items', () => {
    const bundle = build([draft(ENEMY)]);
    expect(bundle.files['main.js']).toBeUndefined();
    expect(yaml.load(bundle.files['mod.yaml'])).not.toHaveProperty('script');
    expect(yaml.load(bundle.files['content/enemies/soi.yaml'])).toEqual([ENEMY]);
  });

  it('keeps an entry the game would refuse out of the mod, and what depends on it', () => {
    const bundle = build([draft({ ...ENEMY, type: '' }), draft(EVENT), draft({ ...ENEMY, id: 'enemy.demo_ho' })]);
    expect(bundle.contentIds).toEqual(['enemy.demo_ho']);
    expect(bundle.issues.map((i) => i.code)).toEqual(['REQUIRED', 'MISSING_REF']);
  });

  it('moves numbers inside the limits and says so', () => {
    const bundle = build([draft({ ...ENEMY, realm: 9, actions: 0, body_guard: 0.9 })]);
    expect(entriesOf(bundle.files).get(ENEMY.id)).toMatchObject({ realm: 5, actions: 1, body_guard: 0.6 });
    expect(bundle.corrections).toHaveLength(3);
  });

  it('follows a new mod id through every reference', () => {
    const contents = [draft(ENEMY), draft(EVENT)];
    const bundle = generateModBundle({ ...META, id: 'moi' }, [], null, [], null, contents);
    expect(bundle.issues).toEqual([]);
    expect(entriesOf(bundle.files).get('ev.moi_gap')).toMatchObject({ choices: [{ effects: [{ combat: 'enemy.moi_soi' }] }] });
  });

  it('does not take a longer word for the mod id', () => {
    const data = { a: 'item.demo_x', b: 'item.my_demo_x', c: 'demo_flag', d: 'demon_beast' };
    expect(storeEntry(data, 'demo')).toEqual({ a: 'item.%mod%_x', b: 'item.my_demo_x', c: '%mod%_flag', d: 'demon_beast' });
    expect(showEntry(storeEntry(data, 'demo'), 'demo')).toEqual(data);
    // A mod named like one of the game's own words
    const entry = { add_item: 'item.add_x', type: 'demon_beast' };
    expect(storeEntry(entry, 'add')).toEqual({ add_item: 'item.%mod%_x', type: 'demon_beast' });
    expect(storeEntry(entry, 'demon')).toEqual(entry);
  });

  it('writes changes to the base game under patch', () => {
    const change = { ...patchDraft('enemy'), data: { id: 'enemy.soi_xam', realm: 2 } };
    const bundle = build([change]);
    expect(bundle.issues).toEqual([]);
    expect(yaml.load(bundle.files['mod.yaml'])).toMatchObject({ patch: { 'enemy.soi_xam': { realm: 2 } } });
    expect(build([patchDraft('enemy')]).issues.map((i) => i.code)).toEqual(['CONTENT_ID']);
  });

  it('accepts a reference to a forged item and refuses an unknown one', () => {
    const gives = (id: string) => draft({ ...EVENT, choices: [{ text: 'Lấy', effects: [{ add_item: id }] }] });
    const sword = item({ slug: 'kiem' });
    expect(build([gives('item.demo_kiem')], [sword]).issues).toEqual([]);
    expect(build([gives('item.demo_dao')], [sword]).issues.map((i) => i.code)).toEqual(['MISSING_REF']);
    expect(build([gives('item.thiet_kiem')], [sword]).issues).toEqual([]);
  });

  it('refuses the wrong kind of id', () => {
    expect(build([draft({ ...EVENT, choices: [{ text: 'Đánh', effects: [{ combat: 'item.thiet_kiem' }] }] })]).issues.map((i) => i.code)).toEqual(['WRONG_REF']);
  });
});

describe('opening a mod with other content', () => {
  const files = {
    'mod.yaml': 'id: demo\nname: Demo\nversion: 1.0.0\napi_version: 1\ncontent_keys: en\n',
    'content/a.yaml': yaml.dump([ENEMY, { ...ENEMY, id: 'enemy.demo_ho', name: 'Hổ' }]),
    'content/e.yaml': yaml.dump([EVENT]),
    'i18n/en/a.yaml': yaml.dump({ 'enemy.demo_soi': { name: 'Wolf' }, 'enemy.demo_ho': { name: 'Tiger' }, 'ev.demo_gap': { 'choices.0.text': 'Fight' } }),
  };

  it('can be edited and exported again', async () => {
    const report = await analyzeAndFixModZip(await zipOf(files));
    expect(report.afterIssues).toEqual([]);
    expect(report.editable).toBe(true);
    expect(report.parsedContents).toHaveLength(3);
    const same = generateModBundle(report.parsedMeta, [], null, [], report.carried, report.parsedContents);
    for (const path of ['content/a.yaml', 'content/e.yaml', 'i18n/en/a.yaml']) expect(yaml.load(same.files[path])).toEqual(yaml.load(files[path as 'content/a.yaml']));
  });

  it('drops old translations of texts that changed or are gone', async () => {
    const report = await analyzeAndFixModZip(await zipOf(files));
    const [wolf, , event] = report.parsedContents;
    const edited = [{ ...wolf, data: { ...wolf.data, name: 'Sói già' } }, event];
    const bundle = generateModBundle(report.parsedMeta, [], null, [], report.carried, edited);
    expect(yaml.load(bundle.files['i18n/en/a.yaml'])).toEqual({ 'ev.demo_gap': { 'choices.0.text': 'Fight' } });
  });
});

describe('the handbook', () => {
  const entries = [
    ENEMY,
    { ...ENEMY, id: 'enemy.demo_ho', name: 'Hổ', drops: [{ add_item: 'item.demo_dan' }, { rare_drop: 'item.demo_thao' }] },
    EVENT,
    { id: 'item.demo_dan', name: 'Hồi Xuân Đan', type: 'pill', grade_level: 2, realm: 1 },
    { id: 'item.demo_thao', name: 'Linh thảo', type: 'herb', grade_level: 1, realm: 0 },
    { id: 'item.demo_la', name: 'Lá', type: 'herb', grade_level: 5, realm: 3 },
    { id: 'dp.demo_dan', name: 'Đan phương', profession: 'alchemy', produces: 'item.demo_dan', main_materials: [{ id: 'item.demo_thao', number: 2 }] },
    { id: 'ev.demo_cho', kind: 'shop', name: 'Chợ', text: 'x', shelves: [{ type: 'herb', grade: [1, 2] }], choices: [] },
  ];
  const book = new Handbook(entries, 'demo', ['item.demo_kiem']);
  const from = (id: string) => book.whereToFind(id).map((s) => [s.kind, s.from]);

  it('finds names without accents, best match first', () => {
    expect(book.search({ query: 'hoi xuan' }).map((r) => r.id)).toEqual(['item.demo_dan']);
    expect(book.search({ kind: 'enemy', realm: 1 })).toHaveLength(2);
  });

  it('tells where an item comes from', () => {
    expect(from('item.demo_dan')).toEqual([['drop', 'enemy.demo_ho'], ['recipe', 'dp.demo_dan']]);
    expect(from('item.demo_thao')).toEqual([['rare_drop', 'enemy.demo_ho'], ['shop', 'ev.demo_cho']]);
    expect(from('item.demo_la')).toEqual([]);
  });

  it('tells what an item is used in and where an enemy appears', () => {
    expect(book.usedIn('item.demo_thao').map((r) => r.id)).toEqual(['dp.demo_dan']);
    expect(book.mentionedIn('enemy.demo_soi').map((r) => r.id)).toEqual(['ev.demo_gap']);
    expect(book.eventParts('ev.demo_gap').foes).toEqual(['enemy.demo_soi']);
  });

  it('names content a player can never meet', () => {
    expect(book.unreachable().map((x) => x.id)).toContain('item.demo_la');
  });
});

describe('checks', () => {
  const codes = (entry: Record<string, unknown>) => checkContent(entry, kindOf(String(entry.id)), { modId: 'demo', known: new Set([ENEMY.id]) }).map((f) => f.code);

  it('finds missing scenes, variables and results', () => {
    expect(codes({ ...EVENT, choices: [{ text: 'a', effects: [{ goto_scene: 'x' }] }] })).toEqual(['MISSING_SCENE']);
    expect(codes({ ...EVENT, choices: [{ text: 'a', effects: [{ add_item: '{vat}' }] }] })).toEqual(['MISSING_VAR']);
    expect(codes({ ...EVENT, choices: [{ text: 'a', check: { tested_stat: 'luck', difficulty: 5 } }] })).toEqual(['CHECK_RESULT']);
  });

  it('warns about names the game does not have', () => {
    expect(codes({ ...ENEMY, lvl: 3 })).toEqual(['UNKNOWN_FIELD']);
  });

  it('turns a reversed range around', () => {
    const fitted = fitContent({ ...EVENT, tags: { realm: [3, 1] } }, 'ev', () => true);
    expect(fitted.tags).toEqual({ realm: [1, 3] });
  });
});

describe('the store', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
  const store = useForgeStore;
  it('follows renamed entries and renamed items through the references', () => {
    store.setState({ meta: META, items: [item({ uid: 'i1', slug: 'kiem' }), item({ uid: 'i2', slug: 'kiem_lon' })], contents: [] });
    const give = { ...EVENT, choices: [{ text: 'Lấy', effects: [{ add_item: 'item.demo_kiem' }, { add_item: 'item.demo_kiem_lon' }, { combat: 'enemy.demo_soi' }] }] };
    store.getState().addContents([draft(ENEMY), draft(give)]);
    store.getState().updateItem('i1', (x) => ({ ...x, slug: 'dao' }));
    store.getState().renameContent(ENEMY.id, 'enemy.%mod%_ho');
    const { contents } = store.getState();
    expect(showEntry(contents, 'demo').map((c) => c.data.id)).toEqual(['enemy.demo_ho', 'ev.demo_gap']);
    expect(JSON.stringify(showEntry(contents[1].data, 'demo'))).toContain('[{"add_item":"item.demo_dao"},{"add_item":"item.demo_kiem_lon"},{"combat":"enemy.demo_ho"}]');
  });

  it('keeps a mod without forged items after a reload', () => {
    expect(upgradeSavedData({ items: [], selectedUid: '' }).items).toEqual([]);
  });
});

import yaml from 'js-yaml';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateModBundle, resolveSetMembers, listSetCandidates } from '../src/core/generators/modGenerator';
import { validateModFiles } from '../src/core/validator/modValidator';
import { upgradeSavedData, useForgeStore } from '../src/store/useForgeStore';

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

const store = () => useForgeStore.getState();

describe('drafts', () => {
  it('replaces a detonate status the game does not accept', () => {
    const [draft] = store().items;
    const saved = upgradeSavedData({ items: [{ ...draft, skill: { ...draft.skill, effects: undefined, effectKind: 'detonate', effectTurns: 1, effectRatio: 0.8, effectChance: 1, detonateStatus: 'charge' } } as never] });
    expect(saved.items![0].skill.effects).toEqual([{ kind: 'detonate', turns: 1, ratio: 0.8, chance: 1, kinds: ['bleed'] }]);
    expect(saved.items![0].skill).not.toHaveProperty('effectKind');
  });

  beforeEach(() => store().resetAll());

  it('gives copies and new items their own id', () => {
    const { uid } = store().items[0];
    store().duplicateItem(uid);
    store().duplicateItem(uid);
    store().addItem();
    store().deleteItem(store().items[1].uid);
    store().addItem();
    const slugs = store().items.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('drops a deleted item from the set and can always untick', () => {
    store().addItem();
    const [a, b] = store().items;
    store().toggleSetItem(`${a.uid}#0`);
    store().toggleSetItem(`${b.uid}#0`);
    store().updateMeta({ id: 'renamed' });
    store().toggleSetItem(`${a.uid}#0`);
    expect(store().setDraft.selectedItemIds).toEqual([`${b.uid}#0`]);
    store().deleteItem(b.uid);
    expect(store().setDraft.selectedItemIds).toEqual([]);
  });

  it('adds a treasure that is exported without a skill and within the limits', () => {
    store().addItem('treasure');
    const { items, meta } = store();
    const added = items[1];
    const files = generateModBundle(meta, [{ ...added, skill: { ...added.skill, name: 'Trảm' }, weaponKind: 'sword' }]).files;
    const [entry] = yaml.load(files[`content/items/${added.slug}.yaml`]) as Record<string, unknown>[];
    expect(entry).toMatchObject({ type: 'artifact', grade_level: 2, spiritual_power: 0.7, passives: { concealment: 10 } });
    expect(entry).not.toHaveProperty('skills');
    expect(entry).not.toHaveProperty('weapon_kind');
    expect(validateModFiles(files).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('adds a mind art that unlocks ghosts and stays within the limits at every grade', () => {
    store().addItem('mind_art');
    const { items, meta } = store();
    const added = { ...items[1], upgrades: 5 };
    const files = generateModBundle(meta, [added]).files;
    const [entry] = yaml.load(files[`content/items/${added.slug}.yaml`]) as Record<string, unknown>[];
    expect(entry).toMatchObject({
      type: 'technique',
      familiar: { type: 'soul' },
      tag: ['familiar', 'ghost'],
      spiritual_power: 1.15,
      passives: { cultivation_speed: 0.12, tested_stat: { divine_sense: 1 } },
    });
    expect(entry.familiar).toEqual({ type: 'soul' });
    expect(entry).not.toHaveProperty('skills');
    expect(validateModFiles(files).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('takes a saved artifact without a skill for a treasure', () => {
    const { noSkill: _, ...old } = store().items[0];
    const open = (name: string, more = {}) =>
      upgradeSavedData({ items: [{ ...old, ...more, skill: { ...old.skill, name } } as never] }).items![0];
    expect([open('').noSkill, open('Trảm').noSkill]).toEqual([true, false]);
    expect(open('Trảm', { isTreasure: true })).toMatchObject({ noSkill: true });
    expect(open('Trảm', { isTreasure: true })).not.toHaveProperty('isTreasure');
  });

  it('opens drafts saved by the first version', () => {
    const { recipeMaterials: _, ...oldItem } = store().items[0];
    const saved = upgradeSavedData({
      items: [{ ...oldItem, skill: { ...oldItem.skill, effects: undefined, effectKind: 'stun', detonateStatus: 'chill' as never } } as never],
      setDraft: { selectedItemIds: ['item.vi_du_thanh_phong_kiem'], comboEffectKind: 'burn', comboEffectTurns: 2, comboEffectRatio: 0.2, comboEffectChance: 0.5 } as never,
    });
    expect(saved.items![0].recipeMaterials).toBeDefined();
    expect(saved.items![0].skill.effects).toEqual([]);
    expect(saved.setDraft!.comboEffects).toEqual([{ kind: 'burn', turns: 2, ratio: 0.2, chance: 0.5 }]);
    expect(saved.selectedUid).toBe(oldItem.uid);
    const members = resolveSetMembers(saved.setDraft!, listSetCandidates(store().meta, saved.items!, []));
    expect(members.map((m) => m.fullId)).toEqual(['item.vi_du_thanh_phong_kiem']);
  });

  describe('forging a set directly', () => {
    const refs = () => store().setDraft.selectedItemIds;

    it('exports the forged items and their set in one mod, without any zip', () => {
      store().setForgeMode('set');
      store().addItem();
      store().addItem('treasure');
      const { items, meta, setDraft } = store();
      expect(refs()).toEqual(items.map((x) => `${x.uid}#0`));
      const bundle = generateModBundle(meta, items, setDraft);
      const [set] = yaml.load(bundle.files['content/sets/thanh_phong_bo.yaml']) as Record<string, unknown>[];
      expect(set.set_items).toEqual(bundle.itemIds);
      expect(validateModFiles(bundle.files).filter((i) => i.severity === 'error')).toEqual([]);
    });

    it('keeps the set while separate items are forged, and new items stay out of it', () => {
      store().setForgeMode('set');
      store().addItem();
      const before = refs();
      store().setForgeMode('items');
      store().addItem();
      expect(refs()).toEqual(before);
      store().setForgeMode('set');
      expect(refs()).toEqual(before);
    });

    it('never takes more than five items and never one of grade 8', () => {
      store().updateItem(store().items[0].uid, (x) => ({ ...x, grade: 8 }));
      store().setForgeMode('set');
      expect(refs()).toEqual([]);
      for (let n = 0; n < 6; n++) store().addItem();
      expect(refs()).toHaveLength(5);
    });

    it('keeps the chosen version in place, also when its upgrades are removed', () => {
      const { uid } = store().items[0];
      store().updateItem(uid, (x) => ({ ...x, upgrades: 3 }));
      store().setForgeMode('set');
      store().addItem();
      store().setPiece(uid, 3);
      expect(refs()[0]).toBe(`${uid}#3`);
      store().updateItem(uid, (x) => ({ ...x, upgrades: 1 }));
      expect(refs()[0]).toBe(`${uid}#1`);
      store().setPiece(uid, null);
      expect(refs()).toHaveLength(1);
    });

    it('still exports the set of a draft saved by an older version', () => {
      const { items, setDraft } = store();
      expect(upgradeSavedData({ items, setDraft: { ...setDraft, selectedItemIds: ['a#0', 'b#0'] } }).forgeMode).toBe('set');
      expect(upgradeSavedData({ items, setDraft }).forgeMode).toBe('items');
    });
  });
});

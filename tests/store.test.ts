import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSetMembers, listSetCandidates } from '../src/core/generators/modGenerator';
import { upgradeSavedData, useForgeStore } from '../src/store/useForgeStore';

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

const store = () => useForgeStore.getState();

describe('drafts', () => {
  it('replaces a detonate status the game does not accept', () => {
    const [draft] = store().items;
    const saved = upgradeSavedData({ items: [{ ...draft, skill: { ...draft.skill, detonateStatus: 'charge' as never } }] });
    expect(saved.items![0].skill.detonateStatus).toBe('bleed');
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

  it('opens drafts saved by the first version', () => {
    const { recipeMaterials: _, ...oldItem } = store().items[0];
    const saved = upgradeSavedData({
      items: [{ ...oldItem, skill: { ...oldItem.skill, effectKind: 'stun', detonateStatus: 'chill' as never } } as never],
      setDraft: { selectedItemIds: ['item.vi_du_thanh_phong_kiem'] } as never,
    });
    expect(saved.items![0].recipeMaterials).toBeDefined();
    expect(saved.items![0].skill.effectKind).toBe('');
    expect(saved.selectedUid).toBe(oldItem.uid);
    const members = resolveSetMembers(saved.setDraft!, listSetCandidates(store().meta, saved.items!, []));
    expect(members.map((m) => m.fullId)).toEqual(['item.vi_du_thanh_phong_kiem']);
  });
});

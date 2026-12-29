import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type {
  CarriedPackage,
  FixReport,
  ImportedModItem,
  ItemDraft,
  ModMeta,
  SetDraft,
  WorkspaceTab,
} from '../core/types';
import { type Lang, detectLang, t } from '../core/i18n';
import {
  DETONATE_STATUSES,
  autoScaleItemPassives,
  createDefaultItem,
  createDefaultMindArt,
  createDefaultTreasure,
  newUid,
  uniqueSlug,
} from '../core/rules/gameRules';

const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      return (await get<string>(name)) ?? null;
    } catch {
      return localStorage.getItem(name);
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      await set(name, value);
    } catch {
      localStorage.setItem(name, value);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      await del(name);
    } catch {
      localStorage.removeItem(name);
    }
  },
};

const DEFAULT_META: ModMeta = {
  id: 'vi_du',
  name: 'My Item Mod',
  version: '1.0.0',
  author: 'me',
  upgradeYears: 5,
};

export const DEFAULT_SET: SetDraft = {
  setId: 'thanh_phong_bo',
  name: 'Thanh Phong Bộ',
  description: 'Bộ pháp khí cộng hưởng linh lực phong hệ.',
  selectedItemIds: [],
  twoPieceStat: 'divine_sense',
  twoPieceValue: 1,
  middleTierHp: 0.005,
  comboSkillName: 'Cuồng Phong Phá Không',
  comboSkillPower: 0.7,
  momentumStacks: 3,
  comboEffectKind: 'decay',
  comboEffectTurns: 2,
  comboEffectRatio: 0.25,
  comboEffectChance: 0.6,
};

interface ForgeData {
  lang: Lang;
  activeTab: WorkspaceTab;
  meta: ModMeta;
  items: ItemDraft[];
  selectedUid: string;
  setDraft: SetDraft;
  importedItems: ImportedModItem[];
  /** Parts of an opened mod that the forge keeps but does not edit. */
  carried: CarriedPackage | null;
}

export type NewItemKind = 'item' | 'treasure' | 'mind_art';

const NEW_ITEMS: Record<NewItemKind, (index: number) => ItemDraft> = {
  item: createDefaultItem,
  treasure: createDefaultTreasure,
  mind_art: createDefaultMindArt,
};

interface ForgeStoreState extends ForgeData {
  setLang: (lang: Lang) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  updateMeta: (patch: Partial<ModMeta>) => void;
  selectItem: (uid: string) => void;
  addItem: (kind?: NewItemKind) => void;
  duplicateItem: (uid: string) => void;
  deleteItem: (uid: string) => void;
  updateItem: (uid: string, updater: (prev: ItemDraft) => ItemDraft) => void;
  autoScaleSelectedPassives: () => void;

  updateSetDraft: (patch: Partial<SetDraft>) => void;
  /** `aliases` are other references to the same item, such as the plain id stored by older versions. */
  toggleSetItem: (ref: string, aliases?: string[]) => void;
  addImportedItems: (incoming: ImportedModItem[]) => void;
  clearImportedItems: () => void;

  loadFixedModIntoForge: (report: FixReport) => void;
  resetAll: () => void;
}

function freshData(): Omit<ForgeData, 'lang' | 'activeTab'> {
  const item = createDefaultItem(1);
  return {
    meta: DEFAULT_META,
    items: [item],
    selectedUid: item.uid,
    setDraft: DEFAULT_SET,
    importedItems: [],
    carried: null,
  };
}

/** Fills fields that drafts saved by older versions do not have. */
export function upgradeSavedData(saved: Partial<ForgeData>): Partial<ForgeData> {
  const blank = createDefaultItem(2);
  const items = (saved.items ?? []).map(({ isTreasure, ...item }: ItemDraft & { isTreasure?: boolean }): ItemDraft => {
    const skill = { ...blank.skill, ...item.skill };
    // Offered by older versions, unknown to the game
    if (skill.effectKind === 'stun' || skill.effectKind === 'shield') skill.effectKind = '';
    if (!(DETONATE_STATUSES as readonly string[]).includes(skill.detonateStatus)) skill.detonateStatus = 'bleed';
    // `isTreasure` was the name of this field when only artifacts had it.
    const noSkill = item.noSkill ?? ((item.type === 'artifact' && isTreasure) || !skill.name.trim());
    return { ...blank, ...item, skill, noSkill };
  });
  const result: Partial<ForgeData> = { ...saved };
  if (items.length > 0) {
    result.items = items;
    if (!items.some((x) => x.uid === saved.selectedUid)) result.selectedUid = items[0].uid;
  } else {
    delete result.items;
    delete result.selectedUid;
  }
  if (saved.setDraft) {
    result.setDraft = { ...DEFAULT_SET, ...saved.setDraft };
    if (['stun', 'shield'].includes(result.setDraft.comboEffectKind)) result.setDraft.comboEffectKind = '';
  }
  return result;
}

export const useForgeStore = create<ForgeStoreState>()(
  persist(
    (setState) => ({
      lang: detectLang(),
      activeTab: 'forge',
      ...freshData(),

      setLang: (lang) => setState({ lang }),
      setActiveTab: (activeTab) => setState({ activeTab }),

      updateMeta: (patch) => setState((s) => ({ meta: { ...s.meta, ...patch } })),

      selectItem: (selectedUid) => setState({ selectedUid }),

      addItem: (kind = 'item') =>
        setState((s) => {
          const next = NEW_ITEMS[kind](s.items.length + 1);
          next.slug = uniqueSlug(next.slug, s.items);
          return { items: [...s.items, next], selectedUid: next.uid };
        }),

      duplicateItem: (uid) =>
        setState((s) => {
          const src = s.items.find((x) => x.uid === uid);
          if (!src) return s;
          const copy: ItemDraft = {
            ...structuredClone(src),
            uid: newUid(),
            name: `${src.name} ${t('(Bản sao)', '(copy)')}`,
          };
          copy.slug = uniqueSlug(`${src.slug}_copy`, s.items, copy);
          return { items: [...s.items, copy], selectedUid: copy.uid };
        }),

      deleteItem: (uid) =>
        setState((s) => {
          if (s.items.length <= 1) return s;
          const items = s.items.filter((x) => x.uid !== uid);
          return {
            items,
            selectedUid: s.selectedUid === uid ? items[0].uid : s.selectedUid,
            setDraft: {
              ...s.setDraft,
              selectedItemIds: s.setDraft.selectedItemIds.filter((ref) => !ref.startsWith(`${uid}#`)),
            },
          };
        }),

      updateItem: (uid, updater) =>
        setState((s) => ({
          items: s.items.map((item) => (item.uid === uid ? updater(item) : item)),
        })),

      autoScaleSelectedPassives: () =>
        setState((s) => ({
          items: s.items.map((item) => (item.uid === s.selectedUid ? autoScaleItemPassives(item) : item)),
        })),

      updateSetDraft: (patch) => setState((s) => ({ setDraft: { ...s.setDraft, ...patch } })),

      toggleSetItem: (ref, aliases = []) =>
        setState((s) => {
          const own = new Set([ref, ...aliases]);
          const rest = s.setDraft.selectedItemIds.filter((x) => !own.has(x));
          const wasSelected = rest.length < s.setDraft.selectedItemIds.length;
          return { setDraft: { ...s.setDraft, selectedItemIds: wasSelected ? rest : [...rest, ref] } };
        }),

      addImportedItems: (incoming) =>
        setState((s) => {
          const byId = new Map(s.importedItems.map((x) => [x.fullId, x]));
          for (const item of incoming) byId.set(item.fullId, item);
          return { importedItems: Array.from(byId.values()) };
        }),

      clearImportedItems: () =>
        setState((s) => ({
          importedItems: [],
          setDraft: {
            ...s.setDraft,
            selectedItemIds: s.setDraft.selectedItemIds.filter((ref) => !ref.startsWith('imp:')),
          },
        })),

      loadFixedModIntoForge: (report) =>
        setState((s) => {
          if (report.parsedItems.length === 0) return s;
          return {
            meta: report.parsedMeta,
            items: report.parsedItems,
            selectedUid: report.parsedItems[0].uid,
            carried: report.carried,
            setDraft: { ...s.setDraft, selectedItemIds: [] },
            activeTab: 'forge',
          };
        }),

      resetAll: () => setState(freshData()),
    }),
    {
      name: 'van-kiep-item-forge-v1',
      storage: createJSONStorage(() => idbStorage),
      merge: (saved, current) => ({ ...current, ...upgradeSavedData((saved ?? {}) as Partial<ForgeData>) }),
    },
  ),
);

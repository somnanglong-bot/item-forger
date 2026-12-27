import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type { ImportedModItem, ItemDraft, ModMeta, SetDraft, WorkspaceTab } from '../core/types';
import { autoScaleItemPassives, createDefaultItem } from '../core/rules/gameRules';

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

const initialItem = createDefaultItem(1);

const DEFAULT_META: ModMeta = {
  id: 'vi_du',
  name: 'My Item Mod',
  version: '1.0.0',
  author: 'me',
  upgradeYears: 5,
};

const DEFAULT_SET: SetDraft = {
  setId: 'thanh_phong_bo',
  name: 'Thanh Phong Thất Sát Bộ',
  description: 'Bộ pháp khí cộng hưởng linh lực phong hệ.',
  selectedItemIds: [],
  twoPieceStat: 'divine_sense',
  twoPieceValue: 1,
  comboSkillName: 'Cuồng Phong Phá Không',
  comboSkillPower: 0.75,
  momentumStacks: 3,
  comboEffectKind: 'decay',
  comboEffectTurns: 2,
  comboEffectRatio: 0.25,
  comboEffectChance: 0.6,
};

interface ForgeStoreState {
  activeTab: WorkspaceTab;
  meta: ModMeta;
  items: ItemDraft[];
  selectedUid: string;
  setDraft: SetDraft;
  importedItems: ImportedModItem[];

  setActiveTab: (tab: WorkspaceTab) => void;
  updateMeta: (patch: Partial<ModMeta>) => void;
  selectItem: (uid: string) => void;
  addItem: () => void;
  duplicateItem: (uid: string) => void;
  deleteItem: (uid: string) => void;
  updateItem: (uid: string, updater: (prev: ItemDraft) => ItemDraft) => void;
  autoScaleSelectedPassives: () => void;

  updateSetDraft: (patch: Partial<SetDraft>) => void;
  toggleSetItem: (fullId: string) => void;
  addImportedItems: (incoming: ImportedModItem[]) => void;
  clearImportedItems: () => void;

  loadFixedModIntoForge: (meta: ModMeta, items: ItemDraft[]) => void;
  resetAll: () => void;
}

export const useForgeStore = create<ForgeStoreState>()(
  persist(
    (setState) => ({
      activeTab: 'forge',
      meta: DEFAULT_META,
      items: [initialItem],
      selectedUid: initialItem.uid,
      setDraft: DEFAULT_SET,
      importedItems: [],

      setActiveTab: (activeTab) => setState({ activeTab }),

      updateMeta: (patch) =>
        setState((s) => ({
          meta: { ...s.meta, ...patch },
        })),

      selectItem: (selectedUid) => setState({ selectedUid }),

      addItem: () =>
        setState((s) => {
          const next = createDefaultItem(s.items.length + 1);
          return {
            items: [...s.items, next],
            selectedUid: next.uid,
          };
        }),

      duplicateItem: (uid) =>
        setState((s) => {
          const src = s.items.find((x) => x.uid === uid);
          if (!src) return s;
          const copy: ItemDraft = {
            ...structuredClone(src),
            uid: `item_${Date.now()}_${s.items.length + 1}`,
            slug: `${src.slug}_copy`,
            name: `${src.name} (Bản sao)`,
          };
          return {
            items: [...s.items, copy],
            selectedUid: copy.uid,
          };
        }),

      deleteItem: (uid) =>
        setState((s) => {
          if (s.items.length <= 1) return s;
          const nextItems = s.items.filter((x) => x.uid !== uid);
          const nextSelected = s.selectedUid === uid ? nextItems[0].uid : s.selectedUid;
          return {
            items: nextItems,
            selectedUid: nextSelected,
          };
        }),

      updateItem: (uid, updater) =>
        setState((s) => ({
          items: s.items.map((item) => (item.uid === uid ? updater(item) : item)),
        })),

      autoScaleSelectedPassives: () =>
        setState((s) => ({
          items: s.items.map((item) =>
            item.uid === s.selectedUid ? autoScaleItemPassives(item) : item,
          ),
        })),

      updateSetDraft: (patch) =>
        setState((s) => ({
          setDraft: { ...s.setDraft, ...patch },
        })),

      toggleSetItem: (fullId) =>
        setState((s) => {
          const exists = s.setDraft.selectedItemIds.includes(fullId);
          if (exists) {
            return {
              setDraft: {
                ...s.setDraft,
                selectedItemIds: s.setDraft.selectedItemIds.filter((id) => id !== fullId),
              },
            };
          }
          if (s.setDraft.selectedItemIds.length >= 5) return s;
          return {
            setDraft: {
              ...s.setDraft,
              selectedItemIds: [...s.setDraft.selectedItemIds, fullId],
            },
          };
        }),

      addImportedItems: (incoming) =>
        setState((s) => {
          const byId = new Map(s.importedItems.map((x) => [x.fullId, x]));
          for (const item of incoming) {
            byId.set(item.fullId, item);
          }
          return { importedItems: Array.from(byId.values()) };
        }),

      clearImportedItems: () => setState({ importedItems: [] }),

      loadFixedModIntoForge: (meta, items) =>
        setState(() => {
          const safeItems = items.length > 0 ? items : [createDefaultItem(1)];
          return {
            meta,
            items: safeItems,
            selectedUid: safeItems[0].uid,
            activeTab: 'forge',
          };
        }),

      resetAll: () => {
        const fresh = createDefaultItem(1);
        setState({
          meta: DEFAULT_META,
          items: [fresh],
          selectedUid: fresh.uid,
          setDraft: DEFAULT_SET,
          importedItems: [],
        });
      },
    }),
    {
      name: 'van-kiep-item-forge-v1',
      storage: createJSONStorage(() => idbStorage),
    },
  ),
);

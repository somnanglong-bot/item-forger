import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { del, get, set } from 'idb-keyval';
import type {
  CarriedPackage,
  ContentDraft,
  FixReport,
  ForgeMode,
  ImportedModItem,
  ItemDraft,
  ModMeta,
  SetDraft,
  SkillEffect,
  WorkspaceTab,
} from '../core/types';
import { type Lang, detectLang, t } from '../core/i18n';
import {
  assignSlugs,
  autoScaleItemPassives,
  createDefaultItem,
  createDefaultMindArt,
  createDefaultTreasure,
  listOf,
  newUid,
  readSkillParts,
  uniqueSlug,
} from '../core/rules/gameRules';
import { renameRefs } from '../core/content/drafts';
import { listSetCandidates, resolveSetMembers } from '../core/generators/modGenerator';
import { DETONATE_STATUSES, effectHasRatio, effectRule, schoolPassivesOf } from '../core/rules/skillRules';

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
  comboType: 'attack',
  comboScope: '',
  comboControlChance: '',
  comboEffects: [{ kind: 'decay', turns: 2, ratio: 0.25, chance: 0.6 }],
  comboSpecial: {},
  skillBonusPower: 0,
  skillBonusFee: 0,
  skillBonusCooldown: 0,
};

interface ForgeData {
  lang: Lang;
  activeTab: WorkspaceTab;
  meta: ModMeta;
  items: ItemDraft[];
  selectedUid: string;
  setDraft: SetDraft;
  /** With 'items' the set stays in the drafts but is left out of the mod. */
  forgeMode: ForgeMode;
  importedItems: ImportedModItem[];
  /** Events, enemies, recipes and every other kind of entry. */
  contents: ContentDraft[];
  selectedContent: string;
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

  selectContent: (uid: string) => void;
  addContents: (drafts: ContentDraft[]) => void;
  duplicateContent: (uid: string, id: string) => void;
  deleteContent: (uid: string) => void;
  updateContent: (uid: string, patch: Partial<ContentDraft>) => void;
  /** Gives an entry a new id and follows it through every other entry. */
  renameContent: (uid: string, id: string) => void;

  setForgeMode: (mode: ForgeMode) => void;
  /** Puts one version of a forged item in the set, or takes the item out with null. */
  setPiece: (uid: string, stage: number | null) => void;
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
    forgeMode: 'items',
    importedItems: [],
    contents: [],
    selectedContent: '',
    carried: null,
  };
}

export const MAX_SET_ITEMS = 5;

type SetParts = Pick<ForgeData, 'meta' | 'items' | 'setDraft' | 'importedItems'>;

/** The chosen items that still exist, in order. */
export const setMembers = (s: SetParts) => resolveSetMembers(s.setDraft, listSetCandidates(s.meta, s.items, s.importedItems));

function withPiece(s: SetParts, uid: string, stage: number | null): SetDraft {
  const refs = setMembers(s).map((m) => m.ref);
  const at = refs.findIndex((ref) => ref.startsWith(`${uid}#`));
  const rest = refs.filter((ref) => !ref.startsWith(`${uid}#`));
  if (stage !== null && rest.length < MAX_SET_ITEMS) rest.splice(at < 0 ? rest.length : at, 0, `${uid}#${stage}`);
  return { ...s.setDraft, selectedItemIds: rest };
}

/** An item forged while making a set joins it while there is room. */
function withNewItem(s: SetParts & Pick<ForgeData, 'forgeMode'>, item: ItemDraft) {
  const items = [...s.items, item];
  const joins = s.forgeMode === 'set' && item.grade < 8;
  return { items, selectedUid: item.uid, ...(joins ? { setDraft: withPiece({ ...s, items }, item.uid, 0) } : {}) };
}

/** Keeps an item in the set when the version chosen for it no longer exists. */
function keepStage(set: SetDraft, item: ItemDraft | undefined): SetDraft {
  if (!item) return set;
  const last = Math.max(0, Math.min(Math.round(item.upgrades) || 0, 8 - item.grade));
  const refs = set.selectedItemIds.map((ref) => {
    const [uid, stage] = ref.split('#');
    return uid === item.uid && Number(stage) > last ? `${uid}#${last}` : ref;
  });
  return refs.some((ref, i) => ref !== set.selectedItemIds[i]) ? { ...set, selectedItemIds: [...new Set(refs)] } : set;
}

/** Keeps the entries pointing at forged items whose id changed. */
function followSlugs(contents: ContentDraft[], before: ItemDraft[], after: ItemDraft[]): ContentDraft[] {
  const old = assignSlugs(before).slugs;
  const now = assignSlugs(after).slugs;
  const moved = [...old].filter(([uid, slug]) => now.has(uid) && now.get(uid) !== slug);
  // By way of a unique name, so two items can swap ids.
  return moved.length === 0 || contents.length === 0
    ? contents
    : contents.map((c) => {
        let data = moved.reduce((d, [uid, slug]) => renameRefs(d, `item.%mod%_${slug}`, `item.@${uid}`), c.data);
        data = moved.reduce((d, [uid]) => renameRefs(d, `item.@${uid}`, `item.%mod%_${now.get(uid)}`), data);
        return { ...c, data };
      });
}

/** Takes the single effect older versions stored in separate fields out of a saved draft. */
function takeOldEffect(saved: Record<string, unknown>, prefix: string): SkillEffect[] | undefined {
  const names = ['Kind', 'Turns', 'Ratio', 'Chance'].map((x) => `${prefix}${x}`);
  const [kind, turns, ratio, chance] = names.map((name) => saved[name]);
  const status = saved.detonateStatus;
  for (const name of [...names, 'detonateStatus']) delete saved[name];
  if (kind === undefined) return undefined;
  // `stun` and `shield` were offered once but are unknown to the game.
  if (!effectRule(kind)) return [];
  const known = (DETONATE_STATUSES as readonly unknown[]).includes(status);
  return [
    {
      kind: String(kind),
      turns: Number(turns) || 1,
      ...(effectHasRatio(String(kind)) ? { ratio: Number(ratio) || 0 } : {}),
      chance: Number(chance ?? 1),
      ...(kind === 'detonate' ? { kinds: [known ? status : 'bleed'] } : {}),
    },
  ];
}

/** Fills fields that drafts saved by older versions do not have. */
export function upgradeSavedData(saved: Partial<ForgeData>): Partial<ForgeData> {
  const blank = createDefaultItem(2);
  const items = (saved.items ?? []).map(({ isTreasure, ...item }: ItemDraft & { isTreasure?: boolean }): ItemDraft => {
    const skill = { ...blank.skill, ...item.skill };
    const oldEffects = takeOldEffect(skill as unknown as Record<string, unknown>, 'effect');
    if (oldEffects && !item.skill?.effects) {
      // Effects after the first were kept only in the imported entry.
      const source = item.sourceEntry?.skills;
      const imported = readSkillParts(((Array.isArray(source) ? source[0] : source) ?? {}) as Record<string, unknown>);
      skill.effects = [...oldEffects, ...imported.effects.slice(1)];
      skill.special = imported.special;
    }
    // `isTreasure` was the name of this field when only artifacts had it.
    const noSkill = item.noSkill ?? ((item.type === 'artifact' && isTreasure) || !skill.name.trim());
    const imported = item.sourceEntry ?? {};
    return {
      ...blank,
      ...item,
      skill,
      noSkill,
      traits: item.traits ?? listOf(imported.traits),
      schoolPassives: item.schoolPassives ?? schoolPassivesOf(imported.school_passive),
      weaponPower: { ...blank.weaponPower, ...item.weaponPower },
    };
  });
  const result: Partial<ForgeData> = { ...saved };
  if (saved.items) {
    result.items = items;
    if (!items.some((x) => x.uid === saved.selectedUid)) result.selectedUid = items[0]?.uid ?? '';
  } else {
    delete result.items;
    delete result.selectedUid;
  }
  if (saved.setDraft) {
    const set = { ...DEFAULT_SET, ...saved.setDraft };
    const oldEffects = takeOldEffect(set as unknown as Record<string, unknown>, 'comboEffect');
    if (oldEffects && !saved.setDraft.comboEffects) set.comboEffects = oldEffects;
    result.setDraft = set;
  }
  // Older versions always exported a chosen set.
  result.forgeMode = saved.forgeMode ?? (saved.setDraft?.selectedItemIds?.length ? 'set' : 'items');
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
          return withNewItem(s, next);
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
          return withNewItem(s, copy);
        }),

      deleteItem: (uid) =>
        setState((s) => {
          const items = s.items.filter((x) => x.uid !== uid);
          return {
            items,
            selectedUid: s.selectedUid === uid ? (items[0]?.uid ?? '') : s.selectedUid,
            setDraft: {
              ...s.setDraft,
              selectedItemIds: s.setDraft.selectedItemIds.filter((ref) => !ref.startsWith(`${uid}#`)),
            },
          };
        }),

      updateItem: (uid, updater) =>
        setState((s) => {
          const items = s.items.map((item) => (item.uid === uid ? updater(item) : item));
          return {
            items,
            contents: followSlugs(s.contents, s.items, items),
            setDraft: keepStage(s.setDraft, items.find((item) => item.uid === uid)),
          };
        }),

      autoScaleSelectedPassives: () =>
        setState((s) => ({
          items: s.items.map((item) => (item.uid === s.selectedUid ? autoScaleItemPassives(item) : item)),
        })),

      selectContent: (selectedContent) => setState({ selectedContent }),

      addContents: (drafts) => setState((s) => ({ contents: [...s.contents, ...drafts], selectedContent: drafts[0]?.uid ?? s.selectedContent })),

      duplicateContent: (uid, id) =>
        setState((s) => {
          const src = s.contents.find((x) => x.uid === uid);
          if (!src) return s;
          const copy: ContentDraft = { uid: newUid(), patch: src.patch, icon: src.icon, data: { ...structuredClone(src.data), id } };
          return { contents: [...s.contents, copy], selectedContent: copy.uid };
        }),

      deleteContent: (uid) =>
        setState((s) => {
          const index = s.contents.findIndex((x) => x.uid === uid);
          const contents = s.contents.filter((x) => x.uid !== uid);
          const next = contents[Math.min(index, contents.length - 1)]?.uid ?? '';
          return { contents, selectedContent: s.selectedContent === uid ? next : s.selectedContent };
        }),

      updateContent: (uid, patch) => setState((s) => ({ contents: s.contents.map((c) => (c.uid === uid ? { ...c, ...patch } : c)) })),

      renameContent: (uid, id) =>
        setState((s) => {
          const own = s.contents.find((c) => c.uid === uid);
          const old = String(own?.data.id ?? '');
          if (!own || old === id) return s;
          const shared = own.patch || s.contents.some((c) => c.uid !== uid && c.data.id === old);
          return {
            contents: s.contents.map((c) => {
              if (c.uid === uid) return { ...c, data: { ...(shared ? c.data : renameRefs(c.data, old, id)), id } };
              return shared ? c : { ...c, data: renameRefs(c.data, old, id) };
            }),
          };
        }),

      setForgeMode: (forgeMode) =>
        setState((s) => {
          if (forgeMode === 'items' || setMembers(s).length > 0) return { forgeMode };
          // Start from the items already forged, unless there are too many to guess which ones belong together.
          const usable = s.items.filter((x) => x.grade < 8);
          const selectedItemIds = usable.length <= MAX_SET_ITEMS ? usable.map((x) => `${x.uid}#0`) : [];
          return { forgeMode, setDraft: { ...s.setDraft, selectedItemIds } };
        }),

      setPiece: (uid, stage) => setState((s) => ({ setDraft: withPiece(s, uid, stage) })),

      updateSetDraft: (patch) => setState((s) => ({ setDraft: { ...s.setDraft, ...patch } })),

      toggleSetItem: (ref, aliases = []) =>
        setState((s) => {
          const own = new Set([ref, ...aliases]);
          const rest = s.setDraft.selectedItemIds.filter((x) => !own.has(x));
          const wasSelected = rest.length < s.setDraft.selectedItemIds.length;
          return { forgeMode: 'set', setDraft: { ...s.setDraft, selectedItemIds: wasSelected ? rest : [...rest, ref] } };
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
          if (!report.editable) return s;
          return {
            meta: report.parsedMeta,
            items: report.parsedItems,
            selectedUid: report.parsedItems[0]?.uid ?? '',
            contents: report.parsedContents,
            selectedContent: report.parsedContents[0]?.uid ?? '',
            carried: report.carried,
            setDraft: { ...s.setDraft, selectedItemIds: [] },
            forgeMode: 'items',
            activeTab: report.parsedItems.length > 0 ? 'forge' : 'content',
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

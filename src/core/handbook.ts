import yaml from 'js-yaml';
import { pick, t } from './i18n';
import { type Entry, hasModPrefix, isContentPath, isObject, isPatchMap } from './modFiles';
import { REALM_LABELS } from './rules/gameRules';
import { kindOf } from './content/catalog';
import { kindInfo } from './content/kinds';
import { valueLabel } from './content/labels';
import { walkEntry } from './content/walk';

/*
 * The handbook: what a player can look up about the content of a mod before it is in the game. It follows the game's own
 * "Cẩm nang" mod (game_wiki 1.1.0 by vhqDev), which answers the same questions from the running game:
 * where an item comes from, what it is used in, what an enemy drops and where an event takes place.
 */

/** 'Hồi Xuân Đan' → 'hoi xuan dan', so a search works without accents. */
export const fold = (text: unknown) =>
  String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export const realmName = (n: number) => (REALM_LABELS[n] ? pick(REALM_LABELS[n]).replace(/^\d+ — /, '') : String(n));

export type SourceKind = 'drop' | 'rare_drop' | 'event' | 'rare_event' | 'shop' | 'loot' | 'recipe' | 'other';

export interface Source {
  kind: SourceKind;
  /** Entry the item comes from; absent for ways outside the content, such as the panel of the mod. */
  from?: string;
  text?: string;
}

export interface Row {
  id: string;
  kind: string;
  name: string;
  /** Type of an item or enemy, kind of an event. */
  type?: string;
  realm?: number;
  grade?: number;
  elements: string[];
  entry: Entry;
  key: string;
}

export interface SearchQuery {
  query?: string;
  /** Kind of content: `item`, `enemy`, `ev`… */
  kind?: string;
  type?: string;
  realm?: number;
  grade?: number;
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const numberOr = (value: unknown) => (typeof value === 'number' ? value : undefined);
const variableIn = (value: unknown) => (typeof value === 'string' ? /^\{([^{}.]+)\}$/.exec(value)?.[1] : undefined);

/** Reads every entry of a mod pack; files that cannot be read are left out. */
export function readPackEntries(files: Record<string, string>): Entry[] {
  const out: Entry[] = [];
  for (const [path, raw] of Object.entries(files)) {
    if (!isContentPath(path)) continue;
    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch {
      continue;
    }
    if (isPatchMap(parsed)) continue;
    for (const entry of list(parsed)) if (isObject(entry) && typeof entry.id === 'string') out.push(entry);
  }
  return out;
}

/** Whether a filter of the game, such as a shelf, a loot line or an event variable, can pick an item. */
function filterPicks(filter: Entry, item: Row): boolean {
  const any = (key: string, own: unknown[]) => filter[key] === undefined || list(filter[key]).some((x) => own.includes(x));
  const ids = list(filter.ids);
  if (ids.length > 0) return ids.includes(item.id);
  if (!any('type', [item.type])) return false;
  const tags = list(item.entry.tag);
  if (tags.includes('no_source') || !any('tag', tags)) return false;
  const grades = filter.grade;
  if (Array.isArray(grades) && item.grade !== undefined && (item.grade < Number(grades[0]) || item.grade > Number(grades[1]))) return false;
  return any('element', item.elements);
}

export class Handbook {
  readonly rows = new Map<string, Row>();
  private readonly sources = new Map<string, Source[]>();
  private readonly usedBy = new Map<string, Set<string>>();

  /** `panelItems`: ids that the mod's own panel in the game hands out. */
  constructor(
    entries: Entry[],
    private readonly modId: string,
    panelItems: Iterable<string> = [],
  ) {
    for (const entry of entries) {
      const id = String(entry.id);
      const kind = kindOf(id);
      const tags = isObject(entry.tags) ? entry.tags : {};
      const name = String(entry.name ?? entry.form_of_address ?? id);
      this.rows.set(id, {
        id,
        kind,
        name,
        type: kind === 'ev' ? (entry.kind as string) : typeof entry.type === 'string' ? entry.type : undefined,
        realm: kind === 'ev' ? numberOr(list(tags.realm)[0]) : numberOr(list(entry.realm)[0]),
        grade: numberOr(entry.grade_level),
        elements: list(entry.element).map(String),
        entry,
        key: fold(`${name} ${id}`),
      });
    }
    for (const id of panelItems) this.addSource(id, { kind: 'other', text: t('Bảng của mod trong game', "The mod's panel in the game") });
    for (const row of this.rows.values()) this.readSources(row);
  }

  private addSource(id: string, source: Source) {
    const mine = this.sources.get(id) ?? [];
    if (!mine.some((s) => s.kind === source.kind && s.from === source.from && s.text === source.text)) mine.push(source);
    this.sources.set(id, mine);
  }

  private readSources(row: Row) {
    const { entry, id, kind } = row;
    const vars = isObject(entry.vars) ? entry.vars : {};
    const items = [...this.rows.values()].filter((r) => r.kind === 'item');
    const give = (value: unknown, source: Source) => {
      for (const one of list(value)) {
        const ref = isObject(one) ? one.id : one;
        const spec = vars[variableIn(ref) ?? ''];
        if (isObject(spec) && spec.from === 'item') for (const item of items) if (filterPicks(spec, item)) this.addSource(item.id, source);
        if (Array.isArray(ref)) ref.forEach((x) => typeof x === 'string' && this.addSource(x, source));
        else if (typeof ref === 'string' && ref.startsWith('item.')) this.addSource(ref, source);
      }
    };
    const drops = kind === 'enemy' || kind === 'ho_quai' || kind === 'toc';

    walkEntry(kind, entry, {
      value: (value, _shape, key, owner) => {
        if (key === 'id' && owner.value === entry) return;
        for (const ref of list(value)) {
          if (typeof ref !== 'string' || ref === id || !this.rows.has(ref)) continue;
          (this.usedBy.get(ref) ?? this.usedBy.set(ref, new Set()).get(ref)!).add(id);
        }
        if (owner.shape === 'effect') {
          if (key === 'add_item') give(value, { kind: drops ? 'drop' : kind === 'ev' ? 'event' : 'other', from: id });
          if (key === 'rare_drop') give(value, { kind: drops ? 'rare_drop' : 'rare_event', from: id });
          if (key === 'buy') give(value, { kind: 'shop', from: id });
        }
      },
      object: (value, shape) => {
        if (shape === 'RoiTocDef') give(value.id, { kind: 'drop', from: id });
        if (shape === 'AuctionLotDef') give(value.id, { kind: 'shop', from: id });
        if (shape === 'brew_output') give(value.item, { kind: 'recipe', from: id });
        if (shape === 'ShelfDef') for (const item of items) if (filterPicks(value, item)) this.addSource(item.id, { kind: 'shop', from: id });
        if (shape === 'LootLineDef') for (const item of items) if (filterPicks(value, item)) this.addSource(item.id, { kind: 'loot', from: id });
      },
    });
    if (kind === 'dp') for (const key of ['produces', 'rare_output']) give(entry[key], { kind: 'recipe', from: id });
    if (kind === 'item' && isObject(entry.fowl)) give(entry.fowl.product, { kind: 'other', from: id });
    if (kind === 'item' && typeof entry.belongs_to === 'string') this.addSource(id, { kind: 'other', text: t('Kho của thế lực sở hữu', 'The treasury of the faction that owns it') });
  }

  /** Rows whose name or id has every typed word. Names that start with the query come first, then low realms before high ones. */
  search({ query = '', kind, type, realm, grade }: SearchQuery = {}): Row[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const start = words.join(' ');
    const starts = (r: Row) => Number(start !== '' && r.key.startsWith(start));
    return [...this.rows.values()]
      .filter(
        (r) =>
          words.every((w) => r.key.includes(w)) &&
          (!kind || r.kind === kind) &&
          (!type || r.type === type) &&
          (realm === undefined || (r.realm ?? 0) === realm) &&
          (grade === undefined || r.grade === grade),
      )
      .sort((a, b) => starts(b) - starts(a) || (a.realm ?? 0) - (b.realm ?? 0) || (a.grade ?? 0) - (b.grade ?? 0) || a.name.localeCompare(b.name));
  }

  nameOf = (id: string) => this.rows.get(id)?.name ?? id;

  whereToFind = (id: string): Source[] => this.sources.get(id) ?? [];

  /** Entries that mention this one. */
  mentionedIn = (id: string): Row[] => [...(this.usedBy.get(id) ?? [])].map((x) => this.rows.get(x)!).filter(Boolean);

  recipesOf = (id: string): Row[] => this.search({ kind: 'dp' }).filter((r) => r.entry.produces === id || r.entry.rare_output === id);

  /** What can be crafted with an item. */
  usedIn = (id: string): Row[] => this.search({ kind: 'dp' }).filter((r) => list(r.entry.main_materials).some((m) => isObject(m) && m.id === id));

  similar(id: string): Row[] {
    const row = this.rows.get(id);
    if (!row) return [];
    return this.search({ kind: row.kind, type: row.type })
      .filter((r) => r.id !== id && r.grade === row.grade && r.elements.join() === row.elements.join())
      .slice(0, 8);
  }

  /** Fixed enemies an event fights and items it gives. */
  eventParts(id: string) {
    const entry = this.rows.get(id)?.entry ?? {};
    const vars = isObject(entry.vars) ? entry.vars : {};
    const foes = new Set<string>();
    const gives = new Set<string>();
    const random = new Set<string>();
    walkEntry('ev', entry, {
      value: (value, _shape, key, owner) => {
        if (owner.shape !== 'effect' || !['combat', 'add_item', 'rare_drop'].includes(key)) return;
        for (const one of list(value)) {
          const ref = isObject(one) ? one.id : one;
          const spec = vars[variableIn(ref) ?? ''];
          if (isObject(spec)) random.add(valueLabel('type', String(spec.type ?? spec.from ?? '')));
          else if (typeof ref === 'string') (key === 'combat' ? foes : gives).add(ref);
        }
      },
    });
    const tags = isObject(entry.tags) ? entry.tags : {};
    const limits = isObject(entry.limits) ? entry.limits : {};
    return {
      places: list(tags.place).map((x) => valueLabel('place', String(x))),
      terrain: list(tags.terrain).map((x) => valueLabel('terrain', String(x))),
      realms: list(tags.realm).map((n) => realmName(Number(n))),
      perLife: limits.per_life as number | undefined,
      cooldown: limits.cooldown_years as number | undefined,
      foes: [...foes],
      gives: [...gives],
      random: [...random],
    };
  }

  /** Content a player would never meet, with the reason. */
  unreachable(): Array<{ id: string; message: string }> {
    const out: Array<{ id: string; message: string }> = [];
    for (const row of this.rows.values()) {
      if (!hasModPrefix(row.id, this.modId)) continue;
      const mentioned = this.mentionedIn(row.id).length > 0;
      const message = UNREACHABLE[row.kind]?.(row, this.whereToFind(row.id).length > 0, mentioned);
      if (message) out.push({ id: row.id, message });
    }
    return out;
  }
}

const UNREACHABLE: Record<string, (row: Row, hasSource: boolean, mentioned: boolean) => string | undefined> = {
  item: (_row, hasSource) =>
    hasSource
      ? undefined
      : t('Mod chưa có chỗ nào cho món này. Chợ và bảng rơi của game vẫn có thể rút trúng nó.', "Nothing in the mod gives this item. The game's own shops and loot may still pick it."),
  ev: (row, _s, mentioned) =>
    row.entry.weight === 0 && !mentioned && !(isObject(row.entry.tags) && list(row.entry.tags.place).includes('secret_realm'))
      ? t('weight là 0 và không mục nào dẫn tới, nên sự kiện này không bao giờ xảy ra.', 'The weight is 0 and nothing leads here, so this event never happens.')
      : undefined,
  chieu: (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa kẻ địch nào dùng chiêu này.', 'No enemy uses this skill yet.')),
  chain: (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa sự kiện nào mở chuỗi này (start_chain).', 'No event starts this chain (start_chain).')),
  'bc.khuon': (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa sự kiện nào dẫn vào bí cảnh này.', 'No event leads into this secret realm.')),
  ban_do: (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa bí cảnh nào dùng bản đồ này.', 'No secret realm uses this map.')),
  thanh_tuu: (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa sự kiện nào trao thành tựu này.', 'No event grants this achievement.')),
  lore: (_row, _s, mentioned) => (mentioned ? undefined : t('Chưa sự kiện nào mở mảnh này.', 'No event unlocks this fragment.')),
};

export const kindName = (kind: string) => {
  const label = kindInfo(kind)?.label;
  return label ? t(label.vi, label.en) : kind;
};

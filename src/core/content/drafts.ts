import { t } from '../i18n';
import type { ContentDraft, FixChangeLog, ModMeta, ValidatorIssue } from '../types';
import { type Entry, hasModPrefix, isObject } from '../modFiles';
import { newUid, sanitizeSlug } from '../rules/gameRules';
import { fitSet, hardOnly } from '../validator/balance';
import { CATALOG, fieldsOfKind, kindOf } from './catalog';
import { type Finding, checkContent, fitContent } from './contentRules';
import { type Preset, blankEntry, folderOf } from './kinds';

/** Stands for the mod id in stored entries: `enemy.%mod%_x`, and also in flags and short names such as `%mod%_x`. */
const MOD = '%mod%';

/** Words of the game itself, so a mod named `add` or `demon` does not claim `add_item` or `demon_beast`. */
const GAME_WORDS = new Set([
  ...Object.values(CATALOG.shapes).flatMap(Object.keys),
  ...Object.keys(CATALOG.effects),
  ...Object.keys(CATALOG.conditions),
  ...Object.values(CATALOG.values).flat(),
  ...Object.keys(CATALOG.valueLabel),
  ...Object.keys(CATALOG.original),
]);

const swap = <T>(data: T, from: string, to: string): T =>
  JSON.parse(
    JSON.stringify(data).replace(new RegExp(`(^|[^A-Za-z0-9_%])${from}(_\\w*)`, 'g'), (all, before: string, rest: string) =>
      before !== '.' && GAME_WORDS.has(from + rest) ? all : `${before}${to}${rest}`,
    ),
  ) as T;

export const modIdOf = (meta: Pick<ModMeta, 'id'>) => sanitizeSlug(meta.id, 'vi_du');
/** An entry as the author sees it and as it is exported. */
export const showEntry = <T>(data: T, modId: string): T => swap(data, MOD, modId);
export const storeEntry = <T>(data: T, modId: string): T => swap(data, modId, MOD);

/** The part of an id the author chooses: `enemy.vi_du_xa` → `xa`. */
export const ownName = (id: string, modId: string) => {
  const tail = id.slice(kindOf(id).length + 1);
  return tail.startsWith(`${modId}_`) ? tail.slice(modId.length + 1) : tail;
};

export function freeId(kind: string, slug: string, modId: string, taken: ReadonlySet<string>): string {
  const base = `${kind}.${modId}_${slug}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
}

/** New drafts from a starting point; its entries refer to each other. */
export function draftsFrom(preset: Preset, modId: string, taken: ReadonlySet<string>): ContentDraft[] {
  const used = new Set(taken);
  const entries = preset.make((kind, slug) => {
    const id = freeId(kind, slug, modId, used);
    used.add(id);
    return id;
  });
  return entries.map((data) => ({ uid: newUid(), data: storeEntry(data, modId) }));
}

export const blankDraft = (kind: string, modId: string, taken: ReadonlySet<string>): ContentDraft => ({
  uid: newUid(),
  data: storeEntry(blankEntry(kind, freeId(kind, 'moi', modId, taken)), modId),
});

/** A draft that changes fields of an entry the base game already has. */
export const patchDraft = (kind: string): ContentDraft => ({ uid: newUid(), patch: true, data: { id: `${kind}.` } });

const REF_END = '(?![a-z0-9_])';
/** Rewrites every mention of an id of the mod in stored entries. */
export function renameRefs<T>(data: T, from: string, to: string): T {
  const pattern = from.replace(/[.]/g, '\\.');
  return JSON.parse(JSON.stringify(data).replace(new RegExp(pattern + REF_END, 'g'), to)) as T;
}

/** Drops what the form leaves behind when a field is emptied, and puts the fields in the order of the game's own types. */
export function tidyEntry(entry: Entry, kind: string): Entry {
  const clean = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(clean).filter((v) => v !== undefined && v !== '' && !(isObject(v) && Object.keys(v).length === 0));
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([k, v]) => k !== '' && v !== undefined && v !== ''));
  };
  const out = clean(entry) as Entry;
  const order = new Set(['id', 'name', 'kind', 'type', ...Object.keys(fieldsOfKind(kind))]);
  const rank = new Map([...order].map((k, i) => [k, i]));
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999)));
}

const ID = /^[a-z0-9_]+$/;

/** Why an id cannot be used, if so. */
export function idProblem(draft: Entry, patch: boolean | undefined, modId: string, others: string[]): string | null {
  const id = String(draft.id ?? '');
  const tail = id.slice(kindOf(id).length + 1);
  if (patch) {
    if (!/^[a-z0-9_.:]+$/.test(tail)) return t('Cần id đầy đủ của mục có sẵn trong game, ví dụ item.thiet_kiem.', 'Needs the full id of an entry of the game, such as item.thiet_kiem.');
    if (hasModPrefix(id, modId)) return t('Đây là mục của chính mod, hãy sửa thẳng mục đó.', 'This entry belongs to your mod, so edit it directly.');
  } else if (!ID.test(tail) || !tail.startsWith(`${modId}_`) || tail === `${modId}_`) {
    return t('Id chỉ dùng a-z, 0-9 và _.', 'An id takes only a-z, 0-9 and _.');
  }
  return others.includes(id) ? t(`Id "${id}" bị trùng.`, `The id "${id}" is used twice.`) : null;
}

export interface BuiltContent {
  /** Entries by file. */
  files: Map<string, Entry[]>;
  /** Changes to entries of the base game, for `patch:` in mod.yaml. */
  patch: Record<string, Entry>;
  /** Exported drafts by id. */
  exported: Map<string, ContentDraft>;
  /** What is wrong with each draft, by uid. */
  findings: Map<string, Finding[]>;
  /** Drafts that were left out. Lesser doubts are found again by the check of the exported files. */
  issues: ValidatorIssue[];
}

interface BuildContext {
  /** Entries of the mod that come from elsewhere: forged items, the set, files kept from an opened mod. */
  others: Entry[];
  /** Ids added by CSV tables or by the mod's script. */
  extraIds?: Iterable<string>;
  corrections: FixChangeLog[];
}

/** Corrects every draft and leaves out those the game would refuse, because one of them costs the mod all its content. */
export function buildContents(modId: string, drafts: ContentDraft[], { others, extraIds = [], corrections }: BuildContext): BuiltContent {
  const issues: ValidatorIssue[] = [];
  const findings = new Map<string, Finding[]>();
  const leaveOut = (file: string, code: string, message: string) =>
    issues.push({
      id: `${code}_${file}_${issues.length}`,
      severity: 'error',
      code,
      file,
      message,
      fixHint: t('Mục này không được xuất cho tới khi sửa xong.', 'This entry is not exported until this is fixed.'),
    });

  const otherIds = others.map((e) => String(e.id));
  const grades = new Map(others.map((e) => [String(e.id), Number(e.grade_level) || 1]));
  const seen = new Set(otherIds);
  let ready: Array<{ draft: ContentDraft; id: string; kind: string; entry: Entry }> = [];
  for (const draft of drafts) {
    const shown = showEntry(draft.data, modId);
    const id = String(shown.id ?? '');
    const kind = kindOf(id);
    const problem = idProblem(shown, draft.patch, modId, [...seen]);
    if (problem) {
      leaveOut(id || kind, 'CONTENT_ID', problem);
      findings.set(draft.uid, [{ code: 'CONTENT_ID', hard: true, path: 'id', message: problem }]);
      continue;
    }
    seen.add(id);
    // An entry of an opened mod that nobody edited is exported as it was.
    const untouched = draft.source !== undefined && JSON.stringify(draft.source) === JSON.stringify(draft.data);
    const say = hardOnly((message) => corrections.push({ file: id, category: 'balance', summary: `${id}: ${message}` }));
    let entry = shown;
    if (!untouched) entry = fitContent(tidyEntry(shown, kind), kind, say, { patch: draft.patch });
    if (!untouched && !draft.patch && kind === 'bo') entry = fitSet(entry, id, grades, corrections);
    ready.push({ draft, id, kind, entry });
  }

  // Leaving one entry out can break another that refers to it.
  for (let again = true; again; ) {
    again = false;
    const entries = new Map([...others, ...ready.filter((r) => !r.draft.patch).map((r) => r.entry)].map((e) => [String(e.id), e]));
    const known = new Set([...entries.keys(), ...extraIds]);
    const context = { modId, known, itemType: (id: string) => entries.get(id)?.type, eventOf: (id: string) => entries.get(id) };
    const kept: typeof ready = [];
    for (const one of ready) {
      const found = checkContent(one.entry, one.kind, { ...context, patch: one.draft.patch });
      findings.set(one.draft.uid, found);
      const stops = found.filter((f) => f.hard);
      // An entry of an opened mod already loads in the game, so a doubt about it is only reported.
      if (stops.length === 0 || one.draft.file !== undefined) {
        kept.push(one);
        continue;
      }
      again = true;
      for (const f of stops) leaveOut(`${one.id} › ${f.path}`, f.code, f.message);
    }
    ready = kept;
  }

  const files = new Map<string, Entry[]>();
  const patch: Record<string, Entry> = {};
  for (const { draft, id, kind, entry } of ready) {
    if (draft.patch) {
      const { id: _, ...fields } = entry;
      if (Object.keys(fields).length > 0) patch[id] = fields;
      continue;
    }
    const path = draft.file ?? `content/${folderOf(kind)}/${ownName(id, modId)}.yaml`;
    files.set(path, [...(files.get(path) ?? []), entry]);
  }
  return { files, patch, exported: new Map(ready.map((r) => [r.id, r.draft])), findings, issues };
}

/** Reads a field path of a translation file, such as `choices.0.text`. */
export const readPath = (entry: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, key) => (Array.isArray(node) ? node[Number(key)] : isObject(node) ? node[key] : undefined), entry);

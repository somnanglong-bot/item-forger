import yaml from 'js-yaml';

/** Helpers for reading the folder layout of a mod pack. */

export type Entry = Record<string, unknown>;

export const isObject = (value: unknown): value is Entry =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Entry files. `content/patch/` holds maps of changes to existing entries, not entries. */
export const isContentPath = (path: string) =>
  /^content\/.+\.ya?ml$/i.test(path) && !/^content\/patch\//i.test(path);

/** Translation files keyed by entry id. Names starting with `_` hold interface or map text. */
export const isTranslationPath = (path: string) => /^i18n\/[^/]+\/(?:.+\/)?(?!_)[^/]+\.ya?ml$/i.test(path);

export const languageOf = (path: string) => path.split('/')[1];

export const WRAPPER_KEYS = ['items', 'sets', 'entries', 'data'];

const looksLikeId = (key: string) => /^[a-z_]+(\.[a-z0-9_]+)+$/.test(key);

/** `{ item.x: {...}, item.y: {...} }`: changes by id, valid outside `content/patch/` too. */
export const isPatchMap = (parsed: unknown): boolean =>
  isObject(parsed) && !('id' in parsed) && Object.keys(parsed).length > 0 && Object.keys(parsed).every(looksLikeId);

/** The part of an id after its last dot, which must start with the mod id: `item.<mod>_<name>`. */
export function hasModPrefix(id: string, modId: string): boolean {
  const name = id.slice(id.lastIndexOf('.') + 1);
  return name === modId || name.startsWith(`${modId}_`);
}

const VI_KEYS = ['ten', 'loai', 'pham_cap', 'canh_gioi', 'he', 'gia', 'hinh', 'chieu', 'bi_dong', 'mo_ta', 'linh_luc'];
const EN_KEYS = ['name', 'type', 'grade_level', 'realm', 'element', 'price', 'shape', 'skills', 'passives', 'description', 'spiritual_power', 'set_items'];

/** Whether the content is written with the game's original Vietnamese field names. */
export function usesVietnameseKeys(modYaml: Entry, files: Record<string, string>): boolean {
  if (modYaml.content_keys === 'en') return false;
  let vi = 0;
  let en = 0;
  for (const [path, raw] of Object.entries(files)) {
    if (!isContentPath(path)) continue;
    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch {
      continue;
    }
    for (const entry of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!isObject(entry)) continue;
      vi += VI_KEYS.filter((k) => k in entry).length;
      en += EN_KEYS.filter((k) => k in entry).length;
    }
  }
  return vi > en;
}

/** Ids added through CSV tables (`content/bang/*.csv`). */
export function csvIds(files: Record<string, string>): string[] {
  return Object.entries(files)
    .filter(([path]) => /^content\/.+\.csv$/i.test(path))
    .flatMap(([, raw]) => raw.split(/\r?\n/).slice(1).map((line) => line.split(',')[0].trim()))
    .filter(looksLikeId);
}

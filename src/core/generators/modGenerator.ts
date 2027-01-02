import yaml from 'js-yaml';
import JSZip from 'jszip';
import type {
  CarriedPackage,
  ContentDraft,
  FixChangeLog,
  ImportedModItem,
  ItemDraft,
  ModMeta,
  SetDraft,
  ValidatorIssue,
} from '../types';
import { t } from '../i18n';
import {
  EVIL_SKILL_KEYS,
  PASSIVE_SPECS,
  TESTED_STAT_SPECS,
  TREASURE_FAMILIAR_KEYS,
  type StageRow,
  assignSlugs,
  computeUpgradeStages,
  draftSkill,
  fittedDraftSkill,
  hasSkill,
  isEvilItem,
  positiveOrBlank,
  roleOfDraft,
  roundNum,
  sanitizeSlug,
} from '../rules/gameRules';
import { SCHOOL_PASSIVES, SCHOOL_PASSIVE_GRADE, SPECIAL_KEYS, hasTag, schoolPassivesFor, tagsForSkill } from '../rules/skillRules';
import { fitSet, rebalanceEntry } from '../validator/balance';
import { kindOf } from '../content/catalog';
import type { Finding } from '../content/contentRules';
import { buildContents, readPath, showEntry } from '../content/drafts';
import { readPackEntries } from '../handbook';
import { csvIds, hasModPrefix } from '../modFiles';
import { buildUpgradeCosts, buildUpgradeLines, generateMainJs } from './mainJs';

export { generateMainJs };

type Entry = Record<string, unknown>;

export interface GeneratedModBundle {
  files: Record<string, string>;
  binaryAssets: Record<string, Uint8Array>;
  itemIds: string[];
  setId: string | null;
  /** Problems of the drafts themselves, which the exported files no longer show. */
  issues: ValidatorIssue[];
  /** What was changed so that nothing in the mod breaks a rule of the game. */
  corrections: FixChangeLog[];
  /** Ids of the exported entries of other kinds, and what is wrong with each draft by uid. */
  contentIds: string[];
  findings: Map<string, Finding[]>;
}

export const dumpYaml = (value: unknown) => yaml.dump(value, { lineWidth: 120, noRefs: true });

export function base64ToBytes(base64: string): Uint8Array {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const base64 = dataUrl.split(',')[1];
  return base64 ? base64ToBytes(base64) : null;
}

export function parseMoreKeys(rawYaml: string): { keys: Entry; error: string | null } {
  if (!rawYaml.trim()) return { keys: {}, error: null };
  try {
    const parsed = yaml.load(rawYaml);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return { keys: parsed as Entry, error: null };
    return { keys: {}, error: t('cần dạng "khóa: giá trị".', 'expected "key: value" lines.') };
  } catch (err) {
    return { keys: {}, error: (err as Error).message.split('\n')[0] };
  }
}

/** Reads `item.id: count` lines. */
export function parseMaterials(text: string): Array<{ id: string; number: number }> {
  return text
    .split(/\r?\n|,/)
    .map((line) => line.trim().match(/^([a-z_]+\.[a-z0-9_]+)\s*(?:[:x×\s]\s*(\d+))?$/i))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({ id: m[1], number: Math.max(1, Number(m[2] ?? 1)) }));
}

const asObject = (value: unknown): Entry =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Entry) : {};

function put(entry: Entry, key: string, value: unknown): void {
  if (value === undefined) delete entry[key];
  else entry[key] = value;
}

function buildPassives(stage: StageRow, source: Entry): Entry | undefined {
  const passives: Entry = { ...source };
  for (const { key } of PASSIVE_SPECS) put(passives, key, stage.passives[key]);
  const stats: Entry = { ...asObject(source.tested_stat) };
  for (const { key } of TESTED_STAT_SPECS) put(stats, key, stage.stats[key]);
  put(passives, 'tested_stat', Object.keys(stats).length > 0 ? stats : undefined);
  put(passives, 'weapon_power', Object.keys(stage.weapons ?? {}).length > 0 ? stage.weapons : undefined);
  return Object.keys(passives).length > 0 ? passives : undefined;
}

function buildSkill(item: ItemDraft, stage: StageRow, source: Entry): Entry {
  const written = draftSkill(item);
  const out: Entry = {
    ...source,
    ...written,
    skill_type: Array.isArray(source.skill_type) && source.skill_type[0] === item.skill.skill_type ? source.skill_type : item.skill.skill_type,
    skill_power: stage.skillPower,
    fee: stage.fee,
  };
  // Keys the form shows as empty were removed there.
  for (const key of ['charge', 'burn', 'scope', 'controlChance', 'controlTurns', 'effects', ...SPECIAL_KEYS]) if (!(key in written)) delete out[key];
  // An imported skill may rely on the game's defaults; do not write what the author left out.
  const imported = item.sourceEntry?.skills !== undefined;
  for (const key of ['fee', 'cooldown']) if (imported && source[key] === undefined && !out[key]) delete out[key];
  return out;
}

function buildFamiliar(item: ItemDraft, source: unknown): unknown {
  if (!item.familiarKind) return undefined;
  if (source === item.familiarKind) return source;
  const sourceMap = asObject(source);
  const familiar: Entry =
    sourceMap.type === item.familiarKind ? { ...sourceMap } : { type: item.familiarKind, discount: true };
  if (roleOfDraft(item) !== 'treasure') for (const key of TREASURE_FAMILIAR_KEYS) delete familiar[key];
  return familiar;
}

export interface BuiltStage {
  slugWithStage: string;
  itemId: string;
  entry: Entry;
  recipe: Entry | null;
  i18n: Record<string, Entry>;
}

const tagList = (item: ItemDraft) => item.tags.split(',').map((x) => sanitizeSlug(x, '')).filter(Boolean);

/** Tags the export adds because the skill or a school passive needs them. */
export function missingTags(item: ItemDraft, tags = tagList(item)): string[] {
  const evil = isEvilItem(tags, [item.familiarKind]);
  const needed: string[] = [];
  if (hasSkill(item)) {
    const skill = fittedDraftSkill(item);
    if (!evil && EVIL_SKILL_KEYS.some((key) => key in skill)) needed.push('demonic');
    needed.push(...tagsForSkill(skill));
  } else if (item.grade >= SCHOOL_PASSIVE_GRADE) {
    needed.push(...schoolPassivesFor(item.type).filter((key) => item.schoolPassives.includes(key)).map((key) => SCHOOL_PASSIVES[key].tag));
  }
  return [...new Set(needed)].filter((tag) => !hasTag(tags, tag));
}

/** Items of a draft as they are exported: whatever breaks a rule of the game is corrected and told to `changes`. */
export function buildItemStages(meta: ModMeta, item: ItemDraft, slug = item.slug, changes: FixChangeLog[] = []): BuiltStage[] {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const safeSlug = sanitizeSlug(slug, 'vat_pham');
  const source = item.sourceEntry ?? {};
  const extraKeys = parseMoreKeys(item.moreKeysYaml).keys;
  const tags = tagList(item);
  tags.push(...missingTags(item, tags));
  const baseName = item.name.trim() || safeSlug;

  return computeUpgradeStages(safeMod, item, safeSlug).map((stage, idx) => {
    const name = idx === 0 ? baseName : `${baseName} +${idx}`;
    const sourceElements = Array.isArray(source.element) ? source.element : [];
    let entry: Entry = {
      ...source,
      id: stage.fullId,
      name,
      type: item.type,
      grade_level: stage.grade,
      realm: stage.realm,
      element: sourceElements[0] === item.element ? sourceElements : [item.element],
      price: stage.price,
      shape: item.shape.length > 0 ? item.shape : ['X'],
    };
    put(entry, 'tag', tags.length > 0 ? tags : undefined);
    // A weapon kind only affects skills, so a treasure gets none beyond what its author wrote.
    const weaponKind = roleOfDraft(item) === 'treasure' ? source.weapon_kind : item.weaponKind || undefined;
    put(entry, 'weapon_kind', item.type === 'artifact' ? weaponKind : undefined);

    // A list of familiar kinds is not shown in the form and stays as it is.
    if (!Array.isArray(source.familiar) || item.familiarKind) {
      put(entry, 'familiar', buildFamiliar(item, source.familiar));
    }

    put(entry, 'spiritual_power', stage.spiritualPower > 0 ? stage.spiritualPower : undefined);
    put(entry, 'passives', buildPassives(stage, asObject(source.passives)));

    const withSkill = stage.skillPower !== null;
    if (withSkill) {
      const list = Array.isArray(source.skills) ? source.skills : null;
      const built = buildSkill(item, stage, asObject(list ? list[0] : source.skills));
      entry.skills = list ? [built, ...list.slice(1)] : built;
    } else {
      delete entry.skills;
    }
    put(entry, 'school_passive', item.schoolPassives.length > 0 ? item.schoolPassives : undefined);
    put(entry, 'traits', item.traits.length > 0 ? item.traits : undefined);
    if (item.hint.trim() || typeof source.hint === 'string') put(entry, 'hint', item.hint.trim() || undefined);
    // A description written as a list of lines is not shown in the form and stays as it is.
    if (item.description.trim() || typeof source.description === 'string') {
      put(entry, 'description', item.description.trim() || undefined);
    }

    // Advanced keys never replace what the form writes.
    for (const [key, value] of Object.entries(extraKeys)) if (!(key in entry)) entry[key] = value;

    entry = rebalanceEntry(entry, `content/items/${safeSlug}${stage.suffix}.yaml`, changes);

    const translated: Entry = { ...(item.sourceI18n ?? {}), name };
    if (typeof entry.description === 'string') translated.description = entry.description;
    if (typeof entry.hint === 'string') translated.hint = entry.hint;
    const skillNameKey = Array.isArray(entry.skills) ? 'skills.0.name' : 'skills.name';
    delete translated['skills.name'];
    delete translated['skills.0.name'];
    if (withSkill) translated[skillNameKey] = item.skill.name.trim();
    const i18n: Record<string, Entry> = { [stage.fullId]: translated };

    let recipe: Entry | null = null;
    const materials = parseMaterials(item.recipeMaterials ?? '');
    if (item.includeRecipe && idx === 0 && item.type === 'artifact' && materials.length > 0) {
      recipe = {
        id: `dp.${safeMod}_${safeSlug}`,
        name: `Đồ Phổ ${name}`,
        profession: 'forging',
        produces: stage.fullId,
        main_materials: materials,
        spirit_stones: Math.max(1, Math.round(Number(entry.price) * 0.6)),
        description: `Bí phương luyện chế ${name}.`,
      };
      i18n[String(recipe.id)] = { name: recipe.name, description: recipe.description };
    }
    return { slugWithStage: `${safeSlug}${stage.suffix}`, itemId: stage.fullId, entry, recipe, i18n };
  });
}

// ---------------------------------------------------------------------------
// Sets
// ---------------------------------------------------------------------------

export interface SetCandidate {
  /** Stable reference stored in the set draft. */
  ref: string;
  /** Id the item has in the exported mod. */
  fullId: string;
  name: string;
  grade: number;
  /** Zip name for imported items, null for items of the forge. */
  source: string | null;
}

export const importedRef = (imp: ImportedModItem) => `imp:${imp.fullId}`;

/** New id of an imported item: the game drops content whose id does not start with this mod's id. */
export function importedTargetIds(meta: ModMeta, items: ItemDraft[], imported: ImportedModItem[]): Map<string, string> {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const { slugs } = assignSlugs(items);
  const taken = new Set(
    items.flatMap((item) => computeUpgradeStages(safeMod, item, slugs.get(item.uid)).map((s) => s.fullId)),
  );
  const result = new Map<string, string>();
  for (const imp of imported) {
    const rest = imp.fullId.replace(/^item\./, '');
    const own = rest.startsWith(`${imp.sourceModId}_`) ? rest.slice(imp.sourceModId.length + 1) : rest;
    const base = `item.${safeMod}_${sanitizeSlug(own, 'vat_pham')}`;
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
    taken.add(id);
    result.set(imp.fullId, id);
  }
  return result;
}

export function listSetCandidates(meta: ModMeta, items: ItemDraft[], imported: ImportedModItem[]): SetCandidate[] {
  const { slugs } = assignSlugs(items);
  const list: SetCandidate[] = [];
  for (const item of items) {
    computeUpgradeStages(meta.id, item, slugs.get(item.uid)).forEach((stage, idx) => {
      list.push({
        ref: `${item.uid}#${idx}`,
        fullId: stage.fullId,
        name: idx === 0 ? item.name : `${item.name} +${idx}`,
        grade: stage.grade,
        source: null,
      });
    });
  }
  const targets = importedTargetIds(meta, items, imported);
  for (const imp of imported) {
    list.push({
      ref: importedRef(imp),
      fullId: targets.get(imp.fullId)!,
      name: imp.name,
      grade: imp.grade,
      source: imp.sourceZipName,
    });
  }
  return list;
}

/** Selected items that still exist, in selection order. Drafts of older versions stored plain item ids. */
export function resolveSetMembers(setDraft: SetDraft, candidates: SetCandidate[]): SetCandidate[] {
  const found = setDraft.selectedItemIds
    .map((ref) => candidates.find((c) => c.ref === ref || c.fullId === ref))
    .filter((c): c is SetCandidate => c !== undefined);
  return [...new Set(found)];
}

export interface BuiltSet {
  setFullId: string;
  contentPath: string;
  contentYaml: string;
  i18nPath: string;
  i18nYaml: string;
  memberIds: string[];
  effectiveTwoPieceStat: string;
  effectiveTwoPieceValue: number;
  droppedGrade8Ids: string[];
}

/** max_hp used when a character stat costs too much for the set. */
export const FALLBACK_SET_HP = 0.01;

/** The combo skill of a set as the game writes it. */
export function comboSkill(setDraft: SetDraft): Entry {
  const controls = setDraft.comboType === 'crowd_control';
  const skill: Entry = {
    name: setDraft.comboSkillName.trim(),
    skill_type: setDraft.comboType,
    skill_power: roundNum(setDraft.comboSkillPower, 2),
  };
  if (setDraft.comboScope) skill.scope = setDraft.comboScope;
  const chance = controls ? positiveOrBlank(setDraft.comboControlChance) : undefined;
  if (chance !== undefined) skill.controlChance = chance;
  Object.assign(skill, setDraft.comboSpecial);
  if (setDraft.comboEffects.length > 0) skill.effects = setDraft.comboEffects;
  return skill;
}

export function buildSetFiles(meta: ModMeta, setDraft: SetDraft, members: SetCandidate[], changes: FixChangeLog[] = []): BuiltSet | null {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const safeSetSlug = sanitizeSlug(setDraft.setId, 'bo_trang_bi');
  const droppedGrade8Ids = members.filter((m) => m.grade >= 8).map((m) => m.fullId);
  const valid = members.filter((m) => m.grade < 8).slice(0, 5);
  if (valid.length < 2) return null;

  const minGrade = Math.min(...valid.map((m) => m.grade));
  const useFallback = minGrade <= 1 && setDraft.twoPieceStat !== 'max_hp';
  const stat = useFallback ? 'max_hp' : setDraft.twoPieceStat;
  const value = useFallback
    ? setDraft.twoPieceValue > 0 ? FALLBACK_SET_HP : 0
    : stat === 'max_hp'
      ? roundNum(setDraft.twoPieceValue, 4)
      : Math.round(setDraft.twoPieceValue);

  // The game wants every step from 2 to the full set, so all tiers are written even when small.
  const tiers: Record<number, Entry> = {};
  for (let n = 2; n <= valid.length; n++) tiers[n] = {};
  if (value > 0) tiers[2].passives = stat === 'max_hp' ? { max_hp: value } : { tested_stat: { [stat]: value } };
  const middleHp = roundNum(setDraft.middleTierHp || 0, 4);
  for (let n = 3; n < valid.length; n++) if (middleHp > 0) tiers[n].passives = { max_hp: middleHp };

  if (setDraft.comboSkillName.trim()) {
    const combo: Entry = { ...comboSkill(setDraft), name: setDraft.comboSkillName.trim() };
    tiers[valid.length].skills = combo;
  }

  const bonus: Entry = {};
  if (setDraft.skillBonusPower > 0) bonus.uy = roundNum(setDraft.skillBonusPower, 3);
  if (setDraft.skillBonusFee > 0) bonus.phi = roundNum(setDraft.skillBonusFee, 3);
  if (setDraft.skillBonusCooldown > 0) bonus.hoi = Math.round(setDraft.skillBonusCooldown);
  // `chieu_bo` has no English name; the game reads original names in any mod.
  if (Object.keys(bonus).length > 0) tiers[valid.length].chieu_bo = bonus;

  const setFullId = `bo.${safeMod}_${safeSetSlug}`;
  const name = setDraft.name.trim() || safeSetSlug;
  const description = setDraft.description.trim() || `Bộ trang bị ${name}.`;
  const draft: Entry = {
    id: setFullId,
    name,
    description,
    set_items: valid.map((m) => m.fullId),
    momentum_stacks: Math.min(4, Math.max(2, Math.round(setDraft.momentumStacks || 3))),
    set_tiers: tiers,
  };
  const contentPath = `content/sets/${safeSetSlug}.yaml`;
  const entry = fitSet(draft, contentPath, new Map(valid.map((m) => [m.fullId, m.grade])), changes);
  const translated: Entry = { name, description };
  if (asObject(asObject(entry.set_tiers)[valid.length]).skills) translated[`set_tiers.${valid.length}.skills.name`] = setDraft.comboSkillName.trim();

  return {
    setFullId,
    contentPath,
    contentYaml: dumpYaml([entry]),
    i18nPath: `i18n/vi/sets/${safeSetSlug}.yaml`,
    i18nYaml: dumpYaml({ [setFullId]: translated }),
    memberIds: valid.map((m) => m.fullId),
    effectiveTwoPieceStat: stat,
    effectiveTwoPieceValue: value,
    droppedGrade8Ids,
  };
}

// ---------------------------------------------------------------------------
// Bundle
// ---------------------------------------------------------------------------

function freePath(files: Record<string, string>, path: string): string {
  let candidate = path;
  for (let n = 2; candidate in files; n++) candidate = path.replace(/\.yaml$/, `_${n}.yaml`);
  return candidate;
}

function draftIssues(items: ItemDraft[], clashes: ItemDraft[], slugs: Map<string, string>): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  const add = (item: ItemDraft, severity: ValidatorIssue['severity'], code: string, message: string) =>
    issues.push({ id: `${code}_${item.uid}`, severity, file: item.name || item.slug, code, message });

  for (const item of clashes) {
    add(
      item,
      'warning',
      'DUPLICATE_SLUG',
      t(
        `Id "${item.slug}" đã có vật phẩm khác dùng, nên món này được xuất với id "${slugs.get(item.uid)}".`,
        `Another item already uses the id "${item.slug}", so this one is exported as "${slugs.get(item.uid)}".`,
      ),
    );
  }
  for (const item of items) {
    const { error } = parseMoreKeys(item.moreKeysYaml);
    if (error) {
      add(item, 'error', 'MORE_KEYS_YAML', t(`Ô "More keys" sai YAML nên bị bỏ qua: ${error}`, `"More keys" is not valid YAML and is left out: ${error}`));
    }
    if (item.includeRecipe && item.type !== 'artifact') {
      add(item, 'warning', 'RECIPE_TYPE', t('Chỉ pháp khí mới có công thức rèn; công thức không được xuất.', 'Only artifacts can be forged, so no recipe is exported.'));
    } else if (item.includeRecipe && parseMaterials(item.recipeMaterials ?? '').length === 0) {
      add(item, 'warning', 'RECIPE_MATERIALS', t('Công thức cần ít nhất một nguyên liệu; công thức không được xuất.', 'A recipe needs at least one material, so no recipe is exported.'));
    }
  }
  return issues;
}

/** Follows a new mod id through the carried files: entry ids, the id in the script and icon names. */
function renameCarriedMod(carried: CarriedPackage, modId: string): CarriedPackage {
  const old = carried.sourceModId;
  if (old === modId) return carried;
  const inIds = new RegExp(`\\b((?:[a-z_]+\\.)+)${old}_`, 'g');
  const quoted = new RegExp(`(['"\`])${old}\\1`, 'g');
  return {
    ...carried,
    sourceModId: modId,
    files: Object.fromEntries(
      Object.entries(carried.files).map(([path, raw]) => {
        if (!/\.(ya?ml|csv|m?js)$/i.test(path)) return [path, raw];
        const text = raw.replace(inIds, `$1${modId}_`);
        return [path, /js$/i.test(path) ? text.replace(quoted, `$1${modId}$1`) : text];
      }),
    ),
    assets: Object.fromEntries(
      Object.entries(carried.assets).map(([path, base64]) => [path.replace(`/${old}_`, `/${modId}_`), base64]),
    ),
  };
}

/** Removes translations of items that no longer exist from carried files, keeping everything else. */
function carriedTranslation(raw: string, removedIds: Set<string>): string | null {
  const parsed = yaml.load(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
  const entries = Object.entries(parsed as Entry);
  const kept = entries.filter(([id]) => !removedIds.has(id));
  if (kept.length === entries.length) return raw;
  return kept.length > 0 ? dumpYaml(Object.fromEntries(kept)) : null;
}

export function generateModBundle(
  meta: ModMeta,
  items: ItemDraft[],
  setDraft?: SetDraft | null,
  importedItems: ImportedModItem[] = [],
  carriedPackage: CarriedPackage | null = null,
  contents: ContentDraft[] = [],
): GeneratedModBundle {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const carried = carriedPackage && renameCarriedMod(carriedPackage, safeMod);
  const { slugs, clashes } = assignSlugs(items);
  const files: Record<string, string> = {};
  const binaryAssets: Record<string, Uint8Array> = {};
  const issues = draftIssues(items, clashes, slugs);
  const corrections: FixChangeLog[] = [];

  const script = typeof carried?.modYaml.script === 'string' ? carried.modYaml.script : 'main.js';
  const modYaml: Entry = {
    ...(carried?.modYaml ?? {}),
    id: safeMod,
    name: meta.name.trim() || safeMod,
    version: meta.version.trim() || '1.0.0',
    author: meta.author.trim() || 'me',
    api_version: carried?.modYaml.api_version ?? 1,
    content_keys: 'en',
    script,
  };
  files['mod.yaml'] = '';

  // Files of an imported mod that the forge does not edit
  for (const [path, base64] of Object.entries(carried?.assets ?? {})) binaryAssets[path] = base64ToBytes(base64);
  for (const [path, text] of Object.entries(carried?.files ?? {})) files[path] = text;

  const prompts: string[] = [
    `# Icon Prompts — ${meta.name}`,
    '',
    t(
      'Icon trong game: nền trong suốt, 128×128, `.webp`, tối đa 70 kB, phong cách công bút.',
      'Game icons: transparent background, 128×128, `.webp`, at most 70 kB, Gongbi style.',
    ),
    '',
  ];

  const exported: Array<{ id: string; name: string; price: number }> = [];
  for (const item of items) {
    const slug = slugs.get(item.uid)!;
    for (const stage of buildItemStages(meta, item, slug, corrections)) {
      const path = freePath(files, `content/items/${stage.slugWithStage}.yaml`);
      files[path] = dumpYaml(stage.recipe ? [stage.entry, stage.recipe] : [stage.entry]);
      files[freePath(files, path.replace(/^content\//, 'i18n/vi/'))] = dumpYaml(stage.i18n);
      exported.push({ id: stage.itemId, name: item.name.trim() || slug, price: Number(stage.entry.price) || 0 });
      if (item.icon) {
        const ext = item.icon.mimeType.includes('webp') ? 'webp' : 'png';
        const bytes = dataUrlToBytes(item.icon.dataUrl);
        if (bytes) binaryAssets[`img/items/${stage.itemId.slice(5)}.${ext}`] = bytes;
      }
    }
    prompts.push(
      `## ${item.name} (\`img/items/${safeMod}_${slug}.webp\`)`,
      `Traditional Chinese Gongbi painting style xianxia ${item.type} icon, "${item.name}", ${item.element} elemental aura, clean silhouette centered on transparent background, crisp edges for a 128x128 icon, no text, no watermark.`,
      '',
    );
  }

  let setId: string | null = null;
  if (setDraft && setDraft.selectedItemIds.length >= 2) {
    const members = resolveSetMembers(setDraft, listSetCandidates(meta, items, importedItems));
    const built = buildSetFiles(meta, setDraft, members, corrections);
    if (built) {
      files[freePath(files, built.contentPath)] = built.contentYaml;
      files[freePath(files, built.i18nPath)] = built.i18nYaml;
      setId = built.setFullId;

      // Copy the chosen items of other mods, so the exported mod works on its own.
      const targets = importedTargetIds(meta, items, importedItems);
      for (const imp of importedItems) {
        const id = targets.get(imp.fullId)!;
        if (!built.memberIds.includes(id)) continue;
        const fileName = `${id.slice(5 + safeMod.length + 1)}.yaml`;
        const entry = rebalanceEntry({ ...imp.rawEntry, id }, `content/items/${fileName}`, corrections);
        files[freePath(files, `content/items/${fileName}`)] = dumpYaml([entry]);
        for (const [lang, fields] of Object.entries(imp.i18n ?? {})) {
          files[freePath(files, `i18n/${lang}/items/${fileName}`)] = dumpYaml({ [id]: fields });
        }
        if (imp.icon) binaryAssets[`img/items/${id.slice(5)}.${imp.icon.ext}`] = base64ToBytes(imp.icon.base64);
        exported.push({ id, name: imp.name, price: Number(entry.price) || 0 });
      }
    }
  }

  // Entries of every other kind
  const built = buildContents(safeMod, contents, { others: contents.length > 0 ? readPackEntries(files) : [], extraIds: carriedIds(files, script), corrections });
  issues.push(...built.issues);
  for (const [path, entries] of built.files) {
    const keep = path in (carried?.files ?? {}) ? safeLoad(files[path]) : undefined;
    const own = built.exported.get(String(entries[0].id))?.file === path;
    if (own) files[path] = dumpYaml([...(Array.isArray(keep) ? keep : keep ? [keep] : []), ...entries]);
    else files[freePath(files, path)] = dumpYaml(entries);
  }
  if (Object.keys(built.patch).length > 0) {
    const before = asObject(modYaml.patch);
    modYaml.patch = { ...before, ...Object.fromEntries(Object.entries(built.patch).map(([id, fields]) => [id, { ...asObject(before[id]), ...fields }])) };
  }
  for (const [id, draft] of built.exported) {
    const folder = { item: 'items', enemy: 'enemies' }[kindOf(id)];
    const bytes = draft.icon && dataUrlToBytes(draft.icon.dataUrl);
    if (!folder || !bytes) continue;
    const path = `img/${folder}/${id.slice(id.indexOf('.') + 1)}`;
    for (const ext of ['png', 'webp']) delete binaryAssets[`${path}.${ext}`];
    binaryAssets[`${path}.${draft.icon!.mimeType.includes('webp') ? 'webp' : 'png'}`] = bytes;
  }

  // Entries deleted or renamed in the forge leave no translation behind, and a rewritten text replaces its old translations.
  if (carried) {
    const present = new Set([...exported.map((x) => x.id), ...built.exported.keys()]);
    for (const path of Object.keys(carried.files)) {
      if (!/^i18n\/[^/]+\/(?!_).+\.ya?ml$/i.test(path)) continue;
      const ids = Object.keys(asObject(safeLoad(files[path])));
      const removed = new Set(
        ids.filter((id) => hasModPrefix(id, carried.sourceModId) && !present.has(id) && !carriedContentHas(carried, id)),
      );
      let text: string | null = removed.size > 0 ? carriedTranslation(files[path], removed) : files[path];
      if (text !== null) text = withoutOldTexts(text, built.exported, safeMod);
      if (text === null) delete files[path];
      else files[path] = text;
    }
  }

  if (exported.length === 0 && !(script in files)) {
    delete modYaml.script; // without forged items there is no panel to show
  } else if (!(script in files)) {
    const prices = new Map(exported.map((x) => [x.id, x.price]));
    const lines = buildUpgradeLines(exported);
    files[script] = generateMainJs({
      modId: safeMod,
      modName: meta.name.trim() || safeMod,
      upgradeYears: meta.upgradeYears,
      lines,
      costs: buildUpgradeCosts(lines, prices),
    });
  }

  files['mod.yaml'] = dumpYaml(modYaml);

  const contentIds = [...built.exported.keys()];
  if (!('README.md' in files)) files['README.md'] = buildReadme(meta, safeMod, exported.length, contentIds.length, setId);
  if (items.length > 0 && !('images.md' in files)) files['images.md'] = prompts.join('\n');

  return { files, binaryAssets, itemIds: exported.map((x) => x.id), setId, issues, corrections, contentIds, findings: built.findings };
}

function safeLoad(raw: string): unknown {
  try {
    return yaml.load(raw);
  } catch {
    return null;
  }
}

function carriedContentHas(carried: CarriedPackage, id: string): boolean {
  return Object.entries(carried.files).some(([path, text]) => !/^i18n\//i.test(path) && text.includes(id));
}

/** Ids that CSV tables and the script of an opened mod may add. */
function carriedIds(files: Record<string, string>, script: string): string[] {
  return [...csvIds(files), ...((files[script] ?? '').match(/\b[a-z_]+(?:\.[a-z0-9_]+)+/g) ?? [])];
}

/** Drops translations of texts that were rewritten in the forge, because the game shows the translation instead of the text. */
function withoutOldTexts(raw: string, contents: Map<string, ContentDraft>, modId: string): string | null {
  const parsed = asObject(safeLoad(raw));
  let changed = false;
  const kept = Object.entries(parsed).flatMap(([id, fields]) => {
    const draft = contents.get(id);
    if (!draft?.source || draft.source === draft.data) return [[id, fields]];
    const [source, data] = [showEntry(draft.source, modId), showEntry(draft.data, modId)];
    const same = Object.entries(asObject(fields)).filter(([path]) => JSON.stringify(readPath(source, path)) === JSON.stringify(readPath(data, path)));
    if (same.length === Object.keys(asObject(fields)).length) return [[id, fields]];
    changed = true;
    return same.length > 0 ? [[id, Object.fromEntries(same)]] : [];
  });
  if (!changed) return raw;
  return kept.length > 0 ? dumpYaml(Object.fromEntries(kept)) : null;
}

function buildReadme(meta: ModMeta, safeMod: string, count: number, contentCount: number, setId: string | null): string {
  return t(
    `# ${meta.name} (\`${safeMod}\`)

- **Phiên bản:** ${meta.version}
- **Tác giả:** ${meta.author}
${count > 0 ? `- **Số vật phẩm:** ${count}\n` : ''}${contentCount > 0 ? `- **Nội dung khác (sự kiện, kẻ địch…):** ${contentCount}\n` : ''}${setId ? `- **Bộ trang bị:** \`${setId}\`\n` : ''}
## Cài đặt

1. Mở game, vào **Cài đặt**, **Mods**, **Cài mod**.
2. Chọn file \`${safeMod}.zip\`.
3. Bật mod và tải lại trang.
${count > 0 ? '4. Mở bảng của mod trong game để nhận và nâng bậc vật phẩm.\n' : ''}
Nếu game không khởi động được, thêm \`?nomods\` vào cuối địa chỉ.
`,
    `# ${meta.name} (\`${safeMod}\`)

- **Version:** ${meta.version}
- **Author:** ${meta.author}
${count > 0 ? `- **Items:** ${count}\n` : ''}${contentCount > 0 ? `- **Other content (events, enemies…):** ${contentCount}\n` : ''}${setId ? `- **Set:** \`${setId}\`\n` : ''}
## Install

1. In the game, open **Settings**, **Mods**, **Install mod**.
2. Choose \`${safeMod}.zip\`.
3. Turn the mod on and reload the page.
${count > 0 ? "4. Open the mod's panel in the game to get and upgrade the items.\n" : ''}
If the game no longer starts, add \`?nomods\` to the end of the address.
`,
  );
}

function toZip(files: Record<string, string>, binaryAssets: Record<string, Uint8Array>): JSZip {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) zip.file(path, content);
  for (const [path, bytes] of Object.entries(binaryAssets)) zip.file(path, bytes);
  return zip;
}

export async function exportBundleToZipBlob(
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array> = {},
): Promise<Blob> {
  return toZip(files, binaryAssets).generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function exportBundleToUint8Array(
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array> = {},
): Promise<Uint8Array> {
  return toZip(files, binaryAssets).generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

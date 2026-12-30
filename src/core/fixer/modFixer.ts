import yaml from 'js-yaml';
import JSZip from 'jszip';
import type {
  CarriedPackage,
  DetonateStatus,
  DiffLine,
  ElementKind,
  FixChangeLog,
  FixReport,
  ImportedModItem,
  ItemDraft,
  ModMeta,
  SkillType,
  WeaponKind,
} from '../types';
import { t } from '../i18n';
import {
  type Entry,
  WRAPPER_KEYS,
  csvIds,
  hasModPrefix,
  isContentPath,
  isObject,
  isPatchMap,
  isTranslationPath,
  languageOf,
  usesVietnameseKeys,
} from '../modFiles';
import {
  COMBO_FORBIDDEN_KEYS,
  DETONATE_STATUSES,
  EFFECT_STATUSES,
  FIXED_EFFECT_TURNS,
  REFLECT_RATIO_MAX,
  TREASURE_FAMILIAR_KEYS,
  ELEMENTS,
  PASSIVE_SPECS,
  TESTED_STAT_SPECS,
  WEAPON_KINDS,
  createDefaultItem,
  getGradeInfo,
  newUid,
  roundNum,
  sanitizeSlug,
  skillShapeCost,
  suggestedFee,
} from '../rules/gameRules';
import {
  GENERATED_MARK,
  buildUpgradeCosts,
  buildUpgradeLines,
  generateMainJs,
  isOutdatedGeneratedScript,
  readUpgradeYears,
} from '../generators/mainJs';
import { bytesToBase64, dumpYaml } from '../generators/modGenerator';
import { misplacedEvilKeys, readSkillShape, rebalanceEntry } from '../validator/balance';
import { inspectMainJsAst } from '../validator/mainJsAst';
import { parseValidatorLog, validateModFiles } from '../validator/modValidator';

const VALID_ELEMENTS = new Set<string>(ELEMENTS.map((e) => e.value));
const VALID_WEAPONS = new Set<string>(WEAPON_KINDS.map((w) => w.value));
const VALID_SKILL_TYPES = new Set<string>(['attack', 'defense', 'healing', 'crowd_control']);

function isTextPath(path: string): boolean {
  return /\.(ya?ml|m?js|ts|json|md|txt|css|html|csv)$/i.test(path);
}

/**
 * Computes a clean LCS line diff between original and fixed file text.
 */
export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before ? before.split('\n') : [];
  const b = after ? after.split('\n') : [];
  const m = a.length;
  const n = b.length;

  // Guard huge files
  if (m * n > 250000) {
    return [
      ...a.map((text): DiffLine => ({ type: 'removed', text })),
      ...b.map((text): DiffLine => ({ type: 'added', text })),
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      result.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i++] });
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j++] });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Reading a pack
// ---------------------------------------------------------------------------

interface ModPack {
  text: Record<string, string>;
  binary: Record<string, Uint8Array>;
}

/** Reads a zip and strips the folder around mod.yaml, if any. */
async function readPack(zipData: ArrayBuffer | Uint8Array | Blob): Promise<ModPack> {
  const zip = await JSZip.loadAsync(zipData);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir && !/(^|\/)(__MACOSX\/|\.DS_Store$)/.test(n));
  const modYaml = names
    .filter((n) => n === 'mod.yaml' || n.endsWith('/mod.yaml'))
    .sort((a, b) => a.split('/').length - b.split('/').length)[0];
  const prefix = modYaml ? modYaml.slice(0, modYaml.lastIndexOf('/') + 1) : '';

  const pack: ModPack = { text: {}, binary: {} };
  for (const name of names) {
    const path = name.startsWith(prefix) ? name.slice(prefix.length) : name;
    if (isTextPath(path)) pack.text[path] = (await zip.files[name].async('string')).replace(/^\uFEFF/, '');
    else pack.binary[path] = await zip.files[name].async('uint8array');
  }
  return pack;
}

/** Loads YAML; a file that only fails because of tab indentation is repaired. */
function loadYaml(raw: string): { value: unknown; repaired: boolean; error: string | null } {
  try {
    return { value: yaml.load(raw), repaired: false, error: null };
  } catch (err) {
    if (/^ *\t/m.test(raw)) {
      try {
        const spaced = raw.replace(/^[ \t]+/gm, (indent) => indent.replace(/\t/g, '  '));
        return { value: yaml.load(spaced), repaired: true, error: null };
      } catch {
        // Report the original error
      }
    }
    return { value: null, repaired: false, error: (err as Error).message };
  }
}

function unwrapYamlEntries(parsed: unknown): { list: unknown[]; wasWrapped: boolean } {
  if (Array.isArray(parsed)) return { list: parsed, wasWrapped: false };
  if (!isObject(parsed)) return { list: [], wasWrapped: false };
  if ('id' in parsed || !WRAPPER_KEYS.some((k) => k in parsed)) return { list: [parsed], wasWrapped: false };

  const list: unknown[] = [];
  for (const key of WRAPPER_KEYS) {
    const inner = parsed[key];
    if (Array.isArray(inner)) {
      list.push(...inner);
    } else if (isObject(inner)) {
      // Either one entry or a map of entries by id
      if (isPatchMap(inner)) for (const [id, body] of Object.entries(inner)) list.push({ id, ...(isObject(body) ? body : {}) });
      else list.push(inner);
    }
  }
  return { list, wasWrapped: true };
}

// ---------------------------------------------------------------------------
// Repairing entries
// ---------------------------------------------------------------------------

/** Kind of an entry without id, judged by its folder and fields. */
function guessPrefix(entry: Entry, path: string): string | null {
  const folder = path.split('/')[1]?.toLowerCase();
  if (folder === 'sets' || 'set_items' in entry) return 'bo';
  if (folder === 'recipes' || 'produces' in entry) return 'dp';
  if (folder === 'items' || ['grade_level', 'passives', 'weapon_kind'].some((k) => k in entry)) return 'item';
  return null;
}

/** Keeps only the statuses the game accepts in `kinds`. Returns the same object when nothing is wrong. */
function repairKinds(effect: Entry): Entry {
  if (effect.kinds === undefined) return effect;
  const allowed = EFFECT_STATUSES[String(effect.kind)];
  if (!allowed) {
    const { kinds: _, ...rest } = effect;
    return rest;
  }
  const before = (Array.isArray(effect.kinds) ? effect.kinds : [effect.kinds]).map(String);
  const kept = [...new Set(before)].filter((k) => allowed.includes(k));
  if (kept.length === before.length) return effect;
  return { ...effect, kinds: kept.length > 0 ? kept : [allowed[0]] };
}

/** Corrects effects the game rejects. Returns null when the skill is fine. */
function repairSkillEffects(skill: Entry): { effects: unknown; summary: string } | null {
  const before = Array.isArray(skill.effects) ? skill.effects : [skill.effects];
  const after = before.map((effect) => {
    if (!isObject(effect)) return effect;
    const turns = FIXED_EFFECT_TURNS[String(effect.kind)];
    const wrongTurns = turns !== undefined && effect.turns !== undefined && Number(effect.turns) !== turns;
    const tooStrong = effect.kind === 'reflect' && Number(effect.ratio) > REFLECT_RATIO_MAX;
    if (!wrongTurns && !tooStrong) return repairKinds(effect);
    return repairKinds({ ...effect, ...(wrongTurns ? { turns } : {}), ...(tooStrong ? { ratio: REFLECT_RATIO_MAX } : {}) });
  });
  const changed = after.filter((effect, i) => effect !== before[i]) as Entry[];
  if (changed.length === 0) return null;
  const now = changed
    .map((e) => `${String(e.kind)}, turns ${String(e.turns ?? 1)}${e.kinds === undefined ? '' : `, kinds ${String(e.kinds)}`}`)
    .join('; ');
  return {
    effects: Array.isArray(skill.effects) ? after : after[0],
    summary: t(`sửa hiệu ứng game không nhận (${now}).`, `corrected effects the game does not accept (${now}).`),
  };
}

function normalizeEntry(
  raw: Entry,
  modId: string,
  fileSlug: string,
  idx: number,
  path: string,
  log: (category: FixChangeLog['category'], summary: string) => void,
  renamed: Map<string, string>,
): Entry {
  const entry: Entry = { ...raw };
  const id = typeof entry.id === 'string' ? entry.id.trim() : '';

  if (!id) {
    const prefix = guessPrefix(entry, path);
    if (!prefix) return entry;
    const slug = hasModPrefix(fileSlug, modId) ? fileSlug : `${modId}_${fileSlug}`;
    entry.id = `${prefix}.${slug}${idx === 0 ? '' : `_${idx + 1}`}`;
    log('structure', t(`Thêm id "${entry.id}" cho mục bị thiếu.`, `Added the missing id "${entry.id}".`));
  } else if (!/^[a-z_]+(\.[a-z0-9_]+)+$/.test(id)) {
    const [head, ...rest] = id.split('.');
    entry.id = rest.length > 0
      ? `${sanitizeSlug(head, 'item')}.${rest.map((part) => sanitizeSlug(part, fileSlug)).join('.')}`
      : `${guessPrefix(entry, path) ?? 'item'}.${modId}_${sanitizeSlug(id, fileSlug)}`;
    renamed.set(id, String(entry.id));
    log('structure', t(`Đổi id "${id}" thành "${entry.id}".`, `Changed the id "${id}" to "${entry.id}".`));
  }

  const entryId = String(entry.id);
  if (entryId.startsWith('bo.')) {
    if (typeof entry.momentum_stacks === 'number') {
      const clamped = Math.min(4, Math.max(2, Math.round(entry.momentum_stacks)));
      if (clamped !== entry.momentum_stacks) {
        entry.momentum_stacks = clamped;
        log('set', t(`momentum_stacks của ${entryId} phải từ 2 đến 4, đặt thành ${clamped}.`, `momentum_stacks of ${entryId} must be 2 to 4, set to ${clamped}.`));
      }
    }
    if (Array.isArray(entry.set_items) && isObject(entry.set_tiers)) {
      const tiers: Entry = { ...entry.set_tiers };
      const missing: number[] = [];
      for (let n = 2; n <= entry.set_items.length; n++) {
        if (n in tiers) continue;
        missing.push(n);
        tiers[n] = {};
      }
      if (missing.length > 0) {
        entry.set_tiers = tiers;
        log('set', t(`${entryId}: thêm mốc ${missing.join(', ')} còn thiếu trong set_tiers.`, `${entryId}: added the missing step ${missing.join(', ')} to set_tiers.`));
      }
    }
    if (isObject(entry.set_tiers)) {
      const tiers: Entry = { ...entry.set_tiers };
      for (const [step, tier] of Object.entries(tiers)) {
        if (!isObject(tier) || !tier.skills) continue;
        const list = Array.isArray(tier.skills) ? tier.skills : [tier.skills];
        const fixed = list.map((skill) => {
          if (!isObject(skill)) return skill;
          const repaired = repairSkillEffects(skill);
          const extra = COMBO_FORBIDDEN_KEYS.filter((key) => key in skill);
          if (!repaired && extra.length === 0) return skill;
          const next: Entry = { ...skill };
          if (repaired) {
            next.effects = repaired.effects;
            log('set', `${entryId} (${step}): ${repaired.summary}`);
          }
          for (const key of extra) delete next[key];
          if (extra.length > 0) {
            const keys = extra.join(', ');
            log('set', t(`${entryId} (${step}): bỏ ${keys} của chiêu hợp kích.`, `${entryId} (${step}): removed ${keys} from the combo skill.`));
          }
          return next;
        });
        if (fixed.some((skill, i) => skill !== list[i])) tiers[step] = { ...tier, skills: Array.isArray(tier.skills) ? fixed : fixed[0] };
      }
      if (Object.keys(tiers).some((step) => tiers[step] !== (entry.set_tiers as Entry)[step])) entry.set_tiers = tiers;
    }
    return entry;
  }
  if (!entryId.startsWith('item.')) return entry;

  // Field names of older formats
  for (const [oldKey, newKey] of [['bi_dong', 'passives'], ['chu_dong', 'skills']]) {
    if (oldKey in entry && !(newKey in entry)) {
      entry[newKey] = entry[oldKey];
      delete entry[oldKey];
      log('structure', t(`${entryId}: đổi khóa cũ ${oldKey} thành ${newKey}.`, `${entryId}: renamed the old key ${oldKey} to ${newKey}.`));
    }
  }

  if (typeof entry.type !== 'string' || !entry.type) {
    entry.type = 'artifact';
    log('structure', t(`${entryId}: thiếu type, đặt thành artifact.`, `${entryId}: type was missing, set to artifact.`));
  }
  // Pills, herbs, vehicles and other kinds follow rules this tool does not know.
  if (entry.type !== 'artifact' && entry.type !== 'technique') return entry;

  const evilKeys = misplacedEvilKeys(entry);
  if (evilKeys.length > 0) {
    entry.tag = [entry.tag ?? []].flat().concat('demonic');
    log('structure', t(`${entryId}: thêm tag demonic vì chiêu có ${evilKeys.join(', ')}.`, `${entryId}: added the demonic tag because the skill has ${evilKeys.join(', ')}.`));
  }

  const rawGrade = Number(entry.grade_level);
  const grade = Math.min(8, Math.max(1, Math.round(rawGrade) || 1));
  if (entry.grade_level !== grade) {
    entry.grade_level = grade;
    log('balance', t(`${entryId}: grade_level đặt thành ${grade}.`, `${entryId}: grade_level set to ${grade}.`));
  }
  const info = getGradeInfo(grade);

  const realm = Number(entry.realm);
  if (entry.realm === undefined || !Number.isInteger(realm) || realm < 0 || realm > 5 || (grade === 1 && realm !== 0)) {
    entry.realm = info.realm;
    log('balance', t(`${entryId}: realm đặt thành ${info.realm} theo bậc ${grade}.`, `${entryId}: realm set to ${info.realm} for grade ${grade}.`));
  }

  const elements = Array.isArray(entry.element) ? entry.element : [entry.element];
  if (elements.length === 0 || elements.some((e) => !VALID_ELEMENTS.has(String(e)))) {
    const kept = elements.filter((e) => VALID_ELEMENTS.has(String(e)));
    entry.element = kept.length > 0 ? kept : ['neutral'];
    log('structure', t(`${entryId}: element đặt thành ${String(entry.element)}.`, `${entryId}: element set to ${String(entry.element)}.`));
  }

  if (!Number.isFinite(Number(entry.price)) || Number(entry.price) < 0 || entry.price === undefined) {
    entry.price = info.priceBase;
    log('balance', t(`${entryId}: price đặt thành ${info.priceBase}.`, `${entryId}: price set to ${info.priceBase}.`));
  }

  if (entry.shape === undefined || (Array.isArray(entry.shape) && entry.shape.length === 0)) {
    entry.shape = ['X'];
    log('structure', t(`${entryId}: thiếu shape, đặt thành một ô.`, `${entryId}: shape was missing, set to one cell.`));
  }

  const skills = Array.isArray(entry.skills) ? entry.skills : isObject(entry.skills) ? [entry.skills] : [];
  if (skills.length > 0) {
    let touched = false;
    const fixed = skills.map((rawSkill) => {
      if (!isObject(rawSkill)) return rawSkill;
      const skill = { ...rawSkill };
      const note = (key: string) => {
        touched = true;
        log('balance', t(`${entryId}: ${key} của chiêu bị thiếu hoặc sai, đặt thành ${String(skill[key])}.`, `${entryId}: skill ${key} was missing or invalid, set to ${String(skill[key])}.`));
      };
      if (typeof skill.name !== 'string' || !skill.name) {
        skill.name = `${String(entry.name ?? 'Chiêu')} Quyết`;
        note('name');
      }
      const types = Array.isArray(skill.skill_type) ? skill.skill_type : [skill.skill_type];
      if (types.length === 0 || types.some((x) => !VALID_SKILL_TYPES.has(String(x)))) {
        skill.skill_type = 'attack';
        note('skill_type');
      }
      const repaired = repairSkillEffects(skill);
      if (repaired) {
        skill.effects = repaired.effects;
        touched = true;
        log('structure', `${entryId}: ${repaired.summary}`);
      }
      const shape = readSkillShape(skill);
      if (!(Number(skill.skill_power) > 0)) {
        skill.skill_power = roundNum(skillShapeCost(shape), 2);
        note('skill_power');
      }
      if (skill.fee === undefined || !(Number(skill.fee) >= 0)) {
        skill.fee = suggestedFee(grade, Number(skill.skill_power), shape);
        note('fee');
      }
      return skill;
    });
    if (touched) entry.skills = Array.isArray(entry.skills) ? fixed : fixed[0];
  }

  if (entry.type !== 'artifact' || skills.length > 0) {
    const removed = new Set<string>();
    const strip = (familiar: unknown) => {
      if (!isObject(familiar)) return familiar;
      const kept = { ...familiar };
      for (const key of TREASURE_FAMILIAR_KEYS) {
        if (!(key in kept)) continue;
        delete kept[key];
        removed.add(key);
      }
      return kept;
    };
    const familiar = Array.isArray(entry.familiar) ? entry.familiar.map(strip) : strip(entry.familiar);
    if (removed.size > 0) {
      entry.familiar = familiar;
      const keys = [...removed].join(', ');
      log('structure', t(`${entryId}: bỏ familiar.${keys}, chỉ có tác dụng trên artifact không có chiêu.`, `${entryId}: removed familiar.${keys}, which only works on artifacts without a skill.`));
    }
  }
  return entry;
}

/** Turns nested translated fields into the dotted paths the game reads (`skills.name`, `choices.0.text`). */
function flattenFields(value: unknown, prefix = '', out: Entry = {}): Entry {
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as Entry);
  for (const [key, child] of entries) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child !== null && typeof child === 'object') flattenFields(child, path, out);
    else out[path] = child;
  }
  return out;
}

/** Reads a translation file into `id: fields`, looking inside wrappers such as `items:`. */
function readTranslations(parsed: Entry): { map: Record<string, Entry>; changed: boolean } {
  const map: Record<string, Entry> = {};
  let changed = false;
  const visit = (obj: Entry) => {
    for (const [key, value] of Object.entries(obj)) {
      if (WRAPPER_KEYS.includes(key) && value !== null && typeof value === 'object') {
        changed = true;
        if (Array.isArray(value)) {
          for (const row of value) {
            if (!isObject(row) || typeof row.id !== 'string') continue;
            const { id, ...fields } = row;
            map[id as string] = { ...map[id as string], ...flattenFields(fields) };
          }
        } else {
          visit(value as Entry);
        }
      } else if (isObject(value)) {
        const flat = flattenFields(value);
        if (Object.keys(flat).length !== Object.keys(value).length || Object.keys(flat).some((k) => !(k in value))) changed = true;
        map[key] = { ...map[key], ...flat };
      }
    }
  };
  visit(parsed);
  return { map, changed };
}

// ---------------------------------------------------------------------------
// Entries to forge drafts
// ---------------------------------------------------------------------------

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function entryToItemDraft(entry: Entry, modId: string): ItemDraft {
  const base = createDefaultItem(2);
  const rest = String(entry.id).replace(/^item\./, '');
  const slug = rest.startsWith(`${modId}_`) ? rest.slice(modId.length + 1) : rest;
  const element = String((Array.isArray(entry.element) ? entry.element[0] : entry.element) ?? 'neutral');
  const tags = Array.isArray(entry.tag) ? entry.tag.map(String) : entry.tag === undefined ? [] : [String(entry.tag)];
  const shape = Array.isArray(entry.shape) ? entry.shape.map(String) : text(entry.shape).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

  const passives = { ...base.passives };
  const testedStats = { ...base.testedStats };
  const rawPassives = isObject(entry.passives) ? entry.passives : {};
  const rawStats = isObject(rawPassives.tested_stat) ? rawPassives.tested_stat : {};
  for (const { key } of PASSIVE_SPECS) passives[key] = rawPassives[key] === undefined ? '' : String(rawPassives[key]);
  for (const { key } of TESTED_STAT_SPECS) testedStats[key] = rawStats[key] === undefined ? '' : String(rawStats[key]);

  const skill = { ...base.skill, name: '', effectKind: '', cooldown: 0 };
  const rawSkill = Array.isArray(entry.skills) ? entry.skills[0] : entry.skills;
  if (isObject(rawSkill)) {
    const type = String(Array.isArray(rawSkill.skill_type) ? rawSkill.skill_type[0] : rawSkill.skill_type);
    skill.name = text(rawSkill.name) || slug;
    skill.skill_type = VALID_SKILL_TYPES.has(type) ? (type as SkillType) : 'attack';
    skill.skill_power = Number(rawSkill.skill_power) || 0;
    skill.fee = Number(rawSkill.fee) || 0;
    skill.cooldown = Number(rawSkill.cooldown) || 0;
    skill.charge = rawSkill.charge === undefined ? '' : String(rawSkill.charge);
    skill.burn = rawSkill.burn === undefined ? '' : String(rawSkill.burn);
    skill.controlChance = rawSkill.controlChance === undefined ? '' : String(rawSkill.controlChance);
    skill.controlTurns = rawSkill.controlTurns === undefined ? '' : String(rawSkill.controlTurns);
    skill.scope = text(rawSkill.scope) as ItemDraft['skill']['scope'];
    const effect = Array.isArray(rawSkill.effects) ? rawSkill.effects[0] : rawSkill.effects;
    if (isObject(effect)) {
      const kind = Array.isArray(effect.kinds) ? String(effect.kinds[0]) : '';
      skill.effectKind = text(effect.kind);
      skill.effectTurns = Number(effect.turns ?? 1);
      skill.effectRatio = Number(effect.ratio ?? 0);
      skill.effectChance = Number(effect.chance ?? 1);
      if ((DETONATE_STATUSES as readonly string[]).includes(kind)) skill.detonateStatus = kind as DetonateStatus;
    }
  }

  const familiar = isObject(entry.familiar) ? entry.familiar.type : entry.familiar;
  return {
    ...base,
    uid: newUid(),
    type: entry.type === 'technique' ? 'technique' : 'artifact',
    noSkill: !isObject(rawSkill),
    slug: sanitizeSlug(slug, 'vat_pham'),
    name: text(entry.name) || slug,
    description: text(entry.description),
    hint: text(entry.hint),
    grade: Number(entry.grade_level),
    realm: Number(entry.realm) || 0,
    element: VALID_ELEMENTS.has(element) ? (element as ElementKind) : 'neutral',
    price: Number(entry.price) || 0,
    shape: shape.length > 0 ? shape : ['X'],
    tags: tags.join(', '),
    weaponKind: VALID_WEAPONS.has(String(entry.weapon_kind)) ? (entry.weapon_kind as WeaponKind) : '',
    familiarKind: text(familiar) as ItemDraft['familiarKind'],
    spiritualPower: entry.spiritual_power === undefined ? '' : String(entry.spiritual_power),
    passives,
    testedStats,
    skill,
    upgrades: 0,
    // The author's numbers stay as they are until the user asks for rebalancing.
    autoBalance: false,
    includeRecipe: false,
    icon: null,
    sourceEntry: entry,
  };
}

const ICON_FOLDERS = ['img/items/', 'img/vat/'];

function findIcon(binary: Record<string, Uint8Array>, itemId: string): { path: string; ext: string; bytes: Uint8Array } | null {
  for (const folder of ICON_FOLDERS) {
    for (const ext of ['webp', 'png']) {
      const path = `${folder}${itemId.replace(/^item\./, '')}.${ext}`;
      if (binary[path]) return { path, ext, bytes: binary[path] };
    }
  }
  return null;
}

function buildForgePackage(
  modId: string,
  modYaml: Entry,
  script: string,
  files: Record<string, string>,
  binary: Record<string, Uint8Array>,
): { items: ItemDraft[]; carried: CarriedPackage } {
  const items: ItemDraft[] = [];
  const loadedIds = new Set<string>();
  const carriedFiles: Record<string, string> = {};
  const assets = { ...binary };
  const extraYaml = { ...modYaml };
  for (const key of ['id', 'name', 'version', 'author']) delete extraYaml[key];

  for (const [path, raw] of Object.entries(files)) {
    if (path === 'mod.yaml') continue;
    if (path === script && raw.startsWith(GENERATED_MARK)) continue;
    const parsed = isContentPath(path) ? loadYaml(raw).value : null;
    if (parsed === null || isPatchMap(parsed)) {
      carriedFiles[path] = raw;
      continue;
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const rest = list.filter((entry) => {
      if (!isObject(entry)) return true;
      const id = String(entry.id ?? '');
      const editable = id.startsWith(`item.${modId}_`) && (entry.type === 'artifact' || entry.type === 'technique');
      if (!editable) return true;
      const draft = entryToItemDraft(entry, modId);
      const icon = findIcon(assets, id);
      if (icon) {
        draft.icon = {
          filename: icon.path.split('/').pop()!,
          dataUrl: `data:image/${icon.ext};base64,${bytesToBase64(icon.bytes)}`,
          sizeBytes: icon.bytes.length,
          mimeType: `image/${icon.ext}`,
          optimized: false,
        };
        delete assets[icon.path];
      }
      items.push(draft);
      loadedIds.add(id);
      return false;
    });
    if (rest.length === list.length) carriedFiles[path] = raw;
    else if (rest.length > 0) carriedFiles[path] = dumpYaml(rest);
  }

  // The forge writes the Vietnamese text of its items; other languages travel unchanged.
  for (const path of Object.keys(carriedFiles)) {
    if (!isTranslationPath(path) || languageOf(path) !== 'vi') continue;
    const parsed = loadYaml(carriedFiles[path]).value;
    if (!isObject(parsed)) continue;
    const kept: Entry = {};
    for (const [id, fields] of Object.entries(parsed)) {
      if (!loadedIds.has(id)) kept[id] = fields;
      else if (isObject(fields)) items.find((x) => x.sourceEntry?.id === id)!.sourceI18n = fields;
    }
    if (Object.keys(kept).length === Object.keys(parsed).length) continue;
    if (Object.keys(kept).length > 0) carriedFiles[path] = dumpYaml(kept);
    else delete carriedFiles[path];
  }

  return {
    items,
    carried: {
      sourceModId: modId,
      modYaml: extraYaml,
      files: carriedFiles,
      assets: Object.fromEntries(Object.entries(assets).map(([path, bytes]) => [path, bytesToBase64(bytes)])),
    },
  };
}

// ---------------------------------------------------------------------------
// Check and repair
// ---------------------------------------------------------------------------

export interface FixOptions {
  /** Also move out-of-range balance numbers to the nearest accepted value. */
  rebalance?: boolean;
}

/** Reads `key: value` lines of a mod.yaml that is not valid YAML. */
function salvageMeta(raw: string): Entry {
  const meta: Entry = {};
  for (const key of ['id', 'name', 'version', 'author', 'content_keys', 'script']) {
    const match = raw.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'));
    if (match) meta[key] = match[1].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  }
  return meta;
}

/**
 * Checks a mod .zip and repairs what can be repaired without guessing.
 * Files that need no repair keep their exact text; a file that cannot be read is kept and reported.
 */
export async function analyzeAndFixModZip(
  zipData: ArrayBuffer | Uint8Array | Blob,
  validatorLog = '',
  options: FixOptions = {},
): Promise<FixReport> {
  const { text: originalFiles, binary: binaryAssets } = await readPack(zipData);
  const beforeIssues = [...validateModFiles(originalFiles), ...parseValidatorLog(validatorLog)];
  const changes: FixChangeLog[] = [];
  const log = (file: string, category: FixChangeLog['category'], summary: string) => changes.push({ file, category, summary });
  const files: Record<string, string> = { ...originalFiles };

  // 1. mod.yaml
  let modYaml: Entry = {};
  let metaChanged = false;
  const changeMeta = (key: string, value: unknown, summary: string) => {
    modYaml[key] = value;
    metaChanged = true;
    log('mod.yaml', 'manifest', summary);
  };
  if (originalFiles['mod.yaml'] === undefined) {
    metaChanged = true;
    log('mod.yaml', 'manifest', t('Tạo mod.yaml bị thiếu.', 'Created the missing mod.yaml.'));
  } else {
    const loaded = loadYaml(originalFiles['mod.yaml']);
    if (isObject(loaded.value)) {
      modYaml = { ...loaded.value };
      metaChanged = loaded.repaired;
    } else {
      modYaml = salvageMeta(originalFiles['mod.yaml']);
      metaChanged = true;
      files['mod.original.yaml'] = originalFiles['mod.yaml'];
      log('mod.yaml', 'manifest', t('mod.yaml sai cú pháp: đã viết lại từ các dòng đọc được, bản gốc giữ ở mod.original.yaml.', 'mod.yaml had a syntax error: rewritten from the readable lines, the original is kept as mod.original.yaml.'));
    }
  }

  const rawId = String(modYaml.id ?? '').trim();
  const modId = sanitizeSlug(rawId, 'fixed_mod');
  if (modYaml.id !== modId) changeMeta('id', modId, t(`Id mod đặt thành "${modId}".`, `Mod id set to "${modId}".`));
  for (const [key, fallback] of [['name', modId], ['version', '1.0.0']] as const) {
    if (modYaml[key] === undefined || modYaml[key] === null) {
      changeMeta(key, fallback, t(`Thêm ${key}: ${fallback}.`, `Added ${key}: ${fallback}.`));
    }
  }
  if (modYaml.api_version === undefined) changeMeta('api_version', 1, t('Thêm api_version: 1.', 'Added api_version: 1.'));

  const vietnameseKeys = usesVietnameseKeys(modYaml, originalFiles);
  if (!vietnameseKeys && modYaml.content_keys !== 'en' && Object.keys(files).some(isContentPath)) {
    changeMeta('content_keys', 'en', t('Thêm content_keys: en.', 'Added content_keys: en.'));
  }

  // 2. Content
  const contentIds = new Set<string>(csvIds(files));
  const gradeById = new Map<string, number>();
  const nameById = new Map<string, string>();
  const priceById = new Map<string, number>();
  const renamed = new Map<string, string>();
  const parsedContent = new Map<string, { entries: unknown[]; changed: boolean }>();

  for (const path of Object.keys(files).filter(isContentPath).sort()) {
    const { value, repaired, error } = loadYaml(files[path]);
    // An unreadable file stays in the pack; the check after the repair reports it.
    if (error || value === null || isPatchMap(value)) continue;
    let changed = repaired;
    if (repaired) log(path, 'structure', t('Đổi tab thành dấu cách.', 'Replaced tabs with spaces.'));

    const { list, wasWrapped } = unwrapYamlEntries(value);
    if (wasWrapped) {
      changed = true;
      log(path, 'structure', t('Bỏ lớp bọc items:/sets:/data:.', 'Removed the items:/sets:/data: wrapper.'));
    }
    const fileSlug = sanitizeSlug(path.split('/').pop()!.replace(/\.ya?ml$/i, ''), 'entry');

    const entries: unknown[] = [];
    list.forEach((raw, idx) => {
      if (!isObject(raw)) {
        entries.push(raw);
        return;
      }
      let entry = raw;
      if (!vietnameseKeys) {
        const before = changes.length;
        entry = normalizeEntry(raw, modId, fileSlug, idx, path, (category, summary) => log(path, category, summary), renamed);
        if (options.rebalance && String(entry.id).startsWith('item.')) entry = rebalanceEntry(entry, path, changes);
        if (changes.length > before) changed = true;
      }
      const id = typeof entry.id === 'string' ? entry.id : '';
      if (id && contentIds.has(id)) {
        const earlier = [...parsedContent.values()].flatMap((f) => f.entries).concat(entries);
        if (earlier.some((e) => isObject(e) && e.id === id && JSON.stringify(e) === JSON.stringify(entry))) {
          changed = true;
          log(path, 'structure', t(`Bỏ bản sao giống hệt của "${id}".`, `Removed an identical copy of "${id}".`));
          return;
        }
      }
      if (id) {
        contentIds.add(id);
        nameById.set(id, String(entry.name ?? id));
        priceById.set(id, Number(entry.price) || 0);
        if (id.startsWith('item.')) gradeById.set(id, Number(entry.grade_level) || 1);
      }
      entries.push(entry);
    });
    parsedContent.set(path, { entries, changed });
  }

  // 3. References between entries
  for (const [path, content] of parsedContent) {
    if (vietnameseKeys) break;
    content.entries = content.entries.flatMap((entry) => {
      if (!isObject(entry)) return [entry];
      const next = { ...entry };
      if (typeof next.produces === 'string' && renamed.has(next.produces)) {
        next.produces = renamed.get(next.produces);
        content.changed = true;
      }
      if (!Array.isArray(next.set_items)) return [next];
      const members = next.set_items.map((id) => renamed.get(String(id)) ?? String(id));
      const allowed = members.filter((id) => (gradeById.get(id) ?? 0) < 8);
      if (JSON.stringify(allowed) !== JSON.stringify(next.set_items)) content.changed = true;
      if (allowed.length < members.length) {
        const dropped = members.filter((id) => !allowed.includes(id)).join(', ');
        log(path, 'set', t(`Bỏ vật phẩm bậc 8 khỏi ${String(next.id)}: ${dropped}.`, `Removed grade 8 items from ${String(next.id)}: ${dropped}.`));
        if (allowed.length < 2) {
          log(path, 'set', t(`Bỏ bộ ${String(next.id)} vì còn dưới 2 món.`, `Removed the set ${String(next.id)}: fewer than 2 items are left.`));
          contentIds.delete(String(next.id));
          return [];
        }
        if (isObject(next.set_tiers)) next.set_tiers = shrinkTiers(next.set_tiers, members.length, allowed.length);
      }
      next.set_items = allowed;
      return [next];
    });
  }
  for (const [path, { entries, changed }] of parsedContent) {
    if (!changed) continue;
    if (entries.length > 0) files[path] = dumpYaml(entries);
    else delete files[path];
  }

  // 4. Script
  const script = typeof modYaml.script === 'string' ? modYaml.script : 'main.js';
  const writeScript = () => {
    const ids = [...gradeById.keys()].filter((id) => hasModPrefix(id, modId));
    const lines = buildUpgradeLines(ids.map((id) => ({ id, name: nameById.get(id) ?? id })));
    files[script] = generateMainJs({ modId, modName: String(modYaml.name), upgradeYears: 5, lines, costs: buildUpgradeCosts(lines, priceById) });
  };
  let addsContent = false;
  if (originalFiles[script] === undefined) {
    if (modYaml.script !== undefined) {
      writeScript();
      log(script, 'script', t(`Tạo ${script} mà mod.yaml khai báo.`, `Created ${script}, which mod.yaml names.`));
    }
  } else {
    const inspection = inspectMainJsAst(originalFiles[script], modId, script);
    addsContent = inspection.addsContent;
    if (!inspection.syntaxValid || !inspection.pushesToTuTienMods) {
      if (originalFiles[script].trim()) files[script.replace(/(\.\w+)$/, '.original$1')] = originalFiles[script];
      writeScript();
      log(
        script,
        'script',
        t(
          `${script} không đăng ký được mod nên đã viết lại; bản gốc giữ ở ${script.replace(/(\.\w+)$/, '.original$1')}.`,
          `${script} could not register the mod, so it was rewritten; the original is kept as ${script.replace(/(\.\w+)$/, '.original$1')}.`,
        ),
      );
    } else if (isOutdatedGeneratedScript(originalFiles[script])) {
      writeScript();
      log(script, 'script', t(`Viết lại ${script} của bản Item Forge cũ vì nút nhận đồ không chạy trong game.`, `Rewrote the ${script} of an older Item Forge, whose button to get items does not work in the game.`));
    } else if (!inspection.registeredIds.includes(modId) && inspection.idLiterals.length === 1) {
      const { id, start, end } = inspection.idLiterals[0];
      files[script] = originalFiles[script].slice(0, start) + JSON.stringify(modId) + originalFiles[script].slice(end);
      log(script, 'script', t(`Id trong ${script} đổi từ "${id}" thành "${modId}".`, `The id in ${script} changed from "${id}" to "${modId}".`));
    }
  }

  // 5. Translations, each language on its own
  const seen = new Map<string, { path: string; map: Record<string, Entry> }>();
  const translations = new Map<string, { map: Record<string, Entry>; changed: boolean }>();
  for (const path of Object.keys(files).filter(isTranslationPath).sort()) {
    const { value, repaired } = loadYaml(files[path]);
    if (!isObject(value)) continue;
    const { map, changed } = readTranslations(value);
    const file = { map: {} as Record<string, Entry>, changed: changed || repaired };
    if (changed) log(path, 'i18n', t('Đưa bản dịch về dạng id và đường dẫn trường.', 'Rewrote the translation as ids with field paths.'));

    for (const [rawKey, fields] of Object.entries(map)) {
      const id = renamed.get(rawKey) ?? rawKey;
      if (id !== rawKey) file.changed = true;
      if (!vietnameseKeys && !addsContent && hasModPrefix(id, modId) && !contentIds.has(id)) {
        file.changed = true;
        log(path, 'i18n', t(`Bỏ bản dịch của "${id}" vì nội dung không có id này.`, `Removed the translation of "${id}", which is not in the content.`));
        continue;
      }
      const key = `${languageOf(path)}:${id}`;
      const first = seen.get(key);
      if (first) {
        // The game lets the later translation win.
        Object.assign(first.map[id], fields);
        translations.get(first.path)!.changed = true;
        file.changed = true;
        log(path, 'i18n', t(`Gộp bản dịch trùng của "${id}" vào ${first.path}.`, `Merged the repeated translation of "${id}" into ${first.path}.`));
        continue;
      }
      file.map[id] = { ...fields };
      seen.set(key, { path, map: file.map });
    }
    translations.set(path, file);
  }
  for (const [path, { map, changed }] of translations) {
    if (!changed) continue;
    if (Object.keys(map).length > 0) files[path] = dumpYaml(map);
    else delete files[path];
  }

  if (metaChanged) files['mod.yaml'] = dumpYaml(modYaml);

  // 6. Check the result, and prepare it for the forge
  const parsedMeta: ModMeta = {
    id: modId,
    name: String(modYaml.name),
    version: String(modYaml.version),
    author: String(modYaml.author ?? ''),
    upgradeYears: readUpgradeYears(originalFiles[script] ?? '') ?? 5,
  };
  const forge = buildForgePackage(modId, modYaml, script, vietnameseKeys ? {} : files, binaryAssets);

  return {
    modId,
    modName: parsedMeta.name,
    beforeIssues,
    afterIssues: validateModFiles(files),
    changes,
    originalFiles,
    fixedFiles: files,
    binaryAssets,
    parsedItems: forge.items,
    parsedMeta,
    carried: forge.carried,
    editable: !vietnameseKeys && forge.items.length > 0,
  };
}

/** Keeps tiers up to the new size and moves the full-set tier onto its last step. */
function shrinkTiers(tiers: Entry, from: number, to: number): Entry {
  const next: Entry = {};
  for (let n = 2; n <= to; n++) next[n] = isObject(tiers[n]) ? { ...(tiers[n] as Entry) } : {};
  const full = tiers[from];
  if (isObject(full) && full.skills !== undefined) (next[to] as Entry).skills = full.skills;
  return next;
}

/** Extracts items from another mod .zip, so they can join a set. */
export async function importItemsFromModZip(
  zipData: ArrayBuffer | Uint8Array | Blob,
  zipFilename: string,
): Promise<ImportedModItem[]> {
  const { text: files, binary } = await readPack(zipData);
  const modYaml = loadYaml(files['mod.yaml'] ?? '').value;
  const meta = isObject(modYaml) ? modYaml : {};
  const sourceModId = sanitizeSlug(String(meta.id ?? zipFilename.replace(/\.zip$/i, '')), 'imported');
  if (usesVietnameseKeys(meta, files)) {
    throw new Error(
      t(
        `${zipFilename} viết nội dung bằng khóa tiếng Việt nên chưa nhập được vào bộ.`,
        `${zipFilename} writes its content with Vietnamese keys, which cannot be imported into a set.`,
      ),
    );
  }

  const translations = new Map<string, Record<string, Entry>>();
  for (const path of Object.keys(files).filter(isTranslationPath)) {
    const parsed = loadYaml(files[path]).value;
    if (!isObject(parsed)) continue;
    for (const [id, fields] of Object.entries(readTranslations(parsed).map)) {
      const byLanguage = translations.get(id) ?? {};
      byLanguage[languageOf(path)] = { ...byLanguage[languageOf(path)], ...fields };
      translations.set(id, byLanguage);
    }
  }

  const items: ImportedModItem[] = [];
  for (const path of Object.keys(files).filter(isContentPath)) {
    const parsed = loadYaml(files[path]).value;
    if (parsed === null || isPatchMap(parsed)) continue;
    for (const entry of unwrapYamlEntries(parsed).list) {
      if (!isObject(entry) || typeof entry.id !== 'string' || !entry.id.startsWith('item.')) continue;
      if (entry.type !== 'artifact' && entry.type !== 'technique') continue;
      const id = entry.id.trim();
      const icon = findIcon(binary, id);
      items.push({
        fullId: id,
        name: String(entry.name ?? id),
        grade: Math.min(8, Math.max(1, Math.round(Number(entry.grade_level)) || 1)),
        sourceModId,
        sourceZipName: zipFilename,
        rawEntry: entry,
        i18n: translations.get(id),
        icon: icon ? { base64: bytesToBase64(icon.bytes), ext: icon.ext } : null,
      });
    }
  }
  return items;
}

/**
 * Generates the exact broken `u_anh_ma_kiem` mod .zip + game validator log for testing & 1-click demo.
 */
export async function createDemoBrokenMod(): Promise<{ zipBytes: Uint8Array; validatorLog: string }> {
  const zip = new JSZip();
  zip.file(
    'mod.yaml',
    yaml.dump({
      id: 'u_anh_ma_kiem',
      name: 'U Ảnh Ma Kiếm',
      version: '1.0.0',
      author: 'me',
      api_version: 1,
      content_keys: 'en',
      script: 'main.js',
    }),
  );

  // Broken main.js: does NOT push into window.tuTienMods
  zip.file(
    'main.js',
    `// Broken script missing tuTienMods.push
export function initMod() {
  console.log('u_anh_ma_kiem loaded wrongly');
}
`,
  );

  const stages = ['', '_t2', '_t3', '_t4', '_t5', '_t6', '_t7', '_t8'];
  stages.forEach((suffix, i) => {
    const grade = i + 1;
    const itemId = `item.u_anh_ma_kiem_u_anh_ma_kiem${suffix}`;
    // Broken: wrapped inside `items:` -> causes game validator "có mục thiếu id"
    zip.file(
      `content/items/u_anh_ma_kiem${suffix}.yaml`,
      yaml.dump({
        items: [
          {
            id: itemId,
            name: suffix ? `U Ảnh Ma Kiếm +${i}` : 'U Ảnh Ma Kiếm',
            type: 'artifact',
            grade_level: grade,
            realm: Math.min(5, Math.max(0, grade - 2)),
            element: ['dark'],
            price: 12 * grade,
            shape: ['X', 'X'],
            weapon_kind: 'sword',
            skills: {
              name: 'U Ảnh Trảm',
              skill_type: 'attack',
              skill_power: roundNum(0.9 + i * 0.2, 2),
              fee: roundNum(1 + i * 0.3, 2),
              cooldown: 0,
            },
          },
        ],
      }),
    );

    // Broken i18n: wrapped inside `items:` -> causes "id 'items' dịch hai lần" & "id không có trong nội dung gốc"
    zip.file(
      `i18n/vi/items/u_anh_ma_kiem${suffix}.yaml`,
      yaml.dump({
        items: {
          [itemId]: {
            name: suffix ? `U Ảnh Ma Kiếm +${i}` : 'U Ảnh Ma Kiếm',
            'skills.name': 'U Ảnh Trảm',
          },
        },
      }),
    );
  });

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  const validatorLog = `[u_anh_ma_kiem]
main.js không đẩy mod nào vào tuTienMods (id "u_anh_ma_kiem")
Lỗi nội dung (items/u_anh_ma_kiem.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t2.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t3.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t4.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t5.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t6.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t7.yaml): có mục thiếu id
Lỗi nội dung (items/u_anh_ma_kiem_t8.yaml): có mục thiếu id
Bỏ phần nội dung: có mục thiếu id
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t2.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t3.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t4.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t5.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t6.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t7.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items/u_anh_ma_kiem_t8.yaml: id "items" dịch hai lần
Cảnh báo nội dung: bản dịch vi lệch bản gốc: items: id không có trong nội dung gốc`;

  return { zipBytes, validatorLog };
}

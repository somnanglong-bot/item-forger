import yaml from 'js-yaml';
import JSZip from 'jszip';
import type {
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
import {
  PASSIVE_SPECS,
  TESTED_STAT_SPECS,
  createDefaultItem,
  getGradeInfo,
  roundNum,
  sanitizeSlug,
} from '../rules/gameRules';
import { generateMainJs } from '../generators/modGenerator';
import { inspectMainJsAst } from '../validator/mainJsAst';
import { parseValidatorLog, validateModFiles } from '../validator/modValidator';

const VALID_ELEMENTS = new Set<ElementKind>([
  'neutral',
  'metal',
  'wood',
  'water',
  'fire',
  'earth',
  'lightning',
  'ice',
  'wind',
  'dark',
]);

const VALID_WEAPONS = new Set<WeaponKind>(['', 'sword', 'saber', 'heavy_weapon', 'hidden_weapon']);
const VALID_SKILL_TYPES = new Set<SkillType>(['attack', 'defense', 'healing', 'crowd_control']);

function isTextPath(path: string): boolean {
  return /\.(ya?ml|js|ts|json|md|txt|css|html)$/i.test(path);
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

function unwrapYamlEntries(parsed: unknown): { list: Record<string, unknown>[]; wasWrapped: boolean } {
  if (Array.isArray(parsed)) {
    return {
      list: parsed.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object'),
      wasWrapped: false,
    };
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    for (const wrapperKey of ['items', 'sets', 'entries', 'data']) {
      if (wrapperKey in obj) {
        const inner = obj[wrapperKey];
        if (Array.isArray(inner)) {
          return {
            list: inner.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object'),
            wasWrapped: true,
          };
        }
        if (inner && typeof inner === 'object') {
          return { list: [inner as Record<string, unknown>], wasWrapped: true };
        }
      }
    }
    return { list: [obj], wasWrapped: false };
  }
  return { list: [], wasWrapped: false };
}

function normalizeEntry(
  raw: Record<string, unknown>,
  modId: string,
  fileSlug: string,
  idx: number,
  isSetFile: boolean,
  changes: FixChangeLog[],
  path: string,
): Record<string, unknown> {
  const entry: Record<string, unknown> = { ...raw };
  const prefix = isSetFile ? 'bo' : 'item';

  // Ensure valid id
  let id = typeof entry.id === 'string' ? entry.id.trim() : '';
  if (!id) {
    const suffix = idx === 0 ? '' : `_${idx + 1}`;
    const baseSlug = fileSlug.startsWith(`${modId}_`) ? fileSlug : `${modId}_${fileSlug}`;
    id = `${prefix}.${baseSlug}${suffix}`;
    entry.id = id;
    changes.push({
      file: path,
      category: 'structure',
      summary: `Tự động bổ sung id "${id}" bị thiếu.`,
    });
  } else if (!/^[a-z_]+\.[a-z0-9_]+$/.test(id)) {
    const cleaned = id.includes('.')
      ? `${sanitizeSlug(id.split('.')[0], prefix)}.${sanitizeSlug(id.split('.').slice(1).join('_'), fileSlug)}`
      : `${prefix}.${modId}_${sanitizeSlug(id, fileSlug)}`;
    changes.push({
      file: path,
      category: 'structure',
      summary: `Chuẩn hóa id "${id}" -> "${cleaned}".`,
    });
    entry.id = cleaned;
  }

  if (isSetFile) {
    if (typeof entry.momentum_stacks === 'number') {
      const clamped = Math.min(4, Math.max(2, Math.round(entry.momentum_stacks)));
      if (clamped !== entry.momentum_stacks) {
        entry.momentum_stacks = clamped;
        changes.push({ file: path, category: 'set', summary: `Giới hạn momentum_stacks trong [2..4].` });
      }
    }
    return entry;
  }

  // Item normalization
  if (entry.id && String(entry.id).startsWith('item.')) {
    if (entry.type !== 'artifact' && entry.type !== 'technique') {
      entry.type = 'artifact';
      changes.push({ file: path, category: 'structure', summary: `Chuẩn hóa type -> "artifact" cho ${String(entry.id)}.` });
    }

    const gradeNum = Math.min(8, Math.max(1, Math.round(Number(entry.grade_level) || 1)));
    if (entry.grade_level !== gradeNum) {
      entry.grade_level = gradeNum;
      changes.push({ file: path, category: 'balance', summary: `Cân bằng grade_level -> ${gradeNum} cho ${String(entry.id)}.` });
    }

    const gradeInfo = getGradeInfo(gradeNum);
    const rawRealm = Number(entry.realm);
    if (!Number.isFinite(rawRealm) || rawRealm < 0 || rawRealm > 5 || (gradeNum === 1 && rawRealm !== 0)) {
      entry.realm = gradeInfo.realm;
      changes.push({ file: path, category: 'balance', summary: `Đặt realm -> ${gradeInfo.realm} khớp bậc ${gradeNum}.` });
    }

    // Element array normalization
    if (typeof entry.element === 'string') {
      entry.element = [VALID_ELEMENTS.has(entry.element as ElementKind) ? entry.element : 'neutral'];
    } else if (!Array.isArray(entry.element) || entry.element.length === 0) {
      entry.element = ['neutral'];
    }

    // Price sanity
    const rawPrice = Number(entry.price);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      entry.price = gradeInfo.priceBase;
      changes.push({ file: path, category: 'balance', summary: `Khôi phục price -> ${gradeInfo.priceBase}.` });
    }

    // Shape array normalization
    if (typeof entry.shape === 'string') {
      entry.shape = entry.shape.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    }
    if (!Array.isArray(entry.shape) || entry.shape.length === 0) {
      entry.shape = ['X'];
    }

    // Normalize skills if present
    if (entry.skills && typeof entry.skills === 'object' && !Array.isArray(entry.skills)) {
      const sk = { ...(entry.skills as Record<string, unknown>) };
      if (!sk.name || typeof sk.name !== 'string') {
        sk.name = `${String(entry.name || 'Chiêu Thức')} Quyết`;
      }
      if (!VALID_SKILL_TYPES.has(sk.skill_type as SkillType)) {
        sk.skill_type = 'attack';
      }
      const sp = Number(sk.skill_power);
      if (!Number.isFinite(sp) || sp <= 0) {
        sk.skill_power = gradeInfo.skillPowerBase;
      } else if (sp > gradeInfo.skillPowerMax * 1.5) {
        sk.skill_power = gradeInfo.skillPowerMax;
        changes.push({
          file: path,
          category: 'balance',
          summary: `Kìm skill_power (${sp} -> ${gradeInfo.skillPowerMax}) theo giới hạn bậc ${gradeNum}.`,
        });
      }
      const fee = Number(sk.fee);
      if (!Number.isFinite(fee) || fee < 0) {
        sk.fee = gradeInfo.feeDefault;
      }
      if (sk.cooldown === undefined || !Number.isFinite(Number(sk.cooldown))) {
        sk.cooldown = 0;
      }
      entry.skills = sk;
    }

    // Convert legacy Vietnamese keys if user uploaded old-format item
    if ('bi_dong' in entry && !('passives' in entry)) {
      entry.passives = entry.bi_dong;
      delete entry.bi_dong;
      changes.push({ file: path, category: 'structure', summary: 'Chuyển khóa cũ bi_dong -> passives.' });
    }
    if ('chu_dong' in entry && !('skills' in entry)) {
      entry.skills = entry.chu_dong;
      delete entry.chu_dong;
      changes.push({ file: path, category: 'structure', summary: 'Chuyển khóa cũ chu_dong -> skills.' });
    }
  }

  return entry;
}

function flattenI18nObject(raw: unknown): Record<string, Record<string, string>> {
  const result: Record<string, Record<string, string>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;

  const walkMap = (obj: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(obj)) {
      if ((k === 'items' || k === 'sets' || k === 'entries') && v && typeof v === 'object') {
        if (Array.isArray(v)) {
          for (const row of v) {
            if (row && typeof row === 'object' && 'id' in (row as Record<string, unknown>)) {
              const rec = row as Record<string, unknown>;
              const rowId = String(rec.id);
              const flat: Record<string, string> = {};
              if (typeof rec.name === 'string') flat.name = rec.name;
              if (typeof rec.description === 'string') flat.description = rec.description;
              if (typeof rec.hint === 'string') flat.hint = rec.hint;
              if (rec.skills && typeof rec.skills === 'object' && typeof (rec.skills as Record<string, unknown>).name === 'string') {
                flat['skills.name'] = String((rec.skills as Record<string, unknown>).name);
              }
              result[rowId] = flat;
            }
          }
        } else {
          walkMap(v as Record<string, unknown>);
        }
        continue;
      }

      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const flat: Record<string, string> = {};
        for (const [fk, fv] of Object.entries(v as Record<string, unknown>)) {
          if (typeof fv === 'string') {
            flat[fk] = fv;
          } else if (fk === 'skills' && fv && typeof fv === 'object' && typeof (fv as Record<string, unknown>).name === 'string') {
            flat['skills.name'] = String((fv as Record<string, unknown>).name);
          }
        }
        if (Object.keys(flat).length > 0) {
          result[k] = flat;
        }
      }
    }
  };

  walkMap(raw as Record<string, unknown>);
  return result;
}

function entryToItemDraft(entry: Record<string, unknown>, modId: string, idx: number): ItemDraft {
  const base = createDefaultItem(idx + 1);
  const fullId = String(entry.id || `item.${modId}_item_${idx + 1}`);
  const rawAfterPrefix = fullId.replace(/^item\./, '');
  const slug = rawAfterPrefix.startsWith(`${modId}_`)
    ? rawAfterPrefix.slice(modId.length + 1)
    : rawAfterPrefix;

  const elem = Array.isArray(entry.element) ? String(entry.element[0] || 'neutral') : String(entry.element || 'neutral');
  const tags = Array.isArray(entry.tag) ? entry.tag.join(', ') : typeof entry.tag === 'string' ? entry.tag : '';
  const shape = Array.isArray(entry.shape) ? entry.shape.map(String) : ['X'];

  const passives = { ...base.passives };
  for (const spec of PASSIVE_SPECS) passives[spec.key] = '';
  const testedStats = { ...base.testedStats };

  if (entry.passives && typeof entry.passives === 'object') {
    const pObj = entry.passives as Record<string, unknown>;
    for (const spec of PASSIVE_SPECS) {
      if (pObj[spec.key] !== undefined) passives[spec.key] = String(pObj[spec.key]);
    }
    if (pObj.tested_stat && typeof pObj.tested_stat === 'object') {
      const tObj = pObj.tested_stat as Record<string, unknown>;
      for (const spec of TESTED_STAT_SPECS) {
        if (tObj[spec.key] !== undefined) testedStats[spec.key] = String(tObj[spec.key]);
      }
    }
  }

  const skill = { ...base.skill, name: '' };
  const rawSkill = Array.isArray(entry.skills) ? entry.skills[0] : entry.skills;
  if (rawSkill && typeof rawSkill === 'object') {
    const sk = rawSkill as Record<string, unknown>;
    skill.name = String(sk.name || '');
    skill.skill_type = VALID_SKILL_TYPES.has(sk.skill_type as SkillType)
      ? (sk.skill_type as SkillType)
      : 'attack';
    skill.skill_power = Number(sk.skill_power) || 0.9;
    skill.fee = Number(sk.fee) || 1;
    skill.cooldown = Number(sk.cooldown) || 0;
    skill.burn = sk.burn !== undefined ? String(sk.burn) : '';
    skill.scope = (typeof sk.scope === 'string' ? sk.scope : '') as ItemDraft['skill']['scope'];
    const firstEff = Array.isArray(sk.effects) ? sk.effects[0] : sk.effects;
    if (firstEff && typeof firstEff === 'object') {
      const e = firstEff as Record<string, unknown>;
      skill.effectKind = (typeof e.kind === 'string' ? e.kind : '') as ItemDraft['skill']['effectKind'];
      skill.effectTurns = Number(e.turns) || 1;
      skill.effectRatio = Number(e.ratio) || 0.3;
      skill.effectChance = Number(e.chance) || 1;
    } else {
      skill.effectKind = '';
    }
  }

  const fam =
    entry.familiar && typeof entry.familiar === 'object'
      ? String((entry.familiar as Record<string, unknown>).type || '')
      : typeof entry.familiar === 'string'
        ? entry.familiar
        : '';

  return {
    ...base,
    uid: `fixed_${fullId}_${idx}`,
    type: entry.type === 'technique' ? 'technique' : 'artifact',
    slug: sanitizeSlug(slug, `item_${idx + 1}`),
    name: String(entry.name || slug),
    description: typeof entry.description === 'string' ? entry.description : '',
    hint: typeof entry.hint === 'string' ? entry.hint : '',
    grade: Math.min(8, Math.max(1, Math.round(Number(entry.grade_level) || 1))),
    realm: Math.min(5, Math.max(0, Math.round(Number(entry.realm) || 0))),
    element: VALID_ELEMENTS.has(elem as ElementKind) ? (elem as ElementKind) : 'neutral',
    price: Number(entry.price) || 12,
    shape,
    tags,
    weaponKind: VALID_WEAPONS.has(entry.weapon_kind as WeaponKind) ? (entry.weapon_kind as WeaponKind) : '',
    familiarKind: fam as ItemDraft['familiarKind'],
    spiritualPower: entry.spiritual_power !== undefined ? String(entry.spiritual_power) : '',
    passives,
    testedStats,
    skill,
    upgrades: 0,
    autoBalance: true,
    icon: null,
  };
}

/**
 * Full Check & Auto-Fix pipeline for an existing mod .zip + optional pasted validator log.
 */
export async function analyzeAndFixModZip(
  zipData: ArrayBuffer | Uint8Array | Blob,
  validatorLog = '',
): Promise<FixReport> {
  const zip = await JSZip.loadAsync(zipData);
  const originalFiles: Record<string, string> = {};
  const binaryAssets: Record<string, Uint8Array> = {};

  // Strip common top-level wrapper folder if the zip was zipped with a root folder (e.g. my_mod/mod.yaml)
  const rawNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  let commonPrefix = '';
  const modYamlCandidate = rawNames.find((n) => n === 'mod.yaml' || n.endsWith('/mod.yaml'));
  if (modYamlCandidate && modYamlCandidate.includes('/')) {
    commonPrefix = modYamlCandidate.slice(0, modYamlCandidate.lastIndexOf('/') + 1);
  }

  for (const name of rawNames) {
    const cleanPath = commonPrefix && name.startsWith(commonPrefix) ? name.slice(commonPrefix.length) : name;
    if (!cleanPath || cleanPath.startsWith('__MACOSX/')) continue;
    const entry = zip.files[name];
    if (isTextPath(cleanPath)) {
      originalFiles[cleanPath] = await entry.async('string');
    } else {
      binaryAssets[cleanPath] = await entry.async('uint8array');
    }
  }

  const beforeIssues = [
    ...validateModFiles(originalFiles),
    ...parseValidatorLog(validatorLog),
  ];

  const changes: FixChangeLog[] = [];
  const fixedFiles: Record<string, string> = {};

  // 1. Repair mod.yaml
  let modMetaObj: Record<string, unknown> = {};
  if (originalFiles['mod.yaml']) {
    try {
      const loaded = yaml.load(originalFiles['mod.yaml']);
      if (loaded && typeof loaded === 'object') {
        modMetaObj = { ...(loaded as Record<string, unknown>) };
      }
    } catch {
      changes.push({ file: 'mod.yaml', category: 'manifest', summary: 'Khôi phục mod.yaml bị lỗi cú pháp YAML.' });
    }
  } else {
    changes.push({ file: 'mod.yaml', category: 'manifest', summary: 'Tạo mới mod.yaml bị thiếu.' });
  }

  const modId = sanitizeSlug(String(modMetaObj.id || ''), 'fixed_mod');
  if (modMetaObj.id !== modId) {
    changes.push({ file: 'mod.yaml', category: 'manifest', summary: `Chuẩn hóa mod id -> "${modId}".` });
  }
  modMetaObj.id = modId;
  modMetaObj.name = String(modMetaObj.name || modId);
  modMetaObj.version = String(modMetaObj.version || '1.0.0');
  modMetaObj.author = String(modMetaObj.author || 'me');
  modMetaObj.api_version = 1;
  if (modMetaObj.content_keys !== 'en') {
    modMetaObj.content_keys = 'en';
    changes.push({ file: 'mod.yaml', category: 'manifest', summary: 'Bổ sung content_keys: en.' });
  }
  modMetaObj.script = 'main.js';
  fixedFiles['mod.yaml'] = yaml.dump(modMetaObj, { lineWidth: 120, noRefs: true });

  const parsedMeta: ModMeta = {
    id: modId,
    name: String(modMetaObj.name),
    version: String(modMetaObj.version),
    author: String(modMetaObj.author),
    upgradeYears: 5,
  };

  // 2. Repair content/**/*.yaml (unwrap items:/sets:, ensure id, normalize schema/balance)
  const contentEntriesById = new Map<string, { file: string; entry: Record<string, unknown> }>();
  const itemGrades = new Map<string, number>();
  const itemIds: string[] = [];
  const parsedItems: ItemDraft[] = [];

  const sortedPaths = Object.keys(originalFiles).sort();

  for (const path of sortedPaths) {
    if (!/^content\/.+\.ya?ml$/i.test(path)) continue;
    const isSetFile = /^content\/sets\//i.test(path);
    const fileSlug = sanitizeSlug(path.split('/').pop()?.replace(/\.ya?ml$/i, '') || 'entry');

    let parsed: unknown;
    try {
      parsed = yaml.load(originalFiles[path]);
    } catch {
      changes.push({ file: path, category: 'structure', summary: `Không thể đọc YAML gốc (${path}), bỏ qua file hỏng.` });
      continue;
    }

    const { list, wasWrapped } = unwrapYamlEntries(parsed);
    if (wasWrapped) {
      changes.push({
        file: path,
        category: 'structure',
        summary: 'Gỡ bỏ lớp bọc items:/sets:/data: — chuyển sang mảng YAML cấp cao nhất.',
      });
    }

    const fixedEntries: Record<string, unknown>[] = [];
    list.forEach((rawEntry, idx) => {
      const normalized = normalizeEntry(rawEntry, modId, fileSlug, idx, isSetFile, changes, path);
      const entryId = String(normalized.id);
      if (contentEntriesById.has(entryId)) {
        changes.push({
          file: path,
          category: 'structure',
          summary: `Loại bỏ mục trùng lặp id "${entryId}".`,
        });
        return;
      }
      contentEntriesById.set(entryId, { file: path, entry: normalized });
      fixedEntries.push(normalized);

      if (entryId.startsWith('item.')) {
        itemIds.push(entryId);
        itemGrades.set(entryId, Number(normalized.grade_level) || 1);
        parsedItems.push(entryToItemDraft(normalized, modId, parsedItems.length));
      }
    });

    if (fixedEntries.length > 0) {
      fixedFiles[path] = yaml.dump(fixedEntries, { lineWidth: 120, noRefs: true });
    }
  }

  // 3. Enforce Grade 8 exclusion in content/sets/*.yaml
  for (const path of Object.keys(fixedFiles)) {
    if (!/^content\/sets\/.+\.ya?ml$/i.test(path)) continue;
    const entries = yaml.load(fixedFiles[path]) as Record<string, unknown>[];
    let mutated = false;
    const kept: Record<string, unknown>[] = [];
    for (const setEntry of entries) {
      if (Array.isArray(setEntry.set_items)) {
        const filtered = setEntry.set_items.filter((id) => {
          const g = itemGrades.get(String(id));
          if (g && g >= 8) {
            mutated = true;
            changes.push({
              file: path,
              category: 'set',
              summary: `Gỡ vật phẩm bậc 8 (${String(id)}) khỏi bộ ${String(setEntry.id)}.`,
            });
            return false;
          }
          return true;
        });
        setEntry.set_items = filtered;
        if (filtered.length >= 2) {
          kept.push(setEntry);
        } else {
          mutated = true;
          changes.push({
            file: path,
            category: 'set',
            summary: `Xóa bộ ${String(setEntry.id)} vì còn ít hơn 2 vật phẩm hợp lệ sau khi lọc bậc 8.`,
          });
        }
      } else {
        kept.push(setEntry);
      }
    }
    if (mutated) {
      if (kept.length > 0) {
        fixedFiles[path] = yaml.dump(kept, { lineWidth: 120, noRefs: true });
      } else {
        delete fixedFiles[path];
      }
    }
  }

  // 4. Repair & deduplicate i18n/vi/**/*.yaml
  const harvestedI18n = new Map<string, Record<string, string>>();
  let hadI18nChanges = false;

  for (const path of sortedPaths) {
    if (!/^i18n\/[^/]+\/.+\.ya?ml$/i.test(path)) continue;
    if (/\/_ui\.ya?ml$/i.test(path)) {
      fixedFiles[path] = originalFiles[path];
      continue;
    }
    try {
      const rawObj = yaml.load(originalFiles[path]);
      if (rawObj && typeof rawObj === 'object' && !Array.isArray(rawObj)) {
        const topKeys = Object.keys(rawObj as Record<string, unknown>);
        if (topKeys.includes('items') || topKeys.includes('sets') || topKeys.includes('entries')) {
          hadI18nChanges = true;
          changes.push({
            file: path,
            category: 'i18n',
            summary: 'Gỡ lớp bọc "items:"/"sets:" gây lỗi bản dịch lệch bản gốc & dịch hai lần.',
          });
        }
      }
      const flattened = flattenI18nObject(rawObj);
      for (const [idKey, fields] of Object.entries(flattened)) {
        if (!contentEntriesById.has(idKey)) {
          hadI18nChanges = true;
          continue;
        }
        if (harvestedI18n.has(idKey)) {
          hadI18nChanges = true;
          harvestedI18n.set(idKey, { ...harvestedI18n.get(idKey)!, ...fields });
        } else {
          harvestedI18n.set(idKey, fields);
        }
      }
    } catch {
      hadI18nChanges = true;
    }
  }

  // Emit one clean flat i18n/vi/<subpath> per content file, guaranteeing zero duplicates & zero orphans
  const emittedI18nIds = new Set<string>();
  for (const [contentPath, contentYaml] of Object.entries(fixedFiles)) {
    if (!/^content\/.+\.ya?ml$/i.test(contentPath)) continue;
    const i18nPath = contentPath.replace(/^content\//i, 'i18n/vi/');
    const entries = (yaml.load(contentYaml) as Record<string, unknown>[]) || [];
    const mapForFile: Record<string, Record<string, string>> = {};

    for (const entry of entries) {
      const id = String(entry.id);
      if (emittedI18nIds.has(id)) continue;
      emittedI18nIds.add(id);

      const existing = harvestedI18n.get(id) || {};
      const translated: Record<string, string> = {
        name: existing.name || String(entry.name || id),
      };
      if (existing.description || typeof entry.description === 'string') {
        translated.description = existing.description || String(entry.description);
      }
      if (existing.hint || typeof entry.hint === 'string') {
        translated.hint = existing.hint || String(entry.hint);
      }
      if (entry.skills && typeof entry.skills === 'object' && !Array.isArray(entry.skills)) {
        const skName = (entry.skills as Record<string, unknown>).name;
        if (existing['skills.name'] || typeof skName === 'string') {
          translated['skills.name'] = existing['skills.name'] || String(skName);
        }
      }
      mapForFile[id] = translated;
    }

    if (Object.keys(mapForFile).length > 0) {
      fixedFiles[i18nPath] = yaml.dump(mapForFile, { lineWidth: 120, noRefs: true });
    }
  }

  if (hadI18nChanges) {
    changes.push({
      file: 'i18n/vi/',
      category: 'i18n',
      summary: 'Đồng bộ 1-1 khóa i18n với content/*.yaml — xóa hoàn toàn khóa mồ côi và trùng lặp.',
    });
  }

  // 5. Repair main.js using Acorn AST inspection
  const origMainJs = originalFiles['main.js'] || '';
  const jsInspection = inspectMainJsAst(origMainJs, modId);
  if (!jsInspection.syntaxValid || !jsInspection.pushesToTuTienMods || !jsInspection.registeredIds.includes(modId)) {
    const iconMap = Object.keys(binaryAssets)
      .filter((p) => /^img\/items\//i.test(p))
      .map((iconPath) => {
        const base = iconPath.split('/').pop()?.replace(/\.(webp|png)$/i, '') || '';
        const matched = itemIds.find((id) => id.endsWith(base) || id === `item.${base}`);
        return matched ? { fullId: matched, iconPath } : null;
      })
      .filter((x): x is { fullId: string; iconPath: string } => Boolean(x));

    fixedFiles['main.js'] = generateMainJs(parsedMeta, itemIds, iconMap);
    changes.push({
      file: 'main.js',
      category: 'script',
      summary: `Viết lại main.js đăng ký chuẩn (window.tuTienMods = window.tuTienMods || []).push({ id: '${modId}', boot, ready }).`,
    });
  } else {
    fixedFiles['main.js'] = origMainJs;
  }

  // 6. Preserve README.md / images.md / other doc files
  for (const path of sortedPaths) {
    if (path in fixedFiles) continue;
    if (/^(content|i18n)\//i.test(path)) continue;
    if (path === 'mod.yaml' || path === 'main.js') continue;
    fixedFiles[path] = originalFiles[path];
  }

  // 7. Strict Post-Fix Self-Verification Pass
  const afterIssues = validateModFiles(fixedFiles);

  return {
    modId,
    modName: parsedMeta.name,
    beforeIssues,
    afterIssues,
    changes,
    originalFiles,
    fixedFiles,
    binaryAssets,
    parsedItems,
    parsedMeta,
  };
}

/**
 * Extracts items from an external mod .zip so they can be combined in Tab 2 (Build a Set).
 */
export async function importItemsFromModZip(
  zipData: ArrayBuffer | Uint8Array | Blob,
  zipFilename: string,
): Promise<ImportedModItem[]> {
  const zip = await JSZip.loadAsync(zipData);
  const files: Record<string, string> = {};
  const rawNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  let commonPrefix = '';
  const modYamlCandidate = rawNames.find((n) => n === 'mod.yaml' || n.endsWith('/mod.yaml'));
  if (modYamlCandidate && modYamlCandidate.includes('/')) {
    commonPrefix = modYamlCandidate.slice(0, modYamlCandidate.lastIndexOf('/') + 1);
  }
  for (const name of rawNames) {
    const clean = commonPrefix && name.startsWith(commonPrefix) ? name.slice(commonPrefix.length) : name;
    if (isTextPath(clean)) {
      files[clean] = await zip.files[name].async('string');
    }
  }

  let sourceModId = sanitizeSlug(zipFilename.replace(/\.zip$/i, ''), 'imported');
  if (files['mod.yaml']) {
    try {
      const m = yaml.load(files['mod.yaml']) as Record<string, unknown>;
      if (m?.id) sourceModId = sanitizeSlug(String(m.id), sourceModId);
    } catch {
      // ignore
    }
  }

  const results: ImportedModItem[] = [];
  for (const [path, raw] of Object.entries(files)) {
    if (!/^content\/items\/.+\.ya?ml$/i.test(path)) continue;
    try {
      const { list } = unwrapYamlEntries(yaml.load(raw));
      for (const entry of list) {
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        if (!id.startsWith('item.')) continue;
        results.push({
          fullId: id,
          name: String(entry.name || id),
          grade: Math.min(8, Math.max(1, Math.round(Number(entry.grade_level) || 1))),
          sourceModId,
          sourceZipName: zipFilename,
          rawEntry: entry,
        });
      }
    } catch {
      // ignore malformed
    }
  }
  return results;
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

import Ajv, { type ErrorObject } from 'ajv';
import yaml from 'js-yaml';
import type { ValidatorIssue } from '../types';
import { kindOf } from '../content/catalog';
import { checkContent } from '../content/contentRules';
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
import { checkItemBalance, checkItemRules, checkSet } from './balance';
import { CONTENT_SCHEMA } from './schema';
import { inspectMainJsAst } from './mainJsAst';

const ajv = new Ajv({ allErrors: true, strict: false });
const compiledSchema = ajv.compile(CONTENT_SCHEMA);

function schemaErrors(entry: unknown): ErrorObject[] {
  return compiledSchema(entry) ? [] : (compiledSchema.errors ?? []);
}

export function parseValidatorLog(logText: string): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  if (!logText.trim()) return issues;

  const lines = logText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // The game reports the translations of an item it dropped as unknown ids.
  const dropped = lines.map((l) => l.match(/^Bỏ mục (\S+):/)?.[1]).filter((id): id is string => id !== undefined);

  let reportedMod = '';
  lines.forEach((line, idx) => {
    const header = line.match(/^\[([a-z0-9_-]+)\]$/i);
    if (header) {
      reportedMod = header[1];
      return;
    }

    // An error in one installed mod can also stop the content of another, and the game then lists it under both.
    const foreignId = line.match(/^Lỗi nội dung \(((?:item|bo|dp)\.[a-z0-9_]+)/)?.[1];
    if (reportedMod && foreignId && !hasModPrefix(foreignId, reportedMod)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'error',
        file: 'mod',
        code: 'LOG_OTHER_MOD',
        message: line,
        fixHint: t(
          `${foreignId} thuộc một mod khác đang cài. Hãy sửa hoặc tắt mod đó.`,
          `${foreignId} belongs to another installed mod. Repair or turn off that mod.`,
        ),
      });
      return;
    }

    if (/không đẩy mod nào vào tuTienMods|did not push.*tuTienMods/i.test(line)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'error',
        file: 'main.js',
        code: 'LOG_NO_TUTIENMODS',
        message: line,
        fixHint: t('main.js phải gọi (window.tuTienMods = window.tuTienMods || []).push({ id, boot, ready }).', 'main.js must call (window.tuTienMods = window.tuTienMods || []).push({ id, boot, ready }).'),
      });
      return;
    }

    const missingIdMatch = line.match(/\(([^)]+\.ya?ml)\).*?(thiếu id|missing id)/i);
    if (missingIdMatch) {
      issues.push({
        id: `log_${idx}`,
        severity: 'error',
        file: `content/${missingIdMatch[1]}`,
        code: 'LOG_MISSING_ID',
        message: line,
        fixHint: t('Bỏ lớp bọc items:/sets: và cho mỗi mục một id.', 'Remove the items:/sets: wrapper and give every entry an id.'),
      });
      return;
    }

    const dupI18nMatch = line.match(/([^\s:]+\.ya?ml):\s*id\s*"([^"]+)".*?(dịch hai lần|translated twice)/i);
    if (dupI18nMatch) {
      issues.push({
        id: `log_${idx}`,
        severity: 'warning',
        file: `i18n/vi/${dupI18nMatch[1]}`,
        code: 'LOG_DUP_I18N',
        message: line,
        fixHint: t('Mỗi id chỉ dịch một lần, không bọc trong "items:".', 'Translate each id once, without an "items:" wrapper.'),
      });
      return;
    }

    if (/id không có trong nội dung gốc|not in base content|lệch bản gốc/i.test(line)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'warning',
        file: 'i18n/vi/',
        code: 'LOG_ORPHAN_I18N',
        message: line,
        fixHint: dropped.some((id) => line.includes(id))
          ? t('Tự hết khi vật phẩm không còn bị bỏ.', 'Goes away once the game no longer drops the item.')
          : t('Xóa bản dịch của id không có trong content/.', 'Remove translations of ids that are not in content/.'),
      });
      return;
    }

    if (/lỗi|error|bỏ phần nội dung|^bỏ mục/i.test(line)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'error',
        file: 'mod',
        code: 'LOG_GENERIC_ERROR',
        message: line,
      });
    } else if (/cảnh báo|warning/i.test(line)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'warning',
        file: 'mod',
        code: 'LOG_GENERIC_WARN',
        message: line,
      });
    }
  });

  return issues;
}

/** Checks the files of a mod the way the game would read them. */
export function validateModFiles(files: Record<string, string>): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  const add = (
    severity: ValidatorIssue['severity'],
    file: string,
    code: string,
    message: string,
    fixHint?: string,
  ) => issues.push({ id: `${code}_${file}_${issues.length}`, severity, file, code, message, fixHint });

  // 1. mod.yaml
  let meta: Entry = {};
  let modId = '';
  if (files['mod.yaml'] === undefined) {
    add('error', 'mod.yaml', 'MISSING_MOD_YAML', t('Thiếu file mod.yaml ở thư mục gốc.', 'mod.yaml is missing from the top folder.'));
  } else {
    try {
      const parsed = yaml.load(files['mod.yaml']);
      if (!isObject(parsed)) {
        add('error', 'mod.yaml', 'INVALID_MOD_YAML', t('mod.yaml không phải map YAML hợp lệ.', 'mod.yaml is not a valid YAML map.'));
      } else {
        meta = parsed;
        modId = String(parsed.id ?? '').trim();
        if (!/^[a-z0-9_]+$/.test(modId)) {
          add(
            'error',
            'mod.yaml',
            'INVALID_MOD_ID',
            t(`Id mod "${modId}" không hợp lệ (chỉ dùng a-z, 0-9, _).`, `Mod id "${modId}" is not valid (use only a-z, 0-9, _).`),
          );
        }
      }
    } catch (err) {
      add('error', 'mod.yaml', 'YAML_PARSE_ERROR', t(`mod.yaml sai cú pháp: ${(err as Error).message}`, `mod.yaml has a syntax error: ${(err as Error).message}`));
    }
  }

  const vietnameseKeys = usesVietnameseKeys(meta, files);
  const hasContent = Object.keys(files).some(isContentPath);
  if (modId && hasContent && !vietnameseKeys && meta.content_keys !== 'en') {
    add(
      'warning',
      'mod.yaml',
      'MISSING_CONTENT_KEYS',
      t('mod.yaml cần content_keys: en vì nội dung dùng khóa tiếng Anh.', 'mod.yaml needs content_keys: en, because the content uses English keys.'),
    );
  }

  // 2. Script (optional: a mod may be YAML only)
  const script = typeof meta.script === 'string' ? meta.script : 'main.js';
  let scriptAddsContent = false;
  if (files[script] !== undefined) {
    const inspection = inspectMainJsAst(files[script], modId, script);
    scriptAddsContent = inspection.addsContent;
    issues.push(...inspection.issues);
  } else if (meta.script !== undefined) {
    add('error', script, 'SCRIPT_MISSING', t(`mod.yaml khai báo script "${script}" nhưng gói không có file này.`, `mod.yaml names the script "${script}", but the pack does not contain it.`));
  }

  // 3. Content entries
  const overrides = new Set(Array.isArray(meta.overrides) ? meta.overrides.map(String) : []);
  const knownIds = new Set<string>(csvIds(files));
  const itemGrades = new Map<string, number>();
  const sets: Array<{ path: string; entry: Entry }> = [];
  const entries: Array<{ path: string; id: string; entry: Entry; patch?: boolean }> = [];
  const readPatch = (path: string, map: unknown) => {
    if (isObject(map)) for (const [id, entry] of Object.entries(map)) if (isObject(entry)) entries.push({ path, id, entry, patch: true });
  };
  readPatch('mod.yaml', meta.patch);

  for (const [path, raw] of Object.entries(files)) {
    if (!isContentPath(path)) continue;
    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch (err) {
      add('error', path, 'YAML_PARSE_ERROR', t(`Sai cú pháp YAML: ${(err as Error).message}`, `YAML syntax error: ${(err as Error).message}`));
      continue;
    }
    if (parsed === null || typeof parsed !== 'object') {
      add('error', path, 'EMPTY_CONTENT_FILE', t('File rỗng hoặc sai cấu trúc.', 'The file is empty or has the wrong structure.'));
      continue;
    }
    if (isPatchMap(parsed)) {
      readPatch(path, parsed);
      continue;
    }
    if (isObject(parsed) && !('id' in parsed) && WRAPPER_KEYS.some((k) => k in parsed)) {
      add(
        'error',
        path,
        'WRAPPED_CONTENT_ARRAY',
        t('Có lớp bọc items:/sets:/data:, game sẽ báo "có mục thiếu id".', 'The entries are wrapped in items:/sets:/data:, which the game reports as an entry without id.'),
        t('Viết thẳng danh sách "- id: …".', 'Write the list of "- id: …" entries directly.'),
      );
      continue;
    }

    const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
    list.forEach((entry, idx) => {
      if (!isObject(entry)) {
        add('error', path, 'INVALID_ENTRY', t(`Mục #${idx + 1} không phải map.`, `Entry #${idx + 1} is not a map.`));
        return;
      }
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!id) {
        add('error', path, 'MISSING_ENTRY_ID', t(`Mục #${idx + 1} thiếu id.`, `Entry #${idx + 1} has no id.`));
        return;
      }
      if (knownIds.has(id)) add('error', path, 'DUPLICATE_ENTRY_ID', t(`Id "${id}" bị trùng.`, `The id "${id}" is used twice.`));
      knownIds.add(id);

      if (modId && !hasModPrefix(id, modId) && !overrides.has(id)) {
        const kind = id.split('.')[0];
        add(
          'error',
          path,
          'ID_WITHOUT_MOD_PREFIX',
          t(
            `Id "${id}" phải có dạng ${kind}.${modId}_<tên>, nếu không game bỏ toàn bộ nội dung của mod.`,
            `The id "${id}" must look like ${kind}.${modId}_<name>, otherwise the game drops all content of the mod.`,
          ),
          t('Muốn thay vật gốc của game thì khai báo id trong overrides của mod.yaml.', 'To replace an entry of the base game, list its id under overrides in mod.yaml.'),
        );
      }
      entries.push({ path, id, entry });
      // Items and sets have rules of their own, for English keys.
      if (vietnameseKeys || !/^(item|bo)\./.test(id)) return;

      const gear = entry.type === 'artifact' || entry.type === 'technique' || id.startsWith('bo.');
      const reported = new Set<string>();
      for (const err of schemaErrors(entry)) {
        // Alternatives of anyOf fail as a group; only the concrete reason helps.
        if (err.keyword === 'anyOf' || err.message === 'must be array') continue;
        if (!gear && err.instancePath.startsWith('/skills')) continue;
        if (reported.has(err.instancePath) || reported.size >= 3) continue;
        reported.add(err.instancePath);
        add('error', path, 'SCHEMA_VALIDATION', `${id} (${err.instancePath || '/'}): ${err.message}`);
      }
      if (id.startsWith('item.')) {
        itemGrades.set(id, Number(entry.grade_level) || 1);
        issues.push(...checkItemRules(entry, path), ...checkItemBalance(entry, path));
      } else {
        sets.push({ path, entry });
      }
    });
  }
  for (const { path, entry } of sets) issues.push(...checkSet(entry, path, itemGrades));

  // The structure of every kind, as far as the catalog of the game's types knows it
  if (!vietnameseKeys) {
    const byId = new Map(entries.filter((e) => !e.patch).map((e) => [e.id, e.entry]));
    for (const { path, id, entry, patch } of entries) {
      const own = id.startsWith('bo.') || (id.startsWith('item.') && (entry.type === 'artifact' || entry.type === 'technique'));
      const found = checkContent(entry, kindOf(id), {
        modId,
        known: knownIds,
        patch,
        itemType: (x) => byId.get(x)?.type,
        eventOf: (x) => byId.get(x),
      });
      for (const f of found) {
        // Ids added by the script are not visible here.
        if (f.code === 'MISSING_REF' && scriptAddsContent) continue;
        if (own && !patch && !f.code.endsWith('_REF')) continue;
        add('warning', path, `CONTENT_${f.code}`, `${id} › ${f.path}: ${f.message}`);
      }
    }
  }

  // 4. Translations. Each language is its own list; ids of the base game are allowed.
  const seenByLanguage = new Map<string, Map<string, string>>();
  for (const [path, raw] of Object.entries(files)) {
    if (!isTranslationPath(path)) continue;
    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch (err) {
      add('warning', path, 'I18N_YAML_ERROR', t(`Sai cú pháp YAML: ${(err as Error).message}`, `YAML syntax error: ${(err as Error).message}`));
      continue;
    }
    if (parsed === null || parsed === undefined) continue;
    if (!isObject(parsed)) {
      add('warning', path, 'I18N_INVALID_ROOT', t('File dịch phải là map theo id.', 'A translation file must be a map keyed by id.'));
      continue;
    }
    const lang = languageOf(path);
    const seen = seenByLanguage.get(lang) ?? new Map<string, string>();
    seenByLanguage.set(lang, seen);
    for (const id of Object.keys(parsed)) {
      if (WRAPPER_KEYS.includes(id)) {
        add('warning', path, 'I18N_WRAPPER_KEY', t(`Bản dịch bị bọc trong "${id}:", game không tìm thấy id này.`, `The translation is wrapped in "${id}:", which the game does not find as an id.`));
        continue;
      }
      if (seen.has(id)) {
        add('warning', path, 'I18N_DUPLICATE_ID', t(`Id "${id}" dịch hai lần (đã có ở ${seen.get(id)}).`, `The id "${id}" is translated twice (also in ${seen.get(id)}).`));
      }
      seen.set(id, path);
      if (!knownIds.has(id) && !scriptAddsContent && modId && hasModPrefix(id, modId)) {
        add('warning', path, 'I18N_ORPHAN_ID', t(`Id "${id}" không có trong nội dung.`, `The id "${id}" is not in the content.`));
      }
    }
  }
  return issues;
}

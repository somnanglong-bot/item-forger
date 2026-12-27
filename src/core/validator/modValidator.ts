import Ajv from 'ajv';
import yaml from 'js-yaml';
import type { ValidatorIssue } from '../types';
import { CONTENT_SCHEMA } from './schema';
import { inspectMainJsAst } from './mainJsAst';

const ajv = new Ajv({ allErrors: true, strict: false });
const validateContentEntry = ajv.compile(CONTENT_SCHEMA);

export function parseValidatorLog(logText: string): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  if (!logText.trim()) return issues;

  const lines = logText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    if (/^\[[a-z0-9_-]+\]$/i.test(line)) return;

    if (/không đẩy mod nào vào tuTienMods|did not push.*tuTienMods/i.test(line)) {
      issues.push({
        id: `log_${idx}`,
        severity: 'error',
        file: 'main.js',
        code: 'LOG_NO_TUTIENMODS',
        message: line,
        fixHint: 'Bọc main.js bằng (window.tuTienMods = window.tuTienMods || []).push({ id, boot, ready }).',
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
        fixHint: 'Bỏ lớp bọc items:/sets: và đảm bảo mọi mục là mảng YAML cấp cao nhất có trường id.',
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
        fixHint: 'Làm phẳng bản dịch i18n theo từng id duy nhất, xóa wrapper "items:" và khóa trùng.',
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
        fixHint: 'Xóa các khóa i18n mồ côi hoặc không tồn tại trong content/*.yaml.',
      });
      return;
    }

    if (/lỗi|error|bỏ phần nội dung/i.test(line)) {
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

export function validateModFiles(files: Record<string, string>): ValidatorIssue[] {
  const issues: ValidatorIssue[] = [];
  let modId = '';
  let hasScript = false;
  let scriptPath = 'main.js';

  // 1. Validate mod.yaml
  const modYamlRaw = files['mod.yaml'];
  if (!modYamlRaw) {
    issues.push({
      id: 'missing_mod_yaml',
      severity: 'error',
      file: 'mod.yaml',
      code: 'MISSING_MOD_YAML',
      message: 'Thiếu file mod.yaml ở thư mục gốc.',
      fixHint: 'Tạo mod.yaml với id, name, version, api_version: 1, content_keys: en.',
    });
  } else {
    try {
      const modMeta = yaml.load(modYamlRaw) as Record<string, unknown> | null;
      if (!modMeta || typeof modMeta !== 'object') {
        issues.push({
          id: 'invalid_mod_yaml',
          severity: 'error',
          file: 'mod.yaml',
          code: 'INVALID_MOD_YAML',
          message: 'mod.yaml không phải đối tượng YAML hợp lệ.',
        });
      } else {
        modId = String(modMeta.id || '').trim();
        if (!modId || !/^[a-z0-9_]+$/.test(modId)) {
          issues.push({
            id: 'bad_mod_id',
            severity: 'error',
            file: 'mod.yaml',
            code: 'INVALID_MOD_ID',
            message: `mod.yaml id "${modId}" không hợp lệ (chỉ dùng a-z, 0-9, _).`,
          });
        }
        if (modMeta.content_keys !== 'en') {
          issues.push({
            id: 'missing_content_keys_en',
            severity: 'warning',
            file: 'mod.yaml',
            code: 'MISSING_CONTENT_KEYS',
            message: 'mod.yaml nên có content_keys: en để dùng khóa tiếng Anh chuẩn.',
          });
        }
        if (modMeta.script) {
          hasScript = true;
          scriptPath = String(modMeta.script);
        }
      }
    } catch (err) {
      issues.push({
        id: 'parse_mod_yaml',
        severity: 'error',
        file: 'mod.yaml',
        code: 'YAML_PARSE_ERROR',
        message: `Lỗi cú pháp mod.yaml: ${(err as Error).message}`,
      });
    }
  }

  // 2. Validate main.js with Acorn AST
  if (hasScript || files['main.js'] !== undefined) {
    const jsCode = files[scriptPath] ?? files['main.js'] ?? '';
    const inspection = inspectMainJsAst(jsCode, modId || 'vi_du');
    issues.push(...inspection.issues);
  }

  // 3. Validate content/**/*.yaml
  const knownContentIds = new Set<string>();
  const itemGrades = new Map<string, number>();

  for (const [path, raw] of Object.entries(files)) {
    if (!/^content\/.+\.ya?ml$/i.test(path)) continue;

    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch (err) {
      issues.push({
        id: `yaml_err_${path}`,
        severity: 'error',
        file: path,
        code: 'YAML_PARSE_ERROR',
        message: `Lỗi cú pháp YAML (${path}): ${(err as Error).message}`,
      });
      continue;
    }

    if (!parsed || typeof parsed !== 'object') {
      issues.push({
        id: `empty_${path}`,
        severity: 'error',
        file: path,
        code: 'EMPTY_CONTENT_FILE',
        message: `File ${path} rỗng hoặc sai cấu trúc.`,
      });
      continue;
    }

    // Catch wrapper keys like `items:` or `sets:` that cause game's "có mục thiếu id"
    if (!Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      if ('items' in obj || 'sets' in obj || 'entries' in obj || 'data' in obj) {
        issues.push({
          id: `wrapper_${path}`,
          severity: 'error',
          file: path,
          code: 'WRAPPED_CONTENT_ARRAY',
          message: `Lỗi nội dung (${path}): có lớp bọc items:/sets:/data: khiến trình kiểm tra báo thiếu id.`,
          fixHint: 'Xuất trực tiếp mảng YAML cấp cao nhất (- id: item.<mod>_<slug>).',
        });
        continue;
      }
    }

    const list = Array.isArray(parsed) ? parsed : [parsed];
    list.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') {
        issues.push({
          id: `bad_entry_${path}_${idx}`,
          severity: 'error',
          file: path,
          code: 'INVALID_ENTRY',
          message: `Lỗi nội dung (${path}): mục #${idx + 1} không phải object.`,
        });
        return;
      }
      const rec = entry as Record<string, unknown>;
      const entryId = typeof rec.id === 'string' ? rec.id.trim() : '';
      if (!entryId) {
        issues.push({
          id: `missing_id_${path}_${idx}`,
          severity: 'error',
          file: path,
          code: 'MISSING_ENTRY_ID',
          message: `Lỗi nội dung (${path}): có mục thiếu id.`,
          fixHint: 'Tự sinh id dạng item.<mod_id>_<slug> khớp tên file.',
        });
        return;
      }

      if (knownContentIds.has(entryId)) {
        issues.push({
          id: `dup_id_${path}_${entryId}`,
          severity: 'error',
          file: path,
          code: 'DUPLICATE_ENTRY_ID',
          message: `Trùng lặp id "${entryId}" trong ${path}.`,
        });
      }
      knownContentIds.add(entryId);

      if (entryId.startsWith('item.')) {
        itemGrades.set(entryId, Number(rec.grade_level) || 1);
      }

      // AJV JSON Schema validation
      const ok = validateContentEntry(rec);
      if (!ok && validateContentEntry.errors) {
        for (const err of validateContentEntry.errors.slice(0, 3)) {
          issues.push({
            id: `ajv_${path}_${entryId}_${err.instancePath}`,
            severity: 'error',
            file: path,
            code: 'SCHEMA_VALIDATION',
            message: `${entryId} (${err.instancePath || 'root'}): ${err.message}`,
          });
        }
      }
    });
  }

  // 4. Cross-check sets (Grade 8 exclusion)
  for (const [path, raw] of Object.entries(files)) {
    if (!/^content\/sets\/.+\.ya?ml$/i.test(path)) continue;
    try {
      const parsed = yaml.load(raw);
      const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
      for (const entry of list) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Record<string, unknown>;
        const setItems = Array.isArray(rec.set_items) ? rec.set_items : [];
        for (const memberId of setItems) {
          const g = itemGrades.get(String(memberId));
          if (g && g >= 8) {
            issues.push({
              id: `set_grade8_${memberId}`,
              severity: 'error',
              file: path,
              code: 'GRADE_8_IN_SET',
              message: `Vật phẩm bậc 8 (${String(memberId)}) không được phép tham gia bộ (set).`,
            });
          }
        }
      }
    } catch {
      // Already caught above
    }
  }

  // 5. Validate i18n/**/*.yaml (no wrappers, no duplicate ids across files, no orphan ids)
  const seenI18nIds = new Map<string, string>();
  for (const [path, raw] of Object.entries(files)) {
    if (!/^i18n\/[^/]+\/(?!_ui\.ya?ml).+\.ya?ml$/i.test(path)) continue;
    let parsed: unknown;
    try {
      parsed = yaml.load(raw);
    } catch (err) {
      issues.push({
        id: `i18n_parse_${path}`,
        severity: 'warning',
        file: path,
        code: 'I18N_YAML_ERROR',
        message: `Lỗi cú pháp i18n (${path}): ${(err as Error).message}`,
      });
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      issues.push({
        id: `i18n_shape_${path}`,
        severity: 'warning',
        file: path,
        code: 'I18N_INVALID_ROOT',
        message: `File dịch ${path} phải là map phẳng khóa theo id (không phải mảng).`,
      });
      continue;
    }

    for (const key of Object.keys(parsed as Record<string, unknown>)) {
      if (key === 'items' || key === 'sets' || key === 'entries') {
        issues.push({
          id: `i18n_wrap_${path}_${key}`,
          severity: 'warning',
          file: path,
          code: 'I18N_WRAPPER_KEY',
          message: `Cảnh báo nội dung: bản dịch lệch bản gốc (${path}): id "${key}" không có trong nội dung gốc (lỗi bọc ${key}:).`,
        });
        continue;
      }

      if (seenI18nIds.has(key)) {
        issues.push({
          id: `i18n_dup_${path}_${key}`,
          severity: 'warning',
          file: path,
          code: 'I18N_DUPLICATE_ID',
          message: `Cảnh báo nội dung (${path}): id "${key}" dịch hai lần (đã xuất hiện ở ${seenI18nIds.get(key)}).`,
        });
      } else {
        seenI18nIds.set(key, path);
      }

      if (knownContentIds.size > 0 && !knownContentIds.has(key)) {
        issues.push({
          id: `i18n_orphan_${path}_${key}`,
          severity: 'warning',
          file: path,
          code: 'I18N_ORPHAN_ID',
          message: `Cảnh báo nội dung (${path}): id "${key}" không có trong nội dung gốc.`,
        });
      }
    }
  }

  return issues;
}

import { describe, expect, it } from 'vitest';
import { analyzeAndFixModZip, createDemoBrokenMod } from '../src/core/fixer/modFixer';
import { inspectMainJsAst } from '../src/core/validator/mainJsAst';

describe('Auto-Fixer Regression: u_anh_ma_kiem broken mod', () => {
  it('repairs tuTienMods, unwraps items: arrays, deduplicates i18n, and reaches 0 errors / 0 warnings', async () => {
    const { zipBytes, validatorLog } = await createDemoBrokenMod();
    const report = await analyzeAndFixModZip(zipBytes, validatorLog);

    expect(report.modId).toBe('u_anh_ma_kiem');
    expect(report.beforeIssues.length).toBeGreaterThan(5);
    expect(report.afterIssues).toHaveLength(0);

    // Confirm main.js AST registers the exact mod id
    const jsCheck = inspectMainJsAst(report.fixedFiles['main.js'], 'u_anh_ma_kiem');
    expect(jsCheck.syntaxValid).toBe(true);
    expect(jsCheck.pushesToTuTienMods).toBe(true);
    expect(jsCheck.registeredIds).toContain('u_anh_ma_kiem');

    // Confirm top-level YAML array (no `items:` wrapper)
    expect(report.fixedFiles['content/items/u_anh_ma_kiem.yaml']).toMatch(/^- id: item\.u_anh_ma_kiem/m);
    expect(report.fixedFiles['content/items/u_anh_ma_kiem.yaml']).not.toMatch(/^items:/m);

    // Confirm flat i18n without `items:` wrapper
    expect(report.fixedFiles['i18n/vi/items/u_anh_ma_kiem_t2.yaml']).not.toMatch(/^items:/m);
    expect(report.fixedFiles['i18n/vi/items/u_anh_ma_kiem_t2.yaml']).toContain('skills.name');
  });

  it('flags boot-only API calls placed inside ready() via Acorn AST', () => {
    const badJs = `
      (window.tuTienMods = window.tuTienMods || []).push({
        id: 'test_mod',
        boot(tt, mod) {},
        ready(tt, mod) {
          mod.addContent('items', []);
        }
      });
    `;
    const check = inspectMainJsAst(badJs, 'test_mod');
    expect(check.pushesToTuTienMods).toBe(true);
    expect(check.issues.some((i) => i.code === 'BOOT_API_IN_READY')).toBe(true);
  });
});

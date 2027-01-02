import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Layers, Trash2, Upload } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { useModBundle } from '@/store/useModBundle';
import { t } from '@/core/i18n';
import { downloadZip } from '@/core/download';
import { getGradeInfo, sanitizeSlug } from '@/core/rules/gameRules';
import { buildSetFiles, listSetCandidates, resolveSetMembers } from '@/core/generators/modGenerator';
import { importItemsFromModZip } from '@/core/fixer/modFixer';
import { validateModFiles } from '@/core/validator/modValidator';
import { CorrectionList } from '../ui/CorrectionList';
import { IssueList } from '../ui/IssueList';
import { SetForm } from './SetForm';

export function SetBuilderWorkspace() {
  const {
    lang,
    meta,
    items,
    setDraft,
    importedItems,
    forgeMode,
    setForgeMode,
    toggleSetItem,
    addImportedItems,
    clearImportedItems,
  } = useForgeStore();

  const [importResult, setImportResult] = useState<{ ok: boolean; text: string } | null>(null);

  const candidates = useMemo(() => listSetCandidates(meta, items, importedItems), [meta, items, importedItems]);
  const members = useMemo(() => resolveSetMembers(setDraft, candidates), [setDraft, candidates]);
  // Forge items can leave the set out of the mod without forgetting it.
  const setOff = forgeMode === 'items' && members.length > 0;
  const builtSet = useMemo(() => (setOff ? null : buildSetFiles(meta, setDraft, members)), [meta, setDraft, members, setOff, lang]);
  const bundle = useModBundle();
  const issues = useMemo(
    () => (builtSet ? validateModFiles(bundle.files).filter((i) => i.severity !== 'info') : []),
    [builtSet, bundle],
  );

  const handleImportZips = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0) return;
    let total = 0;
    const failed: string[] = [];
    for (const file of files) {
      try {
        const extracted = await importItemsFromModZip(await file.arrayBuffer(), file.name);
        addImportedItems(extracted);
        total += extracted.length;
      } catch (err) {
        failed.push(`${file.name}: ${(err as Error).message}`);
      }
    }
    const done = t(`Đã nhập ${total} vật phẩm.`, `Imported ${total} items.`);
    setImportResult({ ok: failed.length === 0, text: [done, ...failed].join(' ') });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <section className="studio-card space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">{t('Mod .zip cần ghép', 'Mod zips to combine')}</h2>
              <p className="text-xs text-ink-muted">
                {t(
                  'Bộ dùng Mod id, tên và tác giả ở thanh trên. Vật phẩm lấy từ mod khác được chép vào mod này với id mới.',
                  'Uses the Mod id, name and author from the bar above. Items taken from another mod are copied into this one under a new id.',
                )}
              </p>
            </div>
            {importedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearImportedItems();
                  setImportResult(null);
                }}
                className="inline-flex items-center gap-1 rounded border border-border-warm px-2 py-1 text-xs text-vermilion"
              >
                <Trash2 className="h-3.5 w-3.5" /> {t('Xóa đã nhập', 'Remove imported')} ({importedItems.length})
              </button>
            )}
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-warm bg-paper p-4 text-xs font-semibold text-ink-muted focus-within:border-vermilion hover:border-vermilion hover:text-vermilion">
            <Upload className="h-4 w-4" />
            {t('Chọn một hoặc nhiều mod .zip', 'Choose one or more mod .zip files')}
            <input type="file" accept=".zip" multiple className="sr-only" onChange={(e) => handleImportZips(e.target)} />
          </label>
          {importResult && (
            <p className={`text-xs font-medium ${importResult.ok ? 'text-jade' : 'text-vermilion'}`}>{importResult.text}</p>
          )}
        </section>

        <section className="studio-card space-y-2.5">
          <h2 className="text-base font-bold text-ink">
            {t('Vật phẩm trong bộ (chọn 2 đến 5)', 'Set items (pick 2 to 5)')} · {members.length}/5
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {candidates.map((cand) => {
              const isGrade8 = cand.grade >= 8;
              const checked = members.includes(cand);
              return (
                <button
                  key={cand.ref}
                  type="button"
                  aria-pressed={checked}
                  disabled={!checked && (isGrade8 || members.length >= 5)}
                  onClick={() => toggleSetItem(cand.ref, [cand.fullId])}
                  className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    checked
                      ? 'border-vermilion bg-vermilion/10 text-ink'
                      : 'border-border-warm bg-white enabled:hover:border-gold'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{cand.name}</span>
                    <span className="block break-all font-mono text-[10px] text-ink-muted">{cand.fullId}</span>
                    <span className="mt-0.5 block text-[11px] text-ink-muted">
                      {t('Bậc', 'Grade')} {cand.grade} ({t(getGradeInfo(cand.grade).viName, getGradeInfo(cand.grade).enName)}) ·{' '}
                      {cand.source ?? t('từ mod này', 'from this mod')}
                    </span>
                  </span>
                  {isGrade8 ? (
                    <span className="shrink-0 rounded bg-vermilion/15 px-1.5 py-0.5 text-[10px] font-bold text-vermilion">
                      {t('Bậc 8 không vào bộ', 'Grade 8 cannot join')}
                    </span>
                  ) : (
                    <span
                      className={`mt-0.5 h-4 w-4 shrink-0 rounded border ${
                        checked ? 'border-vermilion bg-vermilion' : 'border-border-warm bg-white'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <SetForm members={members} />
      </div>

      <div className="space-y-4 lg:col-span-5">
        <div className="studio-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Layers className="h-4 w-4 text-vermilion" />
              {t('Xem trước bộ', 'Set preview')}
            </h3>
            <button
              type="button"
              disabled={!builtSet}
              onClick={() => downloadZip(`${sanitizeSlug(meta.id, 'vi_du')}.zip`, bundle.files, bundle.binaryAssets)}
              className="inline-flex items-center gap-1.5 rounded-md bg-vermilion px-3 py-1.5 text-xs font-semibold text-paper disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> {t('Tải mod kèm bộ (.zip)', 'Download mod with set (.zip)')}
            </button>
          </div>

          {setOff ? (
            <div className="space-y-2.5 rounded-lg border border-border-warm bg-paper p-6 text-center text-xs text-ink-muted">
              <p>{t('Tab 1 đang chọn "Vật phẩm riêng", nên mod xuất ra không có bộ này.', 'Tab 1 is set to "Separate items", so the exported mod leaves this set out.')}</p>
              <button
                type="button"
                onClick={() => setForgeMode('set')}
                className="rounded-md bg-jade px-2.5 py-1.5 font-semibold text-white hover:bg-jade/90"
              >
                {t('Đưa bộ vào mod', 'Include the set')}
              </button>
            </div>
          ) : !builtSet ? (
            <div className="rounded-lg border border-border-warm bg-paper p-6 text-center text-xs text-ink-muted">
              {t('Chọn 2 đến 5 vật phẩm dưới bậc 8 để tạo bộ.', 'Pick 2 to 5 items below grade 8 to make a set.')}
            </div>
          ) : (
            <div className="space-y-3">
              <CorrectionList corrections={bundle.corrections} />
              {issues.length > 0 && (
                <>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <AlertTriangle className="h-4 w-4 text-gold" />
                    {t(`${issues.length} vấn đề trong mod này`, `${issues.length} problems in this mod`)}
                  </p>
                  <IssueList issues={issues} />
                </>
              )}
              <div>
                <div className="mb-1 font-mono text-[11px] font-semibold text-vermilion">{builtSet.contentPath}</div>
                <pre className="max-h-96 overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] text-[#f1eadc]">
                  {builtSet.contentYaml}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

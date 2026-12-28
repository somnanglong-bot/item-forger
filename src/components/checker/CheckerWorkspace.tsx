import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileDiff,
  FlaskConical,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { analyzeAndFixModZip, computeLineDiff, createDemoBrokenMod } from '@/core/fixer/modFixer';
import { downloadZip } from '@/core/download';
import { confirmDialog } from '@/core/dialog';
import { type Text, pick, t } from '@/core/i18n';
import type { FixChangeLog, FixReport } from '@/core/types';
import { IssueList } from '../ui/IssueList';

const CATEGORY: Record<FixChangeLog['category'], Text> = {
  structure: { vi: 'cấu trúc', en: 'structure' },
  script: { vi: 'script', en: 'script' },
  i18n: { vi: 'bản dịch', en: 'translation' },
  balance: { vi: 'cân bằng', en: 'balance' },
  set: { vi: 'bộ', en: 'set' },
  manifest: { vi: 'mod.yaml', en: 'mod.yaml' },
};

export function CheckerWorkspace() {
  const { lang, loadFixedModIntoForge } = useForgeStore();

  const [zipBuffer, setZipBuffer] = useState<Uint8Array | null>(null);
  const [zipFilename, setZipFilename] = useState('');
  const [validatorLog, setValidatorLog] = useState('');
  const [rebalance, setRebalance] = useState(false);
  const [report, setReport] = useState<FixReport | null>(null);
  const [selectedFile, setSelectedFile] = useState('mod.yaml');
  const [viewMode, setViewMode] = useState<'fixed' | 'diff'>('diff');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const analyze = async (zip: Uint8Array, log: string, withRebalance: boolean) => {
    setBusy(true);
    setErrMsg(null);
    try {
      const result = await analyzeAndFixModZip(zip, log, { rebalance: withRebalance });
      setReport(result);
      setSelectedFile(result.changes.find((c) => c.file in result.fixedFiles)?.file ?? 'mod.yaml');
    } catch (err) {
      setReport(null);
      setErrMsg(
        t(`Không đọc được file này như một mod .zip: ${(err as Error).message}`, `This file cannot be read as a mod .zip: ${(err as Error).message}`),
      );
    } finally {
      setBusy(false);
    }
  };

  // The report holds finished sentences, so it is written again in the new language.
  useEffect(() => {
    if (report && zipBuffer) void analyze(zipBuffer, validatorLog, rebalance);
  }, [lang]);

  const handleUploadZip = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // The old report belongs to another file.
    setReport(null);
    setErrMsg(null);
    setZipFilename(file.name);
    setZipBuffer(new Uint8Array(await file.arrayBuffer()));
  };

  const handleLoadDemo = async () => {
    const demo = await createDemoBrokenMod();
    setZipBuffer(demo.zipBytes);
    setZipFilename('u_anh_ma_kiem_broken.zip');
    setValidatorLog(demo.validatorLog);
    setRebalance(true);
    await analyze(demo.zipBytes, demo.validatorLog, true);
  };

  const fileList = useMemo(() => {
    if (!report) return [];
    const set = new Set([
      ...Object.keys(report.fixedFiles),
      ...Object.keys(report.originalFiles),
    ]);
    return Array.from(set).sort();
  }, [report]);

  const activeFile = fileList.includes(selectedFile) ? selectedFile : fileList[0] || '';
  const diffLines = useMemo(() => {
    if (!report || !activeFile) return [];
    return computeLineDiff(
      report.originalFiles[activeFile] || '',
      report.fixedFiles[activeFile] || '',
    );
  }, [report, activeFile]);

  const afterErrors = report ? report.afterIssues.filter((i) => i.severity === 'error').length : 0;
  const afterWarns = report ? report.afterIssues.filter((i) => i.severity === 'warning').length : 0;
  const isClean = afterErrors === 0 && afterWarns === 0;
  const problemsBefore = report ? report.beforeIssues.filter((i) => i.severity !== 'info').length : 0;

  return (
    <div className="space-y-5">
      {/* Input Card */}
      <section className="studio-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">{t('Kiểm tra và sửa mod có sẵn', 'Check an existing mod')}</h2>
            <p className="text-xs text-ink-muted">
              {t(
                'Tìm lỗi khiến game không nhận mod và sửa những lỗi sửa được. File không lỗi được giữ nguyên.',
                'Finds what keeps the game from accepting a mod and repairs what it can. Files without problems stay exactly as they are.',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/60 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-gold/20"
          >
            <FlaskConical className="h-3.5 w-3.5 text-gold" />
            {t('Thử với mod lỗi mẫu', 'Try a broken sample mod')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="field-label">{t('Nhập file mod .zip', 'Import mod .zip')}</div>
            <label className="flex h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-warm bg-paper p-4 text-center text-xs hover:border-vermilion">
              <Upload className="h-6 w-6 text-vermilion" />
              {zipFilename ? (
                <span className="font-mono font-semibold text-ink">{zipFilename}</span>
              ) : (
                <span className="text-ink-muted">{t('Bấm để chọn file mod .zip', 'Click to choose a mod .zip')}</span>
              )}
              <input
                type="file"
                accept=".zip"
                className="sr-only"
                onChange={(e) => handleUploadZip(e.target)}
              />
            </label>
          </div>

          <div>
            <label className="field-label" htmlFor="validator-log">
              {t('Dán kết quả kiểm tra của game (không bắt buộc)', 'Paste the game’s validator output (optional)')}
            </label>
            <textarea
              id="validator-log"
              rows={6}
              className="field-input h-36 font-mono text-[11px]"
              value={validatorLog}
              onChange={(e) => setValidatorLog(e.target.value)}
              placeholder={`[u_anh_ma_kiem]
main.js không đẩy mod nào vào tuTienMods...
Lỗi nội dung (items/...yaml): có mục thiếu id`}
            />
          </div>
        </div>

        {errMsg && <p className="text-xs font-semibold text-vermilion">{errMsg}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => zipBuffer && analyze(zipBuffer, validatorLog, rebalance)}
            disabled={busy || !zipBuffer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-vermilion px-4 py-2 text-xs font-semibold text-paper shadow-xs hover:bg-vermilion-dark disabled:opacity-40"
          >
            <ShieldCheck className="h-4 w-4" />
            {busy ? t('Đang kiểm tra…', 'Checking…') : t('Kiểm tra và sửa', 'Check and repair')}
          </button>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input type="checkbox" checked={rebalance} onChange={(e) => setRebalance(e.target.checked)} />
            {t(
              'Đưa cả số vượt giới hạn về mức hợp lệ (nội tại, uy lực, fee)',
              'Also move numbers outside the limits to accepted values (passives, skill power, fee)',
            )}
          </label>
        </div>
      </section>

      {/* Results */}
      {report && (
        <>
          {/* Post-Fix Self-Verification Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
              isClean
                ? 'border-jade/50 bg-jade/10 text-jade'
                : 'border-vermilion/50 bg-vermilion/10 text-vermilion'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {isClean ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
              <div>
                <div className="text-sm font-bold">
                  {isClean
                    ? t('Sau khi sửa: không còn vấn đề nào', 'After the repair: no problems left')
                    : t(`Sau khi sửa: còn ${afterErrors} lỗi, ${afterWarns} cảnh báo`, `After the repair: ${afterErrors} errors and ${afterWarns} warnings left`)}
                </div>
                <div className="text-xs opacity-90">
                  {t(
                    `Ban đầu có ${problemsBefore} vấn đề, đã sửa ${report.changes.length} chỗ.`,
                    `${problemsBefore} problems at first, ${report.changes.length} repairs made.`,
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadZip(`${report.modId}_fixed.zip`, report.fixedFiles, report.binaryAssets)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-jade px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-jade/90"
              >
                <Download className="h-3.5 w-3.5" /> {t('Tải mod đã sửa (.zip)', 'Download repaired mod (.zip)')}
              </button>
              <button
                type="button"
                disabled={!report.editable}
                title={
                  report.editable
                    ? undefined
                    : t(
                        'Mod này không có pháp khí hoặc công pháp viết bằng khóa tiếng Anh để sửa.',
                        'This mod has no artifact or technique with English keys to edit.',
                      )
                }
                onClick={async () => {
                  const question = t('Mở mod này sẽ thay các vật phẩm đang soạn. Tiếp tục?', 'Opening this mod replaces the items you are working on. Continue?');
                  if (await confirmDialog(question)) loadFixedModIntoForge(report);
                }}
                className="disabled:opacity-40 inline-flex items-center gap-1.5 rounded-lg border border-ink/20 bg-paper-card px-3 py-2 text-xs font-semibold text-ink hover:bg-white"
              >
                <ArrowUpRight className="h-3.5 w-3.5" /> {t('Mở để sửa', 'Open in the forge')}
              </button>
            </div>
          </div>

          <IssueList issues={report.afterIssues} />

          {/* Changelog + File Diff Explorer */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="studio-card space-y-2 lg:col-span-5">
              <h3 className="text-sm font-bold text-ink">{t('Đã sửa', 'Repairs')} ({report.changes.length})</h3>
              <div className="max-h-[480px] space-y-1.5 overflow-auto pr-1">
                {report.changes.map((chg, idx) => (
                  <div
                    key={`${chg.file}-${idx}`}
                    className="rounded-lg border border-border-warm bg-paper p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-vermilion">{chg.file}</span>
                      <span className="rounded bg-ink/10 px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                        {pick(CATEGORY[chg.category])}
                      </span>
                    </div>
                    <p className="mt-1 text-ink">{chg.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <FileDiff className="h-4 w-4 text-vermilion" />
                  {t('File trong mod', 'Files in the mod')} ({fileList.length})
                </h3>
                <div className="flex rounded-lg border border-border-warm bg-paper p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('diff')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      viewMode === 'diff' ? 'bg-ink text-paper' : 'text-ink-muted'
                    }`}
                  >
                    {t('So sánh', 'Changes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('fixed')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      viewMode === 'fixed' ? 'bg-ink text-paper' : 'text-ink-muted'
                    }`}
                  >
                    {t('Nội dung', 'Content')}
                  </button>
                </div>
              </div>

              <div className="flex max-h-32 flex-wrap gap-1 overflow-auto">
                {fileList.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setSelectedFile(fp)}
                    className={`rounded px-2 py-1 font-mono text-[10px] ${
                      activeFile === fp
                        ? 'bg-vermilion font-semibold text-paper'
                        : 'bg-paper-muted text-ink-muted hover:text-ink'
                    }`}
                  >
                    {fp}
                  </button>
                ))}
              </div>

              {viewMode === 'fixed' ? (
                <pre className="max-h-[420px] overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] leading-relaxed text-[#f1eadc]">
                  {report.fixedFiles[activeFile] || t('(File này đã bị bỏ)', '(This file was removed)')}
                </pre>
              ) : (
                <div className="max-h-[420px] overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-2 font-mono text-[11px] leading-relaxed">
                  {diffLines.map((line, idx) => (
                    <div
                      key={idx}
                      className={`whitespace-pre px-2 ${
                        line.type === 'added'
                          ? 'bg-emerald-950/70 text-emerald-300'
                          : line.type === 'removed'
                            ? 'bg-rose-950/70 text-rose-300'
                            : 'text-[#d6cfc2]'
                      }`}
                    >
                      <span className="mr-2 select-none opacity-60">
                        {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                      </span>
                      {line.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

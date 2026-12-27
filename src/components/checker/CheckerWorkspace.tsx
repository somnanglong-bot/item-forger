import { useMemo, useState } from 'react';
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
import { exportBundleToZipBlob } from '@/core/generators/modGenerator';
import type { FixReport } from '@/core/types';

export function CheckerWorkspace() {
  const { loadFixedModIntoForge } = useForgeStore();

  const [zipBuffer, setZipBuffer] = useState<Uint8Array | null>(null);
  const [zipFilename, setZipFilename] = useState<string>('');
  const [validatorLog, setValidatorLog] = useState<string>('');
  const [report, setReport] = useState<FixReport | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>('main.js');
  const [viewMode, setViewMode] = useState<'fixed' | 'diff'>('diff');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleUploadZip = async (file: File | undefined) => {
    if (!file) return;
    setErrMsg(null);
    const buf = new Uint8Array(await file.arrayBuffer());
    setZipBuffer(buf);
    setZipFilename(file.name);
  };

  const handleLoadDemo = async () => {
    setBusy(true);
    setErrMsg(null);
    try {
      const demo = await createDemoBrokenMod();
      setZipBuffer(demo.zipBytes);
      setZipFilename('u_anh_ma_kiem_broken.zip');
      setValidatorLog(demo.validatorLog);
      const res = await analyzeAndFixModZip(demo.zipBytes, demo.validatorLog);
      setReport(res);
      setSelectedFile('main.js');
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRunFix = async () => {
    if (!zipBuffer) {
      setErrMsg('Vui lòng tải lên file mod .zip trước.');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await analyzeAndFixModZip(zipBuffer, validatorLog);
      setReport(res);
      const firstPath = Object.keys(res.fixedFiles)[0] || 'mod.yaml';
      setSelectedFile(res.fixedFiles['main.js'] ? 'main.js' : firstPath);
    } catch (err) {
      setErrMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadFixedZip = async () => {
    if (!report) return;
    const blob = await exportBundleToZipBlob(report.fixedFiles, report.binaryAssets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.modId}_fixed.zip`;
    a.click();
    URL.revokeObjectURL(url);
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

  return (
    <div className="space-y-5">
      {/* Input Card */}
      <section className="studio-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">Kiểm Tra & Tự Động Sửa Mod Có Sẵn</h2>
            <p className="text-xs text-ink-muted">
              Phân tích bằng AJV Schema + Acorn JS AST, tự động sửa lỗi <code>tuTienMods</code>, gỡ wrapper{' '}
              <code>items:</code>, đồng bộ <code>i18n/vi/</code> và xuất lại gói <code>.zip</code> hoàn chỉnh.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/60 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-gold/20"
          >
            <FlaskConical className="h-3.5 w-3.5 text-gold" />
            Tải Demo Mod Lỗi (u_anh_ma_kiem)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="field-label">1. Nhập file mod .zip</label>
            <label className="flex h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-warm bg-paper p-4 text-center text-xs hover:border-vermilion">
              <Upload className="h-6 w-6 text-vermilion" />
              {zipFilename ? (
                <span className="font-mono font-semibold text-ink">{zipFilename}</span>
              ) : (
                <span className="text-ink-muted">Nhấn để chọn file mod .zip từ máy</span>
              )}
              <input
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => handleUploadZip(e.target.files?.[0])}
              />
            </label>
          </div>

          <div>
            <label className="field-label">2. Dán kết quả trình kiểm tra của game (tùy chọn)</label>
            <textarea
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
            onClick={handleRunFix}
            disabled={busy || !zipBuffer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-vermilion px-4 py-2 text-xs font-semibold text-paper shadow-xs hover:bg-vermilion-dark disabled:opacity-40"
          >
            <ShieldCheck className="h-4 w-4" />
            {busy ? 'Đang phân tích & sửa...' : 'Phân Tích & Tự Sửa Toàn Bộ Mod'}
          </button>
        </div>
      </section>

      {/* Results */}
      {report && (
        <>
          {/* Post-Fix Self-Verification Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
              afterErrors === 0 && afterWarns === 0
                ? 'border-jade/50 bg-jade/10 text-jade'
                : 'border-vermilion/50 bg-vermilion/10 text-vermilion'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {afterErrors === 0 && afterWarns === 0 ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
              <div>
                <div className="text-sm font-bold">
                  Kiểm Tra Lại Sau Khi Sửa: {afterErrors} Lỗi · {afterWarns} Cảnh Báo{' '}
                  {afterErrors === 0 && afterWarns === 0 ? '— Sẵn Sàng Cài Vào Vạn Kiếp Tu Tiên!' : ''}
                </div>
                <div className="text-xs opacity-90">
                  Phát hiện {report.beforeIssues.length} vấn đề ban đầu · Đã áp dụng {report.changes.length} bản vá tự động.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadFixedZip}
                className="inline-flex items-center gap-1.5 rounded-lg bg-jade px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-jade/90"
              >
                <Download className="h-3.5 w-3.5" /> Tải Complete Fixed Mod (.zip)
              </button>
              <button
                type="button"
                onClick={() => loadFixedModIntoForge(report.parsedMeta, report.parsedItems)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-ink/20 bg-paper-card px-3 py-2 text-xs font-semibold text-ink hover:bg-white"
              >
                <ArrowUpRight className="h-3.5 w-3.5" /> Mở Trong Trình Luyện (Tab 1)
              </button>
            </div>
          </div>

          {/* Changelog + File Diff Explorer */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="studio-card space-y-2 lg:col-span-5">
              <h3 className="text-sm font-bold text-ink">Nhật Ký Bản Vá ({report.changes.length})</h3>
              <div className="max-h-[480px] space-y-1.5 overflow-auto pr-1">
                {report.changes.map((chg, idx) => (
                  <div
                    key={`${chg.file}-${idx}`}
                    className="rounded-lg border border-border-warm bg-paper p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-vermilion">{chg.file}</span>
                      <span className="rounded bg-ink/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                        {chg.category}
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
                  Trình Duyệt File Đã Sửa ({fileList.length})
                </h3>
                <div className="flex rounded-lg border border-border-warm bg-paper p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('diff')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      viewMode === 'diff' ? 'bg-ink text-paper' : 'text-ink-muted'
                    }`}
                  >
                    So Sánh (Diff)
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('fixed')}
                    className={`rounded-md px-2.5 py-1 font-semibold ${
                      viewMode === 'fixed' ? 'bg-ink text-paper' : 'text-ink-muted'
                    }`}
                  >
                    Nội Dung Đã Sửa
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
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
                  {report.fixedFiles[activeFile] || '(File đã bị gỡ bỏ trong bản sửa)'}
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

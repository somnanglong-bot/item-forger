import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Layers, Trash2, Upload } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import {
  EFFECT_PRESETS,
  computeUpgradeStages,
  getGradeInfo,
  sanitizeSlug,
} from '@/core/rules/gameRules';
import { buildSetFiles, exportBundleToZipBlob, generateModBundle } from '@/core/generators/modGenerator';
import { importItemsFromModZip } from '@/core/fixer/modFixer';
import type { SetPassiveStat, SkillEffectKind } from '@/core/types';
import { Tooltip } from '../ui/Tooltip';

const SET_PASSIVE_OPTIONS: Array<{ value: SetPassiveStat; label: string }> = [
  { value: 'divine_sense', label: 'divine_sense (Thần Thức)' },
  { value: 'comprehension', label: 'comprehension (Ngộ Tính)' },
  { value: 'constitution', label: 'constitution (Căn Cốt)' },
  { value: 'dao_heart', label: 'dao_heart (Đạo Tâm)' },
  { value: 'luck', label: 'luck (Khí Vận)' },
  { value: 'agility', label: 'agility (Thân Pháp)' },
  { value: 'max_hp', label: 'max_hp (Khí Huyết — dạng thập phân vd: 0.015)' },
];

export function SetBuilderWorkspace() {
  const {
    meta,
    items,
    setDraft,
    importedItems,
    updateSetDraft,
    toggleSetItem,
    addImportedItems,
    clearImportedItems,
  } = useForgeStore();

  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Build candidate pool from Tab 1 forged items + imported zips
  const candidates = useMemo(() => {
    const list: Array<{ fullId: string; name: string; grade: number; source: string }> = [];
    for (const it of items) {
      const stages = computeUpgradeStages(meta.id, it);
      stages.forEach((st, idx) => {
        list.push({
          fullId: st.fullId,
          name: idx === 0 ? it.name : `${it.name} +${idx}`,
          grade: st.grade,
          source: 'Lò Tab 1',
        });
      });
    }
    for (const imp of importedItems) {
      list.push({
        fullId: imp.fullId,
        name: imp.name,
        grade: imp.grade,
        source: imp.sourceZipName,
      });
    }
    return list;
  }, [items, meta.id, importedItems]);

  const lookupMap = useMemo(() => {
    const m = new Map<string, { grade: number; name: string }>();
    candidates.forEach((c) => m.set(c.fullId, { grade: c.grade, name: c.name }));
    return m;
  }, [candidates]);

  const builtSet = useMemo(
    () => buildSetFiles(meta, setDraft, lookupMap),
    [meta, setDraft, lookupMap],
  );

  const selectedGrades = setDraft.selectedItemIds
    .map((id) => lookupMap.get(id)?.grade)
    .filter((g): g is number => typeof g === 'number');
  const minSelectedGrade = selectedGrades.length > 0 ? Math.min(...selectedGrades) : 2;
  const grade1GuardActive = minSelectedGrade <= 1 && setDraft.twoPieceStat !== 'max_hp';

  const handleImportZips = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    let total = 0;
    for (const file of Array.from(fileList)) {
      const buf = await file.arrayBuffer();
      const extracted = await importItemsFromModZip(buf, file.name);
      addImportedItems(extracted);
      total += extracted.length;
    }
    setImportMsg(`Đã nhập ${total} vật phẩm từ ${fileList.length} file .zip.`);
  };

  const handleExportCombinedZip = async () => {
    const bundle = generateModBundle(meta, items, setDraft, importedItems);
    const blob = await exportBundleToZipBlob(bundle.files, bundle.binaryAssets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeSlug(meta.id, 'vi_du')}_with_set.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        {/* Import extra zips */}
        <section className="studio-card space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-ink">Gộp Mod .zip Khác (Tùy chọn)</h2>
              <p className="text-xs text-ink-muted">
                Dùng Mod id, tên và tác giả ở thanh trên cùng. Kết hợp vật phẩm từ Tab 1 hoặc nhập thêm từ các gói mod `.zip`.
              </p>
            </div>
            {importedItems.length > 0 && (
              <button
                type="button"
                onClick={clearImportedItems}
                className="inline-flex items-center gap-1 rounded border border-border-warm px-2 py-1 text-xs text-vermilion"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa đã nhập ({importedItems.length})
              </button>
            )}
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border-warm bg-paper p-4 text-xs font-semibold text-ink-muted hover:border-vermilion hover:text-vermilion">
            <Upload className="h-4 w-4" />
            Chọn một hoặc nhiều mod .zip để nhập vật phẩm vào danh sách bộ
            <input
              type="file"
              accept=".zip"
              multiple
              className="hidden"
              onChange={(e) => handleImportZips(e.target.files)}
            />
          </label>
          {importMsg && <p className="text-xs font-medium text-jade">{importMsg}</p>}
        </section>

        {/* Item Picker (2 to 5, Grade 8 excluded) */}
        <section className="studio-card space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">
              Chọn Vật Phẩm Trong Bộ ({setDraft.selectedItemIds.length}/5 — cần 2 đến 5 món)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {candidates.map((cand) => {
              const isGrade8 = cand.grade >= 8;
              const checked = setDraft.selectedItemIds.includes(cand.fullId);
              return (
                <button
                  key={cand.fullId}
                  type="button"
                  disabled={isGrade8 || (!checked && setDraft.selectedItemIds.length >= 5)}
                  onClick={() => toggleSetItem(cand.fullId)}
                  className={`flex items-start justify-between rounded-lg border p-2.5 text-left text-xs transition ${
                    isGrade8
                      ? 'cursor-not-allowed border-border-warm/60 bg-paper-muted/60 opacity-60'
                      : checked
                        ? 'border-vermilion bg-vermilion/10 font-semibold text-ink'
                        : 'border-border-warm bg-white hover:border-gold'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{cand.name}</div>
                    <div className="font-mono text-[10px] text-ink-muted">{cand.fullId}</div>
                    <div className="mt-0.5 text-[10px] text-ink-muted">
                      Bậc {cand.grade} ({getGradeInfo(cand.grade).viName}) · {cand.source}
                    </div>
                  </div>
                  {isGrade8 ? (
                    <span className="rounded bg-vermilion/15 px-1.5 py-0.5 text-[10px] font-bold text-vermilion">
                      Khóa Bậc 8
                    </span>
                  ) : (
                    <span
                      className={`mt-0.5 h-4 w-4 rounded border ${
                        checked ? 'border-vermilion bg-vermilion' : 'border-border-warm bg-white'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Set Metadata + 2-Piece Bonus + Full Set Combo */}
        <section className="studio-card space-y-3">
          <h2 className="border-b border-border-warm pb-2 text-base font-bold text-ink">Cấu Hình Bộ (bo.*)</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Set name (Tên bộ)</label>
              <input
                className="field-input"
                value={setDraft.name}
                onChange={(e) => updateSetDraft({ name: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Set id (a-z, 0-9, _)</label>
              <input
                className="field-input font-mono"
                value={setDraft.setId}
                onChange={(e) =>
                  updateSetDraft({ setId: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label">Description (Mô tả bộ)</label>
              <textarea
                rows={2}
                className="field-input"
                value={setDraft.description}
                onChange={(e) => updateSetDraft({ description: e.target.value })}
              />
            </div>
          </div>

          {/* 2 Items Passive Bonus */}
          <div className="rounded-lg border border-border-warm bg-paper p-3">
            <h3 className="mb-2 text-xs font-bold text-ink">Mốc 2 Món: Nội Tại Cộng Thêm</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Stat</label>
                <select
                  className="field-input"
                  value={setDraft.twoPieceStat}
                  onChange={(e) => updateSetDraft({ twoPieceStat: e.target.value as SetPassiveStat })}
                >
                  {SET_PASSIVE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">
                  Value (1, hoặc 0.01 cho max_hp)
                  <Tooltip text="Nếu bộ có vật phẩm bậc 1, chỉ số nhân vật bị quá đắt -> hệ thống tự chuyển sang max_hp khi xuất." />
                </label>
                <input
                  type="number"
                  step={setDraft.twoPieceStat === 'max_hp' ? '0.005' : '1'}
                  min="0"
                  className="field-input font-mono"
                  value={setDraft.twoPieceValue}
                  onChange={(e) => updateSetDraft({ twoPieceValue: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
            {grade1GuardActive && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-gold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Bộ chứa vật phẩm Bậc 1: <code>{setDraft.twoPieceStat}</code> quá đắt ở bậc 1 — YAML xuất ra tự dùng{' '}
                <code>max_hp</code> theo luật game.
              </p>
            )}
          </div>

          {/* Full Set Combo Skill */}
          <div className="rounded-lg border border-border-warm bg-paper p-3 space-y-2.5">
            <h3 className="text-xs font-bold text-ink">Đủ Bộ: Tuyệt Kỹ Hợp Kích (Combo Skill)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Skill name</label>
                <input
                  className="field-input"
                  value={setDraft.comboSkillName}
                  onChange={(e) => updateSetDraft({ comboSkillName: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">
                  skill_power (0.69–0.88)
                  <Tooltip text="Giới hạn chuẩn của chiêu hợp kích bộ: 0.69 đến 0.88." />
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.69"
                  max="0.88"
                  className="field-input font-mono"
                  value={setDraft.comboSkillPower}
                  onChange={(e) => updateSetDraft({ comboSkillPower: Number(e.target.value) || 0.7 })}
                />
              </div>
              <div>
                <label className="field-label">
                  Kích hoạt sau N chiêu (2–4)
                  <Tooltip text="Số chiêu thức của bộ cần thi triển để tích đủ tầng (momentum_stacks: 2 đến 4)." />
                </label>
                <input
                  type="number"
                  min="2"
                  max="4"
                  className="field-input font-mono"
                  value={setDraft.momentumStacks}
                  onChange={(e) => updateSetDraft({ momentumStacks: Math.min(4, Math.max(2, Number(e.target.value) || 3)) })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="field-label">Effect</label>
                <select
                  className="field-input"
                  value={setDraft.comboEffectKind}
                  onChange={(e) => updateSetDraft({ comboEffectKind: e.target.value as SkillEffectKind })}
                >
                  {EFFECT_PRESETS.filter((p) => p.kind !== 'detonate').map((p) => (
                    <option key={p.kind} value={p.kind}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">turns</label>
                <input
                  type="number"
                  min="1"
                  className="field-input font-mono"
                  value={setDraft.comboEffectTurns}
                  onChange={(e) => updateSetDraft({ comboEffectTurns: Math.max(1, Number(e.target.value) || 2) })}
                />
              </div>
              <div>
                <label className="field-label">ratio</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  className="field-input font-mono"
                  value={setDraft.comboEffectRatio}
                  onChange={(e) => updateSetDraft({ comboEffectRatio: Number(e.target.value) || 0.25 })}
                />
              </div>
              <div>
                <label className="field-label">chance</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  className="field-input font-mono"
                  value={setDraft.comboEffectChance}
                  onChange={(e) => updateSetDraft({ comboEffectChance: Math.min(1, Math.max(0, Number(e.target.value) || 0.6)) })}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Set YAML Preview & Combined Export */}
      <div className="space-y-4 lg:col-span-5">
        <div className="studio-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Layers className="h-4 w-4 text-vermilion" />
              Xem Trước Bộ (bo.*)
            </h3>
            <button
              type="button"
              disabled={!builtSet}
              onClick={handleExportCombinedZip}
              className="inline-flex items-center gap-1.5 rounded-md bg-vermilion px-3 py-1.5 text-xs font-semibold text-paper disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> Xuất Mod + Bộ (.zip)
            </button>
          </div>

          {!builtSet ? (
            <div className="rounded-lg border border-border-warm bg-paper p-6 text-center text-xs text-ink-muted">
              Hãy chọn từ <strong>2 đến 5 vật phẩm</strong> (không bao gồm Bậc 8) ở bên trái để sinh cấu hình bộ.
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <div className="mb-1 font-mono text-[11px] font-semibold text-vermilion">
                  {builtSet.contentPath}
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] text-[#f1eadc]">
                  {builtSet.contentYaml}
                </pre>
              </div>
              <div>
                <div className="mb-1 font-mono text-[11px] font-semibold text-jade">
                  {builtSet.i18nPath}
                </div>
                <pre className="max-h-40 overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] text-[#f1eadc]">
                  {builtSet.i18nYaml}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

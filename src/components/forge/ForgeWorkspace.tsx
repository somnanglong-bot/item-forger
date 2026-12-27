import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode,
  Image as ImageIcon,
  Plus,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import {
  EFFECT_PRESETS,
  ELEMENTS,
  FAMILIAR_KINDS,
  PASSIVE_SPECS,
  REALM_LABELS,
  TESTED_STAT_SPECS,
  WEAPON_KINDS,
  computePassiveBudget,
  computeUpgradeStages,
  getGradeInfo,
  sanitizeSlug,
} from '@/core/rules/gameRules';
import { exportBundleToZipBlob, generateModBundle } from '@/core/generators/modGenerator';
import { validateModFiles } from '@/core/validator/modValidator';
import { processUploadedIcon } from '@/core/media/webpOptimizer';
import type {
  DetonateStatus,
  ElementKind,
  FamiliarKind,
  ItemCategory,
  SkillEffectKind,
  SkillScope,
  SkillType,
  WeaponKind,
} from '@/core/types';
import { Tooltip } from '../ui/Tooltip';
import { MeridianGrid } from './MeridianGrid';

export function ForgeWorkspace() {
  const {
    meta,
    items,
    selectedUid,
    setDraft,
    importedItems,
    selectItem,
    addItem,
    duplicateItem,
    deleteItem,
    updateItem,
    autoScaleSelectedPassives,
  } = useForgeStore();

  const item = items.find((x) => x.uid === selectedUid) || items[0];
  const [previewPath, setPreviewPath] = useState<string>('mod.yaml');
  const [copied, setCopied] = useState(false);
  const [iconError, setIconError] = useState<string | null>(null);
  const [autoOptimizeIcon, setAutoOptimizeIcon] = useState(true);

  const gradeInfo = getGradeInfo(item.grade);
  const budget = useMemo(() => computePassiveBudget(item), [item]);
  const stages = useMemo(() => computeUpgradeStages(meta.id, item), [meta.id, item]);
  const bundle = useMemo(
    () => generateModBundle(meta, items, setDraft, importedItems),
    [meta, items, setDraft, importedItems],
  );
  const liveIssues = useMemo(() => validateModFiles(bundle.files), [bundle.files]);

  const filePaths = Object.keys(bundle.files);
  const activePreviewPath = filePaths.includes(previewPath) ? previewPath : filePaths[0] || 'mod.yaml';
  const activePreviewText = bundle.files[activePreviewPath] || '';

  const handleCopyPreview = async () => {
    await navigator.clipboard.writeText(activePreviewText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleExportZip = async () => {
    const blob = await exportBundleToZipBlob(bundle.files, bundle.binaryAssets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeSlug(meta.id, 'vi_du')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleIconFile = async (file: File | undefined) => {
    if (!file) return;
    setIconError(null);
    try {
      const processed = await processUploadedIcon(file, autoOptimizeIcon);
      updateItem(item.uid, (prev) => ({ ...prev, icon: processed }));
    } catch (err) {
      setIconError((err as Error).message);
    }
  };

  const handleFamiliarChange = (nextFam: FamiliarKind) => {
    updateItem(item.uid, (prev) => {
      let nextTags = prev.tags;
      if (nextFam === 'soul') {
        const list = prev.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        if (!list.includes('familiar')) list.push('familiar');
        if (!list.includes('ghost')) list.push('ghost');
        nextTags = list.join(', ');
      }
      return { ...prev, familiarKind: nextFam, tags: nextTags };
    });
  };

  const handleEffectKindChange = (kind: SkillEffectKind) => {
    const preset = EFFECT_PRESETS.find((p) => p.kind === kind);
    updateItem(item.uid, (prev) => ({
      ...prev,
      skill: {
        ...prev.skill,
        effectKind: kind,
        effectTurns: preset ? preset.turns : prev.skill.effectTurns,
        effectRatio: preset ? preset.ratio : prev.skill.effectRatio,
        effectChance: preset ? preset.chance : prev.skill.effectChance,
      },
    }));
  };

  const errorCount = liveIssues.filter((i) => i.severity === 'error').length;
  const warnCount = liveIssues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT COLUMN: Item List + Form */}
      <div className="space-y-4 lg:col-span-7">
        {/* Multi-item switcher */}
        <div className="studio-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">Danh Sách Vật Phẩm ({items.length})</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm Vật Phẩm
              </button>
              <button
                type="button"
                onClick={() => duplicateItem(item.uid)}
                className="inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <Copy className="h-3.5 w-3.5" /> Nhân Bản
              </button>
              <button
                type="button"
                disabled={items.length <= 1}
                onClick={() => deleteItem(item.uid)}
                className="inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-vermilion disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {items.map((it) => {
              const selected = it.uid === item.uid;
              const g = getGradeInfo(it.grade);
              return (
                <button
                  key={it.uid}
                  type="button"
                  onClick={() => selectItem(it.uid)}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    selected
                      ? 'border-vermilion bg-vermilion/10 font-semibold text-ink'
                      : 'border-border-warm bg-white text-ink-muted hover:border-gold'
                  }`}
                >
                  <div>{it.name || it.slug}</div>
                  <div className="font-mono text-[10px] text-ink-muted">
                    Bậc {it.grade} ({g.viName}) · {it.type === 'artifact' ? 'Pháp Khí' : 'Công Pháp'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Core Item Metadata */}
        <section className="studio-card space-y-3">
          <div className="flex items-center justify-between border-b border-border-warm pb-2">
            <h2 className="text-base font-bold text-ink">Thông Tin Cơ Bản</h2>
            <span className="rounded-full bg-paper-muted px-2.5 py-0.5 font-mono text-[11px] font-semibold text-vermilion">
              item.{sanitizeSlug(meta.id, 'vi_du')}_{sanitizeSlug(item.slug, 'vat_pham')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">
                Type (Loại)
                <Tooltip text="artifact = Pháp khí / bảo vật (phap_khi). technique = Công pháp / chiến kỹ (cong_phap)." />
              </label>
              <select
                className="field-input"
                value={item.type}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, type: e.target.value as ItemCategory }))}
              >
                <option value="artifact">artifact (Pháp Khí / phap_khi)</option>
                <option value="technique">technique (Công Pháp / cong_phap)</option>
              </select>
            </div>

            <div>
              <label className="field-label">
                Id (a-z, 0-9, _)
                <Tooltip text="ID riêng của vật phẩm. ID đầy đủ là item.<mod_id>_<id>." />
              </label>
              <input
                className="field-input font-mono"
                value={item.slug}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                  }))
                }
              />
            </div>

            <div>
              <label className="field-label">Name (Tên hiển thị)</label>
              <input
                className="field-input"
                value={item.name}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, name: e.target.value }))}
              />
            </div>

            <div>
              <label className="field-label">
                Hint (Gợi ý / goi_y)
                <Tooltip text="Một dòng gợi ý ngắn hiển thị trong đồ giám trước khi mở khóa." />
              </label>
              <input
                className="field-input"
                value={item.hint}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, hint: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="field-label">Description (Mô tả)</label>
              <textarea
                rows={2}
                className="field-input"
                value={item.description}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, description: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="field-label">
                Grade (1–8)
                <Tooltip text="Phẩm cấp từ 1 (Phàm) tới 8 (Nghịch Thiên). Bậc 8 không thể vào bộ (set)." />
              </label>
              <select
                className="field-input"
                value={item.grade}
                onChange={(e) => {
                  const g = Number(e.target.value);
                  const gi = getGradeInfo(g);
                  updateItem(item.uid, (p) => ({
                    ...p,
                    grade: g,
                    realm: p.autoBalance ? gi.realm : g === 1 ? 0 : p.realm,
                    price: p.autoBalance ? gi.priceBase : p.price,
                  }));
                }}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((g) => (
                  <option key={g} value={g}>
                    {g} — {getGradeInfo(g).viName}
                  </option>
                ))}
              </select>
              {item.grade === 8 && (
                <p className="mt-0.5 text-[10px] font-medium text-vermilion">Bậc 8 không thể ghép bộ.</p>
              )}
            </div>

            <div>
              <label className="field-label">
                Realm (0–5)
                <Tooltip text="Cảnh giới yêu cầu: 0 Phàm Nhân ... 5 Hóa Thần. Bậc 1 bắt buộc là 0." />
              </label>
              <select
                className="field-input"
                value={item.grade === 1 ? 0 : item.realm}
                disabled={item.grade === 1 || item.autoBalance}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, realm: Number(e.target.value) }))}
              >
                {Object.entries(REALM_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Element (Ngũ Hành)</label>
              <select
                className="field-input"
                value={item.element}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, element: e.target.value as ElementKind }))}
              >
                {ELEMENTS.map((el) => (
                  <option key={el.value} value={el.value}>
                    {el.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">
                Price (Linh Thạch)
                <Tooltip text="Giá mua bằng linh thạch. Mỗi bậc nâng cấp cộng thêm khoản này." />
              </label>
              <input
                type="number"
                min={0}
                className="field-input font-mono"
                value={item.price}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, price: Math.max(0, Number(e.target.value) || 0) }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="field-label">
                Tag (cách nhau dấu phẩy)
                <Tooltip text="Nhãn để hiệu ứng khác nhận diện (vd: sword, body, familiar, ghost)." />
              </label>
              <input
                className="field-input font-mono text-xs"
                value={item.tags}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, tags: e.target.value }))}
                placeholder="artifact, sword"
              />
            </div>

            <div>
              <label className="field-label">
                Weapon kind (Pháp khí)
                <Tooltip text="Chỉ dành cho artifact. Gắn đặc tính chiến đấu chung của loại binh khí vào chiêu thức." />
              </label>
              <select
                className="field-input"
                disabled={item.type !== 'artifact'}
                value={item.type === 'artifact' ? item.weaponKind : ''}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({ ...p, weaponKind: e.target.value as WeaponKind }))
                }
              >
                {WEAPON_KINDS.map((wk) => (
                  <option key={wk.value} value={wk.value}>
                    {wk.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">
                Familiar control (Ngự lực)
                <Tooltip text="Giảm chi phí ngự lực của một loại linh sủng. Luyện Hồn Quyết dùng soul (−20%) kèm tag familiar, ghost." />
              </label>
              <select
                className="field-input"
                value={item.familiarKind}
                onChange={(e) => handleFamiliarChange(e.target.value as FamiliarKind)}
              >
                {FAMILIAR_KINDS.map((fk) => (
                  <option key={fk.value} value={fk.value}>
                    {fk.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Meridian Shape */}
          <div className="pt-1">
            <label className="field-label">
              Shape (Lưới Kinh Mạch)
              <Tooltip text="Nhấn ô trên lưới 5x5 hoặc chọn mẫu nhanh để tạo hình chiếm chỗ kinh mạch." />
            </label>
            <MeridianGrid
              shape={item.shape}
              onChange={(nextShape) => updateItem(item.uid, (p) => ({ ...p, shape: nextShape }))}
            />
          </div>

          {/* Icon Upload + Auto WebP 128x128 <= 70kB */}
          <div className="rounded-lg border border-border-warm bg-paper p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="field-label mb-0">
                <ImageIcon className="h-3.5 w-3.5 text-gold" />
                Icon (.webp / .png, tối đa 1 MB — khuyến nghị 128×128 ≤ 70 kB)
              </label>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <input
                  type="checkbox"
                  checked={autoOptimizeIcon}
                  onChange={(e) => setAutoOptimizeIcon(e.target.checked)}
                />
                Tự nén về 128×128 RGBA WebP ≤ 70 kB
              </label>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/webp,image/png"
                onChange={(e) => handleIconFile(e.target.files?.[0])}
                className="text-xs file:mr-2 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-paper"
              />
              {item.icon && (
                <div className="flex items-center gap-2 rounded-md border border-border-warm bg-white px-2.5 py-1.5">
                  <img
                    src={item.icon.dataUrl}
                    alt={item.name}
                    className="h-10 w-10 rounded border border-border-warm bg-paper object-contain"
                  />
                  <div className="text-[11px]">
                    <div className="font-mono font-semibold text-ink">{item.icon.filename}</div>
                    <div
                      className={
                        item.icon.sizeBytes <= 70 * 1024
                          ? 'font-semibold text-jade'
                          : 'font-semibold text-gold'
                      }
                    >
                      {(item.icon.sizeBytes / 1024).toFixed(1)} kB{' '}
                      {item.icon.optimized ? '· Đã tối ưu 128×128' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateItem(item.uid, (p) => ({ ...p, icon: null }))}
                    className="ml-1 text-xs text-vermilion hover:underline"
                  >
                    Gỡ
                  </button>
                </div>
              )}
              {iconError && <p className="text-xs text-vermilion">{iconError}</p>}
            </div>
          </div>
        </section>

        {/* Passives + Tested Stats + Shared Budget Meter */}
        <section className="studio-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm pb-2">
            <div>
              <h2 className="text-base font-bold text-ink">Nội Tại (Passives) & Thuộc Tính (tested_stat)</h2>
              <p className="text-[11px] text-ink-muted">
                Ngân sách chung theo bậc {item.grade} ({gradeInfo.viName}, hệ số ×{gradeInfo.passiveScale}).
              </p>
            </div>
            {budget.isOverBudget && (
              <button
                type="button"
                onClick={autoScaleSelectedPassives}
                className="inline-flex items-center gap-1 rounded-md bg-vermilion px-2.5 py-1.5 text-xs font-semibold text-paper hover:bg-vermilion-dark"
              >
                <Scale className="h-3.5 w-3.5" /> Auto-Scale về 98%
              </button>
            )}
          </div>

          {/* Shared Budget Progress Bar */}
          <div className="rounded-lg border border-border-warm bg-paper p-2.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                Ngân Sách Nội Tại Đã Dùng: {(budget.usedFraction * 100).toFixed(1)}%
              </span>
              <span className={budget.isOverBudget ? 'font-bold text-vermilion' : 'font-semibold text-jade'}>
                {budget.isOverBudget ? 'Vượt trần validator!' : 'Hợp lệ'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-border-warm/60">
              <div
                className={`h-full transition-all ${budget.isOverBudget ? 'bg-vermilion' : 'bg-jade'}`}
                style={{ width: `${Math.min(100, budget.usedFraction * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-muted">
              <span>Passives: {(budget.passiveFraction * 100).toFixed(0)}%</span>
              <span>
                tested_stat: {budget.testedStatPoints}/{budget.testedStatMax} điểm ({(budget.testedStatFraction * 100).toFixed(0)}%)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="field-label">
                spiritual_power (Linh Lực / lượt)
                <Tooltip text="Linh lực sinh ra mỗi lượt. Công pháp bậc 1 gốc thường dùng 0.5." />
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                className="field-input font-mono"
                value={item.spiritualPower}
                placeholder="0.5"
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, spiritualPower: e.target.value }))}
              />
            </div>

            {PASSIVE_SPECS.map((spec) => {
              const scaledMax = (spec.grade1Max * gradeInfo.passiveScale).toFixed(3).replace(/\.?0+$/, '');
              return (
                <div key={spec.key}>
                  <label className="field-label">
                    {spec.label}
                    <Tooltip text={spec.tooltip} />
                  </label>
                  <input
                    type="number"
                    step={spec.step}
                    min="0"
                    className="field-input font-mono"
                    value={item.passives[spec.key]}
                    placeholder={`vd: ${spec.placeholder} (max ~${scaledMax})`}
                    onChange={(e) =>
                      updateItem(item.uid, (p) => ({
                        ...p,
                        passives: { ...p.passives, [spec.key]: e.target.value },
                      }))
                    }
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-2">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
              Character Stats (tested_stat — số nguyên)
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {TESTED_STAT_SPECS.map((spec) => (
                <div key={spec.key}>
                  <label className="field-label">
                    {spec.viLabel}
                    <Tooltip text={spec.tooltip} />
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    className="field-input font-mono"
                    value={item.testedStats[spec.key]}
                    placeholder={`0..${budget.testedStatMax}`}
                    onChange={(e) =>
                      updateItem(item.uid, (p) => ({
                        ...p,
                        testedStats: { ...p.testedStats, [spec.key]: e.target.value },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <label className="field-label">
              More keys (YAML nâng cao — ghép vào cấp cao nhất của vật phẩm)
              <Tooltip text="Dán các trường YAML đặc biệt mà form chưa có (vd: across_lives: true, school_passive: array_mastery). Không lặp lại key form đã sinh." />
            </label>
            <textarea
              rows={2}
              className="field-input font-mono text-xs"
              value={item.moreKeysYaml}
              placeholder="across_lives: true"
              onChange={(e) => updateItem(item.uid, (p) => ({ ...p, moreKeysYaml: e.target.value }))}
            />
          </div>
        </section>

        {/* Battle Skill */}
        <section className="studio-card space-y-3">
          <div className="border-b border-border-warm pb-2">
            <h2 className="text-base font-bold text-ink">Chiêu Thức Chiến Đấu (Battle Skill)</h2>
            <p className="text-[11px] text-ink-muted">Để trống tên chiêu nếu vật phẩm chỉ cộng nội tại.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="field-label">Skill name (Tên chiêu)</label>
              <input
                className="field-input"
                value={item.skill.name}
                placeholder="Thanh Phong Trảm"
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({ ...p, skill: { ...p.skill, name: e.target.value } }))
                }
              />
            </div>

            <div>
              <label className="field-label">Skill type (Loại chiêu)</label>
              <select
                className="field-input"
                value={item.skill.skill_type}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    skill: { ...p.skill, skill_type: e.target.value as SkillType },
                  }))
                }
              >
                <option value="attack">attack (Công kích)</option>
                <option value="defense">defense (Phòng thủ)</option>
                <option value="healing">healing (Hồi phục)</option>
                <option value="crowd_control">crowd_control (Khống chế)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className="field-label">
                skill_power
                <Tooltip text={`Hệ số uy lực. Bậc ${item.grade}: chuẩn ${gradeInfo.skillPowerBase}, tối đa ~${gradeInfo.skillPowerMax}.`} />
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                className="field-input font-mono"
                value={item.skill.skill_power}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    skill: { ...p.skill, skill_power: Number(e.target.value) || 0 },
                  }))
                }
              />
            </div>

            <div>
              <label className="field-label">
                fee (Linh lực)
                <Tooltip text={`Bậc ${item.grade}: khuyến nghị ${gradeInfo.feeMin}–${gradeInfo.feeMax}.`} />
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                className="field-input font-mono"
                value={item.skill.fee}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    skill: { ...p.skill, fee: Number(e.target.value) || 0 },
                  }))
                }
              />
            </div>

            <div>
              <label className="field-label">cooldown (Lượt)</label>
              <input
                type="number"
                min="0"
                className="field-input font-mono"
                value={item.skill.cooldown}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    skill: { ...p.skill, cooldown: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
              />
            </div>

            <div>
              <label className="field-label">
                Burn ma niệm
                <Tooltip text="Đốt ma niệm khi thi triển chiêu (vd: công pháp băng bậc 3 dùng 10). Để trống nếu không." />
              </label>
              <input
                type="number"
                min="0"
                className="field-input font-mono"
                value={item.skill.burn}
                placeholder="10"
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({ ...p, skill: { ...p.skill, burn: e.target.value } }))
                }
              />
            </div>

            <div>
              <label className="field-label">Targets (scope)</label>
              <select
                className="field-input"
                value={item.skill.scope}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    skill: { ...p.skill, scope: e.target.value as SkillScope },
                  }))
                }
              >
                <option value="">Đơn mục tiêu (mặc định)</option>
                <option value="spread">spread (Lan mục tiêu khác)</option>
                <option value="all">all (Toàn bộ địch)</option>
                <option value="self">self (Bản thân)</option>
                <option value="allies">allies (Toàn đồng minh)</option>
                <option value="weakest">weakest (Đồng minh yếu nhất)</option>
              </select>
            </div>
          </div>

          {/* Skill Effect */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-border-warm bg-paper p-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="field-label">
                Effect kind (Hiệu ứng phụ)
                <Tooltip text="Chọn hiệu ứng sẽ tự điền turns, ratio và chance tiêu chuẩn." />
              </label>
              <select
                className="field-input"
                value={item.skill.effectKind}
                onChange={(e) => handleEffectKindChange(e.target.value as SkillEffectKind)}
              >
                {EFFECT_PRESETS.map((eff) => (
                  <option key={eff.kind} value={eff.kind}>
                    {eff.label}
                  </option>
                ))}
              </select>
            </div>

            {item.skill.effectKind === 'detonate' && (
              <div className="sm:col-span-2">
                <label className="field-label">detonate which status</label>
                <select
                  className="field-input"
                  value={item.skill.detonateStatus}
                  onChange={(e) =>
                    updateItem(item.uid, (p) => ({
                      ...p,
                      skill: { ...p.skill, detonateStatus: e.target.value as DetonateStatus },
                    }))
                  }
                >
                  {(['bleed', 'burn', 'chill', 'poison', 'decay', 'sunder'] as DetonateStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {item.skill.effectKind && (
              <>
                <div>
                  <label className="field-label">turns</label>
                  <input
                    type="number"
                    min="1"
                    className="field-input font-mono"
                    value={item.skill.effectTurns}
                    onChange={(e) =>
                      updateItem(item.uid, (p) => ({
                        ...p,
                        skill: { ...p.skill, effectTurns: Math.max(1, Number(e.target.value) || 1) },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="field-label">ratio (0.3 = 30%)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    className="field-input font-mono"
                    value={item.skill.effectRatio}
                    onChange={(e) =>
                      updateItem(item.uid, (p) => ({
                        ...p,
                        skill: { ...p.skill, effectRatio: Number(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="field-label">chance (0–1)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    className="field-input font-mono"
                    value={item.skill.effectChance}
                    onChange={(e) =>
                      updateItem(item.uid, (p) => ({
                        ...p,
                        skill: { ...p.skill, effectChance: Math.min(1, Math.max(0, Number(e.target.value) || 0)) },
                      }))
                    }
                  />
                </div>
              </>
            )}
          </div>
        </section>

        {/* Upgrade & Recipe Settings */}
        <section className="studio-card space-y-3">
          <h2 className="border-b border-border-warm pb-2 text-base font-bold text-ink">
            Nâng Bậc (Upgrades) & Đồ Phổ Chế Tạo
          </h2>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={item.autoBalance}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, autoBalance: e.target.checked }))}
              />
              Auto-balance to game rules
              <Tooltip text="Tự động cân bằng realm, price, fee, skill_power và passives theo giới hạn validator từng bậc." />
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={item.includeRecipe}
                onChange={(e) => updateItem(item.uid, (p) => ({ ...p, includeRecipe: e.target.checked }))}
              />
              Sinh kèm công thức chế tạo (dp.*)
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">
                Upgrades (0–{Math.max(0, 8 - item.grade)})
                <Tooltip text="Số bậc nâng cấp sinh thêm (_t2, _t3...). 7 lần nâng tạo tổng cộng 8 giai đoạn." />
              </label>
              <input
                type="number"
                min="0"
                max={Math.max(0, 8 - item.grade)}
                className="field-input font-mono"
                value={item.upgrades}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({
                    ...p,
                    upgrades: Math.min(Math.max(0, 8 - p.grade), Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
              />
            </div>

            <div>
              <label className="field-label">
                Stat multiplier / upgrade
                <Tooltip text="Chỉ dùng khi tắt Auto-balance. Nhân uy lực & nội tại theo mỗi bậc nâng." />
              </label>
              <input
                type="number"
                step="0.05"
                min="1"
                disabled={item.autoBalance}
                className="field-input font-mono disabled:bg-paper-muted"
                value={item.statMultiplier}
                onChange={(e) =>
                  updateItem(item.uid, (p) => ({ ...p, statMultiplier: Number(e.target.value) || 1.15 }))
                }
              />
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Live Validation, Stages Table & YAML Preview */}
      <div className="space-y-4 lg:col-span-5">
        {/* Live Schema Status */}
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold ${
            errorCount === 0 && warnCount === 0
              ? 'border-jade/40 bg-jade/10 text-jade'
              : 'border-vermilion/40 bg-vermilion/10 text-vermilion'
          }`}
        >
          <div className="flex items-center gap-2">
            {errorCount === 0 && warnCount === 0 ? (
              <Sparkles className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            <span>
              Kiểm Tra Schema Trực Tiếp: {errorCount} Lỗi · {warnCount} Cảnh Báo
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportZip}
            className="inline-flex items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-[11px] font-semibold text-paper hover:bg-ink/85"
          >
            <Download className="h-3 w-3" /> Tải .zip
          </button>
        </div>

        {/* Upgrade Stages Table */}
        <div className="studio-card">
          <h3 className="mb-2 text-sm font-bold text-ink">Bảng Giai Đoạn Nâng Bậc ({stages.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-warm text-[11px] text-ink-muted">
                  <th className="py-1.5 pr-2">Phẩm</th>
                  <th className="py-1.5 pr-2">Realm</th>
                  <th className="py-1.5 pr-2">Giá</th>
                  <th className="py-1.5 pr-2">Uy Lực</th>
                  <th className="py-1.5">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/50 font-mono text-[11px]">
                {stages.map((st) => (
                  <tr key={st.fullId}>
                    <td className="py-1.5 pr-2 font-sans font-medium">{st.gradeLabel}</td>
                    <td className="py-1.5 pr-2">{st.realm}</td>
                    <td className="py-1.5 pr-2">{st.price}</td>
                    <td className="py-1.5 pr-2">{st.skillPower ?? '—'}</td>
                    <td className="py-1.5">{st.fee ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live YAML/JS Explorer */}
        <div className="studio-card flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <FileCode className="h-4 w-4 text-vermilion" />
              Xem Trước File Sinh Ra ({filePaths.length})
            </h3>
            <button
              type="button"
              onClick={handleCopyPreview}
              className="inline-flex items-center gap-1 rounded border border-border-warm bg-paper px-2 py-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
            >
              {copied ? <Check className="h-3 w-3 text-jade" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Đã chép' : 'Copy'}
            </button>
          </div>

          <div className="mb-2 flex flex-wrap gap-1">
            {filePaths.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreviewPath(p)}
                className={`rounded px-2 py-1 font-mono text-[10px] transition ${
                  activePreviewPath === p
                    ? 'bg-ink font-semibold text-paper'
                    : 'bg-paper-muted text-ink-muted hover:text-ink'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] leading-relaxed text-[#f1eadc]">
            {activePreviewText}
          </pre>
        </div>
      </div>
    </div>
  );
}

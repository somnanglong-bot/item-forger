import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Layers, Trash2, Upload } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { type Text, pick, t } from '@/core/i18n';
import { downloadZip } from '@/core/download';
import { SET_SKILL_BONUS, getGradeInfo, readSkillShape, sanitizeSlug, skillPowerRange } from '@/core/rules/gameRules';
import { COMBO_SPECIAL_KEYS, controlChanceSpan } from '@/core/rules/skillRules';
import {
  FALLBACK_SET_HP,
  buildSetFiles,
  comboSkill,
  generateModBundle,
  listSetCandidates,
  resolveSetMembers,
} from '@/core/generators/modGenerator';
import { importItemsFromModZip } from '@/core/fixer/modFixer';
import { validateModFiles } from '@/core/validator/modValidator';
import type { SetPassiveStat, SkillScope, SkillType } from '@/core/types';
import { EffectList, SpecialRules, fitToType } from '../forge/RuleEditors';
import { CorrectionList } from '../ui/CorrectionList';
import { Field } from '../ui/Field';
import { IssueList } from '../ui/IssueList';
import { NumberInput } from '../ui/NumberInput';

const SET_PASSIVE_OPTIONS: Array<{ value: SetPassiveStat; label: Text }> = [
  { value: 'divine_sense', label: { vi: 'divine_sense (Thần Thức)', en: 'divine_sense' } },
  { value: 'comprehension', label: { vi: 'comprehension (Ngộ Tính)', en: 'comprehension' } },
  { value: 'constitution', label: { vi: 'constitution (Căn Cốt)', en: 'constitution' } },
  { value: 'dao_heart', label: { vi: 'dao_heart (Đạo Tâm)', en: 'dao_heart' } },
  { value: 'luck', label: { vi: 'luck (Khí Vận)', en: 'luck' } },
  { value: 'agility', label: { vi: 'agility (Thân Pháp)', en: 'agility' } },
  { value: 'max_hp', label: { vi: 'max_hp (Khí Huyết)', en: 'max_hp' } },
];

export function SetBuilderWorkspace() {
  const {
    lang,
    meta,
    items,
    setDraft,
    importedItems,
    carried,
    updateSetDraft,
    toggleSetItem,
    addImportedItems,
    clearImportedItems,
  } = useForgeStore();

  const [importResult, setImportResult] = useState<{ ok: boolean; text: string } | null>(null);

  const candidates = useMemo(() => listSetCandidates(meta, items, importedItems), [meta, items, importedItems]);
  const members = useMemo(() => resolveSetMembers(setDraft, candidates), [setDraft, candidates]);
  const builtSet = useMemo(() => buildSetFiles(meta, setDraft, members), [meta, setDraft, members, lang]);
  const bundle = useMemo(
    () => generateModBundle(meta, items, setDraft, importedItems, carried),
    [meta, items, setDraft, importedItems, carried, lang],
  );
  const issues = useMemo(
    () => (builtSet ? validateModFiles(bundle.files).filter((i) => i.severity !== 'info') : []),
    [builtSet, bundle],
  );

  const usable = members.filter((m) => m.grade < 8);
  const useFallback =
    usable.length > 0 && Math.min(...usable.map((m) => m.grade)) <= 1 && setDraft.twoPieceStat !== 'max_hp';
  const comboRange = skillPowerRange({ ...readSkillShape(comboSkill(setDraft)), cooldown: 0 });
  const helpsAllies = ['defense', 'healing'].includes(setDraft.comboType);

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

        <section className="studio-card space-y-3">
          <h2 className="border-b border-border-warm pb-2 text-base font-bold text-ink">{t('Bộ', 'Set')}</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('Tên bộ', 'Set name')}>
              <input className="field-input" value={setDraft.name} onChange={(e) => updateSetDraft({ name: e.target.value })} />
            </Field>
            <Field label={t('Id bộ (a-z, 0-9, _)', 'Set id (a-z, 0-9, _)')}>
              <input
                className="field-input font-mono"
                value={setDraft.setId}
                onChange={(e) => updateSetDraft({ setId: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
              />
            </Field>
            <Field className="sm:col-span-2" label={t('Mô tả', 'Description')}>
              <textarea
                rows={2}
                className="field-input"
                value={setDraft.description}
                onChange={(e) => updateSetDraft({ description: e.target.value })}
              />
            </Field>
          </div>

          <div className="rounded-lg border border-border-warm bg-paper p-3">
            <h3 className="mb-2 text-xs font-bold text-ink">{t('2 món: cộng nội tại', '2 items: passive bonus')}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t('Chỉ số', 'Stat')}>
                <select
                  className="field-input"
                  value={setDraft.twoPieceStat}
                  onChange={(e) => {
                    const twoPieceStat = e.target.value as SetPassiveStat;
                    const isHp = twoPieceStat === 'max_hp';
                    const wasHp = setDraft.twoPieceStat === 'max_hp';
                    updateSetDraft({
                      twoPieceStat,
                      ...(isHp !== wasHp ? { twoPieceValue: isHp ? FALLBACK_SET_HP : 1 } : {}),
                    });
                  }}
                >
                  {SET_PASSIVE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {pick(opt.label)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label={t('Giá trị (1, hoặc 0.01 cho max_hp)', 'Value (1, or 0.01 for max_hp)')}
                tip={t('Đặt 0 nếu không muốn cộng nội tại.', 'Set 0 for no passive bonus.')}
                bad={useFallback}
                hint={
                  useFallback
                    ? t(
                        `Chỉ số quá đắt ở bậc 1: xuất ra max_hp ${FALLBACK_SET_HP}`,
                        `Too costly at grade 1: max_hp ${FALLBACK_SET_HP} is used instead`,
                      )
                    : null
                }
              >
                <NumberInput
                  step={setDraft.twoPieceStat === 'max_hp' ? 0.005 : 1}
                  value={setDraft.twoPieceValue}
                  onChange={(twoPieceValue) => updateSetDraft({ twoPieceValue })}
                />
              </Field>
              {usable.length >= 4 && (
                <Field
                  className="sm:col-span-2"
                  label={t(`Mốc 3 đến ${usable.length - 1} món: max_hp`, `3 to ${usable.length - 1} items: max_hp`)}
                  tip={t(
                    'Game cần đủ mọi mốc từ 2 món tới đủ bộ, nên các mốc giữa có thêm một chút max_hp. Đặt 0 để bỏ trống.',
                    'The game needs every step from 2 items to the full set, so the steps between get a little max_hp. Set 0 to leave them empty.',
                  )}
                >
                  <NumberInput step={0.005} value={setDraft.middleTierHp} onChange={(middleTierHp) => updateSetDraft({ middleTierHp })} />
                </Field>
              )}
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg border border-border-warm bg-paper p-3">
            <h3 className="text-xs font-bold text-ink">{t('Đủ bộ: chiêu hợp kích', 'Full set: combo skill')}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label={t('Tên chiêu', 'Skill name')} hint={t('để trống nếu không có', 'leave blank for none')}>
                <input
                  className="field-input"
                  value={setDraft.comboSkillName}
                  onChange={(e) => updateSetDraft({ comboSkillName: e.target.value })}
                />
              </Field>
              <Field
                label="skill_power"
                tip={t('Khoảng hợp lệ thay đổi theo hiệu ứng bên dưới.', 'The accepted range changes with the effect below.')}
                bad={setDraft.comboSkillPower > comboRange.max || setDraft.comboSkillPower < comboRange.min}
                hint={t(`${comboRange.min} đến ${comboRange.max}`, `${comboRange.min} to ${comboRange.max}`)}
              >
                <NumberInput step={0.01} value={setDraft.comboSkillPower} onChange={(comboSkillPower) => updateSetDraft({ comboSkillPower })} />
              </Field>
              <Field
                label={t('Kích hoạt sau số chiêu của bộ', 'Fires after this many set skills')}
                hint={t('2 đến 4', '2 to 4')}
              >
                <NumberInput
                  min={2}
                  max={4}
                  value={setDraft.momentumStacks}
                  onChange={(n) => updateSetDraft({ momentumStacks: Math.round(n) })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label={t('Loại chiêu', 'Skill type')}>
                <select
                  className="field-input"
                  value={setDraft.comboType}
                  onChange={(e) => {
                    const comboType = e.target.value as SkillType;
                    const fitted = fitToType(setDraft.comboEffects, setDraft.comboSpecial, comboType);
                    updateSetDraft({ comboType, comboScope: '', comboEffects: fitted.effects, comboSpecial: fitted.special });
                  }}
                >
                  <option value="attack">{t('attack (công)', 'attack')}</option>
                  <option value="defense">{t('defense (thủ)', 'defense')}</option>
                  <option value="healing">{t('healing (hồi phục)', 'healing')}</option>
                  <option value="crowd_control">{t('crowd_control (khống chế)', 'crowd_control')}</option>
                </select>
              </Field>
              <Field label={t('Mục tiêu (scope)', 'Targets (scope)')}>
                <select
                  className="field-input"
                  value={setDraft.comboScope}
                  onChange={(e) => updateSetDraft({ comboScope: e.target.value as SkillScope })}
                >
                  <option value="">{t('một mục tiêu', 'one target')}</option>
                  {!helpsAllies && <option value="spread">{t('spread (lan)', 'spread')}</option>}
                  {!helpsAllies && <option value="all">{t('all (mọi địch)', 'all')}</option>}
                  {helpsAllies && <option value="self">{t('self (bản thân)', 'self')}</option>}
                  {helpsAllies && <option value="allies">{t('allies (đồng minh)', 'allies')}</option>}
                  {helpsAllies && <option value="weakest">{t('weakest (đồng minh yếu nhất)', 'weakest (ally)')}</option>}
                </select>
              </Field>
              {setDraft.comboType === 'crowd_control' && (
                <Field
                  label={t('Tỷ lệ khống chế', 'controlChance (0–1)')}
                  hint={t(`${controlChanceSpan(setDraft.comboScope).join(' đến ')}`, `${controlChanceSpan(setDraft.comboScope).join(' to ')}`)}
                >
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    className="field-input font-mono"
                    value={setDraft.comboControlChance}
                    onChange={(e) => updateSetDraft({ comboControlChance: e.target.value })}
                  />
                </Field>
              )}
            </div>
            <EffectList effects={setDraft.comboEffects} skillType={setDraft.comboType} onChange={(comboEffects) => updateSetDraft({ comboEffects })} />
            <SpecialRules
              special={setDraft.comboSpecial}
              skillType={setDraft.comboType}
              keys={COMBO_SPECIAL_KEYS}
              onChange={(comboSpecial) => updateSetDraft({ comboSpecial })}
            />
          </div>

          <div className="rounded-lg border border-border-warm bg-paper p-3">
            <h3 className="mb-2 text-xs font-bold text-ink">
              {t('Đủ bộ: cộng vào chiêu của các món (chieu_bo)', 'Full set: bonus to the skills of its items (chieu_bo)')}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label={t('Uy lực thêm', 'More power')} hint={t(`0, hoặc ${SET_SKILL_BONUS.uy.min} đến ${SET_SKILL_BONUS.uy.max}`, `0, or ${SET_SKILL_BONUS.uy.min} to ${SET_SKILL_BONUS.uy.max}`)}>
                <NumberInput step={0.01} max={SET_SKILL_BONUS.uy.max} value={setDraft.skillBonusPower} onChange={(skillBonusPower) => updateSetDraft({ skillBonusPower })} />
              </Field>
              <Field label={t('Giảm fee', 'Lower fee')} hint={t(`0, hoặc ${SET_SKILL_BONUS.phi.min} đến ${SET_SKILL_BONUS.phi.max}`, `0, or ${SET_SKILL_BONUS.phi.min} to ${SET_SKILL_BONUS.phi.max}`)}>
                <NumberInput step={0.01} max={SET_SKILL_BONUS.phi.max} value={setDraft.skillBonusFee} onChange={(skillBonusFee) => updateSetDraft({ skillBonusFee })} />
              </Field>
              <Field label={t('Giảm cooldown', 'Shorter cooldown')} hint={t(`0 đến ${SET_SKILL_BONUS.hoi.max}`, `0 to ${SET_SKILL_BONUS.hoi.max}`)}>
                <NumberInput max={SET_SKILL_BONUS.hoi.max} value={setDraft.skillBonusCooldown} onChange={(n) => updateSetDraft({ skillBonusCooldown: Math.round(n) })} />
              </Field>
            </div>
          </div>
        </section>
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

          {!builtSet ? (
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

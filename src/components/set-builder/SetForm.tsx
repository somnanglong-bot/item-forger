import { useForgeStore } from '@/store/useForgeStore';
import { type Text, pick, t } from '@/core/i18n';
import { SET_SKILL_BONUS, readSkillShape, skillPowerRange } from '@/core/rules/gameRules';
import { COMBO_SPECIAL_KEYS, controlChanceSpan } from '@/core/rules/skillRules';
import { FALLBACK_SET_HP, type SetCandidate, comboSkill } from '@/core/generators/modGenerator';
import type { SetPassiveStat, SkillScope, SkillType } from '@/core/types';
import { EffectList, SpecialRules, fitToType } from '../forge/RuleEditors';
import { Field } from '../ui/Field';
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

/** Name, bonuses and combo skill of the set. Shared by the forge and the set builder. */
export function SetForm({ members }: { members: SetCandidate[] }) {
  const { setDraft, updateSetDraft } = useForgeStore();
  const usable = members.filter((m) => m.grade < 8);
  const useFallback =
    usable.length > 0 && Math.min(...usable.map((m) => m.grade)) <= 1 && setDraft.twoPieceStat !== 'max_hp';
  const comboRange = skillPowerRange({ ...readSkillShape(comboSkill(setDraft)), cooldown: 0 });
  const helpsAllies = ['defense', 'healing'].includes(setDraft.comboType);

  return (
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
  );
}

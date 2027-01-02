import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { type Text, pick, t } from '@/core/i18n';
import {
  BONUS_PER,
  BONUS_TARGETS,
  COMMANDS,
  CONDITIONS,
  CONDITION_STATUSES,
  CONSUME_STATUSES,
  EDICT_RULES,
  EFFECT_RULES,
  EFFECT_STATUSES,
  ENDURE_HEAL_MAX,
  type Loose,
  KILL_CAUSES,
  MARKS,
  MAX_EFFECTS,
  MAX_TRAITS,
  MOMENTUM_KINDS,
  RACES,
  SKILL_SPANS,
  type Span,
  type SpecialKey,
  TRAIT_ACTIONS,
  raceValue,
  withMark,
  TRAIT_EVENTS,
  basesFor,
  conditionRule,
  effectFits,
  effectRatioSpan,
  effectRule,
  isLoose,
  newCondition,
  newEffect,
  newSpecial,
  newTrait,
  specialFits,
  traitAction,
  traitRatioSpan,
} from '@/core/rules/skillRules';
import type { SkillEffect } from '@/core/types';
import { Field } from '../ui/Field';
import { NumberInput } from '../ui/NumberInput';
import { Select } from '../ui/Select';

const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
const spanText = ([min, max]: Span) => (min === max ? String(min) : t(`${min} đến ${max}`, `${min} to ${max}`));

/** Copy of an object with one key set, or removed when the value is undefined. */
function withKey<T extends Loose>(obj: T, key: string, value: unknown): T {
  const next: Loose = { ...obj };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next as T;
}

interface SpanFieldProps {
  label: string;
  tip?: string;
  span: Span;
  value: unknown;
  step?: number;
  onChange: (value: number) => void;
}

/** Number that cannot leave its range. */
function SpanField({ label, tip, span, value, step = 0.05, onChange }: SpanFieldProps) {
  const whole = step === 1;
  return (
    <Field label={label} tip={tip} hint={spanText(span)}>
      <NumberInput min={span[0]} max={span[1]} step={step} value={Number(value ?? span[0])} onChange={(n) => onChange(whole ? Math.round(n) : n)} />
    </Field>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-xs text-ink">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="shrink-0 rounded border border-border-warm p-1.5 text-vermilion">
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md border border-border-warm bg-white px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
    >
      <Plus className="h-3.5 w-3.5" /> {children}
    </button>
  );
}

// ---------------------------------------------------------------------------

interface EffectFieldsProps {
  effect: SkillEffect;
  /** Null inside a trait, where the chance to happen may be any. */
  skillType: string | null;
  taken?: string[];
  onChange: (effect: SkillEffect) => void;
}

function EffectFields({ effect, skillType, taken = [], onChange }: EffectFieldsProps) {
  const rule = effectRule(effect.kind);
  const set = (key: string, value: unknown) => onChange(withKey(effect, key, value));
  const options = EFFECT_RULES.filter((r) => effectFits(r.kind, skillType) && (!taken.includes(r.kind) || r.kind === 'mark')).map((r) => ({
    value: r.kind,
    label: r.label,
  }));
  const statuses = EFFECT_STATUSES[effect.kind];
  const kinds = (Array.isArray(effect.kinds) ? effect.kinds : effect.kinds ? [effect.kinds] : []).map(String);
  const ratioSpan = effectRatioSpan(effect);
  const chanceSpan: Span | undefined = skillType === null ? [0.1, 1] : rule?.chance;

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Field
          className="col-span-2"
          label={t('Hiệu ứng', 'Effect')}
          tip={t('Chọn hiệu ứng sẽ điền các số thường gặp trong vật phẩm của game.', 'Picking one fills in the numbers usual in the game’s items.')}
        >
          <Select value={effect.kind} options={options} onChange={(kind) => onChange(newEffect(kind))} />
        </Field>
        {effect.kind === 'mark' && (
          <Field className="col-span-2" label={t('Ấn', 'Mark')}>
            <Select value={String(effect.mark ?? '')} options={MARKS} onChange={(mark) => onChange(withMark(effect, mark))} />
          </Field>
        )}
        {rule && (
          <SpanField label="turns" tip={t('Hiệu ứng kéo dài mấy lượt.', 'How many turns the effect lasts.')} span={rule.turns} step={1} value={effect.turns} onChange={(n) => set('turns', n)} />
        )}
        {ratioSpan && (
          <SpanField label="ratio" tip={t('Độ mạnh dạng thập phân: 0.3 là 30%.', 'Strength of the effect as a fraction: 0.3 is 30%.')} span={ratioSpan} value={effect.ratio} onChange={(n) => set('ratio', n)} />
        )}
        {chanceSpan && (
          <SpanField
            label="chance"
            tip={t('Xác suất xảy ra: 1 là luôn luôn, 0.5 là một nửa số lần.', 'Probability the effect happens: 1 is always, 0.5 is half the time.')}
            span={chanceSpan}
            value={effect.chance ?? 1}
            onChange={(n) => set('chance', n)}
          />
        )}
        {effect.kind === 'endure' && effect.heal !== undefined && (
          <SpanField label="heal" tip={t('Hồi bấy nhiêu khí huyết khi thoát đòn chí tử.', 'Vitality restored when it survives a deadly hit.')} span={[0.05, ENDURE_HEAL_MAX]} value={effect.heal} onChange={(n) => set('heal', n)} />
        )}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {rule?.stacks && (
          <Check checked={effect.stacks !== undefined} onChange={(on) => set('stacks', on ? 2 : undefined)}>
            {t('đặt 2 tầng một lần', 'places 2 stacks at once')}
          </Check>
        )}
        {rule?.count && (
          <Check checked={Number(effect.count) === 2} onChange={(on) => set('count', on ? 2 : undefined)}>
            {effect.kind === 'steal' ? t('cướp 2 hiệu ứng', 'takes 2 buffs') : t('gỡ 2 hiệu ứng', 'removes 2 effects')}
          </Check>
        )}
        {rule?.allies && (
          <Check checked={effect.scope === 'allies'} onChange={(on) => set('scope', on ? 'allies' : undefined)}>
            {t('cho cả phe mình', 'for your whole side')}
          </Check>
        )}
        {effect.kind === 'endure' && (
          <Check checked={effect.heal !== undefined} onChange={(on) => set('heal', on ? 0.2 : undefined)}>
            {t('hồi khí huyết khi thoát chết', 'heals when it saves you')}
          </Check>
        )}
        {effect.kind === 'reflect' && (
          <>
            <Check checked={effect.whileShield === true} onChange={(on) => onChange(withKey(withKey(effect, 'fullHit', undefined), 'whileShield', on || undefined))}>
              {t('chỉ khi còn hộ thuẫn', 'only while you have a shield')}
            </Check>
            <Check checked={effect.fullHit === true} onChange={(on) => onChange(withKey(withKey(effect, 'whileShield', undefined), 'fullHit', on || undefined))}>
              {t('tính cả phần thuẫn đỡ', 'counts what the shield took')}
            </Check>
          </>
        )}
        {statuses?.map((status) => (
          <Check
            key={status}
            checked={kinds.includes(status)}
            onChange={(on) => {
              const next = on ? [...kinds, status] : kinds.filter((k) => k !== status);
              // detonate needs at least one; steal without any takes whatever it finds.
              if (next.length > 0 || effect.kind === 'steal') set('kinds', next.length > 0 ? next : undefined);
            }}
          >
            {effect.kind === 'steal' ? t(`chỉ cướp ${status}`, `only takes ${status}`) : t(`kích nổ ${status}`, `bursts ${status}`)}
          </Check>
        ))}
      </div>
    </div>
  );
}

export function EffectList({ effects, skillType, onChange }: { effects: SkillEffect[]; skillType: string; onChange: (effects: SkillEffect[]) => void }) {
  const kinds = effects.map((e) => e.kind);
  const free = EFFECT_RULES.find((r) => effectFits(r.kind, skillType) && !kinds.includes(r.kind))!;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold text-ink">
        {t('Hiệu ứng', 'Effects')} ({effects.length}/{MAX_EFFECTS})
      </h3>
      {effects.map((effect, i) => (
        <div key={i} className="flex items-start gap-2 rounded-lg border border-border-warm bg-paper p-3">
          <div className="min-w-0 flex-1">
            <EffectFields
              effect={effect}
              skillType={skillType}
              taken={kinds.filter((_, j) => j !== i)}
              onChange={(next) => onChange(effects.map((e, j) => (j === i ? next : e)))}
            />
          </div>
          <RemoveButton label={t('Bỏ hiệu ứng', 'Remove effect')} onClick={() => onChange(effects.filter((_, j) => j !== i))} />
        </div>
      ))}
      {effects.length < MAX_EFFECTS && <AddButton onClick={() => onChange([...effects, newEffect(free.kind)])}>{t('Thêm hiệu ứng', 'Add effect')}</AddButton>}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface ConditionFieldsProps {
  value: unknown;
  /** Event of the trait the condition belongs to. */
  event?: string;
  /** Shown as the choice without a condition. */
  none?: string;
  onChange: (condition: Loose | undefined) => void;
}

function ConditionFields({ value, event, none, onChange }: ConditionFieldsProps) {
  const when = isLoose(value) ? value : {};
  const key = Object.keys(when).find((k) => k !== 'minStacks') ?? '';
  const rule = conditionRule(key);
  const set = (next: unknown) => onChange({ ...when, [key]: next });
  const options = CONDITIONS.filter((c) => (event !== undefined || !c.traitOnly) && (!c.on || c.on === event || c.key === key)).map((c) => ({ value: c.key, label: c.label }));
  const races = Array.isArray(when[key]) ? (when[key] as unknown[]).map(raceValue) : [];
  return (
    <>
      <Field className="col-span-2" label={t('Điều kiện', 'Condition')}>
        <Select
          value={key}
          options={none ? [{ value: '', label: none }, ...options] : options}
          onChange={(next) => onChange(next ? newCondition(next) : undefined)}
        />
      </Field>
      {rule?.input === 'status' && (
        <Field label={t('Hiệu ứng nào', 'Which status')}>
          <Select value={String(when[key])} options={plain(CONDITION_STATUSES)} onChange={set} />
        </Field>
      )}
      {key === 'targetStatus' && (
        <SpanField label={t('Từ mấy tầng', 'Stacks needed')} span={[1, 5]} step={1} value={when.minStacks ?? 1} onChange={(n) => onChange(withKey(when, 'minStacks', n > 1 ? n : undefined))} />
      )}
      {rule?.input === 'mark' && (
        <Field label={t('Ấn nào', 'Which mark')}>
          <Select value={when[key] === 'phu' ? 'talisman' : String(when[key])} options={[{ value: 'any', label: t('ấn bất kỳ', 'any mark') }, { value: 'talisman', label: t('ấn phù bất kỳ', 'any talisman mark') }, ...MARKS]} onChange={set} />
        </Field>
      )}
      {rule?.input === 'hp' && <SpanField label={t('Khí huyết dưới', 'Vitality below')} span={SKILL_SPANS.hpBelow} value={when[key]} onChange={set} />}
      {rule?.input === 'count' && <SpanField label="N" span={rule.span!} step={1} value={when[key]} onChange={set} />}
      {rule?.input === 'race' && (
        <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {RACES.map((race) => (
            <Check
              key={race.value}
              checked={races.includes(race.value)}
              onChange={(on) => {
                const next = on ? [...races, race.value] : races.filter((r) => r !== race.value);
                if (next.length > 0) set(next);
              }}
            >
              {pick(race.label)}
            </Check>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

const SPECIAL_TEXTS: Record<SpecialKey, Text> = {
  pierce: { vi: 'Xuyên giáp (pierce): bỏ qua một phần hộ thể', en: 'Pierce: ignores part of the body guard' },
  devour: { vi: 'Thôn phệ (devour): hút khí huyết từ sát thương', en: 'Devour: turns damage into vitality' },
  markTriggers: { vi: 'Kích nổ ấn (markTriggers)', en: 'Burst a mark (markTriggers)' },
  consume: { vi: 'Dùng hết các tầng hiệu ứng để đánh mạnh hơn (consume)', en: 'Consume stacks for more damage (consume)' },
  bonusIf: { vi: 'Mạnh hơn khi đủ điều kiện (bonusIf)', en: 'Stronger under a condition (bonusIf)' },
  first: { vi: 'Ra tay trước (first)', en: 'Acts first (first)' },
  shieldTurns: { vi: 'Thuẫn giữ nhiều lượt (shieldTurns)', en: 'Shield lasts several turns (shieldTurns)' },
  demonize: { vi: 'Hóa ma (demonize)', en: 'Demon form (demonize)' },
  blood_essence_cost: { vi: 'Tốn huyết nguyên (blood_essence_cost)', en: 'Costs blood essence (blood_essence_cost)' },
  blood_sacrifice: { vi: 'Huyết tế (blood_sacrifice)', en: 'Blood sacrifice (blood_sacrifice)' },
  edict: { vi: 'Giới ngôn (edict)', en: 'Lay an edict (edict)' },
  command: { vi: 'Lệnh cho linh thú (command)', en: 'Command familiars (command)' },
  capture: { vi: 'Thu phục (capture)', en: 'Capture a familiar (capture)' },
};

const NEEDED_TAGS: Partial<Record<SpecialKey, string>> = {
  demonize: 'demonic',
  blood_essence_cost: 'demonic',
  blood_sacrifice: 'demonic',
  edict: 'confucian',
  command: 'familiar',
  capture: 'familiar',
};

function SpecialFields({ name, value, skillType, onChange }: { name: SpecialKey; value: unknown; skillType: string; onChange: (value: unknown) => void }) {
  const obj = isLoose(value) ? value : {};
  const set = (key: string, next: unknown) => onChange(withKey(obj, key, next));

  if (name === 'pierce') return <SpanField label="pierce" span={SKILL_SPANS.pierce} value={value} onChange={onChange} />;
  if (name === 'shieldTurns') return <SpanField label={t('Số lượt', 'Turns')} span={SKILL_SPANS.shieldTurns} step={1} value={value} onChange={onChange} />;
  if (name === 'blood_essence_cost') return <SpanField label={t('Huyết nguyên', 'Blood essence')} span={SKILL_SPANS.bloodEssence} step={1} value={value} onChange={onChange} />;
  if (name === 'command') {
    const options = Object.entries(COMMANDS).filter(([, c]) => c.type === skillType);
    return (
      <Field className="col-span-2" label={t('Lệnh', 'Command')}>
        <Select value={String(value)} options={options.map(([key, c]) => ({ value: key, label: c.label }))} onChange={onChange} />
      </Field>
    );
  }
  if (name === 'markTriggers') {
    const list = (Array.isArray(value) ? value : [value]).filter(isLoose);
    const first = list[0] ?? {};
    const setFirst = (key: string, next: unknown) => onChange([withKey(first, key, next), ...list.slice(1)]);
    return (
      <>
        <Field className="col-span-2" label={t('Ấn', 'Mark')}>
          <Select value={String(first.mark ?? '')} options={MARKS} onChange={(mark) => setFirst('mark', mark)} />
        </Field>
        <SpanField label="ratio" span={SKILL_SPANS.markTriggerRatio} value={first.ratio} onChange={(n) => setFirst('ratio', n)} />
        <SpanField label="chance" span={SKILL_SPANS.markTriggerChance} value={first.chance ?? 1} onChange={(n) => setFirst('chance', n)} />
      </>
    );
  }
  if (name === 'edict') {
    const rules = (Array.isArray(obj.rules) ? obj.rules : [obj.rules]).map(String);
    return (
      <>
        <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:col-span-3">
          {EDICT_RULES.map((rule) => (
            <Check
              key={rule.value}
              checked={rules.includes(rule.value)}
              onChange={(on) => {
                const next = on ? [...rules, rule.value].slice(-2) : rules.filter((r) => r !== rule.value);
                if (next.length > 0) set('rules', next);
              }}
            >
              {pick(rule.label)}
            </Check>
          ))}
        </div>
        <SpanField label={t('Số lượt', 'Turns')} span={SKILL_SPANS.edictTurns} step={1} value={obj.turns} onChange={(n) => set('turns', n)} />
      </>
    );
  }
  if (name === 'consume') {
    const status = String(obj.status ?? '');
    return (
      <>
        <Field className="col-span-2" label={t('Hiệu ứng nào', 'Which status')}>
          <Select
            value={status}
            options={plain(CONSUME_STATUSES)}
            onChange={(next) =>
              onChange(
                next === 'righteous'
                  ? { status: next, from: 'allies', ratio: 0.12 }
                  : next === 'bleed'
                    ? { status: next, min: 3, hpPct: 0.03 }
                    : { status: next, ratio: 0.25 },
              )
            }
          />
        </Field>
        {status === 'bleed' ? (
          <>
            <SpanField label={t('Từ mấy tầng', 'Stacks needed')} span={SKILL_SPANS.bleedMin} step={1} value={obj.min} onChange={(n) => set('min', n)} />
            <SpanField label="hpPct" tip={t('Phần khí huyết tối đa của địch mất theo mỗi tầng.', 'Share of the enemy’s maximum vitality lost per stack.')} span={SKILL_SPANS.bleedHpPct} step={0.01} value={obj.hpPct} onChange={(n) => set('hpPct', n)} />
          </>
        ) : (
          <SpanField
            label="ratio"
            tip={t('Uy lực thêm theo mỗi tầng.', 'Extra power per stack.')}
            span={status === 'righteous' ? SKILL_SPANS.righteousRatio : SKILL_SPANS.consumeRatio}
            step={0.01}
            value={obj.ratio}
            onChange={(n) => set('ratio', n)}
          />
        )}
        {status === 'chill' && (
          <SpanField label="frozen" tip={t('Hệ số nhân khi mục tiêu đang đóng băng.', 'Multiplier when the target is frozen.')} span={SKILL_SPANS.frozen} step={0.1} value={obj.frozen ?? 1} onChange={(n) => set('frozen', n > 1 ? n : undefined)} />
        )}
      </>
    );
  }
  if (name === 'bonusIf') {
    const to = String(obj.to ?? 'uy');
    const target = BONUS_TARGETS[to] ?? BONUS_TARGETS.uy;
    const per = obj.per !== undefined;
    const whole = target.add[0] === 1;
    const change = (next: Loose) => {
      const base = BONUS_TARGETS[String(next.to ?? 'uy')] ?? BONUS_TARGETS.uy;
      onChange({ ...next, add: next.per !== undefined && base.add[0] < 1 ? SKILL_SPANS.perAdd[1] : base.add[0] });
    };
    return (
      <>
        <ConditionFields value={obj.when} none={per ? t('luôn luôn', 'always') : undefined} onChange={(when) => set('when', when)} />
        <Field className="col-span-2" label={t('Tăng gì', 'What it raises')}>
          <Select
            value={to}
            options={Object.entries(BONUS_TARGETS).filter(([, x]) => x.types.includes(skillType)).map(([key, x]) => ({ value: key, label: x.label }))}
            onChange={(next) => change(withKey(obj, 'to', next === 'uy' ? undefined : next))}
          />
        </Field>
        <SpanField label="add" span={per && !whole ? SKILL_SPANS.perAdd : target.add} step={whole ? 1 : 0.05} value={obj.add} onChange={(n) => set('add', n)} />
        <Field label={t('Tính theo mỗi', 'Counted per')}>
          <Select
            value={String(obj.per ?? '')}
            options={[{ value: '', label: t('không', 'none') }, ...plain(BONUS_PER)]}
            onChange={(next) => {
              if (next) change({ ...obj, per: next, max: 3 });
              else change({ ...withKey(withKey(obj, 'per', undefined), 'max', undefined), when: obj.when ?? newCondition('targetHpBelow') });
            }}
          />
        </Field>
        {per && <SpanField label={t('Tối đa mấy lần', 'At most')} span={SKILL_SPANS.perMax} step={1} value={obj.max} onChange={(n) => set('max', n)} />}
      </>
    );
  }
  return null;
}

interface SpecialRulesProps {
  special: Loose;
  skillType: string;
  keys: readonly SpecialKey[];
  onChange: (special: Loose) => void;
}

export function SpecialRules({ special, skillType, keys, onChange }: SpecialRulesProps) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold text-ink">{t('Luật riêng của chiêu', 'Special rules of the skill')}</h3>
      <div className="space-y-2 rounded-lg border border-border-warm bg-paper p-3">
        {keys.filter((key) => specialFits(key, skillType) || key in special).map((key) => {
          const on = key in special;
          const tag = NEEDED_TAGS[key];
          return (
            <div key={key}>
              <Check checked={on} onChange={(checked) => onChange(withKey(special, key, checked ? newSpecial(key, skillType) : undefined))}>
                {pick(SPECIAL_TEXTS[key])}
                {on && tag && <span className="text-ink-muted"> · {t(`tự thêm tag ${tag}`, `adds the ${tag} tag`)}</span>}
              </Check>
              {on && special[key] !== true && (
                <div className="mb-1 ml-6 mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <SpecialFields name={key} value={special[key]} skillType={skillType} onChange={(value) => onChange(withKey(special, key, value))} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const TARGET_LABELS: Record<string, Text> = {
  target: { vi: 'mục tiêu', en: 'the target' },
  otherFoe: { vi: 'một địch khác', en: 'another enemy' },
  foes: { vi: 'mọi địch', en: 'every enemy' },
  self: { vi: 'bản thân', en: 'yourself' },
  allies: { vi: 'cả phe', en: 'your whole side' },
  mates: { vi: 'đồng đội', en: 'your allies' },
  eyes: { vi: 'trận nhãn', en: 'formation eyes' },
};

const BASE_LABELS: Record<string, Text> = {
  maxHp: { vi: 'khí huyết tối đa', en: 'maximum vitality' },
  dealt: { vi: 'sát thương gây ra', en: 'damage dealt' },
  taken: { vi: 'sát thương nhận', en: 'damage taken' },
  overflow: { vi: 'phần hồi dư', en: 'healing left over' },
  skill: { vi: 'uy lực chiêu', en: 'power of the skill' },
  talisman: { vi: 'uy lực phù', en: 'power of the talisman' },
  foeBurn: { vi: 'Thiêu Đốt trên địch', en: 'burn on the enemies' },
  essence: { vi: 'huyết nguyên đã dùng', en: 'blood essence spent' },
};

function TraitFields({ line, onChange }: { line: Loose; onChange: (line: Loose) => void }) {
  const on = String(line.on ?? '');
  const action = traitAction(line.do);
  const set = (key: string, value: unknown) => onChange(withKey(line, key, value));
  const effect = isLoose(line.effect) ? (line.effect as SkillEffect) : null;
  const span = traitRatioSpan(line);
  const harm = effect ? effectRule(effect.kind)?.harm : false;
  const targets = effect ? (harm ? ['target', 'otherFoe', 'foes'] : ['self', 'allies']) : action?.to;
  const bases = basesFor(line.do, on);
  const named = (labels: Record<string, Text>, values: string[]) => values.map((value) => ({ value, label: labels[value] ?? value }));
  const isSword = line.do === 'momentum' && line.momentum === 'sword';

  const changeEvent = (next: string) => {
    // Filters belong to one event; a base may not exist on the next.
    const { on: _on, own: _own, by: _by, every: _every, minTargets: _min, minCooldown: _cd, ...rest } = line;
    const out: Loose = { on: next, ...(['cast', 'hit'].includes(next) ? { own: true } : {}), ...rest };
    if (isLoose(out.when) && Object.keys(out.when).some((key) => (conditionRule(key)?.on ?? next) !== next)) delete out.when;
    const usable = basesFor(out.do, next);
    if (out.base !== undefined && !usable.includes(String(out.base))) {
      out.base = usable[0];
      out.ratio = traitRatioSpan(out)?.[0];
    }
    onChange(out);
  };
  const changeAction = (next: string) => {
    const kept: Loose = {};
    for (const key of ['on', 'own', 'when', 'chance', 'by', 'every', 'minTargets']) if (key in line) kept[key] = line[key];
    const out: Loose = { ...kept, do: next, ...structuredClone(traitAction(next)?.usual ?? {}) };
    if (next === 'keepSword') out.on = 'controlled';
    const usable = basesFor(next, on);
    if (traitAction(next)?.bases && !usable.includes(String(out.base ?? 'maxHp'))) out.base = usable[0];
    onChange(out);
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field className="col-span-2" label={t('Khi nào', 'When')}>
          <Select value={on} options={TRAIT_EVENTS} onChange={changeEvent} />
        </Field>
        <Field className="col-span-2" label={t('Làm gì', 'What happens')}>
          <Select value={String(line.do ?? '')} options={TRAIT_ACTIONS} onChange={changeAction} />
        </Field>
        <ConditionFields value={line.when} event={on} none={t('không cần', 'none')} onChange={(when) => set('when', when)} />
        {action && (
          <SpanField label="chance" tip={t('Xác suất xảy ra. 1 là luôn luôn.', 'Probability it happens. 1 is always.')} span={harm ? [0.1, 0.85] : [0.1, 1]} value={line.chance ?? 1} onChange={(n) => set('chance', n < 1 ? n : undefined)} />
        )}
        {on === 'kill' && (
          <Field label={t('Ngã vì', 'Killed by')}>
            <Select value={String(line.by ?? '')} options={[{ value: '', label: t('bất kỳ', 'anything') }, ...plain(KILL_CAUSES)]} onChange={(by) => set('by', by || undefined)} />
          </Field>
        )}
        {on === 'turnStart' && <SpanField label={t('Mỗi mấy lượt', 'Every N turns')} span={[1, 5]} step={1} value={line.every ?? 1} onChange={(n) => set('every', n > 1 ? n : undefined)} />}
        {action?.bases && bases.length > 0 && (
          <Field className="col-span-2" label={t('Tính theo', 'Measured by')}>
            <Select
              value={String(line.base ?? 'maxHp')}
              options={named(BASE_LABELS, bases)}
              onChange={(base) => onChange({ ...line, base, ratio: action.bases![base][0] })}
            />
          </Field>
        )}
        {span && <SpanField label="ratio" span={span} step={0.01} value={line.ratio} onChange={(n) => set('ratio', n)} />}
        {line.do === 'momentum' && (
          <Field label={t('Loại thế', 'Kind')}>
            <Select
              value={String(line.momentum ?? '')}
              options={plain(MOMENTUM_KINDS)}
              onChange={(momentum) => {
                const { ratio: _ratio, max: _max, ...rest } = line;
                onChange(momentum === 'sword' ? { ...rest, momentum } : { ...rest, momentum, ratio: 0.12, max: 3 });
              }}
            />
          </Field>
        )}
        {action?.max && !isSword && <SpanField label={t('Tối đa mấy lần (max)', 'At most (max)')} span={action.max} step={1} value={line.max} onChange={(n) => set('max', n)} />}
        {action?.n && <SpanField label="n" span={action.n} step={1} value={line.n ?? 1} onChange={(n) => set('n', n)} />}
        {action?.mark && (
          <Field label={t('Ấn', 'Mark')}>
            <Select value={String(line.mark ?? '')} options={MARKS} onChange={(mark) => set('mark', mark)} />
          </Field>
        )}
        {action?.status && (
          <Field label={t('Hiệu ứng nào', 'Which status')}>
            <Select value={String(line.status ?? '')} options={plain(CONDITION_STATUSES)} onChange={(status) => set('status', status)} />
          </Field>
        )}
        {targets && (
          <Field label={t('Cho ai', 'On whom')}>
            <Select value={String(line.to ?? targets[0])} options={named(TARGET_LABELS, targets)} onChange={(to) => set('to', to)} />
          </Field>
        )}
      </div>
      {['cast', 'hit'].includes(on) && (
        <Check checked={line.own === true} onChange={(own) => set('own', own || undefined)}>
          {t('chỉ với chiêu của chính vật phẩm này', 'only for this item’s own skill')}
        </Check>
      )}
      {effect && (
        <div className="rounded-lg border border-border-warm bg-white p-2.5">
          <EffectFields
            effect={effect}
            skillType={null}
            onChange={(next) => {
              const wasHarm = harm;
              const isHarm = effectRule(next.kind)?.harm;
              onChange({ ...line, effect: next, ...(wasHarm !== isHarm ? { to: isHarm ? 'target' : 'self' } : {}) });
            }}
          />
        </div>
      )}
    </div>
  );
}

export function TraitList({ traits, onChange }: { traits: Loose[]; onChange: (traits: Loose[]) => void }) {
  return (
    <div className="space-y-2">
      {traits.map((line, i) => (
        <div key={i} className="flex items-start gap-2 rounded-lg border border-border-warm bg-paper p-3">
          <div className="min-w-0 flex-1">
            <TraitFields line={line} onChange={(next) => onChange(traits.map((x, j) => (j === i ? next : x)))} />
          </div>
          <RemoveButton label={t('Bỏ nét', 'Remove trait')} onClick={() => onChange(traits.filter((_, j) => j !== i))} />
        </div>
      ))}
      {traits.length < MAX_TRAITS && <AddButton onClick={() => onChange([...traits, newTrait()])}>{t('Thêm nét', 'Add trait')}</AddButton>}
    </div>
  );
}

/** Keeps what still fits after the type of a skill changed. */
export function fitToType(effects: SkillEffect[], special: Loose, skillType: string): { effects: SkillEffect[]; special: Loose } {
  const kept = Object.fromEntries(Object.entries(special).filter(([key]) => specialFits(key as SpecialKey, skillType)));
  // What a bonus raises and which command exists depend on the type.
  const { to } = isLoose(kept.bonusIf) ? kept.bonusIf : {};
  if ('bonusIf' in kept && !BONUS_TARGETS[String(to ?? 'uy')]?.types.includes(skillType)) kept.bonusIf = newSpecial('bonusIf', skillType);
  if ('command' in kept) kept.command = newSpecial('command', skillType);
  return { effects: effects.filter((e) => !effectRule(e.kind) || effectFits(e.kind, skillType)), special: kept };
}

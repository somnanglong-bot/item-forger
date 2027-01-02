import { Layers, X } from 'lucide-react';
import { MAX_SET_ITEMS, useForgeStore } from '@/store/useForgeStore';
import { t } from '@/core/i18n';
import { computeUpgradeStages, getGradeInfo } from '@/core/rules/gameRules';
import type { SetCandidate } from '@/core/generators/modGenerator';

const gradeText = (grade: number) => `${t('Bậc', 'Grade')} ${grade} (${t(getGradeInfo(grade).viName, getGradeInfo(grade).enName)})`;

interface Props {
  members: SetCandidate[];
  /** Item shown in the editor, or null while the set itself is shown. */
  openUid: string | null;
  setOpen: boolean;
  missing: number;
  onOpen: (uid: string) => void;
  onOpenSet: () => void;
  onPiece: (uid: string, stage: number | null) => void;
  onRemove: (ref: string) => void;
}

/** The forged items with their place in the set, and the set itself. */
export function SetPieces({ members, openUid, setOpen, missing, onOpen, onOpenSet, onPiece, onRemove }: Props) {
  const { meta, items, setDraft } = useForgeStore();
  const frame = (open: boolean) => (open ? 'border-vermilion bg-vermilion/10' : 'border-border-warm bg-white hover:border-gold');
  const full = members.length >= MAX_SET_ITEMS;

  return (
    <div className="mt-2.5 space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((it) => {
          const member = members.find((m) => m.ref.startsWith(`${it.uid}#`));
          const stages = computeUpgradeStages(meta.id, it);
          const name = it.name || it.slug;
          const tooHigh = (member?.grade ?? it.grade) >= 8;
          return (
            <div key={it.uid} className={`rounded-lg border text-xs transition ${frame(it.uid === openUid)}`}>
              <button type="button" aria-pressed={it.uid === openUid} onClick={() => onOpen(it.uid)} className="block w-full px-2.5 pt-2 text-left">
                <span className="block font-semibold text-ink">{name}</span>
                <span className="block text-[11px] text-ink-muted">{gradeText(it.grade)}</span>
              </button>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 pb-2 pt-1.5">
                <label className="flex items-center gap-1.5 text-ink">
                  <input
                    type="checkbox"
                    aria-label={t(`${name}: trong bộ`, `${name}: in the set`)}
                    checked={member !== undefined}
                    disabled={!member && (full || tooHigh)}
                    onChange={(e) => onPiece(it.uid, e.target.checked ? 0 : null)}
                  />
                  {t('Trong bộ', 'In the set')}
                </label>
                {member && stages.length > 1 && (
                  <select
                    aria-label={t(`${name}: bản dùng trong bộ`, `${name}: version in the set`)}
                    className="rounded border border-border-warm bg-white px-1 py-0.5 text-[11px]"
                    value={member.ref.slice(it.uid.length + 1)}
                    onChange={(e) => onPiece(it.uid, Number(e.target.value))}
                  >
                    {stages.map((stage, idx) => (
                      <option key={stage.fullId} value={idx} disabled={stage.grade >= 8}>
                        {idx === 0 ? t('bản gốc', 'base version') : `+${idx}`} · {t('bậc', 'grade')} {stage.grade}
                      </option>
                    ))}
                  </select>
                )}
                {tooHigh && <span className="text-[11px] font-semibold text-vermilion">{t('Bậc 8 không vào bộ', 'Grade 8 cannot join')}</span>}
              </div>
            </div>
          );
        })}
        {members
          .filter((m) => m.source !== null)
          .map((m) => (
            <div key={m.ref} className="flex items-start justify-between gap-2 rounded-lg border border-border-warm bg-paper px-2.5 py-2 text-xs">
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{m.name}</span>
                <span className="block break-words text-[11px] text-ink-muted">
                  {gradeText(m.grade)} · {t('từ', 'from')} {m.source}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onRemove(m.ref)}
                aria-label={t(`Bỏ ${m.name} khỏi bộ`, `Take ${m.name} out of the set`)}
                className="shrink-0 p-0.5 text-vermilion"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
      </div>

      <button
        type="button"
        aria-pressed={setOpen}
        onClick={onOpenSet}
        className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${frame(setOpen)}`}
      >
        <Layers className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" />
        <span>
          <span className="block font-semibold text-ink">
            {t('Tên và thưởng của bộ', 'Set name and bonuses')}: {setDraft.name || setDraft.setId}
          </span>
          <span className="block text-[11px] text-ink-muted">
            {missing > 0
              ? t(`còn thiếu ${missing} món`, `${missing} more ${missing === 1 ? 'item' : 'items'} needed`)
              : t('thưởng 2 món, chiêu hợp kích khi đủ bộ', '2-item bonus, combo skill for the full set')}
          </span>
        </span>
      </button>
    </div>
  );
}

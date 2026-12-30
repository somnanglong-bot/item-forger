import { t } from '@/core/i18n';
import type { FixChangeLog } from '@/core/types';

/** What the export changed so that the mod stays inside the rules. */
export function CorrectionList({ corrections }: { corrections: FixChangeLog[] }) {
  if (corrections.length === 0) return null;
  return (
    <details open className="rounded-lg border border-gold/50 bg-gold/10 p-2.5 text-xs text-ink">
      <summary className="cursor-pointer font-semibold">
        {t(`Đã chỉnh ${corrections.length} chỗ cho đúng luật`, `${corrections.length} adjusted to fit the rules`)}
      </summary>
      <ul className="mt-1.5 max-h-48 space-y-1 overflow-auto">
        {corrections.map((c, i) => (
          <li key={i} className="break-words">
            {c.summary}
          </li>
        ))}
      </ul>
    </details>
  );
}

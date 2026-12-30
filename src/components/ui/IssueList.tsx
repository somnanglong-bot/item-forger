import type { ValidatorIssue } from '@/core/types';

const STYLE: Record<ValidatorIssue['severity'], string> = {
  error: 'border-vermilion/40 bg-vermilion/10',
  warning: 'border-gold/50 bg-gold/10',
  info: 'border-border-warm bg-paper',
};

export function IssueList({ issues }: { issues: ValidatorIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="max-h-72 space-y-1.5 overflow-auto">
      {issues.map((issue, idx) => (
        <li key={`${issue.id}_${idx}`} className={`rounded-lg border p-2.5 text-xs text-ink ${STYLE[issue.severity]}`}>
          <div className="break-all font-mono text-[11px] text-ink-muted">{issue.file}</div>
          <div className="mt-0.5 break-words">{issue.message}</div>
          {issue.fixHint && <div className="mt-0.5 text-ink-muted">{issue.fixHint}</div>}
        </li>
      ))}
    </ul>
  );
}

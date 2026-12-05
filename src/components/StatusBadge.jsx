import { STATUS_META } from '../lib/quote.js';

const TONES = {
  neutral: 'bg-slate-100 text-ink-soft border-line-strong',
  ink: 'bg-white text-ink border-ink/30',
  info: 'bg-info-wash text-info border-info/25',
  success: 'bg-accent-wash text-accent-deep border-accent/30',
  warning: 'bg-warn-wash text-warn border-warn/30',
};

const DOTS = {
  neutral: 'bg-slate-400',
  ink: 'bg-ink',
  info: 'bg-info',
  success: 'bg-accent',
  warning: 'bg-warn',
};

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.draft;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[meta.tone]}`}
    >
      <span className={`size-1.5 rounded-full ${DOTS[meta.tone]}`} aria-hidden />
      {meta.label}
    </span>
  );
}

import { Link } from 'react-router-dom';
import clsx from 'clsx';

export default function StatCard({ label, value, to, hint, tone = 'default' }) {
  const toneClasses = {
    default: 'text-slate-900',
    warn: 'text-amber-600',
    danger: 'text-red-600',
    good: 'text-emerald-600',
  };

  const content = (
    <div className="card p-4 hover:shadow-md transition-shadow">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={clsx('mt-1.5 text-2xl font-semibold', toneClasses[tone])}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );

  return to ? <Link to={to}>{content}</Link> : content;
}

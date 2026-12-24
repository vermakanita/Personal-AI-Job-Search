import clsx from 'clsx';

const COLORS = {
  // Application statuses
  Draft: 'bg-slate-100 text-slate-600',
  'Ready to Apply': 'bg-slate-100 text-slate-600',
  Applied: 'bg-blue-100 text-blue-700',
  'Email Sent': 'bg-blue-100 text-blue-700',
  'Application Submitted': 'bg-blue-100 text-blue-700',
  'Acknowledgement Received': 'bg-indigo-100 text-indigo-700',
  'Recruiter Replied': 'bg-indigo-100 text-indigo-700',
  Shortlisted: 'bg-amber-100 text-amber-700',
  Assessment: 'bg-amber-100 text-amber-700',
  'Interview Scheduled': 'bg-purple-100 text-purple-700',
  Interviewing: 'bg-purple-100 text-purple-700',
  Selected: 'bg-emerald-100 text-emerald-700',
  Rejected: 'bg-red-100 text-red-700',
  Withdrawn: 'bg-slate-100 text-slate-500',
  Closed: 'bg-slate-200 text-slate-600',
  Blocked: 'bg-orange-100 text-orange-700',
  Skipped: 'bg-slate-100 text-slate-500',
  // Job state / status
  discovered: 'bg-slate-100 text-slate-600',
  saved: 'bg-blue-100 text-blue-700',
  ignored: 'bg-slate-100 text-slate-400',
  applied: 'bg-emerald-100 text-emerald-700',
  not_relevant: 'bg-slate-100 text-slate-400',
  archived: 'bg-slate-100 text-slate-400',
  active: 'bg-emerald-100 text-emerald-700',
  expired: 'bg-red-100 text-red-700',
  unknown: 'bg-slate-100 text-slate-500',
  // Reminder / email / interview statuses
  pending: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  dismissed: 'bg-slate-100 text-slate-400',
  snoozed: 'bg-blue-100 text-blue-700',
  sent: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  received: 'bg-indigo-100 text-indigo-700',
  scheduled: 'bg-purple-100 text-purple-700',
  rescheduled: 'bg-amber-100 text-amber-700',
  cancelled: 'bg-slate-100 text-slate-500',
  no_show: 'bg-red-100 text-red-700',
  // Auto-apply / discovery run statuses
  not_attempted: 'bg-slate-100 text-slate-500',
  blocked_no_email: 'bg-amber-100 text-amber-700',
  skipped_duplicate: 'bg-slate-100 text-slate-400',
  skipped_low_match: 'bg-slate-100 text-slate-400',
  skipped_cap_reached: 'bg-slate-100 text-slate-400',
  running: 'bg-blue-100 text-blue-700',
  connected: 'bg-emerald-100 text-emerald-700',
  not_connected: 'bg-slate-100 text-slate-500',
};

export default function StatusBadge({ status, className }) {
  const color = COLORS[status] || 'bg-slate-100 text-slate-600';
  const label = typeof status === 'string' ? status.replace(/_/g, ' ') : status;
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize', color, className)}>
      {label}
    </span>
  );
}

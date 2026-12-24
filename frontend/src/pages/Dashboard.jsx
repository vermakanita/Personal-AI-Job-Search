import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/dashboard';
import StatCard from '../components/common/StatCard';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function Dashboard() {
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => dashboardApi.summary(),
  });
  const { data: upcoming, isLoading: upcomingLoading } = useQuery({
    queryKey: ['dashboard', 'upcoming'],
    queryFn: () => dashboardApi.upcoming(),
  });
  const { data: activity } = useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: () => dashboardApi.activity({ limit: 10 }),
  });

  if (summaryLoading) return <LoadingSpinner label="Loading dashboard..." />;

  const hasAnyData = summary && (summary.jobs.discoveredTotal > 0 || summary.applications.submittedTotal > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real data only - last Gmail/AI sync: {summary?.lastDataSyncAt ? formatDate(summary.lastDataSyncAt) : 'not connected yet'}
          </p>
        </div>
      </div>

      {!hasAnyData && (
        <EmptyState
          title="No job search activity yet"
          description="Add your first job and application to see real numbers here. Nothing on this page is sample data."
          action={
            <Link to="/jobs" className="btn-primary">
              Add a job
            </Link>
          }
        />
      )}

      {hasAnyData && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            <StatCard label="Jobs discovered" value={summary.jobs.discoveredTotal} to="/jobs" />
            <StatCard label="Jobs matching profile" value={summary.jobs.matchingTotal} to="/jobs" hint={`score >= ${summary.matchScoreThreshold}`} />
            <StatCard label="Jobs saved" value={summary.jobs.savedTotal} to="/jobs" />
            <StatCard label="Applications submitted" value={summary.applications.submittedTotal} to="/applications" />
            <StatCard label="Pending response" value={summary.applications.pendingTotal} to="/applications" tone="warn" />
            <StatCard label="Shortlisted" value={summary.applications.shortlistedTotal} to="/applications" tone="good" />
            <StatCard label="Rejected" value={summary.applications.rejectedTotal} to="/applications" tone="danger" />
            <StatCard label="Closed / blocked" value={summary.applications.closedOrBlockedTotal} to="/applications" />
            <StatCard label="Interviews scheduled" value={summary.interviews.scheduledTotal} to="/interviews" />
            <StatCard label="Follow-ups due" value={summary.followUps.dueTotal} to="/applications?followUpDue=true" tone="warn" />
            <StatCard label="Emails awaiting response" value={summary.emails.awaitingResponseTotal} to="/emails" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Application status overview</h2>
              <div className="space-y-2">
                {Object.entries(summary.applications.statusBreakdown)
                  .filter(([, count]) => count > 0)
                  .map(([status, count]) => (
                    <div key={status} className="flex items-center justify-between text-sm">
                      <StatusBadge status={status} />
                      <span className="font-medium text-slate-700">{count}</span>
                    </div>
                  ))}
                {Object.values(summary.applications.statusBreakdown).every((c) => c === 0) && (
                  <p className="text-sm text-slate-400">No applications yet.</p>
                )}
              </div>
            </div>

            <div className="card p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Jobs by source</h2>
              <div className="space-y-2">
                {summary.jobs.bySource.length === 0 && <p className="text-sm text-slate-400">No jobs yet.</p>}
                {summary.jobs.bySource.map((row) => (
                  <div key={row.source} className="flex items-center justify-between text-sm">
                    <span className="capitalize text-slate-600">{row.source.replace(/_/g, ' ')}</span>
                    <span className="font-medium text-slate-700">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Upcoming interviews</h2>
              {upcomingLoading && <LoadingSpinner />}
              {!upcomingLoading && upcoming?.upcomingInterviews?.length === 0 && <p className="text-sm text-slate-400">None in the next 14 days.</p>}
              <ul className="space-y-2">
                {upcoming?.upcomingInterviews?.map((iv) => (
                  <li key={iv._id} className="text-sm">
                    <Link to={`/interviews/${iv._id}`} className="font-medium text-brand-600 hover:underline">
                      {iv.companyId?.name || 'Unknown company'}
                    </Link>
                    <p className="text-xs text-slate-500">{formatDate(iv.interviewDate)}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Follow-ups due</h2>
              {!upcomingLoading && upcoming?.followUpsDue?.length === 0 && <p className="text-sm text-slate-400">Nothing due.</p>}
              <ul className="space-y-2">
                {upcoming?.followUpsDue?.map((app) => (
                  <li key={app._id} className="text-sm">
                    <Link to={`/applications/${app._id}`} className="font-medium text-brand-600 hover:underline">
                      {app.companyId?.name} - {app.jobId?.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {app.followUpCount}/2 used - due {formatDate(app.nextFollowUpAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Upcoming reminders</h2>
              {!upcomingLoading && upcoming?.upcomingReminders?.length === 0 && <p className="text-sm text-slate-400">Nothing scheduled.</p>}
              <ul className="space-y-2">
                {upcoming?.upcomingReminders?.map((r) => (
                  <li key={r._id} className="text-sm">
                    <p className="font-medium text-slate-700">{r.title}</p>
                    <p className="text-xs text-slate-500">{formatDate(r.reminderAt)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Recent activity</h2>
            {activity?.length === 0 && <p className="text-sm text-slate-400">No activity recorded yet.</p>}
            <ul className="divide-y divide-slate-100">
              {activity?.map((a) => (
                <li key={a._id} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-600">
                    <span className="font-medium capitalize">{a.entityType}</span> {a.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs text-slate-400">{formatDate(a.performedAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

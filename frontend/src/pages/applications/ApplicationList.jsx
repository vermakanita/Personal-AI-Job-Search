import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { applicationsApi } from '../../api/applications';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';

const STATUSES = [
  'Draft', 'Ready to Apply', 'Applied', 'Email Sent', 'Application Submitted', 'Acknowledgement Received',
  'Recruiter Replied', 'Shortlisted', 'Assessment', 'Interview Scheduled', 'Interviewing', 'Selected',
  'Rejected', 'Withdrawn', 'Closed', 'Blocked', 'Skipped',
];

export default function ApplicationList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const status = searchParams.get('status') || '';
  const followUpDue = searchParams.get('followUpDue') === 'true';

  const { data, isLoading } = useQuery({
    queryKey: ['applications', page, status, followUpDue],
    queryFn: () => applicationsApi.list({ page, limit: 15, status: status || undefined, followUpDue: followUpDue || undefined }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Applications</h1>
        <p className="text-sm text-slate-500">Create a new application from a job's detail page.</p>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-3">
        <select
          className="input max-w-xs"
          value={status}
          onChange={(e) => {
            setPage(1);
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set('status', e.target.value);
            else next.delete('status');
            setSearchParams(next);
          }}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={followUpDue}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              if (e.target.checked) next.set('followUpDue', 'true');
              else next.delete('followUpDue');
              setSearchParams(next);
            }}
          />
          Follow-up due only
        </label>
      </div>

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && <EmptyState title="No applications yet" description="Applications are created from a job's detail page." />}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Job</th>
                <th>Company</th>
                <th>Status</th>
                <th>Follow-ups</th>
                <th>Next follow-up</th>
                <th>Applied</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a._id}>
                  <td>
                    <Link to={`/applications/${a._id}`} className="font-medium text-brand-600 hover:underline">
                      {a.jobId?.title || 'Unknown job'}
                    </Link>
                  </td>
                  <td>{a.companyId?.name || '-'}</td>
                  <td>
                    <StatusBadge status={a.status} />
                  </td>
                  <td>
                    {a.followUpCount}/{a.maxFollowUps}
                    {a.followUpsPaused && <span className="ml-1 text-xs text-slate-400">(paused)</span>}
                  </td>
                  <td>{a.nextFollowUpAt ? new Date(a.nextFollowUpAt).toLocaleDateString() : '-'}</td>
                  <td>{a.appliedAt ? new Date(a.appliedAt).toLocaleDateString() : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}

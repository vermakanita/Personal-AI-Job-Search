import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { interviewsApi } from '../../api/interviews';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';

export default function InterviewList() {
  const [page, setPage] = useState(1);
  const [upcomingOnly, setUpcomingOnly] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['interviews', page, upcomingOnly],
    queryFn: () => interviewsApi.list({ page, limit: 15, upcoming: upcomingOnly || undefined }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Interview Center</h1>
        <p className="text-sm text-slate-500">Schedule interviews from an application's detail page.</p>
      </div>

      <div className="card p-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={upcomingOnly} onChange={(e) => setUpcomingOnly(e.target.checked)} />
          Upcoming only
        </label>
      </div>

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && <EmptyState title="No interviews yet" />}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Round</th>
                <th>Type</th>
                <th>Date</th>
                <th>Status</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((iv) => (
                <tr key={iv._id}>
                  <td>
                    <Link to={`/interviews/${iv._id}`} className="font-medium text-brand-600 hover:underline">
                      {iv.companyId?.name || 'Unknown'}
                    </Link>
                  </td>
                  <td>{iv.round}</td>
                  <td className="capitalize">{iv.interviewType}</td>
                  <td>{new Date(iv.interviewDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td>
                    <StatusBadge status={iv.status} />
                  </td>
                  <td>
                    <StatusBadge status={iv.outcome} />
                  </td>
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

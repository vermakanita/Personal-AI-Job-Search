import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { discoveryApi } from '../../api/discovery';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

const AUTO_APPLY_LABELS = {
  not_attempted: 'Not attempted',
  applied: 'Applied automatically',
  blocked_no_email: 'HR email missing',
  skipped_duplicate: 'Duplicate - skipped',
  skipped_low_match: 'Low match - skipped',
  skipped_cap_reached: 'Daily cap reached',
  failed: 'Send failed',
};

export default function DiscoveryPage() {
  const [tab, setTab] = useState('jobs'); // 'jobs' | 'runs'
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data: config } = useQuery({ queryKey: ['discovery', 'config'], queryFn: () => discoveryApi.getConfig() });

  const { data, isLoading } = useQuery({
    queryKey: ['discovery', tab, page],
    queryFn: () =>
      tab === 'jobs'
        ? discoveryApi.listJobs({ page, limit: 20, minMatchScore: 1 })
        : discoveryApi.listRuns({ page, limit: 20 }),
  });

  const runNowMutation = useMutation({
    mutationFn: () => discoveryApi.runNow(),
    onSuccess: (run) => {
      toast.success(
        `Run complete: ${run.counts.newJobs} new jobs, ${run.counts.applied} applied, ${run.counts.blockedNoEmail} missing HR email`
      );
      queryClient.invalidateQueries({ queryKey: ['discovery'] });
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">AI Job Discovery</h1>
          <p className="text-sm text-slate-500">
            {config?.jobProviderConfigured ? 'Searches automatically on a schedule, or run it now.' : 'Job search provider not configured yet - see README.'}
          </p>
        </div>
        <button className="btn-primary" onClick={() => runNowMutation.mutate()} disabled={runNowMutation.isPending || !config?.jobProviderConfigured}>
          {runNowMutation.isPending ? 'Searching...' : 'Run now'}
        </button>
      </div>

      {!config?.aiConfigured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          AI matching/drafting isn't configured (AI_API_KEY missing) - jobs will be discovered but saved unscored, and
          nothing will be auto-applied to until it's set.
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200">
        <button
          onClick={() => {
            setTab('jobs');
            setPage(1);
          }}
          className={`px-3 py-2 text-sm font-medium ${tab === 'jobs' ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Discovered jobs
        </button>
        <button
          onClick={() => {
            setTab('runs');
            setPage(1);
          }}
          className={`px-3 py-2 text-sm font-medium ${tab === 'runs' ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Run history
        </button>
      </div>

      {isLoading && <LoadingSpinner />}

      {tab === 'jobs' && !isLoading && data?.items?.length === 0 && (
        <EmptyState title="No AI-discovered jobs yet" description="Click Run now, or wait for the next scheduled search." />
      )}

      {tab === 'jobs' && !isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Company</th>
                <th>Match score</th>
                <th>Auto-apply status</th>
                <th>HR email</th>
                <th>Discovered</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((job) => (
                <tr key={job._id}>
                  <td>
                    <Link to={`/jobs/${job._id}`} className="font-medium text-brand-600 hover:underline">
                      {job.title}
                    </Link>
                  </td>
                  <td>{job.companyId?.name || 'Unknown'}</td>
                  <td>{job.matchScore ?? '-'}</td>
                  <td>
                    <StatusBadge status={job.autoApplyStatus} className="whitespace-nowrap" />
                    {AUTO_APPLY_LABELS[job.autoApplyStatus] && <span className="ml-1 text-xs text-slate-400">{AUTO_APPLY_LABELS[job.autoApplyStatus]}</span>}
                  </td>
                  <td className="text-xs">{job.hrEmail || <span className="text-slate-400">none found</span>}</td>
                  <td>{new Date(job.discoveredAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}

      {tab === 'runs' && !isLoading && data?.items?.length === 0 && <EmptyState title="No discovery runs yet" />}

      {tab === 'runs' && !isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Started</th>
                <th>Trigger</th>
                <th>Status</th>
                <th>Fetched</th>
                <th>New</th>
                <th>Applied</th>
                <th>Blocked (no email)</th>
                <th>Skipped</th>
                <th>Failed</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((run) => (
                <tr key={run._id}>
                  <td>{formatDate(run.startedAt)}</td>
                  <td className="capitalize">{run.triggeredBy}</td>
                  <td>
                    <StatusBadge status={run.status} />
                  </td>
                  <td>{run.counts.fetched}</td>
                  <td>{run.counts.newJobs}</td>
                  <td>{run.counts.applied}</td>
                  <td>{run.counts.blockedNoEmail}</td>
                  <td>{run.counts.skippedLowMatch + run.counts.skippedCapReached + run.counts.duplicates}</td>
                  <td>{run.counts.failed}</td>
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

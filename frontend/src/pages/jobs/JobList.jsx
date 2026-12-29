import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { jobsApi } from '../../api/jobs';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import JobForm from './JobForm';

const JOB_STATES = ['discovered', 'saved', 'ignored', 'applied', 'not_relevant', 'archived'];
const REGION_TABS = [
  { value: 'all', label: 'All' },
  { value: 'in', label: 'Indian jobs' },
  { value: 'foreign', label: 'Foreign jobs' },
];

export default function JobList() {
  const [page, setPage] = useState(1);
  const [region, setRegion] = useState('all');
  const [filters, setFilters] = useState({ search: '', jobState: '', workMode: '' });
  const [createOpen, setCreateOpen] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['jobs', page, filters, region],
    queryFn: () =>
      jobsApi.list({
        page,
        limit: 15,
        search: filters.search || undefined,
        jobState: filters.jobState || undefined,
        workMode: filters.workMode || undefined,
        minMatchScore: 1,
        region: region === 'all' ? undefined : region,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => jobsApi.create(payload),
    onSuccess: () => {
      toast.success('Job added');
      setCreateOpen(false);
      setDuplicateInfo(null);
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err) => {
      if (err.response?.status === 409) {
        setDuplicateInfo(err.response.data.error.details.existing);
      } else {
        toast.error(err.message);
      }
    },
  });

  const forceCreate = (lastPayload) => createMutation.mutate({ ...lastPayload, force: true });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Jobs</h1>
        <button className="btn-primary" onClick={() => setCreateOpen(true)}>
          + Add job
        </button>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {REGION_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => {
              setPage(1);
              setRegion(t.value);
            }}
            className={`px-3 py-2 text-sm font-medium ${
              region === t.value ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-3">
        <input
          className="input max-w-xs"
          placeholder="Search title..."
          value={filters.search}
          onChange={(e) => {
            setPage(1);
            setFilters({ ...filters, search: e.target.value });
          }}
        />
        <select
          className="input max-w-xs"
          value={filters.jobState}
          onChange={(e) => {
            setPage(1);
            setFilters({ ...filters, jobState: e.target.value });
          }}
        >
          <option value="">All states</option>
          {JOB_STATES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select
          className="input max-w-xs"
          value={filters.workMode}
          onChange={(e) => {
            setPage(1);
            setFilters({ ...filters, workMode: e.target.value });
          }}
        >
          <option value="">All work modes</option>
          <option value="onsite">Onsite</option>
          <option value="hybrid">Hybrid</option>
          <option value="remote">Remote</option>
        </select>
      </div>

      {isLoading && <LoadingSpinner />}

      {!isLoading && data?.items?.length === 0 && (
        <EmptyState title="No jobs found" description="Add a job manually, or adjust your filters." />
      )}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Company</th>
                <th>Location</th>
                <th>Work mode</th>
                <th>Match score</th>
                <th>State</th>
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
                  <td>{job.location || '-'}</td>
                  <td className="capitalize">{job.workMode}</td>
                  <td>{job.matchScore ?? '-'}</td>
                  <td>
                    <StatusBadge status={job.jobState} />
                  </td>
                  <td>{new Date(job.discoveredAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} title="Add a job" onClose={() => setCreateOpen(false)} wide>
        <JobForm
          submitting={createMutation.isPending}
          error={createMutation.isError && createMutation.error.response?.status !== 409 ? createMutation.error.message : null}
          onSubmit={(payload) => createMutation.mutate(payload)}
        />
        {duplicateInfo && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p>
              A matching job already exists: <strong>{duplicateInfo.title}</strong>. Creating it again will add a separate entry.
            </p>
            <div className="mt-2 flex gap-2">
              <Link to={`/jobs/${duplicateInfo._id}`} className="btn-secondary">
                View existing
              </Link>
              <button className="btn-primary" onClick={() => forceCreate(createMutation.variables)}>
                Create anyway
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

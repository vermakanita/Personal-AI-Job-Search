import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { companiesApi } from '../../api/companies';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import CompanyForm from './CompanyForm';

export default function CompanyDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ['companies', id], queryFn: () => companiesApi.get(id) });

  const updateMutation = useMutation({
    mutationFn: (payload) => companiesApi.update(id, payload),
    onSuccess: () => {
      toast.success('Company updated');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['companies', id] });
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (!data) return null;

  const { company, jobs, recruiters, applications, interviews } = data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{company.name}</h1>
          <p className="text-sm text-slate-500">{company.industry || 'Industry unknown'} - {company.location || 'Location unknown'}</p>
          <div className="mt-2">
            <StatusBadge status={company.verificationStatus} />
          </div>
        </div>
        <div className="flex gap-2">
          {company.website && (
            <a href={company.website} target="_blank" rel="noreferrer" className="btn-secondary">
              Website
            </a>
          )}
          <button className="btn-secondary" onClick={() => setEditOpen(true)}>
            Edit
          </button>
        </div>
      </div>

      {company.notes && (
        <div className="card p-4">
          <h2 className="mb-1 text-sm font-semibold text-slate-700">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-slate-600">{company.notes}</p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Jobs ({jobs.length})</h2>
          {jobs.length === 0 && <p className="text-sm text-slate-400">No jobs recorded yet.</p>}
          <ul className="space-y-2">
            {jobs.map((j) => (
              <li key={j._id} className="flex items-center justify-between text-sm">
                <Link to={`/jobs/${j._id}`} className="text-brand-600 hover:underline">
                  {j.title}
                </Link>
                <StatusBadge status={j.jobState} />
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Recruiters ({recruiters.length})</h2>
          {recruiters.length === 0 && <p className="text-sm text-slate-400">None recorded yet.</p>}
          <ul className="space-y-2">
            {recruiters.map((r) => (
              <li key={r._id} className="text-sm">
                <Link to={`/recruiters/${r._id}`} className="text-brand-600 hover:underline">
                  {r.name}
                </Link>
                {r.designation && <span className="text-slate-400"> - {r.designation}</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Applications ({applications.length})</h2>
          {applications.length === 0 && <p className="text-sm text-slate-400">None yet.</p>}
          <ul className="space-y-2">
            {applications.map((a) => (
              <li key={a._id} className="flex items-center justify-between text-sm">
                <Link to={`/applications/${a._id}`} className="text-brand-600 hover:underline">
                  {a.jobId?.title}
                </Link>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Interviews ({interviews.length})</h2>
          {interviews.length === 0 && <p className="text-sm text-slate-400">None yet.</p>}
          <ul className="space-y-2">
            {interviews.map((iv) => (
              <li key={iv._id} className="flex items-center justify-between text-sm">
                <Link to={`/interviews/${iv._id}`} className="text-brand-600 hover:underline">
                  Round {iv.round} - {iv.interviewType}
                </Link>
                <StatusBadge status={iv.status} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Modal open={editOpen} title="Edit company" onClose={() => setEditOpen(false)}>
        <CompanyForm initial={company} submitting={updateMutation.isPending} onSubmit={(payload) => updateMutation.mutate(payload)} submitLabel="Save changes" />
      </Modal>
    </div>
  );
}

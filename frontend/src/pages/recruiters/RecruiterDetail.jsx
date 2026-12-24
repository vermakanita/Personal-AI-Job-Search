import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { recruitersApi } from '../../api/recruiters';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import RecruiterForm from './RecruiterForm';

export default function RecruiterDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ['recruiters', id], queryFn: () => recruitersApi.get(id) });

  const updateMutation = useMutation({
    mutationFn: (payload) => recruitersApi.update(id, payload),
    onSuccess: () => {
      toast.success('Contact updated');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['recruiters', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) return <LoadingSpinner />;
  if (!data) return null;
  const { recruiter, applications, emails } = data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{recruiter.name}</h1>
          <p className="text-sm text-slate-500">
            {recruiter.designation || 'Designation unknown'} at{' '}
            <Link to={`/companies/${recruiter.companyId._id}`} className="text-brand-600 hover:underline">
              {recruiter.companyId.name}
            </Link>
          </p>
          <div className="mt-2">
            <StatusBadge status={recruiter.verificationStatus} />
          </div>
        </div>
        <button className="btn-secondary" onClick={() => setEditOpen(true)}>
          Edit
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Contact details</h2>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Email</dt>
              <dd>{recruiter.email || 'Unknown'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Phone</dt>
              <dd>{recruiter.phone || 'Unknown'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">LinkedIn</dt>
              <dd>
                {recruiter.linkedinProfile ? (
                  <a href={recruiter.linkedinProfile} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                    Profile
                  </a>
                ) : (
                  'Unknown'
                )}
              </dd>
            </div>
          </dl>
          {recruiter.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{recruiter.notes}</p>}
        </div>

        <div className="card p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Applications ({applications.length})</h2>
          {applications.length === 0 && <p className="text-sm text-slate-400">None linked yet.</p>}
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
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Email history ({emails.length})</h2>
          {emails.length === 0 && <p className="text-sm text-slate-400">None yet.</p>}
          <ul className="space-y-2">
            {emails.map((e) => (
              <li key={e._id} className="text-sm">
                <p className="font-medium text-slate-700">{e.subject || '(no subject)'}</p>
                <StatusBadge status={e.status} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Modal open={editOpen} title="Edit contact" onClose={() => setEditOpen(false)}>
        <RecruiterForm initial={recruiter} submitting={updateMutation.isPending} onSubmit={(payload) => updateMutation.mutate(payload)} submitLabel="Save changes" />
      </Modal>
    </div>
  );
}

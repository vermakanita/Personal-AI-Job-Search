import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { jobsApi } from '../../api/jobs';
import { applicationsApi } from '../../api/applications';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import JobForm from './JobForm';

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [duplicateApp, setDuplicateApp] = useState(null);

  const { data, isLoading } = useQuery({ queryKey: ['jobs', id], queryFn: () => jobsApi.get(id) });

  const updateMutation = useMutation({
    mutationFn: (payload) => jobsApi.update(id, payload),
    onSuccess: () => {
      toast.success('Job updated');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['jobs', id] });
    },
  });

  const stateMutation = useMutation({
    mutationFn: (payload) => jobsApi.updateState(id, payload),
    onSuccess: () => {
      toast.success('Job status updated');
      queryClient.invalidateQueries({ queryKey: ['jobs', id] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => jobsApi.archive(id),
    onSuccess: () => {
      toast.success('Job archived');
      queryClient.invalidateQueries({ queryKey: ['jobs', id] });
    },
  });

  const createApplicationMutation = useMutation({
    mutationFn: () => applicationsApi.create({ jobId: id }),
    onSuccess: (app) => {
      toast.success('Application created');
      navigate(`/applications/${app._id}`);
    },
    onError: (err) => {
      if (err.response?.status === 409) setDuplicateApp(err.response.data.error.details.existing);
      else toast.error(err.message);
    },
  });

  if (isLoading) return <LoadingSpinner />;
  if (!data) return null;

  const { job, application, recruiters } = data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{job.title}</h1>
          <p className="text-sm text-slate-500">
            <Link to={`/companies/${job.companyId._id}`} className="text-brand-600 hover:underline">
              {job.companyId.name}
            </Link>{' '}
            - {job.location || 'Location unknown'} - <span className="capitalize">{job.workMode}</span>
          </p>
          <div className="mt-2 flex gap-2">
            <StatusBadge status={job.jobState} />
            <StatusBadge status={job.jobStatus} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {job.jobUrl && (
            <a href={job.jobUrl} target="_blank" rel="noreferrer" className="btn-secondary">
              Open original link
            </a>
          )}
          <button className="btn-secondary" onClick={() => setEditOpen(true)}>
            Edit
          </button>
          <button className="btn-secondary" onClick={() => stateMutation.mutate({ jobState: 'saved' })}>
            Save job
          </button>
          <button className="btn-secondary" onClick={() => stateMutation.mutate({ jobState: 'not_relevant' })}>
            Not relevant
          </button>
          <button className="btn-secondary" onClick={() => stateMutation.mutate({ jobStatus: 'expired' })}>
            Mark expired
          </button>
          <button className="btn-danger" onClick={() => archiveMutation.mutate()}>
            Archive
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Description</h2>
          <p className="whitespace-pre-wrap text-sm text-slate-600">{job.description || 'No description saved.'}</p>

          <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-700">Required skills</h2>
          <div className="flex flex-wrap gap-1.5">
            {job.requiredSkills?.length ? (
              job.requiredSkills.map((s) => (
                <span key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                  {s}
                </span>
              ))
            ) : (
              <p className="text-sm text-slate-400">None recorded.</p>
            )}
          </div>

          {job.matchScore != null && (
            <>
              <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-700">AI match analysis</h2>
              <p className="text-sm text-slate-600">
                Match score: <strong>{job.matchScore}</strong> (estimate, not a guarantee)
              </p>
              {job.matchExplanation && <p className="mt-1 text-sm text-slate-500">{job.matchExplanation}</p>}
            </>
          )}

          {job.discoveredBy === 'ai_auto' && (
            <>
              <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-700">AI discovery & auto-apply</h2>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge status={job.autoApplyStatus} />
                {job.hrEmail && (
                  <span className="text-slate-600">
                    HR email: <strong>{job.hrEmail}</strong> ({job.hrEmailSource === 'company_career_page' ? "company's official page" : 'job posting'})
                  </span>
                )}
              </div>
              {job.autoApplyReason && <p className="mt-1 text-sm text-slate-500">{job.autoApplyReason}</p>}
              {job.autoApplyStatus === 'blocked_no_email' && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No genuine HR email was found automatically. You can still apply manually using the link above, or
                  add a recruiter contact yourself once you find one.
                </p>
              )}
            </>
          )}

          <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-700">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-slate-600">{job.notes || 'No notes.'}</p>
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Application</h2>
            {application ? (
              <Link to={`/applications/${application._id}`} className="text-sm font-medium text-brand-600 hover:underline">
                View application ({application.status})
              </Link>
            ) : (
              <button className="btn-primary w-full" onClick={() => createApplicationMutation.mutate()}>
                Create application
              </button>
            )}
            {duplicateApp && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                An application already exists for this job.{' '}
                <Link to={`/applications/${duplicateApp._id}`} className="underline">
                  View it
                </Link>
              </div>
            )}
          </div>

          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Recruiters at this company</h2>
            {recruiters?.length ? (
              <ul className="space-y-1">
                {recruiters.map((r) => (
                  <li key={r._id} className="text-sm">
                    <Link to={`/recruiters/${r._id}`} className="text-brand-600 hover:underline">
                      {r.name}
                    </Link>
                    {r.designation && <span className="text-slate-400"> - {r.designation}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">None recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      <Modal open={editOpen} title="Edit job" onClose={() => setEditOpen(false)} wide>
        <JobForm initial={job} submitting={updateMutation.isPending} onSubmit={(payload) => updateMutation.mutate(payload)} submitLabel="Save changes" />
      </Modal>
    </div>
  );
}

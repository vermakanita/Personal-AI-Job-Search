import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { applicationsApi } from '../../api/applications';
import { emailsApi } from '../../api/emails';
import { interviewsApi } from '../../api/interviews';
import { remindersApi } from '../../api/reminders';
import { resumesApi } from '../../api/resumes';
import { integrationsApi } from '../../api/profile';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import EmailComposeForm from './EmailComposeForm';
import ReceivedEmailForm from './ReceivedEmailForm';
import InterviewForm from '../interviews/InterviewForm';
import ReminderForm from '../reminders/ReminderForm';

const STATUSES = [
  'Draft', 'Ready to Apply', 'Applied', 'Email Sent', 'Application Submitted', 'Acknowledgement Received',
  'Recruiter Replied', 'Shortlisted', 'Assessment', 'Interview Scheduled', 'Interviewing', 'Selected',
  'Rejected', 'Withdrawn', 'Closed', 'Blocked', 'Skipped',
];

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function ApplicationDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [modal, setModal] = useState(null); // 'status' | 'compose' | 'received' | 'interview' | 'reminder' | 'followUpFail'
  const [statusForm, setStatusForm] = useState({ status: '', note: '' });

  const { data, isLoading } = useQuery({ queryKey: ['applications', id], queryFn: () => applicationsApi.get(id) });
  const { data: resumes } = useQuery({ queryKey: ['resumes'], queryFn: () => resumesApi.list() });
  const { data: integrations } = useQuery({ queryKey: ['integrations'], queryFn: () => integrationsApi.get() });
  const gmailConnected = integrations?.gmail?.connectionStatus === 'connected';

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['applications', id] });

  const statusMutation = useMutation({
    mutationFn: (payload) => applicationsApi.updateStatus(id, payload),
    onSuccess: () => {
      toast.success('Status updated');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const followUpMutation = useMutation({
    mutationFn: (payload) => applicationsApi.createFollowUp(id, payload),
    onSuccess: () => {
      toast.success('Follow-up recorded');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  const sendFollowUpMutation = useMutation({
    mutationFn: (payload) => applicationsApi.sendFollowUpEmail(id, payload),
    onSuccess: ({ emailLog }) => {
      toast[emailLog.status === 'sent' ? 'success' : 'error'](emailLog.status === 'sent' ? 'Follow-up sent' : `Follow-up failed: ${emailLog.failureReason}`);
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  const pauseMutation = useMutation({
    mutationFn: (payload) => applicationsApi.pauseFollowUps(id, payload),
    onSuccess: (app) => {
      toast.success(app.followUpsPaused ? 'Follow-ups paused' : 'Follow-ups resumed');
      invalidate();
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (resumeId) => applicationsApi.update(id, { resumeId }),
    onSuccess: () => {
      toast.success('Resume linked');
      invalidate();
    },
  });

  const draftMutation = useMutation({
    mutationFn: (payload) => emailsApi.createDraft({ applicationId: id, ...payload }),
    onSuccess: () => {
      toast.success('Draft saved');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const sendMutation = useMutation({
    mutationFn: (payload) => emailsApi.send({ applicationId: id, ...payload }),
    onSuccess: () => {
      toast.success('Recorded as sent');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  const receivedMutation = useMutation({
    mutationFn: (payload) => emailsApi.createReceived({ applicationId: id, ...payload }),
    onSuccess: () => {
      toast.success('Reply logged - follow-ups paused');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const interviewMutation = useMutation({
    mutationFn: (payload) => interviewsApi.create(payload),
    onSuccess: () => {
      toast.success('Interview scheduled');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const reminderMutation = useMutation({
    mutationFn: (payload) => remindersApi.create(payload),
    onSuccess: () => {
      toast.success('Reminder created');
      setModal(null);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  if (isLoading) return <LoadingSpinner />;
  if (!data) return null;

  const { application: app, emails, interviews, reminders } = data;
  const followUpBlocked = app.followUpsPaused || app.followUpCount >= app.maxFollowUps;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{app.jobId?.title}</h1>
          <p className="text-sm text-slate-500">
            <Link to={`/companies/${app.companyId._id}`} className="text-brand-600 hover:underline">
              {app.companyId.name}
            </Link>
          </p>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge status={app.status} />
            <span className="text-xs text-slate-400">Attempt #{app.attemptNumber}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            onClick={() => {
              setStatusForm({ status: app.status, note: '' });
              setModal('status');
            }}
          >
            Change status
          </button>
          <Link to={`/jobs/${app.jobId._id}`} className="btn-secondary">
            View job
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-3 p-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Follow-ups</h2>
            <span className="text-sm font-medium text-slate-600">
              {app.followUpCount}/{app.maxFollowUps} used
            </span>
          </div>
          {followUpBlocked && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              {app.followUpsPaused ? 'Follow-ups are paused for this application.' : 'Maximum follow-ups already used.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={followUpBlocked} onClick={() => setModal('sendFollowUp')}>
              {gmailConnected ? 'Send follow-up email' : 'Compose & record follow-up'}
            </button>
            <button className="btn-secondary" disabled={followUpBlocked} onClick={() => followUpMutation.mutate({ outcome: 'sent' })}>
              Record follow-up sent
            </button>
            <button className="btn-secondary" disabled={followUpBlocked} onClick={() => setModal('followUpFail')}>
              Record follow-up failed
            </button>
            <button className="btn-secondary" onClick={() => pauseMutation.mutate({ paused: !app.followUpsPaused })}>
              {app.followUpsPaused ? 'Resume follow-ups' : 'Pause follow-ups'}
            </button>
          </div>
          {app.followUpHistory?.length > 0 && (
            <ul className="divide-y divide-slate-100 text-sm">
              {app.followUpHistory.map((f, idx) => (
                <li key={idx} className="flex items-center justify-between py-1.5">
                  <span>
                    Attempt #{f.attemptNumber} - <StatusBadge status={f.status} />
                  </span>
                  <span className="text-xs text-slate-400">{formatDate(f.sentAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-slate-700">Resume used</h2>
          <select
            className="input"
            value={app.resumeId?._id || app.resumeId || ''}
            onChange={(e) => resumeMutation.mutate(e.target.value || null)}
          >
            <option value="">None selected</option>
            {resumes?.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name} (v{r.version})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Status timeline</h2>
        <ul className="space-y-2 border-l border-slate-200 pl-4">
          {app.statusHistory?.map((h, idx) => (
            <li key={idx} className="relative text-sm">
              <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-brand-500" />
              <StatusBadge status={h.status} /> <span className="text-slate-400">{formatDate(h.changedAt)}</span>
              {h.note && <p className="mt-0.5 text-slate-600">{h.note}</p>}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Email communications ({emails.length})</h2>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setModal('compose')}>
                Compose
              </button>
              <button className="btn-secondary" onClick={() => setModal('received')}>
                Log reply
              </button>
            </div>
          </div>
          {emails.length === 0 && <p className="text-sm text-slate-400">No emails recorded yet.</p>}
          <ul className="space-y-2">
            {emails.map((e) => (
              <li key={e._id} className="rounded-lg border border-slate-100 p-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">{e.subject || '(no subject)'}</span>
                  <StatusBadge status={e.status} />
                </div>
                <p className="text-xs text-slate-400">
                  {e.direction === 'sent' ? `To: ${e.to}` : `From: ${e.from}`} - {formatDate(e.sentAt || e.receivedAt || e.createdAt)}
                </p>
                {e.failureReason && <p className="mt-1 text-xs text-red-600">Failed: {e.failureReason}</p>}
              </li>
            ))}
          </ul>
        </div>

        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Interviews ({interviews.length})</h2>
            <button className="btn-secondary" onClick={() => setModal('interview')}>
              Schedule
            </button>
          </div>
          {interviews.length === 0 && <p className="text-sm text-slate-400">None scheduled yet.</p>}
          <ul className="space-y-2">
            {interviews.map((iv) => (
              <li key={iv._id} className="flex items-center justify-between text-sm">
                <Link to={`/interviews/${iv._id}`} className="text-brand-600 hover:underline">
                  Round {iv.round} - {iv.interviewType}
                </Link>
                <span className="flex items-center gap-2">
                  <StatusBadge status={iv.status} />
                  <span className="text-xs text-slate-400">{formatDate(iv.interviewDate)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Reminders ({reminders.length})</h2>
          <button className="btn-secondary" onClick={() => setModal('reminder')}>
            Add reminder
          </button>
        </div>
        {reminders.length === 0 && <p className="text-sm text-slate-400">None yet.</p>}
        <ul className="space-y-2">
          {reminders.map((r) => (
            <li key={r._id} className="flex items-center justify-between text-sm">
              <span>{r.title}</span>
              <span className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                <span className="text-xs text-slate-400">{formatDate(r.reminderAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {app.notes && (
        <div className="card p-4">
          <h2 className="mb-1 text-sm font-semibold text-slate-700">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-slate-600">{app.notes}</p>
        </div>
      )}

      {/* Modals */}
      <Modal open={modal === 'status'} title="Change status" onClose={() => setModal(null)}>
        <div className="space-y-4">
          <div>
            <label className="label">New status</label>
            <select className="input" value={statusForm.status} onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Note (optional)</label>
            <textarea className="input" rows={2} value={statusForm.note} onChange={(e) => setStatusForm({ ...statusForm, note: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <button className="btn-primary" onClick={() => statusMutation.mutate(statusForm)} disabled={statusMutation.isPending}>
              Update status
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'followUpFail'} title="Record a failed follow-up" onClose={() => setModal(null)}>
        <FailedFollowUpForm onSubmit={(payload) => followUpMutation.mutate(payload)} submitting={followUpMutation.isPending} />
      </Modal>

      <Modal open={modal === 'compose'} title="Compose email" onClose={() => setModal(null)} wide>
        <EmailComposeForm
          applicationId={id}
          gmailConnected={gmailConnected}
          submitting={draftMutation.isPending || sendMutation.isPending}
          onSaveDraft={(form) => draftMutation.mutate(form)}
          onSend={(form) => sendMutation.mutate(form)}
        />
      </Modal>

      <Modal open={modal === 'sendFollowUp'} title={`Send follow-up ${app.followUpCount + 1}/${app.maxFollowUps}`} onClose={() => setModal(null)} wide>
        <EmailComposeForm
          applicationId={id}
          gmailConnected={gmailConnected}
          submitting={draftMutation.isPending || sendFollowUpMutation.isPending}
          onSaveDraft={(form) => draftMutation.mutate(form)}
          onSend={(form) => sendFollowUpMutation.mutate(form)}
        />
      </Modal>

      <Modal open={modal === 'received'} title="Log a recruiter reply" onClose={() => setModal(null)} wide>
        <ReceivedEmailForm submitting={receivedMutation.isPending} onSubmit={(form) => receivedMutation.mutate(form)} />
      </Modal>

      <Modal open={modal === 'interview'} title="Schedule an interview" onClose={() => setModal(null)} wide>
        <InterviewForm applicationId={id} submitting={interviewMutation.isPending} onSubmit={(payload) => interviewMutation.mutate(payload)} />
      </Modal>

      <Modal open={modal === 'reminder'} title="Add a reminder" onClose={() => setModal(null)}>
        <ReminderForm relatedType="application" relatedId={id} submitting={reminderMutation.isPending} onSubmit={(payload) => reminderMutation.mutate(payload)} />
      </Modal>
    </div>
  );
}

function FailedFollowUpForm({ onSubmit, submitting }) {
  const [reason, setReason] = useState('');
  return (
    <div className="space-y-4">
      <div>
        <label className="label">Failure reason</label>
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. bounced, mailbox full" />
      </div>
      <div className="flex justify-end">
        <button className="btn-primary" disabled={submitting || !reason} onClick={() => onSubmit({ outcome: 'failed', failureReason: reason })}>
          Record failed attempt
        </button>
      </div>
    </div>
  );
}

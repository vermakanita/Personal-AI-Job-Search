import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { emailsApi } from '../../api/emails';

const CATEGORIES = [
  { value: 'application', label: 'Job Application' },
  { value: 'follow_up_1', label: 'Follow-up 1' },
  { value: 'follow_up_2', label: 'Follow-up 2' },
  { value: 'interview_confirmation', label: 'Interview Confirmation' },
  { value: 'reply', label: 'Recruiter Reply' },
  { value: 'other', label: 'Other' },
];

export default function EmailComposeForm({ applicationId, defaultTo, gmailConnected, onSaveDraft, onSend, submitting, error }) {
  const [form, setForm] = useState({ to: defaultTo || '', subject: '', body: '', emailType: 'application' });
  const [missingInfo, setMissingInfo] = useState([]);

  const aiDraftMutation = useMutation({
    mutationFn: () => emailsApi.aiDraft({ applicationId, kind: form.emailType }),
    onSuccess: (draft) => {
      setForm((f) => ({ ...f, subject: draft.subject, body: draft.body }));
      setMissingInfo(draft.missingInfo || []);
      toast.success('AI draft generated - review before sending');
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  return (
    <div className="space-y-4">
      <div>
        <label className="label">To</label>
        <input className="input" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="recruiter@company.com" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Subject</label>
          <input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        </div>
        <div>
          <label className="label">Category</label>
          <select className="input" value={form.emailType} onChange={(e) => setForm({ ...form, emailType: e.target.value })}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="label mb-0">Message</label>
          <button
            type="button"
            className="text-xs font-medium text-brand-600 hover:underline disabled:opacity-50"
            onClick={() => aiDraftMutation.mutate()}
            disabled={aiDraftMutation.isPending}
          >
            {aiDraftMutation.isPending ? 'Drafting...' : '✨ AI draft'}
          </button>
        </div>
        <textarea className="input" rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
      </div>

      {missingInfo.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
          <p className="font-medium">Review before sending - the AI draft is missing:</p>
          <ul className="mt-1 list-disc pl-4">
            {missingInfo.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-slate-400">
        {gmailConnected
          ? 'Gmail is connected - "Send" will actually deliver this email.'
          : 'Gmail is not connected - "Send" only records that you sent this yourself; it does not deliver it.'}
      </p>

      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={submitting} onClick={() => onSaveDraft(form)}>
          Save as draft
        </button>
        <button type="button" className="btn-primary" disabled={submitting} onClick={() => onSend(form)}>
          {submitting ? 'Sending...' : gmailConnected ? 'Send' : 'Record as sent'}
        </button>
      </div>
    </div>
  );
}

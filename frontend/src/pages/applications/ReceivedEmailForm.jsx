import { useState } from 'react';

export default function ReceivedEmailForm({ defaultFrom, onSubmit, submitting, error }) {
  const [form, setForm] = useState({ from: defaultFrom || '', subject: '', body: '' });

  return (
    <div className="space-y-4">
      <div>
        <label className="label">From</label>
        <input className="input" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} placeholder="recruiter@company.com" />
      </div>
      <div>
        <label className="label">Subject</label>
        <input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
      </div>
      <div>
        <label className="label">Message</label>
        <textarea className="input" rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <p className="text-xs text-slate-400">Logging a reply pauses automated follow-ups for this application.</p>

      <div className="flex justify-end">
        <button type="button" className="btn-primary" disabled={submitting} onClick={() => onSubmit(form)}>
          {submitting ? 'Saving...' : 'Log reply'}
        </button>
      </div>
    </div>
  );
}

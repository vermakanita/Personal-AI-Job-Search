import { useState } from 'react';

const TYPES = ['HR', 'technical', 'managerial', 'coding', 'assignment', 'other'];
const MODES = ['online', 'offline', 'phone'];

function toLocalInputValue(date) {
  const d = date ? new Date(date) : new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function InterviewForm({ initial, applicationId, onSubmit, submitting, error, submitLabel = 'Schedule interview' }) {
  const [form, setForm] = useState({
    round: initial?.round || 1,
    roundName: initial?.roundName || '',
    interviewType: initial?.interviewType || 'technical',
    interviewDate: toLocalInputValue(initial?.interviewDate),
    mode: initial?.mode || 'online',
    meetingLink: initial?.meetingLink || '',
    location: initial?.location || '',
    interviewerName: initial?.interviewerName || '',
    interviewerDesignation: initial?.interviewerDesignation || '',
    notes: initial?.notes || '',
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const payload = { ...form, interviewDate: new Date(form.interviewDate).toISOString() };
        if (!initial) payload.applicationId = applicationId;
        onSubmit(payload);
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Round</label>
          <input type="number" min={1} className="input" value={form.round} onChange={(e) => setForm({ ...form, round: Number(e.target.value) })} />
        </div>
        <div>
          <label className="label">Round name</label>
          <input className="input" value={form.roundName} onChange={(e) => setForm({ ...form, roundName: e.target.value })} placeholder="e.g. Technical screen" />
        </div>
        <div>
          <label className="label">Type</label>
          <select className="input" value={form.interviewType} onChange={(e) => setForm({ ...form, interviewType: e.target.value })}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Mode</label>
          <select className="input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
            {MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">Date & time</label>
          <input type="datetime-local" className="input" value={form.interviewDate} onChange={(e) => setForm({ ...form, interviewDate: e.target.value })} required />
        </div>
        {form.mode === 'online' ? (
          <div className="col-span-2">
            <label className="label">Meeting link</label>
            <input className="input" value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} />
          </div>
        ) : (
          <div className="col-span-2">
            <label className="label">Location</label>
            <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
        )}
        <div>
          <label className="label">Interviewer name</label>
          <input className="input" value={form.interviewerName} onChange={(e) => setForm({ ...form, interviewerName: e.target.value })} />
        </div>
        <div>
          <label className="label">Interviewer designation</label>
          <input className="input" value={form.interviewerDesignation} onChange={(e) => setForm({ ...form, interviewerDesignation: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="label">Notes</label>
        <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

import { useState } from 'react';

const WORK_MODES = ['unknown', 'onsite', 'hybrid', 'remote'];
const SOURCES = ['company_career_page', 'job_board', 'manual_link', 'email_alert', 'linkedin', 'referral', 'other'];

export default function JobForm({ initial, onSubmit, submitting, error, submitLabel = 'Save job' }) {
  const [form, setForm] = useState({
    companyName: initial?.companyId?.name || '',
    title: initial?.title || '',
    jobUrl: initial?.jobUrl || '',
    location: initial?.location || '',
    workMode: initial?.workMode || 'unknown',
    source: initial?.source || 'manual_link',
    requiredExperienceMin: initial?.requiredExperienceMin ?? '',
    requiredExperienceMax: initial?.requiredExperienceMax ?? '',
    salaryMin: initial?.salaryMin ?? '',
    salaryMax: initial?.salaryMax ?? '',
    description: initial?.description || '',
    notes: initial?.notes || '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      requiredExperienceMin: form.requiredExperienceMin === '' ? null : Number(form.requiredExperienceMin),
      requiredExperienceMax: form.requiredExperienceMax === '' ? null : Number(form.requiredExperienceMax),
      salaryMin: form.salaryMin === '' ? null : Number(form.salaryMin),
      salaryMax: form.salaryMax === '' ? null : Number(form.salaryMax),
    };
    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Company name</label>
          <input
            className="input disabled:bg-slate-100 disabled:text-slate-500"
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            disabled={Boolean(initial)}
            title={initial ? 'Change the company from the Companies page instead' : undefined}
            required
          />
        </div>
        <div>
          <label className="label">Job title</label>
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        </div>
      </div>

      <div>
        <label className="label">Job URL</label>
        <input className="input" value={form.jobUrl} onChange={(e) => setForm({ ...form, jobUrl: e.target.value })} placeholder="https://..." />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="label">Location</label>
          <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        </div>
        <div>
          <label className="label">Work mode</label>
          <select className="input" value={form.workMode} onChange={(e) => setForm({ ...form, workMode: e.target.value })}>
            {WORK_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Source</label>
          <select className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div>
          <label className="label">Exp min (yrs)</label>
          <input type="number" step="0.5" className="input" value={form.requiredExperienceMin} onChange={(e) => setForm({ ...form, requiredExperienceMin: e.target.value })} />
        </div>
        <div>
          <label className="label">Exp max (yrs)</label>
          <input type="number" step="0.5" className="input" value={form.requiredExperienceMax} onChange={(e) => setForm({ ...form, requiredExperienceMax: e.target.value })} />
        </div>
        <div>
          <label className="label">Salary min</label>
          <input type="number" className="input" value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} />
        </div>
        <div>
          <label className="label">Salary max</label>
          <input type="number" className="input" value={form.salaryMax} onChange={(e) => setForm({ ...form, salaryMax: e.target.value })} />
        </div>
      </div>

      <div>
        <label className="label">Description</label>
        <textarea className="input" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>

      <div>
        <label className="label">Notes</label>
        <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

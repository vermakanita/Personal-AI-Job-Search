import { useState } from 'react';

export default function CompanyForm({ initial, onSubmit, submitting, error, submitLabel = 'Save company' }) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    website: initial?.website || '',
    careerPage: initial?.careerPage || '',
    linkedinUrl: initial?.linkedinUrl || '',
    industry: initial?.industry || '',
    location: initial?.location || '',
    companySize: initial?.companySize || '',
    sourceUrl: initial?.sourceUrl || '',
    verificationStatus: initial?.verificationStatus || 'unverified',
    notes: initial?.notes || '',
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
      className="space-y-4"
    >
      <div>
        <label className="label">Company name</label>
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Website</label>
          <input className="input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
        </div>
        <div>
          <label className="label">Career page</label>
          <input className="input" value={form.careerPage} onChange={(e) => setForm({ ...form, careerPage: e.target.value })} />
        </div>
        <div>
          <label className="label">LinkedIn URL</label>
          <input className="input" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} />
        </div>
        <div>
          <label className="label">Industry</label>
          <input className="input" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
        </div>
        <div>
          <label className="label">Location</label>
          <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        </div>
        <div>
          <label className="label">Company size</label>
          <input className="input" value={form.companySize} onChange={(e) => setForm({ ...form, companySize: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="label">Source URL (evidence for the details above)</label>
        <input className="input" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} />
      </div>
      <div>
        <label className="label">Verification status</label>
        <select className="input" value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}>
          <option value="unverified">Unverified</option>
          <option value="verified">Verified</option>
          <option value="invalid">Invalid</option>
        </select>
      </div>
      <div>
        <label className="label">Notes</label>
        <textarea className="input" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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

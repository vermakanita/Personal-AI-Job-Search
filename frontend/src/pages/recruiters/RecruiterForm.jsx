import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { companiesApi } from '../../api/companies';

export default function RecruiterForm({ initial, onSubmit, submitting, error, submitLabel = 'Save contact' }) {
  const { data: companies } = useQuery({ queryKey: ['companies', 'all'], queryFn: () => companiesApi.list({ limit: 100 }) });

  const [form, setForm] = useState({
    companyId: initial?.companyId?._id || initial?.companyId || '',
    name: initial?.name || '',
    designation: initial?.designation || '',
    email: initial?.email || '',
    phone: initial?.phone || '',
    linkedinProfile: initial?.linkedinProfile || '',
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
        <label className="label">Company</label>
        <select className="input" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })} required>
          <option value="">Select a company...</option>
          {companies?.items?.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Name</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="label">Designation</label>
          <input className="input" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
        </div>
        <div>
          <label className="label">Email</label>
          <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="label">Phone</label>
          <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="label">LinkedIn profile</label>
        <input className="input" value={form.linkedinProfile} onChange={(e) => setForm({ ...form, linkedinProfile: e.target.value })} />
      </div>
      <div>
        <label className="label">Source URL (evidence)</label>
        <input className="input" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} />
      </div>
      <div>
        <label className="label">Verification status</label>
        <select className="input" value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}>
          <option value="unverified">Unverified</option>
          <option value="verified">Verified (requires a source URL or note)</option>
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

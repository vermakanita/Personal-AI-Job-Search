import { useState } from 'react';

function toLocalInputValue(date) {
  const d = date ? new Date(date) : new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ReminderForm({ relatedType = 'custom', relatedId = null, onSubmit, submitting, error }) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    reminderAt: toLocalInputValue(),
    priority: 'medium',
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...form, relatedType, relatedId, reminderAt: new Date(form.reminderAt).toISOString() });
      }}
      className="space-y-4"
    >
      <div>
        <label className="label">Title</label>
        <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      </div>
      <div>
        <label className="label">Description</label>
        <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Due</label>
          <input type="datetime-local" className="input" value={form.reminderAt} onChange={(e) => setForm({ ...form, reminderAt: e.target.value })} required />
        </div>
        <div>
          <label className="label">Priority</label>
          <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : 'Create reminder'}
        </button>
      </div>
    </form>
  );
}

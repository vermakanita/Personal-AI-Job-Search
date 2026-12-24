import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { remindersApi } from '../../api/reminders';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import ReminderForm from './ReminderForm';

const TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'dismissed', label: 'Dismissed' },
];

function formatDate(value) {
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function RemindersPage() {
  const [tab, setTab] = useState('upcoming');
  const [createOpen, setCreateOpen] = useState(false);
  const queryClient = useQueryClient();

  const params = tab === 'upcoming' ? { upcoming: true } : tab === 'overdue' ? { overdue: true } : { status: tab };

  const { data, isLoading } = useQuery({
    queryKey: ['reminders', tab],
    queryFn: () => remindersApi.list({ ...params, limit: 50 }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['reminders'] });

  const statusMutation = useMutation({
    mutationFn: ({ id, payload }) => remindersApi.updateStatus(id, payload),
    onSuccess: invalidate,
  });

  const createMutation = useMutation({
    mutationFn: (payload) => remindersApi.create(payload),
    onSuccess: () => {
      toast.success('Reminder created');
      setCreateOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Reminders & Tasks</h1>
        <button className="btn-primary" onClick={() => setCreateOpen(true)}>
          + Add reminder
        </button>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-sm font-medium ${tab === t.key ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && <EmptyState title={`No ${tab} reminders`} />}

      {!isLoading && data?.items?.length > 0 && (
        <ul className="table-wrap divide-y divide-slate-100">
          {data.items.map((r) => (
            <li key={r._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-800">{r.title}</p>
                {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                <p className="text-xs text-slate-400">{formatDate(r.reminderAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.priority} />
                <StatusBadge status={r.status} />
                {r.status === 'pending' && (
                  <>
                    <button className="btn-secondary" onClick={() => statusMutation.mutate({ id: r._id, payload: { status: 'completed' } })}>
                      Complete
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() =>
                        statusMutation.mutate({
                          id: r._id,
                          payload: { status: 'snoozed', snoozeUntil: new Date(Date.now() + 86400000).toISOString() },
                        })
                      }
                    >
                      Snooze 1 day
                    </button>
                    <button className="btn-secondary" onClick={() => statusMutation.mutate({ id: r._id, payload: { status: 'dismissed' } })}>
                      Dismiss
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={createOpen} title="Add a reminder" onClose={() => setCreateOpen(false)}>
        <ReminderForm submitting={createMutation.isPending} onSubmit={(payload) => createMutation.mutate(payload)} />
      </Modal>
    </div>
  );
}

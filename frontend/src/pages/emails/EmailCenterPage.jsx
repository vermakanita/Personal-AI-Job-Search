import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { emailsApi } from '../../api/emails';
import { integrationsApi } from '../../api/profile';
import { applicationsApi } from '../../api/applications';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function gmailWebLink(threadId) {
  return threadId ? `https://mail.google.com/mail/u/0/#all/${threadId}` : null;
}

function LinkToApplicationModal({ emailLog, onClose }) {
  const queryClient = useQueryClient();
  const [applicationId, setApplicationId] = useState('');
  const { data } = useQuery({ queryKey: ['applications', 'all'], queryFn: () => applicationsApi.list({ limit: 100 }) });

  const linkMutation = useMutation({
    mutationFn: () => emailsApi.linkUnmatched(emailLog._id, { applicationId }),
    onSuccess: () => {
      toast.success('Email linked to application');
      queryClient.invalidateQueries({ queryKey: ['emails'] });
      onClose();
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  return (
    <Modal open title={`Link "${emailLog.subject || '(no subject)'}"`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {emailLog.direction === 'sent' ? `To: ${emailLog.to}` : `From: ${emailLog.from}`}
        </p>
        <div>
          <label className="label">Application</label>
          <select className="input" value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
            <option value="">Select an application...</option>
            {data?.items?.map((a) => (
              <option key={a._id} value={a._id}>
                {a.companyId?.name} - {a.jobId?.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end">
          <button className="btn-primary" disabled={!applicationId || linkMutation.isPending} onClick={() => linkMutation.mutate()}>
            Link
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function EmailCenterPage() {
  const [tab, setTab] = useState('all'); // 'all' | 'unmatched'
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ subject: '', direction: '', status: '' });
  const [linkingEmail, setLinkingEmail] = useState(null);
  const queryClient = useQueryClient();

  const { data: integrations } = useQuery({ queryKey: ['integrations'], queryFn: () => integrationsApi.get() });

  const { data, isLoading } = useQuery({
    queryKey: ['emails', tab, page, filters],
    queryFn: () =>
      tab === 'unmatched'
        ? emailsApi.listUnmatched({ page, limit: 20 })
        : emailsApi.listAll({
            page,
            limit: 20,
            subject: filters.subject || undefined,
            direction: filters.direction || undefined,
            status: filters.status || undefined,
          }),
  });

  const syncMutation = useMutation({
    mutationFn: () => integrationsApi.syncGmail(),
    onSuccess: (summary) => {
      toast.success(`Synced: ${summary.created} new, ${summary.matched} matched, ${summary.unmatched} unmatched`);
      queryClient.invalidateQueries({ queryKey: ['emails'] });
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  const gmailConnected = integrations?.gmail?.connectionStatus === 'connected';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Email Center</h1>
          <p className="text-sm text-slate-500">
            {gmailConnected
              ? `Gmail connected (${integrations.gmail.accountEmail}) - last synced ${formatDate(integrations.gmail.lastSyncAt)}.`
              : "Compose, send, and log replies from an application's detail page."}
          </p>
        </div>
        {gmailConnected && (
          <button className="btn-secondary" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
            {syncMutation.isPending ? 'Syncing...' : 'Sync now'}
          </button>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        <button
          onClick={() => {
            setTab('all');
            setPage(1);
          }}
          className={`px-3 py-2 text-sm font-medium ${tab === 'all' ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'}`}
        >
          All emails
        </button>
        <button
          onClick={() => {
            setTab('unmatched');
            setPage(1);
          }}
          className={`px-3 py-2 text-sm font-medium ${tab === 'unmatched' ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Unmatched
        </button>
      </div>

      {tab === 'all' && (
        <div className="card flex flex-wrap items-center gap-3 p-3">
          <input
            className="input max-w-xs"
            placeholder="Search by subject..."
            value={filters.subject}
            onChange={(e) => {
              setPage(1);
              setFilters({ ...filters, subject: e.target.value });
            }}
          />
          <select
            className="input max-w-xs"
            value={filters.direction}
            onChange={(e) => {
              setPage(1);
              setFilters({ ...filters, direction: e.target.value });
            }}
          >
            <option value="">All directions</option>
            <option value="sent">Sent</option>
            <option value="received">Received</option>
          </select>
          <select
            className="input max-w-xs"
            value={filters.status}
            onChange={(e) => {
              setPage(1);
              setFilters({ ...filters, status: e.target.value });
            }}
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="received">Received</option>
          </select>
        </div>
      )}

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && (
        <EmptyState title={tab === 'unmatched' ? 'No unmatched emails' : 'No emails recorded yet'} />
      )}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Company / Job</th>
                <th>Direction</th>
                <th>Status</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => (
                <tr key={e._id}>
                  <td>{e.subject || '(no subject)'}</td>
                  <td>
                    {e.applicationId ? (
                      <Link to={`/applications/${e.applicationId._id || e.applicationId}`} className="text-brand-600 hover:underline">
                        {e.applicationId.companyId?.name} - {e.applicationId.jobId?.title}
                      </Link>
                    ) : (
                      <span className="text-slate-400">Unmatched</span>
                    )}
                  </td>
                  <td className="capitalize">{e.direction}</td>
                  <td>
                    <StatusBadge status={e.status} />
                  </td>
                  <td>{formatDate(e.sentAt || e.receivedAt || e.createdAt)}</td>
                  <td className="space-x-2 whitespace-nowrap">
                    {e.gmailThreadId && (
                      <a href={gmailWebLink(e.gmailThreadId)} target="_blank" rel="noreferrer" className="text-xs text-brand-600 hover:underline">
                        Open in Gmail
                      </a>
                    )}
                    {tab === 'unmatched' && (
                      <button className="text-xs font-medium text-brand-600 hover:underline" onClick={() => setLinkingEmail(e)}>
                        Link
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}

      {linkingEmail && <LinkToApplicationModal emailLog={linkingEmail} onClose={() => setLinkingEmail(null)} />}
    </div>
  );
}

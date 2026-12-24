import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { recruitersApi } from '../../api/recruiters';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import RecruiterForm from './RecruiterForm';

export default function RecruiterList() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['recruiters', page, search],
    queryFn: () => recruitersApi.list({ page, limit: 15, search: search || undefined }),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => recruitersApi.create(payload),
    onSuccess: () => {
      toast.success('Contact added');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['recruiters'] });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Recruiters / Contacts</h1>
        <button className="btn-primary" onClick={() => setCreateOpen(true)}>
          + Add contact
        </button>
      </div>

      <div className="card p-3">
        <input
          className="input max-w-xs"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
      </div>

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && <EmptyState title="No contacts yet" description="Add recruiter or HR contact details as you discover them." />}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Company</th>
                <th>Designation</th>
                <th>Email</th>
                <th>Verification</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r._id}>
                  <td>
                    <Link to={`/recruiters/${r._id}`} className="font-medium text-brand-600 hover:underline">
                      {r.name}
                    </Link>
                  </td>
                  <td>{r.companyId?.name || '-'}</td>
                  <td>{r.designation || '-'}</td>
                  <td>{r.email || 'Unknown'}</td>
                  <td>
                    <StatusBadge status={r.verificationStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} title="Add a recruiter contact" onClose={() => setCreateOpen(false)}>
        <RecruiterForm submitting={createMutation.isPending} onSubmit={(payload) => createMutation.mutate(payload)} />
      </Modal>
    </div>
  );
}

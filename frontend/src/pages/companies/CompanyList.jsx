import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { companiesApi } from '../../api/companies';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Pagination from '../../components/common/Pagination';
import Modal from '../../components/common/Modal';
import CompanyForm from './CompanyForm';

export default function CompanyList() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['companies', page, search],
    queryFn: () => companiesApi.list({ page, limit: 15, search: search || undefined }),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => companiesApi.create(payload),
    onSuccess: () => {
      toast.success('Company added');
      setCreateOpen(false);
      setDuplicateInfo(null);
      queryClient.invalidateQueries({ queryKey: ['companies'] });
    },
    onError: (err) => {
      if (err.response?.status === 409) setDuplicateInfo(err.response.data.error.details.existing);
      else toast.error(err.message);
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Companies</h1>
        <button className="btn-primary" onClick={() => setCreateOpen(true)}>
          + Add company
        </button>
      </div>

      <div className="card p-3">
        <input
          className="input max-w-xs"
          placeholder="Search companies..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
      </div>

      {isLoading && <LoadingSpinner />}
      {!isLoading && data?.items?.length === 0 && <EmptyState title="No companies yet" description="Companies are created automatically when you add a job, or you can add one directly." />}

      {!isLoading && data?.items?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Industry</th>
                <th>Location</th>
                <th>Verification</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c._id}>
                  <td>
                    <Link to={`/companies/${c._id}`} className="font-medium text-brand-600 hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  <td>{c.industry || '-'}</td>
                  <td>{c.location || '-'}</td>
                  <td>
                    <StatusBadge status={c.verificationStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} title="Add a company" onClose={() => setCreateOpen(false)}>
        <CompanyForm
          submitting={createMutation.isPending}
          error={createMutation.isError && createMutation.error.response?.status !== 409 ? createMutation.error.message : null}
          onSubmit={(payload) => createMutation.mutate(payload)}
        />
        {duplicateInfo && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            A company named <strong>{duplicateInfo.name}</strong> already exists.{' '}
            <Link to={`/companies/${duplicateInfo._id}`} className="underline">
              View it
            </Link>
          </div>
        )}
      </Modal>
    </div>
  );
}

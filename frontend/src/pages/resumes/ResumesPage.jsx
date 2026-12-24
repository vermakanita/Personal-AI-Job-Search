import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { resumesApi } from '../../api/resumes';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';

function formatSize(bytes) {
  if (!bytes) return '-';
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export default function ResumesPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [name, setName] = useState('');

  const { data: resumes, isLoading } = useQuery({ queryKey: ['resumes'], queryFn: () => resumesApi.list() });

  const uploadMutation = useMutation({
    mutationFn: ({ file, name: resumeName }) => resumesApi.upload(file, { name: resumeName }),
    onSuccess: () => {
      toast.success('Resume uploaded');
      setName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  const setPrimaryMutation = useMutation({
    mutationFn: (id) => resumesApi.update(id, { isPrimary: true }),
    onSuccess: () => {
      toast.success('Primary resume updated');
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
  });

  const handleUpload = (e) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      toast.error('Choose a PDF or DOCX file first');
      return;
    }
    uploadMutation.mutate({ file, name: name || file.name });
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">Resumes</h1>

      <form onSubmit={handleUpload} className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex-1 min-w-[200px]">
          <label className="label">Resume name (optional)</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. MERN Backend-focused resume" />
        </div>
        <div>
          <label className="label">File (PDF or DOCX)</label>
          <input ref={fileInputRef} type="file" accept=".pdf,.docx" className="text-sm" />
        </div>
        <button type="submit" className="btn-primary" disabled={uploadMutation.isPending}>
          {uploadMutation.isPending ? 'Uploading...' : 'Upload resume'}
        </button>
      </form>

      {isLoading && <LoadingSpinner />}
      {!isLoading && resumes?.length === 0 && <EmptyState title="No resumes uploaded yet" description="Upload your resume to link it to applications and track versions." />}

      {!isLoading && resumes?.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Version</th>
                <th>File</th>
                <th>Size</th>
                <th>Primary</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {resumes.map((r) => (
                <tr key={r._id}>
                  <td>{r.name}</td>
                  <td>v{r.version}</td>
                  <td className="text-slate-500">{r.originalFileName}</td>
                  <td>{formatSize(r.fileSizeBytes)}</td>
                  <td>{r.isPrimary ? <span className="text-emerald-600 font-medium">Primary</span> : '-'}</td>
                  <td className="space-x-2">
                    <a className="btn-secondary" href={resumesApi.fileUrl(r._id)} target="_blank" rel="noreferrer">
                      Download
                    </a>
                    {!r.isPrimary && (
                      <button className="btn-secondary" onClick={() => setPrimaryMutation.mutate(r._id)}>
                        Make primary
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-slate-400">
        AI resume tailoring and job-description matching ("Analyze") are Phase 3 features and are not available yet.
      </p>
    </div>
  );
}

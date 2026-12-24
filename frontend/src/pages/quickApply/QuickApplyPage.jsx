import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { quickApplyApi } from '../../api/quickApply';
import { resumesApi } from '../../api/resumes';

const EMPTY_FORM = { jobTitle: '', companyName: '', jobDescription: '', jobUrl: '', hrEmail: '', resumeId: '' };

export default function QuickApplyPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [result, setResult] = useState(null);
  const [conflict, setConflict] = useState(null);
  const queryClient = useQueryClient();

  const { data: resumes } = useQuery({ queryKey: ['resumes'], queryFn: () => resumesApi.list() });
  const primaryResume = resumes?.find((r) => r.isPrimary);

  const mutation = useMutation({
    mutationFn: (payload) => quickApplyApi.submit(payload),
    onSuccess: (data) => {
      setResult(data);
      setConflict(null);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err) => {
      if (err.response?.status === 409) {
        setConflict(err.response.data.error);
      } else {
        setConflict(null);
      }
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setResult(null);
    mutation.mutate(form);
  };

  const handleForceSubmit = () => {
    setConflict(null);
    mutation.mutate({ ...form, force: true });
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <h2 className="font-semibold text-green-800">
            {result.emailLog.status === 'sent' ? 'Application sent' : 'Application created, but sending failed'}
          </h2>
          <p className="mt-1 text-sm text-green-700">
            {result.emailLog.status === 'sent'
              ? `Your tailored resume and application email were sent to ${result.recruiter.email}.`
              : `The email could not be sent: ${result.emailLog.failureReason || 'unknown error'}. Review it from the application page.`}
          </p>
        </div>

        <div className="card space-y-2 p-4">
          <h3 className="label">Tailored resume sent</h3>
          <p className="text-sm text-slate-700">{result.tailoredResume.name}</p>
          <a className="text-sm text-brand-600 hover:underline" href={resumesApi.fileUrl(result.tailoredResume._id)} target="_blank" rel="noreferrer">
            Download the tailored resume PDF
          </a>
        </div>

        <div className="card space-y-2 p-4">
          <h3 className="label">Email sent</h3>
          <p className="text-sm font-medium text-slate-800">{result.draft.subject}</p>
          <p className="whitespace-pre-wrap text-sm text-slate-600">{result.draft.body}</p>
          {result.draft.missingInfo?.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-amber-700">
              {result.draft.missingInfo.map((info) => (
                <li key={info}>{info}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <Link to={`/applications/${result.application._id}`} className="btn-primary">
            View application
          </Link>
          <button
            className="btn-secondary"
            onClick={() => {
              setResult(null);
              setForm(EMPTY_FORM);
            }}
          >
            Quick Apply to another job
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Quick Apply</h1>
        <p className="text-sm text-slate-500">
          Paste a job post and the HR's email - AI tailors your resume to this job (using only your real experience,
          never invented) and sends the application through your connected Gmail, automatically.
        </p>
      </div>

      {resumes && !primaryResume && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          No primary resume on file.{' '}
          <Link to="/resumes" className="underline">
            Upload one first
          </Link>
          , or pick a specific one below.
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4 p-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Job title</label>
            <input className="input" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} required />
          </div>
          <div>
            <label className="label">Company name</label>
            <input className="input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} required />
          </div>
        </div>

        <div>
          <label className="label">Job post / requirement (paste the text)</label>
          <textarea
            className="input"
            rows={8}
            value={form.jobDescription}
            onChange={(e) => setForm({ ...form, jobDescription: e.target.value })}
            placeholder="Paste the job description here..."
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Job URL (optional)</label>
            <input className="input" value={form.jobUrl} onChange={(e) => setForm({ ...form, jobUrl: e.target.value })} placeholder="https://..." />
          </div>
          <div>
            <label className="label">HR / recruiter email</label>
            <input type="email" className="input" value={form.hrEmail} onChange={(e) => setForm({ ...form, hrEmail: e.target.value })} required />
          </div>
        </div>

        {resumes?.length > 1 && (
          <div>
            <label className="label">Resume to tailor</label>
            <select className="input" value={form.resumeId} onChange={(e) => setForm({ ...form, resumeId: e.target.value })}>
              <option value="">Primary resume ({primaryResume?.name || 'none set'})</option>
              {resumes.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {mutation.isError && !conflict && <p className="text-sm text-red-600">{mutation.error.message}</p>}

        {conflict && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p>{conflict.message}</p>
            <button type="button" className="mt-2 font-medium underline" onClick={handleForceSubmit}>
              Apply anyway
            </button>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Tailoring resume and sending...' : 'Tailor resume & send application'}
          </button>
        </div>
      </form>
    </div>
  );
}

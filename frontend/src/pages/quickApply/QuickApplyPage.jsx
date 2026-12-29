import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { quickApplyApi } from '../../api/quickApply';
import { resumesApi } from '../../api/resumes';

// jobTitle/companyName are deliberately not required here either - a real post often doesn't name
// either one, and we fall back to an honest "Unknown role"/"Unknown company" placeholder server-side.
const REQUIRED_FIELDS = ['jobDescription', 'hrEmail'];
const isComplete = (fields) => REQUIRED_FIELDS.every((key) => (fields[key] || '').trim());

function StatusMessages({ extractMutation, submitMutation, conflict, onForceSubmit }) {
  return (
    <>
      {extractMutation.isError && (
        <p className="text-sm text-red-600">{extractMutation.error.response?.data?.error?.message || extractMutation.error.message}</p>
      )}
      {submitMutation.isError && !conflict && <p className="text-sm text-red-600">{submitMutation.error.message}</p>}
      {conflict && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <p>{conflict.message}</p>
          <button type="button" className="mt-2 font-medium underline" onClick={onForceSubmit}>
            Apply anyway
          </button>
        </div>
      )}
    </>
  );
}

export default function QuickApplyPage() {
  const [postText, setPostText] = useState('');
  const [file, setFile] = useState(null);
  const [resumeId, setResumeId] = useState('');
  const [reviewForm, setReviewForm] = useState(null); // set only when extraction is missing a required field
  const [result, setResult] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [socialResult, setSocialResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const queryClient = useQueryClient();

  const { data: resumes } = useQuery({ queryKey: ['resumes'], queryFn: () => resumesApi.list() });
  const primaryResume = resumes?.find((r) => r.isPrimary);

  const submitMutation = useMutation({
    mutationFn: (payload) => quickApplyApi.submit(payload),
    onSuccess: (data) => {
      setResult(data);
      setConflict(null);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err) => {
      if (err.response?.status === 409) setConflict(err.response.data.error);
    },
  });

  const extractMutation = useMutation({
    mutationFn: (formData) => quickApplyApi.extract(formData),
    onSuccess: (data) => {
      if (isComplete(data)) {
        submitMutation.mutate({ ...data, resumeId: resumeId || undefined });
      } else {
        setReviewForm(data);
      }
    },
  });

  // Independent of sending an email - just AI-drafted text for the candidate to copy and send
  // themselves on LinkedIn/WhatsApp. Nothing here is ever sent automatically (no LinkedIn/WhatsApp
  // integration exists, or ever will, for this app).
  const socialMutation = useMutation({
    mutationFn: async (formData) => {
      const extracted = await quickApplyApi.extract(formData);
      if (!extracted.jobTitle && !extracted.companyName && !extracted.jobDescription) {
        throw new Error("Couldn't find a job posting in that - try pasting the text directly, or a clearer screenshot.");
      }
      return quickApplyApi.draftSocial({
        jobTitle: extracted.jobTitle,
        companyName: extracted.companyName,
        jobDescription: extracted.jobDescription,
        resumeId: resumeId || undefined,
      });
    },
    onSuccess: (data) => setSocialResult(data),
  });

  const copyToClipboard = async (key, text) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  const resetAll = () => {
    setResult(null);
    setReviewForm(null);
    setConflict(null);
    setSocialResult(null);
    setPostText('');
    setFile(null);
  };

  const handleExtract = (e) => {
    e.preventDefault();
    setResult(null);
    setReviewForm(null);
    setConflict(null);
    const formData = new FormData();
    if (file) formData.append('file', file);
    else formData.append('postText', postText);
    extractMutation.mutate(formData);
  };

  const handleGenerateSocial = () => {
    setSocialResult(null);
    const formData = new FormData();
    if (file) formData.append('file', file);
    else formData.append('postText', postText);
    socialMutation.mutate(formData);
  };

  const handleReviewSend = (e) => {
    e.preventDefault();
    submitMutation.mutate({ ...reviewForm, resumeId: resumeId || undefined });
  };

  const handleForceSubmit = () => {
    setConflict(null);
    submitMutation.mutate({ ...submitMutation.variables, force: true });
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
          <button className="btn-secondary" onClick={resetAll}>
            Quick Apply to another job
          </button>
        </div>
      </div>
    );
  }

  const resumePicker = resumes?.length > 1 && (
    <div>
      <label className="label">Resume to tailor</label>
      <select className="input" value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
        <option value="">Primary resume ({primaryResume?.name || 'none set'})</option>
        {resumes.map((r) => (
          <option key={r._id} value={r._id}>
            {r.name}
          </option>
        ))}
      </select>
    </div>
  );

  // AI read the post but couldn't find everything it needs (most often: no HR email
  // in the content) - never invented the missing bits, so ask for them here instead.
  if (reviewForm) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Quick Apply</h1>
        </div>

        <form onSubmit={handleReviewSend} className="card space-y-4 p-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Read the post, but couldn't find everything automatically (most likely no HR email was in it). Check the
            fields below - AI never guesses an email - fill in what's missing, then send.
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Job title (optional - leave blank if unknown)</label>
              <input className="input" value={reviewForm.jobTitle} onChange={(e) => setReviewForm({ ...reviewForm, jobTitle: e.target.value })} />
            </div>
            <div>
              <label className="label">Company name (optional - leave blank if unknown)</label>
              <input className="input" value={reviewForm.companyName} onChange={(e) => setReviewForm({ ...reviewForm, companyName: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="label">Job post / requirement</label>
            <textarea
              className="input"
              rows={8}
              value={reviewForm.jobDescription}
              onChange={(e) => setReviewForm({ ...reviewForm, jobDescription: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Job URL (optional)</label>
              <input className="input" value={reviewForm.jobUrl} onChange={(e) => setReviewForm({ ...reviewForm, jobUrl: e.target.value })} placeholder="https://..." />
            </div>
            <div>
              <label className="label">HR / recruiter email</label>
              <input
                type="email"
                className="input"
                value={reviewForm.hrEmail}
                onChange={(e) => setReviewForm({ ...reviewForm, hrEmail: e.target.value })}
                required
              />
            </div>
          </div>

          {resumePicker}

          <StatusMessages extractMutation={extractMutation} submitMutation={submitMutation} conflict={conflict} onForceSubmit={handleForceSubmit} />

          <div className="flex justify-between">
            <button type="button" className="btn-secondary" onClick={resetAll}>
              Start over
            </button>
            <button type="submit" className="btn-primary" disabled={submitMutation.isPending}>
              {submitMutation.isPending ? 'Tailoring resume and sending...' : 'Send application'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const busy = extractMutation.isPending || submitMutation.isPending;
  const busyLabel = extractMutation.isPending ? 'Reading the job post...' : 'Tailoring resume and sending...';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Quick Apply</h1>
        <p className="text-sm text-slate-500">
          Share a job post - pasted text, a screenshot, or a PDF - and AI finds the HR email, tailors your resume to
          it (using only your real experience, never invented), and sends the application through your connected
          Gmail, automatically.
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

      <form onSubmit={handleExtract} className="card space-y-4 p-4">
        <fieldset disabled={busy} className="space-y-4">
          <div>
            <label className="label">Paste the job post / requirement</label>
            <textarea
              className="input"
              rows={10}
              value={postText}
              onChange={(e) => {
                setPostText(e.target.value);
                if (e.target.value) setFile(null);
              }}
              placeholder="Paste the full job post here (from LinkedIn, a job board, anywhere)..."
            />
          </div>

          <div className="flex items-center gap-3 text-sm text-slate-500">
            <span className="h-px flex-1 bg-slate-200" />
            or
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div>
            <label className="label">Upload a screenshot or PDF of the post</label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="input"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setFile(picked);
                if (picked) setPostText('');
              }}
            />
            {file && <p className="mt-1 text-xs text-slate-500">Selected: {file.name}</p>}
          </div>

          {resumePicker}
        </fieldset>

        <StatusMessages extractMutation={extractMutation} submitMutation={submitMutation} conflict={conflict} onForceSubmit={handleForceSubmit} />

        {socialMutation.isError && (
          <p className="text-sm text-red-600">{socialMutation.error.response?.data?.error?.message || socialMutation.error.message}</p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || socialMutation.isPending || (!postText.trim() && !file)}
            onClick={handleGenerateSocial}
          >
            {socialMutation.isPending ? 'Drafting messages...' : 'Generate LinkedIn & WhatsApp messages'}
          </button>
          <button type="submit" className="btn-primary" disabled={busy || (!postText.trim() && !file)}>
            {busy ? busyLabel : 'Find email & apply'}
          </button>
        </div>
      </form>

      {socialResult && (
        <div className="card space-y-4 p-4">
          <div>
            <h3 className="label">LinkedIn DM</h3>
            <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{socialResult.linkedinMessage}</p>
            <button type="button" className="btn-secondary mt-2" onClick={() => copyToClipboard('linkedin', socialResult.linkedinMessage)}>
              {copiedKey === 'linkedin' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <div>
            <h3 className="label">WhatsApp message</h3>
            <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{socialResult.whatsappMessage}</p>
            <button type="button" className="btn-secondary mt-2" onClick={() => copyToClipboard('whatsapp', socialResult.whatsappMessage)}>
              {copiedKey === 'whatsapp' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          {socialResult.missingInfo?.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-amber-700">
              {socialResult.missingInfo.map((info) => (
                <li key={info}>{info}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-slate-400">
            These are drafts only - copy and send them yourself on LinkedIn/WhatsApp. This app never sends or automates
            either platform.
          </p>
        </div>
      )}
    </div>
  );
}

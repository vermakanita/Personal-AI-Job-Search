import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { profileApi, integrationsApi } from '../../api/profile';
import { discoveryApi } from '../../api/discovery';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatusBadge from '../../components/common/StatusBadge';

function formatDate(value) {
  if (!value) return 'never';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

const WORK_MODES = ['onsite', 'hybrid', 'remote'];

function toCsv(arr) {
  return (arr || []).join(', ');
}
function fromCsv(str) {
  // Splits on commas AND newlines, and strips a leading "Category: " label - so pasting a
  // resume's whole multi-line skills block (e.g. "Frontend: React.js, Next.js\nBackend: Node.js")
  // doesn't merge a category name into a neighboring skill instead of separating them.
  return str
    .split(/[\n,]+/)
    .map((s) => s.trim().replace(/^[A-Za-z][A-Za-z /&-]*:\s*/, '').trim())
    .filter(Boolean);
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: profile, isLoading } = useQuery({ queryKey: ['profile'], queryFn: () => profileApi.get() });
  const { data: integrations } = useQuery({ queryKey: ['integrations'], queryFn: () => integrationsApi.get() });
  const { data: discoveryConfig } = useQuery({ queryKey: ['discovery', 'config'], queryFn: () => discoveryApi.getConfig() });

  const [form, setForm] = useState(null);
  const handledRedirect = useRef(false);

  // Handles the ?gmail=connected|denied|error redirect that Google sends
  // the browser back to after the OAuth consent screen.
  useEffect(() => {
    const gmailParam = searchParams.get('gmail');
    if (!gmailParam || handledRedirect.current) return;
    handledRedirect.current = true;

    if (gmailParam === 'connected') toast.success('Gmail connected');
    else if (gmailParam === 'denied') toast.error('Gmail connection was cancelled');
    else toast.error(`Gmail connection failed${searchParams.get('reason') ? `: ${searchParams.get('reason')}` : ''}`);

    queryClient.invalidateQueries({ queryKey: ['integrations'] });
    const next = new URLSearchParams(searchParams);
    next.delete('gmail');
    next.delete('reason');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, queryClient]);

  const disconnectMutation = useMutation({
    mutationFn: () => integrationsApi.disconnectGmail(),
    onSuccess: () => {
      toast.success('Gmail disconnected');
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => integrationsApi.syncGmail(),
    onSuccess: (summary) => {
      toast.success(`Synced: ${summary.created} new, ${summary.matched} matched, ${summary.unmatched} unmatched`);
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
      queryClient.invalidateQueries({ queryKey: ['emails'] });
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || err.message),
  });

  useEffect(() => {
    if (profile && !form) {
      setForm({
        name: profile.name || '',
        email: profile.email || '',
        phone: profile.phone || '',
        currentCompany: profile.currentCompany || '',
        currentDesignation: profile.currentDesignation || '',
        location: profile.location || '',
        totalExperience: profile.totalExperience || '',
        skills: toCsv(profile.skills),
        linkedinUrl: profile.linkedinUrl || '',
        githubUrl: profile.githubUrl || '',
        portfolioUrl: profile.portfolioUrl || '',
        targetRoles: toCsv(profile.targetRoles),
        preferredLocations: toCsv(profile.preferredLocations),
        workModes: profile.workModes || [],
        minYears: profile.preferredExperienceRange?.minYears ?? 0,
        maxYears: profile.preferredExperienceRange?.maxYears ?? 3,
        salaryPreference: profile.salaryPreference || '',
        followUpDefaultDays: profile.preferences?.followUpDefaultDays ?? 5,
        timezone: profile.preferences?.timezone || 'Asia/Kolkata',
        automationEnabled: profile.automation?.enabled ?? false,
        dailySendCap: profile.automation?.dailySendCap ?? 10,
        matchScoreThreshold: profile.automation?.matchScoreThreshold ?? 70,
      });
    }
  }, [profile, form]);

  const updateMutation = useMutation({
    mutationFn: (payload) => profileApi.update(payload),
    onSuccess: () => {
      toast.success('Settings saved');
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading || !form) return <LoadingSpinner />;

  const handleSubmit = (e) => {
    e.preventDefault();
    updateMutation.mutate({
      name: form.name,
      email: form.email,
      phone: form.phone,
      currentCompany: form.currentCompany,
      currentDesignation: form.currentDesignation,
      location: form.location,
      totalExperience: form.totalExperience,
      skills: fromCsv(form.skills),
      linkedinUrl: form.linkedinUrl,
      githubUrl: form.githubUrl,
      portfolioUrl: form.portfolioUrl,
      targetRoles: fromCsv(form.targetRoles),
      preferredLocations: fromCsv(form.preferredLocations),
      workModes: form.workModes,
      preferredExperienceRange: { minYears: Number(form.minYears), maxYears: Number(form.maxYears) },
      salaryPreference: form.salaryPreference,
      preferences: { followUpDefaultDays: Number(form.followUpDefaultDays), timezone: form.timezone },
      automation: {
        enabled: form.automationEnabled,
        dailySendCap: Number(form.dailySendCap),
        matchScoreThreshold: Number(form.matchScoreThreshold),
      },
    });
  };

  const toggleWorkMode = (mode) => {
    setForm((f) => ({
      ...f,
      workModes: f.workModes.includes(mode) ? f.workModes.filter((m) => m !== mode) : [...f.workModes, mode],
    }));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-slate-900">Settings</h1>

      <form onSubmit={handleSubmit} className="card space-y-5 p-5">
        <h2 className="text-sm font-semibold text-slate-700">Candidate profile</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div>
            <label className="label">Current company</label>
            <input className="input" value={form.currentCompany} onChange={(e) => setForm({ ...form, currentCompany: e.target.value })} />
          </div>
          <div>
            <label className="label">Current designation</label>
            <input className="input" value={form.currentDesignation} onChange={(e) => setForm({ ...form, currentDesignation: e.target.value })} />
          </div>
          <div>
            <label className="label">Total experience</label>
            <input className="input" value={form.totalExperience} onChange={(e) => setForm({ ...form, totalExperience: e.target.value })} placeholder="e.g. 2+ years" />
          </div>
        </div>

        <div>
          <label className="label">Skills (comma separated)</label>
          <textarea className="input" rows={2} value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
        </div>

        <div>
          <p className="text-xs text-slate-500">
            Used in your Quick Apply LinkedIn/WhatsApp message drafts - only links you actually enter here are ever
            included, never guessed.
          </p>
          <div className="mt-2 grid grid-cols-3 gap-4">
            <div>
              <label className="label">LinkedIn profile URL</label>
              <input className="input" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} placeholder="https://linkedin.com/in/..." />
            </div>
            <div>
              <label className="label">GitHub URL</label>
              <input className="input" value={form.githubUrl} onChange={(e) => setForm({ ...form, githubUrl: e.target.value })} placeholder="https://github.com/..." />
            </div>
            <div>
              <label className="label">Portfolio URL</label>
              <input className="input" value={form.portfolioUrl} onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })} placeholder="https://..." />
            </div>
          </div>
        </div>

        <h2 className="text-sm font-semibold text-slate-700">Search preferences</h2>
        <div>
          <label className="label">Target roles (comma separated)</label>
          <textarea className="input" rows={2} value={form.targetRoles} onChange={(e) => setForm({ ...form, targetRoles: e.target.value })} />
        </div>
        <div>
          <label className="label">Preferred locations (comma separated)</label>
          <input className="input" value={form.preferredLocations} onChange={(e) => setForm({ ...form, preferredLocations: e.target.value })} placeholder="e.g. All India" />
        </div>
        <div>
          <label className="label">Work modes</label>
          <div className="flex gap-4">
            {WORK_MODES.map((m) => (
              <label key={m} className="flex items-center gap-1.5 text-sm capitalize text-slate-600">
                <input type="checkbox" checked={form.workModes.includes(m)} onChange={() => toggleWorkMode(m)} />
                {m}
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="label">Min experience (yrs)</label>
            <input type="number" step="0.5" className="input" value={form.minYears} onChange={(e) => setForm({ ...form, minYears: e.target.value })} />
          </div>
          <div>
            <label className="label">Max experience (yrs)</label>
            <input type="number" step="0.5" className="input" value={form.maxYears} onChange={(e) => setForm({ ...form, maxYears: e.target.value })} />
          </div>
          <div>
            <label className="label">Salary preference</label>
            <input className="input" value={form.salaryPreference} onChange={(e) => setForm({ ...form, salaryPreference: e.target.value })} />
          </div>
        </div>

        <h2 className="text-sm font-semibold text-slate-700">Automation defaults</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Default follow-up spacing (days)</label>
            <input type="number" min={1} className="input" value={form.followUpDefaultDays} onChange={(e) => setForm({ ...form, followUpDefaultDays: e.target.value })} />
          </div>
          <div>
            <label className="label">Timezone</label>
            <input className="input" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
          </div>
        </div>
        <p className="text-xs text-slate-400">Maximum follow-ups per application is fixed at 2 and enforced by the backend - it cannot be changed here.</p>

        <h2 className="text-sm font-semibold text-slate-700">AI auto-apply</h2>
        <div className="rounded-lg border border-slate-200 p-4">
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-sm font-medium text-slate-800">Automatically send applications</span>
              <span className="block text-xs text-slate-500">
                When on, the AI sends an application the moment it finds a job that clears your match threshold and has a genuine HR email - no review step.
              </span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 transition-colors checked:bg-brand-600 relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
              checked={form.automationEnabled}
              onChange={(e) => setForm({ ...form, automationEnabled: e.target.checked })}
            />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <label className="label">Daily send cap</label>
              <input type="number" min={1} max={100} className="input" value={form.dailySendCap} onChange={(e) => setForm({ ...form, dailySendCap: e.target.value })} />
              <p className="mt-1 text-xs text-slate-400">Auto-apply stops for the rest of the day once this many applications have been sent.</p>
            </div>
            <div>
              <label className="label">Minimum match score to apply</label>
              <input type="number" min={0} max={100} className="input" value={form.matchScoreThreshold} onChange={(e) => setForm({ ...form, matchScoreThreshold: e.target.value })} />
              <p className="mt-1 text-xs text-slate-400">Jobs scoring below this are skipped, never applied to.</p>
            </div>
          </div>
          {form.automationEnabled && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Auto-apply is ON. It will never guess a recruiter's email - jobs without one are shown to you instead, not applied to.
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>

      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Integrations</h2>
        <div className="rounded-lg border border-slate-100 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-700">Gmail</p>
              {integrations?.gmail?.connectionStatus === 'connected' ? (
                <p className="text-xs text-slate-500">{integrations.gmail.accountEmail}</p>
              ) : (
                <p className="text-xs text-slate-400">
                  {integrations?.googleOAuthConfigured ? 'Not connected yet.' : 'Requires GOOGLE_CLIENT_ID/SECRET to be configured first (see README).'}
                </p>
              )}
            </div>
            <StatusBadge status={integrations?.gmail?.connectionStatus || 'not_connected'} />
          </div>

          {integrations?.gmail?.connectionStatus === 'connected' && (
            <p className="mt-2 text-xs text-slate-400">
              Last synced: {formatDate(integrations.gmail.lastSyncAt)}
              {integrations.gmail.lastError && <span className="text-red-600"> - last error: {integrations.gmail.lastError}</span>}
            </p>
          )}

          <div className="mt-3 flex gap-2">
            {integrations?.gmail?.connectionStatus === 'connected' ? (
              <>
                <button className="btn-secondary" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
                  {syncMutation.isPending ? 'Syncing...' : 'Sync now'}
                </button>
                <button className="btn-danger" onClick={() => disconnectMutation.mutate()} disabled={disconnectMutation.isPending}>
                  Disconnect
                </button>
              </>
            ) : (
              <a
                className={`btn-primary ${integrations?.googleOAuthConfigured ? '' : 'pointer-events-none opacity-50'}`}
                href={integrations?.googleOAuthConfigured ? integrationsApi.connectGmailUrl() : undefined}
              >
                Connect Gmail
              </a>
            )}
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-slate-100 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-700">Job search provider (Adzuna)</p>
              <p className="text-xs text-slate-400">
                {discoveryConfig?.jobProviderConfigured ? 'Used for automated job discovery.' : 'Requires ADZUNA_APP_ID/APP_KEY to be configured (see README).'}
              </p>
            </div>
            <StatusBadge status={discoveryConfig?.jobProviderConfigured ? 'connected' : 'not_connected'} />
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-slate-100 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-700">AI (Anthropic or Gemini) - matching, drafting, auto-apply</p>
              <p className="text-xs text-slate-400">
                {discoveryConfig?.aiConfigured ? 'Used for job matching, email drafting, and reply classification.' : 'Requires AI_PROVIDER (anthropic or gemini) and AI_API_KEY to be configured (see README) - Gemini has a free tier.'}
              </p>
            </div>
            <StatusBadge status={discoveryConfig?.aiConfigured ? 'connected' : 'not_connected'} />
          </div>
        </div>
      </div>
    </div>
  );
}

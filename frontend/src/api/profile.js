import api from './client';

export const profileApi = {
  get: () => api.get('/profile').then((r) => r.data.data),
  update: (payload) => api.put('/profile', payload).then((r) => r.data.data),
};

export const integrationsApi = {
  get: () => api.get('/integrations').then((r) => r.data.data),
  // Real browser navigation (not an XHR/fetch) - Google's redirect back to
  // our callback needs a top-level navigation to carry the session cookie.
  connectGmailUrl: () => `${api.defaults.baseURL}/integrations/gmail/connect`,
  disconnectGmail: () => api.post('/integrations/gmail/disconnect').then((r) => r.data.data),
  syncGmail: () => api.post('/integrations/gmail/sync').then((r) => r.data.data),
};

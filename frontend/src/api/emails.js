import api from './client';

export const emailsApi = {
  listAll: (params) => api.get('/emails', { params }).then((r) => ({ items: r.data.data, meta: r.data.meta })),
  listForApplication: (applicationId) => api.get(`/applications/${applicationId}/emails`).then((r) => r.data.data),
  createDraft: (payload) => api.post('/emails/drafts', payload).then((r) => r.data.data),
  send: (payload) => api.post('/emails/send', payload).then((r) => r.data.data),
  createReceived: (payload) => api.post('/emails/received', payload).then((r) => r.data.data),
  markFailed: (id, payload) => api.post(`/emails/${id}/mark-failed`, payload).then((r) => r.data.data),
  aiDraft: (payload) => api.post('/emails/ai-draft', payload).then((r) => r.data.data),
  listUnmatched: (params) => api.get('/emails/unmatched', { params }).then((r) => ({ items: r.data.data, meta: r.data.meta })),
  linkUnmatched: (id, payload) => api.post(`/emails/${id}/link`, payload).then((r) => r.data.data),
};

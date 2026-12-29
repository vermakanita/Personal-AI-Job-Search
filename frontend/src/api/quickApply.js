import api from './client';

export const quickApplyApi = {
  submit: (payload) => api.post('/quick-apply', payload).then((r) => r.data.data),
  extract: (formData) => api.post('/quick-apply/extract', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data.data),
  draftSocial: (payload) => api.post('/quick-apply/social-drafts', payload).then((r) => r.data.data),
};

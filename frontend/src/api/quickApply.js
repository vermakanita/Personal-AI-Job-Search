import api from './client';

export const quickApplyApi = {
  submit: (payload) => api.post('/quick-apply', payload).then((r) => r.data.data),
};

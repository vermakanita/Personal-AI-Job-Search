import api from './client';

export const discoveryApi = {
  getConfig: () => api.get('/discovery/config').then((r) => r.data.data),
  listRuns: (params) => api.get('/discovery/runs', { params }).then((r) => ({ items: r.data.data, meta: r.data.meta })),
  listJobs: (params) => api.get('/discovery/jobs', { params }).then((r) => ({ items: r.data.data, meta: r.data.meta })),
  runNow: () => api.post('/discovery/run-now').then((r) => r.data.data),
};

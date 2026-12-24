import api from './client';

export const dashboardApi = {
  summary: (params) => api.get('/dashboard/summary', { params }).then((r) => r.data.data),
  activity: (params) => api.get('/dashboard/activity', { params }).then((r) => r.data.data),
  upcoming: () => api.get('/dashboard/upcoming').then((r) => r.data.data),
};

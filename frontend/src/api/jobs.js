import api from './client';
import { createResource } from './resource';

export const jobsApi = {
  ...createResource('/jobs'),
  updateState: (id, payload) => api.patch(`/jobs/${id}/status`, payload).then((r) => r.data.data),
  archive: (id) => api.post(`/jobs/${id}/archive`).then((r) => r.data.data),
};

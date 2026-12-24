import api from './client';
import { createResource } from './resource';

export const applicationsApi = {
  ...createResource('/applications'),
  updateStatus: (id, payload) => api.patch(`/applications/${id}/status`, payload).then((r) => r.data.data),
  createFollowUp: (id, payload) => api.post(`/applications/${id}/follow-ups`, payload).then((r) => r.data.data),
  sendFollowUpEmail: (id, payload) => api.post(`/applications/${id}/follow-ups/send-email`, payload).then((r) => r.data.data),
  pauseFollowUps: (id, payload) => api.post(`/applications/${id}/pause-follow-ups`, payload).then((r) => r.data.data),
  archive: (id) => api.post(`/applications/${id}/archive`).then((r) => r.data.data),
};

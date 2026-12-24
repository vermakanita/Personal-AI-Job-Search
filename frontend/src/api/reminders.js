import api from './client';
import { createResource } from './resource';

export const remindersApi = {
  ...createResource('/reminders'),
  updateStatus: (id, payload) => api.patch(`/reminders/${id}/status`, payload).then((r) => r.data.data),
};

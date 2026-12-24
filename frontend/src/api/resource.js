import api from './client';

// Shared shape for the paginated-list + CRUD REST resources (jobs,
// companies, recruiters, applications, interviews, reminders all follow
// this exact { success, data, meta } response contract from the backend).
export function createResource(basePath) {
  return {
    list: (params) => api.get(basePath, { params }).then((r) => ({ items: r.data.data, meta: r.data.meta })),
    get: (id) => api.get(`${basePath}/${id}`).then((r) => r.data.data),
    create: (payload) => api.post(basePath, payload).then((r) => r.data.data),
    update: (id, payload) => api.put(`${basePath}/${id}`, payload).then((r) => r.data.data),
  };
}

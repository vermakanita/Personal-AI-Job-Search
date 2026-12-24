import api from './client';

export const resumesApi = {
  list: () => api.get('/resumes').then((r) => r.data.data),
  upload: (file, { name, isPrimary } = {}) => {
    const form = new FormData();
    form.append('file', file);
    if (name) form.append('name', name);
    if (isPrimary) form.append('isPrimary', 'true');
    return api.post('/resumes', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data.data);
  },
  update: (id, payload) => api.put(`/resumes/${id}`, payload).then((r) => r.data.data),
  fileUrl: (id) => `${api.defaults.baseURL}/resumes/${id}/file`,
};

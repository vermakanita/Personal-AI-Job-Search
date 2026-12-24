import api from './client';
import { createResource } from './resource';

export const companiesApi = {
  ...createResource('/companies'),
  archive: (id) => api.post(`/companies/${id}/archive`).then((r) => r.data.data),
};

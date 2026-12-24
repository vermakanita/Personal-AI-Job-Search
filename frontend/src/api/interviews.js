import api from './client';
import { createResource } from './resource';

export const interviewsApi = {
  ...createResource('/interviews'),
  addQuestion: (interviewId, payload) => api.post(`/interviews/${interviewId}/questions`, payload).then((r) => r.data.data),
  updateQuestion: (questionId, payload) => api.put(`/interview-questions/${questionId}`, payload).then((r) => r.data.data),
};

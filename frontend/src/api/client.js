import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const errPayload = error.response?.data?.error;
    // Validation errors carry a details array of {path, message} per failing field - without this,
    // every form in the app only ever shows the generic "Validation failed" with no indication of why.
    const fieldDetails = Array.isArray(errPayload?.details)
      ? errPayload.details.map((d) => (d.path ? `${d.path}: ${d.message}` : d.message)).join('; ')
      : '';
    const message = fieldDetails || errPayload?.message || error.message || 'Something went wrong';
    return Promise.reject({ ...error, message });
  }
);

export default api;

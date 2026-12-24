import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const api = axios.create({ baseURL: API_URL });

// Attach the staff JWT (saved at login) to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// TEMPORARY: modules still on mockAuth read this header. Remove once every
// route uses the real JWT middleware (server/src/middleware/auth.js).
export const asRole = (role) => ({ headers: { 'x-mock-role': role } });

export default api;

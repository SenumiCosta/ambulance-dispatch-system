import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const api = axios.create({ baseURL: API_URL });

// TEMPORARY: until Member 3's login is ready, we send a mock role header.
// Replace this with the JWT "Authorization: Bearer <token>" header later.
export const asRole = (role) => ({ headers: { 'x-mock-role': role } });

export default api;
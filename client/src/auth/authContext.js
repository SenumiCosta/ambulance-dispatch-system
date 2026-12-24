import { createContext } from 'react';

// Shared login state: { user, token, login(email, password), logout() }
export const AuthContext = createContext(null);

export const TOKEN_KEY = 'token';
export const USER_KEY = 'user';

// Where each role lands after logging in
export const ROLE_HOME = {
  admin: '/admin/crew',
  dispatcher: '/dispatcher',
  crew: '/crew',
  hospital: '/hospital',
};

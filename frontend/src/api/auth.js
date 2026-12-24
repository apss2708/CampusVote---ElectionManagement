import { api, clearToken, setCsrfToken } from './client.js';

/**
 * Register a new voter via institutional signup.
 */
export async function registerVoter(payload) {
  return api.post('/api/v1/auth/signup-voter', payload);
}

/**
 * Authenticate voter via email + password.
 */
export async function emailLogin(credentials) {
  const data = await api.post('/api/v1/auth/login-email', credentials);
  if (data.token) {
    // Session lives in the HttpOnly cookie set by the server; the JSON
    // token remains in the response for non-browser API clients.
    localStorage.setItem('voter_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'voter');
    if (data.csrfToken) setCsrfToken(data.csrfToken);
  }
  return data;
}

/**
 * Authenticate voter via Aadhaar number + password.
 */
export async function aadhaarLogin(credentials) {
  const data = await api.post('/api/v1/auth/login-aadhaar', credentials);
  if (data.token) {
    // Session lives in the HttpOnly cookie set by the server; the JSON
    // token remains in the response for non-browser API clients.
    localStorage.setItem('voter_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'voter');
    if (data.csrfToken) setCsrfToken(data.csrfToken);
  }
  return data;
}

/**
 * Register an additional administrator.
 * The first admin is created by the seed; every later one requires a
 * valid admin bearer token (enforced server-side).
 */
export async function adminRegister(payload) {
  return api.post('/api/v1/auth/admin/register', payload);
}

/**
 * Admin login with username + password.
 */
export async function adminLogin(credentials) {
  const data = await api.post('/api/v1/auth/admin/login', credentials);
  if (data.token) {
    // Session lives in the HttpOnly cookie set by the server; the JSON
    // token remains in the response for non-browser API clients.
    localStorage.setItem('admin_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'admin');
    if (data.csrfToken) setCsrfToken(data.csrfToken);
  }
  return data;
}

/**
 * Log out — revoke token on server, then clear local storage.
 */
export async function logout() {
  try {
    await api.post('/api/v1/auth/logout');
  } catch (error) {
    // Server may be unreachable; still clear local state
    console.warn('Logout API call failed:', error.message);
  } finally {
    clearToken();
    localStorage.removeItem('voter_info');
    localStorage.removeItem('admin_info');
    localStorage.removeItem('auth_type');
    localStorage.removeItem('csrf_token');
  }
}

/**
 * Change the signed-in user's password (voter or admin).
 */
export async function changePassword(currentPassword, newPassword) {
  return api.post('/api/v1/auth/change-password', { currentPassword, newPassword });
}

export function getStoredVoter() {
  try { return JSON.parse(localStorage.getItem('voter_info')); } catch { return null; }
}

export function getStoredAdmin() {
  try { return JSON.parse(localStorage.getItem('admin_info')); } catch { return null; }
}

export function isAdminSession() {
  return (localStorage.getItem('auth_type') || null) === 'admin' && !!getStoredAdmin();
}

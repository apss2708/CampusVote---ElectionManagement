import { api, setToken, clearToken } from './client.js';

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
    setToken(data.token);
    localStorage.setItem('voter_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'voter');
  }
  return data;
}

/**
 * Authenticate voter via Aadhaar number + password.
 */
export async function aadhaarLogin(credentials) {
  const data = await api.post('/api/v1/auth/login-aadhaar', credentials);
  if (data.token) {
    setToken(data.token);
    localStorage.setItem('voter_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'voter');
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
    setToken(data.token);
    localStorage.setItem('admin_info', JSON.stringify(data.user));
    localStorage.setItem('auth_type', 'admin');
    if (data.csrfToken) {
      localStorage.setItem('csrf_token', data.csrfToken);
    }
  }
  return data;
}

/**
 * Check that the current token is still valid.
 */
export async function verifyToken() {
  return api.get('/api/v1/auth/verify');
}

/**
 * Log out — revoke token on server, then clear local storage.
 */
/**
 * Change the signed-in user's password (voter or admin).
 */
export async function changePassword(currentPassword, newPassword) {
  return api.post('/api/v1/auth/change-password', { currentPassword, newPassword });
}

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

export function getStoredVoter() {
  try { return JSON.parse(localStorage.getItem('voter_info')); } catch { return null; }
}

export function getStoredAdmin() {
  try { return JSON.parse(localStorage.getItem('admin_info')); } catch { return null; }
}

export function getAuthType() {
  return localStorage.getItem('auth_type') || null;
}

export function isAdminSession() {
  return getAuthType() === 'admin' && !!getStoredAdmin();
}

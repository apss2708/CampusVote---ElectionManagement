import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client.js', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
  clearToken: vi.fn(),
  setCsrfToken: vi.fn(),
}));

import { api, clearToken, setCsrfToken } from './client.js';
import {
  aadhaarLogin,
  adminLogin,
  changePassword,
  emailLogin,
  getStoredAdmin,
  getStoredVoter,
  isAdminSession,
  logout,
  registerVoter,
} from './auth.js';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('voter login storage', () => {
  it('emailLogin stores only the server profile (never a token) and seeds CSRF memory', async () => {
    const user = { voterId: 'v1', email: 'v@example.com' };
    api.post.mockResolvedValue({ success: true, user, csrfToken: 'csrf-1' });

    const data = await emailLogin({ email: 'v@example.com', password: 'pw' });

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/login-email', { email: 'v@example.com', password: 'pw' });
    expect(JSON.parse(localStorage.getItem('voter_info'))).toEqual(user);
    expect(localStorage.getItem('auth_type')).toBe('voter');
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(setCsrfToken).toHaveBeenCalledWith('csrf-1');
    expect(data.user).toEqual(user);
  });

  it('emailLogin stores nothing on a failed login', async () => {
    api.post.mockResolvedValue({ success: false, error: 'Invalid credentials' });

    await emailLogin({ email: 'v@example.com', password: 'wrong' });

    expect(localStorage.getItem('voter_info')).toBeNull();
    expect(setCsrfToken).not.toHaveBeenCalled();
  });

  it('aadhaarLogin posts to the Aadhaar endpoint and stores the voter profile', async () => {
    const user = { voterId: 'v2' };
    api.post.mockResolvedValue({ success: true, user, csrfToken: 'csrf-2' });

    await aadhaarLogin({ aadharNumber: '123456789012', password: 'pw' });

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/login-aadhaar', { aadharNumber: '123456789012', password: 'pw' });
    expect(JSON.parse(localStorage.getItem('voter_info'))).toEqual(user);
    expect(setCsrfToken).toHaveBeenCalledWith('csrf-2');
  });

  it('registerVoter uses institutional signup, not the retired register-voter route', async () => {
    api.post.mockResolvedValue({ success: true });
    const payload = { rollNumber: 'STU0001', email: 'v@example.com', password: 'pw', fullName: 'V', aadharNumber: '123456789012' };

    await registerVoter(payload);

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/signup-voter', payload);
  });
});

describe('admin login and session predicates', () => {
  it('adminLogin stores admin profile, role type, and CSRF token', async () => {
    const user = { adminId: 'a1', username: 'admin', adminRole: 'SUPER_ADMIN' };
    api.post.mockResolvedValue({ success: true, user, csrfToken: 'csrf-a' });

    await adminLogin({ username: 'admin', password: 'pw' });

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/admin/login', { username: 'admin', password: 'pw' });
    expect(JSON.parse(localStorage.getItem('admin_info'))).toEqual(user);
    expect(localStorage.getItem('auth_type')).toBe('admin');
    expect(isAdminSession()).toBe(true);
    expect(getStoredAdmin()).toEqual(user);
  });

  it('isAdminSession is false for voter sessions or missing admin profile', () => {
    localStorage.setItem('auth_type', 'voter');
    localStorage.setItem('admin_info', JSON.stringify({ adminId: 'a1' }));
    expect(isAdminSession()).toBe(false);

    localStorage.setItem('auth_type', 'admin');
    localStorage.removeItem('admin_info');
    expect(isAdminSession()).toBe(false);
  });

  it('getStoredVoter/getStoredAdmin return null on malformed JSON', () => {
    localStorage.setItem('voter_info', '{not json');
    localStorage.setItem('admin_info', '{not json');
    expect(getStoredVoter()).toBeNull();
    expect(getStoredAdmin()).toBeNull();
  });
});

describe('logout and password change', () => {
  it('logout clears local state even when the server call fails', async () => {
    localStorage.setItem('voter_info', '{}');
    localStorage.setItem('admin_info', '{}');
    localStorage.setItem('auth_type', 'voter');
    localStorage.setItem('csrf_token', 'x');
    api.post.mockRejectedValue(new Error('network down'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await logout();

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/logout');
    expect(clearToken).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('voter_info')).toBeNull();
    expect(localStorage.getItem('admin_info')).toBeNull();
    expect(localStorage.getItem('auth_type')).toBeNull();
    expect(localStorage.getItem('csrf_token')).toBeNull();
  });

  it('changePassword posts the mapped credential body', async () => {
    api.post.mockResolvedValue({ success: true });

    await changePassword('OldPass1234', 'NewPass1234');

    expect(api.post).toHaveBeenCalledWith('/api/v1/auth/change-password', {
      currentPassword: 'OldPass1234',
      newPassword: 'NewPass1234',
    });
  });
});

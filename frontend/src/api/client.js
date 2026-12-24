/**
 * Base API client that injects auth headers and handles JSON.
 */
// Allow empty string to mean "same origin" (useful for static hosting),
// while still defaulting to localhost for local dev if nothing is provided.
const BASE_URL =
  (typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL
    : (import.meta.env.VITE_API_URL || 'http://localhost:3000'));

// Purge any access token persisted by pre-cookie builds: the session
// lives only in the HttpOnly cookie now, and a token readable from
// localStorage is one any XSS flaw can exfiltrate.
try { localStorage.removeItem('auth_token'); } catch { /* storage unavailable */ }
// CSRF token lives in JS memory only (plus the readable cookie on
// same-site dev origins). Cross-site production cannot read the API
// domain's cookie from the SPA origin, so login/refresh responses
// deliver it here — never persisted to storage.
let csrfTokenMemory = null;
export function setCsrfToken(value) {
  csrfTokenMemory = value || null;
}
function getCsrfToken() {
  if (csrfTokenMemory) return csrfTokenMemory;
  try {
    const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
    if (match) return decodeURIComponent(match[1]);
  } catch { /* cookies unavailable */ }
  return null;
}
async function ensureCsrfToken() {
  const existing = getCsrfToken();
  if (existing) return existing;
  try {
    const res = await fetch(`${BASE_URL}/api/v1/auth/csrf-token`, { credentials: 'include' });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.csrfToken) csrfTokenMemory = data.csrfToken;
    return csrfTokenMemory;
  } catch {
    return null;
  }
}

function expireCsrfCookie() {
  try { document.cookie = 'csrf_token=; Max-Age=0; Path=/'; } catch { /* ignore */ }
}

export function clearToken() {
  csrfTokenMemory = null;
  localStorage.removeItem('auth_token');
  localStorage.removeItem('voter_info');
  localStorage.removeItem('admin_info');
  localStorage.removeItem('csrf_token');
  expireCsrfCookie();
  // NB: the HttpOnly auth_token cookie cannot be removed from JS; the
  // server clears it on logout and on dead-token 401 responses.
}

/**
 * 401 codes that mean the stored session itself is no longer usable — the
 * token expired, was revoked, was signed with a rotated secret, or is missing
 * entirely. These are distinct from a per-call rejection (a wrong password, an
 * unknown receipt, a failed biometric match), which must never sign the user
 * out.
 */
const DEAD_SESSION_CODES = new Set([
  'TOKEN_EXPIRED',
  'TOKEN_REVOKED',
  'INVALID_TOKEN',
  'MISSING_TOKEN',
]);

function endDeadSession() {
  // Capture who was signed in before the credentials are dropped, so the
  // login page can open on the right tab instead of defaulting to voter.
  const role = localStorage.getItem('auth_type');
  clearToken();
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('cv:session-expired', { detail: { role } }));
  }
}

// Silent session renewal: access tokens are short-lived (15m); the
// rotating refresh cookie mints a new pair without a page reload.
// Concurrent 401s share a single in-flight refresh, and the Web Locks
// API serializes refreshes ACROSS tabs so two tabs never present the
// same single-use refresh token concurrently (which the server treats
// as reuse and revokes the family). Tabs that lose the lock race read
// the already-rotated cookie from the shared jar when they proceed.
let refreshPromise = null;
function tryRefresh() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const doRefresh = async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (res.ok) {
          try {
            const data = await res.json();
            if (data.csrfToken) csrfTokenMemory = data.csrfToken;
          } catch { /* cookie-only refresh still valid */ }
        }
        return res.ok;
      };
      try {
        if (typeof navigator !== 'undefined' && navigator.locks?.request) {
          return await navigator.locks.request(
            'campusvote-refresh',
            { mode: 'exclusive' },
            doRefresh,
          );
        }
        return await doRefresh();
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function request(path, options = {}) {
  const { _retried, ...fetchOptions } = options;
  const method = (options.method || 'GET').toUpperCase();
  let csrfToken = getCsrfToken();
  if (!csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method) && !path.startsWith('/api/v1/auth/')) {
    csrfToken = await ensureCsrfToken();
  }
  const headers = {
    'Content-Type': 'application/json',
    // No Authorization header: the HttpOnly cookie is the credential.
    // (Bearer remains accepted server-side for non-browser clients.)
    ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...fetchOptions,
    headers,
    // Send the HttpOnly session cookie (and CSRF cookie) cross-origin.
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : {};

  if (!res.ok) {
    const error = new Error(data.error || data.message || `HTTP ${res.status}`);
    error.status = res.status;
    error.code = data.code;
    error.error = data.error;
    error.message = data.message || error.message;
    error.data = data;

    // Dead access token? Try one silent refresh (rotating cookie) and
    // retry the original request once before declaring the session dead.
    // Auth endpoints themselves are excluded (login/refresh failures are
    // ordinary errors, not session death).
    if (res.status === 401 && DEAD_SESSION_CODES.has(data.code)
        && !_retried && !path.startsWith('/api/v1/auth/')) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request(path, { ...options, _retried: true });
      }
    }

    // The workspace renders from localStorage, so a dead token still shows a
    // fully logged-in UI where every action fails. Detect that here once and
    // hand control back to the app so the user is returned to sign-in instead
    // of clicking buttons that can never succeed. Only when a signed-in
    // profile exists locally, so anonymous public-page calls don't bounce.
    const hasProfile = localStorage.getItem('voter_info') || localStorage.getItem('admin_info');
    if (res.status === 401 && DEAD_SESSION_CODES.has(data.code) && hasProfile) {
      endDeadSession();
    }

    throw error;
  }

  return data;
}

export const api = {
  get:    (path, options)         => request(path, { ...options, method: 'GET' }),
  post:   (path, body, options)   => request(path, { ...options, method: 'POST',  body: JSON.stringify(body) }),
  put:    (path, body, options)   => request(path, { ...options, method: 'PUT',   body: JSON.stringify(body) }),
  delete: (path, options)         => request(path, { ...options, method: 'DELETE' }),
};

/**
 * Build a query string, omitting values that were never set.
 *
 * Handing `undefined` to URLSearchParams produces the literal text
 * "undefined", so optional filters reached the server as
 * `startDate=undefined` and blew up date parsing with a 500.
 *
 * @param {Record<string, unknown>} params
 * @returns {string} '' when nothing is set, otherwise '?a=1&b=2'
 */
export function toQuery(params = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    clean[key] = value;
  }
  const qs = new URLSearchParams(clean).toString();
  return qs ? `?${qs}` : '';
}

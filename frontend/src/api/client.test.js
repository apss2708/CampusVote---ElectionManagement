import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, clearToken, setCsrfToken, toQuery } from './client.js';

const jsonRes = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: {
    get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
  },
  json: async () => body,
});

function installFetch(handler) {
  const fetchMock = vi.fn((url, options) => Promise.resolve(handler(String(url), options || {})));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const callsTo = (fetchMock, fragment) =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes(fragment));

beforeEach(() => {
  clearToken();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('toQuery', () => {
  it.each([
    [{ a: 1, b: 'x y' }, '?a=1&b=x+y'],
    [{ a: undefined, b: null, c: '', d: 0, e: false }, '?d=0&e=false'],
    [{}, ''],
    [undefined, ''],
  ])('serializes %o as %s (dropping undefined/null/empty)', (params, expected) => {
    expect(toQuery(params)).toBe(expected);
  });
});

describe('api client session behavior', () => {
  it('sends cookie credentials, JSON content-type, and no Authorization header', async () => {
    const fetchMock = installFetch(() => jsonRes(200, { success: true, data: 42 }));

    const data = await api.get('/api/v1/elections');

    expect(data).toEqual({ success: true, data: 42 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/elections');
    expect(options.credentials).toBe('include');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.headers.Authorization).toBeUndefined();
  });

  it('injects the in-memory CSRF token on unsafe requests', async () => {
    setCsrfToken('csrf-123');
    const fetchMock = installFetch(() => jsonRes(201, { success: true }));

    await api.post('/api/v1/votes/cast', { electionId: 'e1' });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(options.headers['X-CSRF-Token']).toBe('csrf-123');
    expect(callsTo(fetchMock, 'csrf-token')).toHaveLength(0);
  });

  it('fetches a CSRF token first when none is held for a non-auth POST', async () => {
    const fetchMock = installFetch((url) =>
      url.includes('/auth/csrf-token')
        ? jsonRes(200, { csrfToken: 'fresh-csrf' })
        : jsonRes(201, { success: true }),
    );

    await api.post('/api/v1/votes/cast', {});

    expect(callsTo(fetchMock, '/auth/csrf-token')).toHaveLength(1);
    expect(callsTo(fetchMock, '/votes/cast')).toHaveLength(1);
    const castOptions = fetchMock.mock.calls.find(([u]) => String(u).includes('/votes/cast'))[1];
    expect(castOptions.headers['X-CSRF-Token']).toBe('fresh-csrf');
  });

  it('silently refreshes once on TOKEN_EXPIRED and retries the original request', async () => {
    let electionCalls = 0;
    const fetchMock = installFetch((url) => {
      if (url.includes('/auth/refresh')) return jsonRes(200, { success: true, csrfToken: 'rotated' });
      electionCalls += 1;
      return electionCalls === 1
        ? jsonRes(401, { code: 'TOKEN_EXPIRED', error: 'expired' })
        : jsonRes(200, { success: true, recovered: true });
    });

    const data = await api.get('/api/v1/elections');

    expect(data.recovered).toBe(true);
    expect(callsTo(fetchMock, '/auth/refresh')).toHaveLength(1);
    expect(electionCalls).toBe(2);
  });

  it('ends the dead session (event + cleared profile) when refresh also fails', async () => {
    localStorage.setItem('voter_info', JSON.stringify({ voterId: 'v1' }));
    localStorage.setItem('auth_type', 'voter');
    const onExpired = vi.fn();
    window.addEventListener('cv:session-expired', onExpired);
    installFetch((url) =>
      url.includes('/auth/refresh')
        ? jsonRes(401, { code: 'REFRESH_INVALID' })
        : jsonRes(401, { code: 'TOKEN_REVOKED', error: 'revoked' }),
    );

    await expect(api.get('/api/v1/elections')).rejects.toMatchObject({ status: 401 });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onExpired.mock.calls[0][0].detail).toEqual({ role: 'voter' });
    expect(localStorage.getItem('voter_info')).toBeNull();
    window.removeEventListener('cv:session-expired', onExpired);
  });

  it('does not refresh or end the session for non-dead-session 401 codes', async () => {
    localStorage.setItem('voter_info', JSON.stringify({ voterId: 'v1' }));
    const onExpired = vi.fn();
    window.addEventListener('cv:session-expired', onExpired);
    const fetchMock = installFetch(() => jsonRes(401, { code: 'INVALID_CREDENTIALS', error: 'nope' }));

    await expect(api.get('/api/v1/elections')).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onExpired).not.toHaveBeenCalled();
    expect(localStorage.getItem('voter_info')).not.toBeNull();
    window.removeEventListener('cv:session-expired', onExpired);
  });

  it('surfaces HTTP errors with status and code attached', async () => {
    installFetch(() => jsonRes(500, { error: 'Boom', code: 'SERVER_BOOM', message: 'details' }));

    await expect(api.get('/api/v1/elections')).rejects.toMatchObject({
      status: 500,
      code: 'SERVER_BOOM',
    });
  });

  it('clearToken drops persisted state and the in-memory CSRF token', async () => {
    setCsrfToken('mem-csrf');
    localStorage.setItem('voter_info', '{}');
    localStorage.setItem('admin_info', '{}');
    localStorage.setItem('auth_token', 'legacy-token');
    clearToken();

    expect(localStorage.getItem('voter_info')).toBeNull();
    expect(localStorage.getItem('admin_info')).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();

    // Memory cleared => next non-auth POST must re-fetch a CSRF token.
    const fetchMock = installFetch((url) =>
      url.includes('/auth/csrf-token') ? jsonRes(200, { csrfToken: 'again' }) : jsonRes(200, { success: true }),
    );
    await api.post('/api/v1/votes/cast', {});
    expect(callsTo(fetchMock, '/auth/csrf-token')).toHaveLength(1);
  });
});

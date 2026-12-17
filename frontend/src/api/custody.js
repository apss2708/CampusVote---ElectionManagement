import { api, toQuery } from './client.js';

export function getCustodyEvents(params = {}) {
  const qs = toQuery(params);
  return api.get(`/api/v1/custody/events${qs}`);
}

export function createCustodyEvent(payload) {
  return api.post('/api/v1/custody/events', payload);
}

import { api } from './client.js';

/**
 * Public results tabulation for an election (no auth required).
 */
export function getResults(electionId) {
  return api.get(`/api/v1/results/${electionId}`);
}

import { api } from './client.js';

/**
 * Cast a vote.
 * @param {{
 *   electionId, candidateId, district, terminalId, nonce?, timestamp?
 * }} payload — voter identity comes from the auth token, never the body
 */
export function castVote(payload) {
  return api.post('/api/v1/votes/cast', payload);
}

/**
 * Check whether a voter has already voted in an election.
 */
export function getVoterStatus(voterId, electionId) {
  return api.get(`/api/v1/votes/status/${voterId}/${electionId}`);
}

/**
 * Verify a vote by its receipt ID (verification hash).
 */
export function verifyReceipt(receiptId) {
  return api.get(`/api/v1/votes/verify/${receiptId}`);
}

/**
 * Get election results (ledger when enabled, database tally otherwise).
 */
export function getResults(electionId) {
  return api.get(`/api/v1/votes/results/${electionId}`);
}

export function raiseSOS(payload) {
  return api.post('/api/v1/votes/sos', payload);
}


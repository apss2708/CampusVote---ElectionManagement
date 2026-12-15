import { api } from './client.js';

/**
 * ML fraud-analysis endpoints lived on a separate Python proxy that is not
 * part of this deployment (no backend route exists under /api/ml), so the
 * client no longer issues requests that would 404. Surfaces render the
 * fraud engine as "offline" instead.
 */
export function getMlHealth() {
  return Promise.resolve({ status: 'offline', reason: 'ML proxy not deployed' });
}

export default { getMlHealth };

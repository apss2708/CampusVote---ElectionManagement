import { getElections } from '../api/elections.js'
import { getResults } from '../api/results.js'

/**
 * Live election snapshot for the workspace home.
 *
 * Everything here comes from the API — there is deliberately no demo
 * fallback. When a value genuinely has no source (turnout before the roll
 * is linked, ballot totals before any vote) it is reported as null and the
 * UI shows a dash rather than an invented number.
 */

export const STATUS_LABEL = {
  upcoming: 'Upcoming',
  active: 'Polls open',
  completed: 'Polls closed',
  cancelled: 'Cancelled',
}

function formatDate(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function closesInLabel(endDate, status) {
  if (status === 'completed' || status === 'cancelled') return 'Polls closed'
  if (!endDate) return 'No closing time set'
  const end = new Date(endDate)
  if (Number.isNaN(end.getTime())) return 'No closing time set'
  const diff = end.getTime() - Date.now()
  if (diff <= 0) return 'Polls closed'
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  if (days > 0) return `Closes in ${days}d ${hours}h`
  const mins = Math.floor((diff % 3600000) / 60000)
  return `Closes in ${hours}h ${mins}m`
}

/**
 * @param elections   rows from GET /api/v1/elections
 * @param summary     summary object from GET /api/v1/results/:id (optional)
 */
export function summarizeElections(elections = [], summary = null) {
  if (!Array.isArray(elections) || elections.length === 0) {
    return {
      ready: true,
      hasElection: false,
      electionName: null,
      status: null,
      statusLabel: 'No election configured',
      closesInLabel: '—',
      windowLabel: '—',
      startLabel: null,
      endLabel: null,
      totalVotes: 0,
      totalVoters: null,
      turnoutPct: null,
      turnoutLabel: 'NA',
      candidateCount: 0,
      districtCount: 0,
      activeCount: 0,
    }
  }

  const active = elections.filter((e) => e.status === 'active')
  const pick = active[0] || elections[0]
  const status = pick.status || null

  const totalVotes = Number(summary?.totalVotesCast ?? 0) || 0
  const totalVoters =
    summary?.totalVoters == null ? null : Number(summary.totalVoters)
  const turnoutPct =
    summary?.turnoutPercentage == null
      ? null
      : Number(summary.turnoutPercentage)

  // Consumers (admin + observer desks) read a pre-formatted label; when the
  // roll is not linked yet there is no honest percentage to show.
  const turnoutLabel =
    turnoutPct != null
      ? `${turnoutPct.toFixed(1)}%`
      : totalVotes > 0
        ? `${totalVotes} cast`
        : 'NA'

  const startLabel = formatDate(pick.start_date)
  const endLabel = formatDate(pick.end_date)
  const candidates = Array.isArray(pick.candidates) ? pick.candidates.length : 0
  const districts = Array.isArray(pick.districts) ? pick.districts.length : 0

  return {
    ready: true,
    hasElection: true,
    electionId: pick.election_id,
    electionName: pick.name || pick.election_name || 'Campus election',
    status,
    statusLabel: STATUS_LABEL[status] || status || 'Unknown',
    closesInLabel: closesInLabel(pick.end_date, status),
    windowLabel: startLabel && endLabel ? `${startLabel} – ${endLabel}` : 'Not scheduled',
    startLabel,
    endLabel,
    totalVotes,
    totalVoters,
    turnoutPct,
    turnoutLabel,
    candidateCount: candidates,
    districtCount: districts,
    activeCount: active.length,
  }
}

export async function loadElectionSnapshot() {
  let elections = []
  try {
    const response = await getElections({ limit: 12 })
    elections = response.elections || []
  } catch {
    // Network/auth failure — report "not ready" instead of inventing data.
    return {
      ready: false,
      hasElection: false,
      totalVotes: 0,
      totalVoters: null,
      turnoutPct: null,
      turnoutLabel: 'NA',
      activeCount: 0,
      electionName: null,
      statusLabel: 'Status unavailable',
      closesInLabel: '—',
      windowLabel: '—',
      candidateCount: 0,
    }
  }

  if (elections.length === 0) return summarizeElections([])

  const active = elections.filter((e) => e.status === 'active')
  const pick = active[0] || elections[0]

  let summary = null
  try {
    const res = await getResults(pick.election_id)
    summary = res?.summary || null
  } catch {
    // Results endpoint unavailable — totals stay null, shown as a dash.
    summary = null
  }

  return summarizeElections(elections, summary)
}

export default loadElectionSnapshot

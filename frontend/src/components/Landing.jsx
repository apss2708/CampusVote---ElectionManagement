import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadElectionSnapshot } from '../lib/electionSnapshot.js'

const DASH = '—'

function Skeleton({ width }) {
  return (
    <span
      aria-hidden="true"
      style={{ width, height: '18px', background: 'var(--cv-line-soft)', borderRadius: '4px', display: 'inline-block' }}
    />
  )
}

/**
 * Workspace home (/app) — a live status board for the current election.
 * Every figure is read from the API; absent values render as an em dash.
 */
export default function Landing() {
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState(null)
  const [showWelcome, setShowWelcome] = useState(() => !localStorage.getItem('campusvote_visited'))

  useEffect(() => {
    let mounted = true
    loadElectionSnapshot().then((data) => {
      if (mounted) setSnapshot(data)
    })
    return () => { mounted = false }
  }, [])

  const loading = !snapshot
  const ready = !!snapshot?.ready
  const hasElection = !!snapshot?.hasElection

  const electionName = snapshot?.electionName || 'No election configured'
  const statusLabel = snapshot?.statusLabel || DASH
  const closesIn = snapshot?.closesInLabel || DASH
  const totalVotes = snapshot?.totalVotes ?? 0
  const totalVoters = snapshot?.totalVoters ?? null
  const turnoutPct = snapshot?.turnoutPct ?? null
  const candidateCount = snapshot?.candidateCount ?? 0
  const windowLabel = snapshot?.windowLabel || DASH

  const turnout =
    turnoutPct != null ? `${turnoutPct.toFixed(1)}%` : totalVotes > 0 ? `${totalVotes} cast` : DASH
  const turnoutWidth =
    turnoutPct != null ? Math.min(Math.max(turnoutPct, 0), 100) : 0

  const votesLine =
    totalVoters != null
      ? `${totalVotes.toLocaleString()} of ${totalVoters.toLocaleString()} registered voters have voted`
      : `${totalVotes.toLocaleString()} ballot${totalVotes === 1 ? '' : 's'} recorded`

  const statusLine = loading
    ? 'Fetching live election status…'
    : !ready
      ? 'Election status unavailable — the service did not respond.'
      : !hasElection
        ? 'No election has been configured yet.'
        : `${statusLabel} · ${closesIn} · ${totalVotes.toLocaleString()} ballots cast`

  return (
    <section className="landing-page">
      <div className="landing-hero">
        <div className="landing-hero__copy">
          <p className="section-kicker">
            {loading ? 'Campus election' : hasElection ? electionName : 'Workspace'}
          </p>
          <h1>Run your campus election with integrity.</h1>
          <p className="landing-hero__lede">
            Ballots are recorded separately from voter profiles, and every privileged
            action lands in the audit log. Open the desk you need from the tabs above.
          </p>

          <div className="landing-hero__actions" style={{ marginTop: '24px' }}>
            <button type="button" className="button button--primary" onClick={() => navigate('/app/voter')}>
              Go to my ballot
            </button>
            <button type="button" className="button button--ghost" onClick={() => navigate('/app/verify')}>
              Verify a receipt
            </button>
          </div>

          <div className="surface-card" style={{ marginTop: '48px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
              <span style={{ fontWeight: 600, fontSize: '1.05rem', color: 'var(--cv-ink)' }}>Turnout</span>
              <span style={{ fontWeight: 600, fontSize: '1.05rem', color: 'var(--cv-brand-700)' }}>
                {loading ? <Skeleton width="56px" /> : turnout}
              </span>
            </div>
            <div
              style={{
                height: '16px', background: 'var(--cv-line-soft)', borderRadius: '999px',
                overflow: 'hidden', marginBottom: '16px',
              }}
            >
              <div
                style={{
                  width: `${turnoutWidth}%`, height: '100%', background: 'var(--cv-brand-700)',
                  borderRadius: '999px', transition: 'width 1s ease-out',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--cv-ink-muted)', fontSize: '0.9rem', gap: '12px', flexWrap: 'wrap' }}>
              <span>{loading ? <Skeleton width="210px" /> : votesLine}</span>
              <span>{loading ? <Skeleton width="90px" /> : closesIn}</span>
            </div>
          </div>
        </div>

        <div className="landing-hero__panel">
          <div className="hero-panel__header">
            <span className="section-kicker">Status</span>
            {loading ? (
              <span className="hero-panel__badge" style={{ color: 'transparent', background: 'var(--cv-line-soft)', width: '150px' }}>Loading…</span>
            ) : (
              <span className="hero-panel__badge">{statusLabel}</span>
            )}
          </div>

          <div className="status-strip">
            <span className="status-dot" />
            {statusLine}
          </div>

          <div className="hero-panel__rail hero-panel__rail--system">
            <div>
              <span>Candidates on ballot</span>
              {loading ? (
                <Skeleton width="80px" />
              ) : (
                <strong>{hasElection ? `${candidateCount}` : DASH}</strong>
              )}
            </div>
            <div>
              <span>Ballots recorded</span>
              {loading ? (
                <Skeleton width="80px" />
              ) : (
                <strong>{totalVotes.toLocaleString()}</strong>
              )}
            </div>
            <div>
              <span>Voting window</span>
              {loading ? (
                <Skeleton width="140px" />
              ) : (
                <strong style={{ fontWeight: 600 }}>{windowLabel}</strong>
              )}
            </div>
          </div>

          <div className="operator-strip">
            <span className="operator-pill">
              <span className="operator-pill__dot" />
              Audit log: recording <span className="status-cursor" />
            </span>
          </div>
        </div>
      </div>

      {showWelcome && (
        <div className="modal-overlay">
          <div className="surface-card modal-content" style={{ padding: '40px' }}>
            <h2>Welcome to CampusVote</h2>
            <p>
              This workspace is where an election is configured, a voter roll is
              imported, ballots are cast, and results are published. Every
              privileged action is written to an audit log that officers and
              observers can review together.
            </p>
            <p>
              Sign in with your institutional email to reach your ballot. The
              system records that you voted so it can refuse a second ballot, and
              everything shown publicly is aggregate — the results page and the
              receipt check never expose an individual choice.
            </p>
            <div style={{ marginTop: '32px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  localStorage.setItem('campusvote_visited', 'true')
                  setShowWelcome(false)
                }}
              >
                Understood, let&apos;s explore
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

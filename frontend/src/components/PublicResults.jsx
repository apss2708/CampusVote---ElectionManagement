import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, BarChart3, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { getElections } from '../api/elections.js'
import { getResults } from '../api/results.js'
import PublicFooter from './PublicFooter.jsx'

const STATUS_LABEL = {
  upcoming: 'Upcoming',
  active: 'Polls open',
  completed: 'Polls closed',
  cancelled: 'Cancelled',
}

function formatWindow(start, end) {
  if (!start && !end) return null
  const fmt = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
  return `${fmt(start)} – ${fmt(end)}`
}

/**
 * /results — public tabulation page. Reads only the two unauthenticated
 * endpoints (election list + results), so it is safe to share as a link.
 */
export default function PublicResults() {
  const navigate = useNavigate()
  const [elections, setElections] = useState([])
  const [electionId, setElectionId] = useState(null)
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | unpublished | error | empty

  useEffect(() => {
    let cancelled = false
    getElections({ limit: 25 })
      .then((res) => {
        if (cancelled) return
        const list = res.elections || []
        setElections(list)
        if (!list.length) {
          setState('empty')
          return
        }
        const preferred = list.find((e) => e.status === 'completed') || list.find((e) => e.status === 'active') || list[0]
        setElectionId(preferred.election_id)
      })
      .catch(() => !cancelled && setState('error'))
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!electionId) return
    let cancelled = false
    setState('loading')
    getResults(electionId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setState('ready')
      })
      .catch((err) => {
        if (cancelled) return
        // Counts are published only for completed elections (server-enforced).
        setState(err?.code === 'RESULTS_NOT_PUBLISHED' ? 'unpublished' : 'error')
      })
    return () => { cancelled = true }
  }, [electionId])

  const summary = data?.summary || {}
  const results = data?.results || []
  const cast = summary.totalVotesCast ?? 0
  const maxVotes = results.reduce((max, r) => Math.max(max, r.voteCount || 0), 0)

  // The stored status can still say "active" after the voting window has
  // closed, so derive what is actually true right now.
  const effectiveStatus = (() => {
    const s = data?.election?.status
    const end = data?.election?.end_date
    if (s === 'active' && end && new Date(end) < new Date()) return 'completed'
    return s
  })()

  return (
    <section className="cv-public-page" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Back navigation — same chrome as the login page */}
      <div className="cv-public-section" style={{ paddingTop: 'var(--cv-space-6)', paddingBottom: 'var(--cv-space-4)' }}>
        <div className="cv-container-md" style={{ maxWidth: '760px' }}>
          <button
            type="button"
            className="cv-btn cv-btn-ghost cv-btn-sm cv-flex cv-items-center cv-gap-2"
            onClick={() => navigate('/')}
          >
            <ArrowLeft size={16} />
            <span>Back to CampusVote</span>
          </button>
        </div>
      </div>

      <main className="cv-public-main" style={{ flex: 1, padding: '0 var(--cv-space-6) var(--cv-space-8)' }}>
      <div style={{ width: '100%', maxWidth: '760px', margin: '0 auto' }}>
      <div className="section-heading">
        <p className="section-kicker">Public results</p>
        <h1>{data?.election?.election_name || 'Election tabulation'}</h1>
        <p>
          Vote counts are released publicly once an election is completed —
          no sign-in required.
        </p>
      </div>

      {elections.length > 1 && (
        <div className="field-group" style={{ marginBottom: '20px', maxWidth: '420px' }}>
          <label className="field-label" htmlFor="results-election">Election</label>
          <select
            id="results-election"
            className="field-input"
            value={electionId || ''}
            onChange={(e) => setElectionId(e.target.value)}
          >
            {elections.map((e) => (
              <option key={e.election_id} value={e.election_id}>
                {e.name} ({STATUS_LABEL[e.status] || e.status})
              </option>
            ))}
          </select>
        </div>
      )}

      {state === 'loading' && (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <span className="spinner" aria-hidden="true" />
          <p style={{ color: 'var(--cv-ink-soft)', marginTop: '12px' }}>Loading results…</p>
        </div>
      )}

      {state === 'empty' && (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <BarChart3 size={32} aria-hidden="true" style={{ color: 'var(--cv-ink-soft)', opacity: 0.6 }} />
          <h2 style={{ fontSize: '1.15rem', margin: '16px 0 8px' }}>No elections published yet</h2>
          <p style={{ color: 'var(--cv-ink-soft)', marginBottom: '24px' }}>
            Results will appear here once an election is configured and polls open.
          </p>
          <button className="button button--ghost" onClick={() => navigate('/')}>Return to hub</button>
        </div>
      )}

      {state === 'unpublished' && (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <BarChart3 size={32} aria-hidden="true" style={{ color: 'var(--cv-ink-soft)', opacity: 0.6 }} />
          <h2 style={{ fontSize: '1.15rem', margin: '16px 0 8px' }}>Results not yet published</h2>
          <p style={{ color: 'var(--cv-ink-soft)', marginBottom: '24px' }}>
            Counts for this election will appear here once voting is completed and
            results are published by the election office.
          </p>
          <button className="button button--ghost" onClick={() => setElectionId((id) => id)}>Refresh</button>
        </div>
      )}

      {state === 'error' && (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.15rem', margin: '0 0 8px' }}>Results are unavailable</h2>
          <p style={{ color: 'var(--cv-ink-soft)', marginBottom: '24px' }}>
            The results service did not respond. Please try again shortly.
          </p>
          <button className="button button--ghost" onClick={() => setElectionId((id) => id)}>Retry</button>
        </div>
      )}

      {state === 'ready' && data && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '16px',
              marginBottom: '24px',
            }}
          >
            <div className="surface-card surface-card--stat" style={{ padding: '20px 22px' }}>
              <span style={{ display: 'block', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)' }}>Votes cast</span>
              <strong style={{ display: 'block', fontSize: '1.75rem', lineHeight: 1.2, marginTop: '4px' }}>{cast.toLocaleString()}</strong>
            </div>
            <div className="surface-card surface-card--stat" style={{ padding: '20px 22px' }}>
              <span style={{ display: 'block', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)' }}>Registered voters</span>
              <strong style={{ display: 'block', fontSize: '1.75rem', lineHeight: 1.2, marginTop: '4px' }}>
                {summary.totalVoters == null ? '—' : summary.totalVoters.toLocaleString()}
              </strong>
            </div>
            <div className="surface-card surface-card--stat" style={{ padding: '20px 22px' }}>
              <span style={{ display: 'block', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)' }}>Turnout</span>
              <strong style={{ display: 'block', fontSize: '1.75rem', lineHeight: 1.2, marginTop: '4px' }}>
                {summary.turnoutPercentage == null ? '—' : `${Number(summary.turnoutPercentage).toFixed(1)}%`}
              </strong>
            </div>
          </div>

          <div className="surface-card" style={{ padding: '28px 24px', marginBottom: '20px' }}>
            <div
              style={{
                display: 'flex', flexWrap: 'wrap', gap: '8px 16px',
                alignItems: 'center', justifyContent: 'space-between',
                paddingBottom: '16px', marginBottom: '20px',
                borderBottom: '1px solid var(--cv-line-soft)',
              }}
            >
              <div>
                <p style={{ margin: 0, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)' }}>
                  Status
                </p>
                <strong style={{ fontSize: '1rem' }}>
                  {STATUS_LABEL[effectiveStatus] || effectiveStatus || '—'}
                </strong>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ margin: 0, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)' }}>
                  Voting window
                </p>
                <strong style={{ fontSize: '0.95rem' }}>
                  {formatWindow(data.election?.start_date, data.election?.end_date) || '—'}
                </strong>
              </div>
            </div>

            {results.length === 0 ? (
              <p style={{ color: 'var(--cv-ink-soft)', textAlign: 'center', padding: '24px 0', margin: 0 }}>
                No candidates are on this ballot yet.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {results
                  .slice()
                  .sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0))
                  .map((c, index) => {
                    const votes = c.voteCount || 0
                    const pct = cast > 0 ? (votes / cast) * 100 : 0
                    const isWinner = summary.winner && (summary.winner.candidate_id || summary.winner) === c.candidate_id
                    return (
                      <li key={c.candidate_id} style={{ minWidth: 0 }}>
                        <div
                          style={{
                            display: 'flex', flexWrap: 'wrap', gap: '4px 12px',
                            alignItems: 'baseline', justifyContent: 'space-between',
                            marginBottom: '8px',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <span
                              aria-hidden="true"
                              style={{
                                width: '22px', height: '22px', borderRadius: '50%',
                                background: index === 0 && cast > 0 ? 'var(--cv-brand-700)' : 'var(--cv-surface-2, #EEF2F7)',
                                color: index === 0 && cast > 0 ? '#fff' : 'var(--cv-ink-soft)',
                                fontSize: '0.72rem', fontWeight: 700,
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {index + 1}
                            </span>
                            <strong style={{ overflowWrap: 'anywhere' }}>{c.full_name}</strong>
                            {c.party_name && (
                              <span style={{ color: 'var(--cv-ink-soft)', fontSize: '0.88rem' }}>· {c.party_name}</span>
                            )}
                            {isWinner && (
                              <span
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                                  fontSize: '0.75rem', fontWeight: 700, color: 'var(--cv-success-700)',
                                  border: '1px solid currentColor', borderRadius: '999px', padding: '1px 8px',
                                }}
                              >
                                <CheckCircle2 size={12} aria-hidden="true" /> Declared winner
                              </span>
                            )}
                          </span>
                          <span style={{ fontFamily: 'var(--cv-font-mono)', fontSize: '0.95rem', whiteSpace: 'nowrap' }}>
                            {votes.toLocaleString()} vote{votes === 1 ? '' : 's'}
                            <span style={{ color: 'var(--cv-ink-soft)' }}> · {pct.toFixed(1)}%</span>
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          style={{
                            height: '10px', borderRadius: '999px',
                            background: 'var(--cv-surface-2, #EEF2F7)', overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              height: '100%', borderRadius: '999px',
                              width: `${maxVotes > 0 ? (votes / maxVotes) * 100 : 0}%`,
                              background: index === 0 && cast > 0 ? 'var(--cv-brand-700)' : 'var(--cv-brand-400, #64748B)',
                              transition: 'width .4s ease',
                            }}
                          />
                        </div>
                      </li>
                    )
                  })}
              </ul>
            )}

            {cast === 0 && results.length > 0 && (
              <p className="surface-note surface-note--info" style={{ marginTop: '20px', marginBottom: 0 }}>
                No ballots recorded yet — the count updates automatically as votes are cast.
              </p>
            )}
          </div>

          <div className="surface-note surface-note--success" style={{ marginBottom: '20px' }}>
            <ShieldCheck size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: '6px' }} />
            Every ballot is recorded with a receipt you can check yourself — open the
            verification portal to confirm your vote was counted.
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <button className="button button--primary" onClick={() => navigate('/app/verify')}>
              Verify a receipt
            </button>
            <button className="button button--ghost" onClick={() => navigate('/app/observer')}>
              Observer desk
            </button>
          </div>
        </>
      )}
      </div>
      </main>
      <PublicFooter />
    </section>
  )
}

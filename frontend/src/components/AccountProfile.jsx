import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, Shield, LogOut, Settings } from 'lucide-react'
import { getStoredAdmin, getStoredVoter, isAdminSession, logout } from '../api/auth.js'

/**
 * /app/profile — the account record behind the signed-in session.
 * Reads only what the auth responses already stored locally, so it works
 * for both admin and voter sessions without extra endpoints.
 */
export default function AccountProfile() {
  const navigate = useNavigate()
  const admin = getStoredAdmin()
  const voter = getStoredVoter()
  const isAdmin = isAdminSession()

  const identity = useMemo(() => {
    if (isAdmin && admin) {
      return {
        kind: 'Administrator',
        title: admin.username || 'Administrator',
        rows: [
          ['Username', admin.username],
          ['Email', admin.email],
          ['Role', (admin.adminRole || admin.role || '').replace(/_/g, ' ')],
          ['Admin ID', admin.adminId],
          ['District ID', admin.districtId],
        ],
      }
    }
    if (voter) {
      return {
        kind: 'Voter',
        title: voter.fullName || 'Voter',
        rows: [
          ['Full name', voter.fullName],
          ['Email', voter.email],
          ['Roll number', voter.rollNumber],
          ['Voter ID', voter.voterId],
          ['District ID', voter.districtId],
        ],
      }
    }
    return null
  }, [isAdmin, admin, voter])

  if (!identity) {
    return (
      <section className="portal-page portal-page--narrow">
        <div className="section-heading">
          <p className="section-kicker">Account</p>
          <h1>No active session</h1>
        </div>
        <div className="surface-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <p style={{ color: 'var(--cv-ink-soft)', marginBottom: '24px' }}>
            Sign in to view your account record.
          </p>
          <button className="button button--primary" onClick={() => navigate('/login')}>
            Go to sign in
          </button>
        </div>
      </section>
    )
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <section className="portal-page portal-page--narrow">
      <div className="section-heading">
        <p className="section-kicker">Account</p>
        <h1>My profile</h1>
        <p>The identity record attached to this session.</p>
      </div>

      <div className="surface-card" style={{ padding: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '28px' }}>
          <span
            aria-hidden="true"
            style={{
              width: '56px', height: '56px', borderRadius: '50%',
              background: 'var(--cv-brand-700)', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.3rem', fontWeight: 700, flexShrink: 0,
            }}
          >
            {(identity.title || 'U').charAt(0).toUpperCase()}
          </span>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--cv-ink-soft)', margin: 0 }}>
              {identity.kind}
            </p>
            <h2 style={{ margin: '2px 0 0', fontSize: '1.35rem', overflowWrap: 'anywhere' }}>
              {identity.title}
            </h2>
          </div>
        </div>

        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '20px 24px',
            margin: 0,
          }}
        >
          {identity.rows
            .filter(([, value]) => value !== undefined && value !== null && value !== '')
            .map(([label, value]) => (
              <div key={label} style={{ minWidth: 0 }}>
                <dt style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cv-ink-soft)', marginBottom: '4px' }}>
                  {label}
                </dt>
                <dd
                  style={{
                    margin: 0, fontSize: '0.98rem', fontWeight: 600,
                    fontFamily: label.includes('ID') ? 'var(--cv-font-mono)' : undefined,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {String(value)}
                </dd>
              </div>
            ))}
        </dl>

        <div className="surface-note surface-note--info" style={{ marginTop: '28px' }}>
          {isAdmin
            ? 'Administrator sessions carry scoped permissions; privileged actions are written to the audit log.'
            : 'Your ballot choice is never linked to this record — profile data and votes are stored separately.'}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '28px' }}>
          <button className="button button--ghost" onClick={() => navigate('/app/settings')}>
            <Settings size={16} aria-hidden="true" /> Security settings
          </button>
          <button className="button button--ghost" onClick={handleSignOut}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--cv-ink-soft)', marginTop: '20px' }}>
        {isAdmin ? <Shield size={14} aria-hidden="true" /> : <User size={14} aria-hidden="true" />}
        <span>Session held in this browser only · never shared with third parties</span>
      </div>
    </section>
  )
}

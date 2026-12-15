import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, KeyRound, LogOut } from 'lucide-react'
import { changePassword, isAdminSession, logout } from '../api/auth.js'

const MIN_PASSWORD = 8

/**
 * /app/settings — session security. The only mutation here is the real
 * POST /api/v1/auth/change-password endpoint (works for voter + admin).
 */
export default function AccountSettings() {
  const navigate = useNavigate()
  const isAdmin = isAdminSession()

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [status, setStatus] = useState(null) // { kind: 'success' | 'error', text }
  const [busy, setBusy] = useState(false)

  const mismatch = form.confirmPassword && form.newPassword !== form.confirmPassword
  const tooShort = form.newPassword && form.newPassword.length < MIN_PASSWORD
  const canSubmit =
    form.currentPassword.length > 0 &&
    form.newPassword.length >= MIN_PASSWORD &&
    form.newPassword === form.confirmPassword &&
    !busy

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    setStatus(null)
    try {
      const res = await changePassword(form.currentPassword, form.newPassword)
      setStatus({ kind: 'success', text: res.message || 'Password updated successfully.' })
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      const details = err.data?.details
      const detailText = Array.isArray(details) && details.length
        ? details.map((d) => d.message).join(' · ')
        : null
      setStatus({ kind: 'error', text: detailText || err.message || 'Could not update the password.' })
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <section className="portal-page portal-page--narrow">
      <div className="section-heading">
        <p className="section-kicker">Security</p>
        <h1>Account settings</h1>
        <p>Manage how this account is protected.</p>
      </div>

      <div className="surface-card" style={{ padding: '32px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '24px' }}>
          <KeyRound size={18} aria-hidden="true" style={{ color: 'var(--cv-brand-700)' }} />
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Change password</h2>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="field-group" style={{ marginBottom: '20px' }}>
            <label className="field-label" htmlFor="current-password">Current password</label>
            <input
              id="current-password"
              className="field-input"
              type="password"
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              placeholder="••••••••"
            />
          </div>

          <div className="field-group" style={{ marginBottom: '20px' }}>
            <label className="field-label" htmlFor="new-password">New password</label>
            <input
              id="new-password"
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder={`At least ${MIN_PASSWORD} characters`}
              aria-invalid={tooShort ? 'true' : undefined}
            />
            {tooShort && (
              <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--cv-danger)' }}>
                {MIN_PASSWORD - form.newPassword.length} more character
                {MIN_PASSWORD - form.newPassword.length === 1 ? '' : 's'} required (minimum {MIN_PASSWORD})
              </p>
            )}
          </div>

          <div className="field-group" style={{ marginBottom: '24px' }}>
            <label className="field-label" htmlFor="confirm-password">Confirm new password</label>
            <input
              id="confirm-password"
              className="field-input"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              placeholder="Repeat new password"
              aria-invalid={mismatch ? 'true' : undefined}
            />
            {mismatch && (
              <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--cv-danger)' }}>
                Passwords do not match
              </p>
            )}
          </div>

          {status && (
            <div
              className={`surface-note ${status.kind === 'success' ? 'surface-note--success' : 'surface-note--error'}`}
              style={{ marginBottom: '24px' }}
              role="status"
            >
              {status.text}
            </div>
          )}

          <button className="button button--primary" type="submit" disabled={!canSubmit}>
            {busy ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>

      <div className="surface-card" style={{ padding: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <ShieldCheck size={18} aria-hidden="true" style={{ color: 'var(--cv-brand-700)' }} />
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Session</h2>
        </div>
        <p style={{ color: 'var(--cv-ink-soft)', fontSize: '0.95rem', marginBottom: '20px' }}>
          You are signed in as {isAdmin ? 'an administrator' : 'a voter'} on this device.
          Signing out clears the stored token immediately.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <button className="button button--ghost" onClick={() => navigate('/app/profile')}>
            View profile
          </button>
          <button className="button button--ghost" onClick={handleSignOut}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>
    </section>
  )
}

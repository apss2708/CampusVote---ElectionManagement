import { useState } from 'react'
import { verifyReceipt } from '../api/votes.js'
import { motion } from 'framer-motion'
import PublicFooter from './PublicFooter.jsx'

/**
 * Public receipt verification.
 *
 * The backend resolves a receipt against the recorded voting table
 * (GET /api/v1/votes/verify/:receiptId) and returns only non-identifying
 * fields — never the ballot choice. Nothing here is simulated: if the
 * record is absent or the service is down, the page says so.
 */
export default function VerificationPortal() {
  const [receiptId, setReceiptId] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleVerify(event) {
    event.preventDefault()
    const id = receiptId.trim()
    if (!id) return

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const response = await verifyReceipt(id)
      const payload = response.result || response
      if (payload?.verified) {
        setResult(payload)
      } else {
        setError(
          payload?.error ||
            `No recorded ballot matches receipt ${id}. Check the characters against your slip, or ask your election officer to look it up with you.`
        )
      }
    } catch (err) {
      setError(
        err.status === 404
          ? `No recorded ballot matches receipt ${id}. Check the characters against your slip, or ask your election officer to look it up with you.`
          : 'The verification service could not be reached. Please try again in a moment.'
      )
    } finally {
      setLoading(false)
    }
  }

  const vote = result?.vote

  return (
    <section className="portal-page portal-page--narrow">
      <div className="section-heading">
        <p className="section-kicker">Public verification</p>
        <h1>Confirm your receipt against the recorded ballot.</h1>
        <p>
          Every cast ballot is stored with a receipt hash. Entering it proves that
          your vote was recorded — the response never includes your choice, so
          checking your own receipt reveals nothing about how you voted.
        </p>
      </div>

      <form className="surface-card form-card" onSubmit={handleVerify}>
        <div style={{ marginBottom: '24px' }}>
          <label className="field-label" htmlFor="receipt-id">Receipt hash</label>
          <input
            id="receipt-id"
            className="field-input"
            value={receiptId}
            onChange={(event) => {
              const val = event.target.value
                .toUpperCase()
                .replace(/[^A-F0-9]/g, '')
                .slice(0, 64)
              setReceiptId(val)
            }}
            placeholder="64-character hex string"
            spellCheck={false}
            autoComplete="off"
            style={{ fontFamily: 'var(--cv-font-mono, monospace)', fontSize: '1rem', letterSpacing: '0.04em' }}
          />
          <p style={{ marginTop: '12px', fontSize: '0.85rem', color: 'var(--cv-ink-muted)', lineHeight: 1.5 }}>
            The receipt is shown on the confirmation screen after you vote. It is a
            64-character hexadecimal string (0–9, A–F).
            <strong> It reveals nothing about your choice.</strong>
          </p>
        </div>

        <button
          type="submit"
          className="button button--primary"
          disabled={loading || receiptId.length < 64}
          style={{ width: '100%', padding: '16px' }}
        >
          {loading ? 'Checking the record…' : 'Verify receipt'}
        </button>
        {receiptId.length > 0 && receiptId.length < 64 && (
          <p style={{ marginTop: '12px', fontSize: '0.85rem', color: 'var(--cv-ink-muted)' }}>
            {64 - receiptId.length} more character{64 - receiptId.length === 1 ? '' : 's'} needed
            (a full receipt is 64 characters).
          </p>
        )}
      </form>

      {error ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-note surface-note--warning"
          role="status"
          style={{ padding: '20px', borderRadius: '16px' }}
        >
          <strong style={{ display: 'block', marginBottom: '8px' }}>Not found</strong>
          {error}
        </motion.div>
      ) : null}

      {result && vote ? (
        <div className="surface-card">
          <div className="result-banner">
            <strong>Ballot recorded</strong>
            <span>This receipt matches a vote in the record.</span>
          </div>

          <div className="detail-list">
            <div>
              <span>Record ID</span>
              <strong>{vote.voteId}</strong>
            </div>
            <div>
              <span>Recorded at</span>
              <strong>{vote.timestamp ? new Date(vote.timestamp).toLocaleString() : '—'}</strong>
            </div>
            <div>
              <span>Voting terminal</span>
              <strong>{vote.terminalId || '—'}</strong>
            </div>
            <div>
              <span>Election</span>
              <strong>{vote.electionId || '—'}</strong>
            </div>
          </div>

          <div className="surface-note surface-note--info" style={{ marginTop: '20px' }}>
            Your ballot choice is not returned by this check — that is deliberate.
            Results are published as totals on the public results page, and totals
            never point back to an individual voter.
          </div>

          <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--cv-line-soft)' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--cv-ink-muted)' }}>
              If this does not match the slip you kept, share the receipt with your
              election officer so you can review the record together.
            </span>
          </div>
        </div>
      ) : null}
      <PublicFooter />
    </section>
  )
}

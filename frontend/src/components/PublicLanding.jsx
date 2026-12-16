/**
 * Public Landing Page — CampusVote
 * Professional civic design. Zero inline styles — all via index.css cv-* classes.
 * Structure: trust hero → platform facts → features → how-it-works →
 * security → FAQ → CTA. Deliberately no pricing table, no testimonials and
 * no "trusted by" claims — this is a working product, not a sales funnel.
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Menu, X, Shield, Zap, CheckCircle, BarChart3, Lock, Globe,
  ChevronRight, ArrowRight, Minus, Plus, Users, Vote, FileCheck,
} from 'lucide-react'
import { Button } from './ui'
import PublicFooter from './PublicFooter.jsx'
import { getStoredAdmin, getStoredVoter } from '../api/auth.js'

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.55, ease: 'easeOut' },
}

const NAV_LINKS = [
  { label: 'Features', href: 'platform-features' },
  { label: 'How it works', href: 'how-it-works' },
  { label: 'Security', href: 'security' },
  { label: 'FAQ', href: 'faq' },
]

// Factual properties of the running system — no certification or
// customer-count claims.
const COMPLIANCE = [
  { icon: Lock, label: 'TLS encrypted transport' },
  { icon: Shield, label: 'Encrypted data at rest' },
  { icon: FileCheck, label: 'Append-only audit log' },
  { icon: Users, label: 'One vote per student' },
  { icon: Globe, label: 'Campus data residency' },
]

const FEATURES = [
  { icon: CheckCircle, label: 'Verified check-in', desc: 'Students sign in with their institutional email or Aadhaar number. Eligibility and prior voting are checked before the ballot opens.' },
  { icon: Shield, label: 'Fraud-aware operations', desc: 'The observer desk tracks turnout, terminal health, and anomaly alerts while polls are open.' },
  { icon: FileCheck, label: 'Verifiable receipts', desc: 'Every ballot returns a 64-character receipt a voter can check in the public verification portal after polls close.' },
  { icon: BarChart3, label: 'Live results', desc: 'Tabulation reads the ballot ledger and falls back to the database — results publish on a public page the moment polls close.' },
  { icon: Zap, label: 'Same-day setup', desc: 'Import the student roll from Excel or CSV, map departments, and open the polls the same day.' },
  { icon: Users, label: 'Role-based controls', desc: 'Officers, observers, and auditors each get scoped permissions with a complete, append-only activity log.' },
]

const STEPS = [
  {
    number: '01',
    title: 'Configure the roll',
    desc: 'Import student records from Excel or CSV, set eligibility rules per department, and schedule the voting window. Officers and observers each get their own scoped account.',
    bullets: ['Excel / CSV voter import', 'Department-level eligibility', 'Scoped officer accounts'],
  },
  {
    number: '02',
    title: 'Students vote securely',
    desc: 'Voters sign in with their institutional email or Aadhaar number, the system confirms eligibility and that they have not already voted, then they cast a single ballot and receive a verifiable receipt.',
    bullets: ['Institutional or Aadhaar login', 'One ballot enforced server-side', 'Verifiable receipt issued'],
  },
  {
    number: '03',
    title: 'Publish verified results',
    desc: 'Results go live on a public page as soon as polls close, every receipt is independently checkable, and the full audit trail is exportable for the election committee.',
    bullets: ['Public results page', 'Receipt verification portal', 'Exportable audit trail'],
  },
]

const FAQS = [
  {
    q: 'How do students prove they are eligible to vote?',
    a: 'The institution imports its official student roll from Excel or CSV. Students sign in with their institutional email or Aadhaar number, and the system checks their record and confirms they have not already voted before the ballot opens.',
  },
  {
    q: 'Can a student prove how they voted?',
    a: 'Every ballot returns a receipt. A student can enter that receipt in the public verification portal to confirm the ballot was recorded — the portal never reveals the choice that was made.',
  },
  {
    q: 'How does the system stop someone voting twice?',
    a: 'A database constraint allows only one voting record per voter per election, and the server re-checks the voter status inside the same transaction that writes the ballot. A second attempt is rejected.',
  },
  {
    q: 'What happens if a student loses connection while voting?',
    a: 'A transport failure is the only thing that queues a ballot locally; rejected ballots are never queued. The queue re-issues its timestamp and nonce before syncing, and the server still enforces one vote per student.',
  },
  {
    q: 'How long does deployment take?',
    a: 'A first election can run the same day: import the roll, configure departments and the voting window, then open the polls. Larger multi-campus rollouts take one to two weeks of configuration.',
  },
  {
    q: 'Can observers and the press see results live?',
    a: 'Yes. Authorized observers get a monitoring desk showing turnout, terminal health, and anomaly alerts. A public results page publishes as soon as polls close, with receipt verification open to everyone.',
  },
]

export default function PublicLanding() {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)

  useEffect(() => {
    setUser(getStoredAdmin() || getStoredVoter())
  }, [])

  const scrollTo = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
    setIsMobileMenuOpen(false)
  }

  return (
    <div className="cv-public-page">
      {/* ============ TOPBAR ============ */}
      <header className="cv-public-topbar">
        <div className="cv-public-topbar-inner">
          <button className="cv-brand" onClick={() => navigate('/')}>
            <span className="cv-brand-mark" aria-hidden="true">CV</span>
            <span className="cv-brand-copy">
              <span className="cv-kicker">Campus election software</span>
              <span className="cv-brand-name">CampusVote</span>
            </span>
          </button>

          <button
            className="cv-mobile-menu-toggle"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          <nav className={`cv-public-topbar-actions ${isMobileMenuOpen ? 'is-open' : ''}`}>
            <div className="cv-topbar-links">
              {NAV_LINKS.map((link) => (
                <button key={link.href} type="button" className="cv-topbar-link" onClick={() => scrollTo(link.href)}>
                  {link.label}
                </button>
              ))}
            </div>
            <div className="cv-public-topbar-main-actions">
              {!user ? (
                <>
                  <Button variant="ghost" onClick={() => { navigate('/login'); setIsMobileMenuOpen(false) }}>
                    Sign in
                  </Button>
                  <Button variant="primary" onClick={() => { navigate('/demo'); setIsMobileMenuOpen(false) }}>
                    Live demo
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={() => { navigate('/app'); setIsMobileMenuOpen(false) }}>
                  Return to workspace
                </Button>
              )}
            </div>
          </nav>
        </div>
      </header>

      {/* ============ HERO ============ */}
      <main className="cv-public-main">
        <section className="cv-hero" aria-labelledby="hero-title">
          <div className="cv-hero-inner">
            <motion.div className="cv-hero-copy" {...fadeUp}>
              <span className="cv-pill">
                <span className="cv-pill-dot" aria-hidden="true" />
                Secure digital elections for universities
              </span>

              <h1 id="hero-title" className="cv-hero-title">
                Your students deserve an election&nbsp;that shows&nbsp;its work.
              </h1>

              <p className="cv-hero-sub">
                Verified student check-in, live election monitoring, and independently
                verifiable receipts — one platform for the entire election lifecycle.
              </p>

              <div className="cv-hero-ctas">
                <Button variant="primary" size="lg" onClick={() => navigate('/demo')}>
                  View live demo
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
                <Button variant="secondary" size="lg" onClick={() => scrollTo('how-it-works')}>
                  How it works
                </Button>
              </div>
            </motion.div>

            {/* Product mockup — illustrative only. The panel is aria-hidden
                and the figures are a worked example, so the chrome is labelled
                "Example" rather than "LIVE" (which implied a real feed). */}
            <motion.div
              className="cv-hero-visual"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut', delay: 0.2 }}
              aria-hidden="true"
            >
              <div className="cv-mock-window">
                <div className="cv-mock-titlebar">
                  <span className="cv-mock-dot cv-mock-dot-r" />
                  <span className="cv-mock-dot cv-mock-dot-y" />
                  <span className="cv-mock-dot cv-mock-dot-g" />
                  <span className="cv-mock-titlebar-label">Example dashboard — Student Council</span>
                </div>
                <div className="cv-mock-body">
                  <div className="cv-mock-stats">
                    <div className="cv-mock-stat">
                      <span className="cv-mock-stat-label">Turnout</span>
                      <span className="cv-mock-stat-value">68.4%</span>
                      <span className="cv-mock-stat-bar"><span className="cv-mock-stat-fill cv-mock-stat-fill-a" style={{ width: '68.4%' }} /></span>
                    </div>
                    <div className="cv-mock-stat">
                      <span className="cv-mock-stat-label">Ballots cast</span>
                      <span className="cv-mock-stat-value">2,341</span>
                      <span className="cv-mock-stat-bar"><span className="cv-mock-stat-fill cv-mock-stat-fill-b" style={{ width: '82%' }} /></span>
                    </div>
                    <div className="cv-mock-stat">
                      <span className="cv-mock-stat-label">Terminals healthy</span>
                      <span className="cv-mock-stat-value">14 / 14</span>
                      <span className="cv-mock-stat-bar"><span className="cv-mock-stat-fill cv-mock-stat-fill-c" style={{ width: '100%' }} /></span>
                    </div>
                  </div>
                  <div className="cv-mock-chart">
                    <div className="cv-mock-chart-bars">
                      {[42, 58, 51, 73, 66, 81, 74, 88, 79, 92, 85, 96].map((h, i) => (
                        <span key={i} className="cv-mock-bar" style={{ height: `${h}%` }} />
                      ))}
                    </div>
                    <div className="cv-mock-chart-footer">
                      <span>Ballots per hour (illustrative)</span>
                      <span className="cv-mock-ok"><CheckCircle size={13} /> Fraud checks running</span>
                    </div>
                  </div>
                  <div className="cv-mock-terminal">
                    <Vote size={32} className="cv-mock-terminal-icon" />
                    <div>
                      <p className="cv-mock-terminal-title">Terminal A-3 · Ready</p>
                      <p className="cv-mock-terminal-sub">Waiting for voter sign-in…</p>
                    </div>
                    <span className="cv-mock-terminal-badge">Institutional ID</span>
                  </div>
                </div>
              </div>
              <div className="cv-mock-float cv-mock-float-a">
                <CheckCircle size={15} />
                Receipt verified
              </div>
              <div className="cv-mock-float cv-mock-float-b">
                <Lock size={14} />
                Ballot encrypted
              </div>
            </motion.div>
          </div>
        </section>

        {/* ============ COMPLIANCE BAR ============ */}
        <section className="cv-compliance-bar" aria-label="Security and integrity">
          <div className="cv-compliance-inner">
            {COMPLIANCE.map((item) => (
              <div key={item.label} className="cv-compliance-item">
                <item.icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ============ FEATURES ============ */}
        <section id="platform-features" className="cv-public-section" aria-labelledby="features-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="features-title" className="cv-section-kicker">Capabilities</p>
              <h2 className="cv-section-title">A full election workflow with provable integrity.</h2>
              <p className="cv-section-subtitle">
                From voter roll to published results — every step is monitored, encrypted,
                and independently verifiable.
              </p>
            </div>
          </div>

          <div className="cv-feature-grid">
            {FEATURES.map((feature, index) => (
              <motion.article key={feature.label} className="cv-feature-card" {...fadeUp} transition={{ ...fadeUp.transition, delay: index * 0.06 }}>
                <span className="cv-feature-icon" aria-hidden="true">
                  <feature.icon size={22} />
                </span>
                <h3 className="cv-feature-title">{feature.label}</h3>
                <p className="cv-feature-desc">{feature.desc}</p>
              </motion.article>
            ))}
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section id="how-it-works" className="cv-public-section cv-section-tinted" aria-labelledby="steps-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="steps-title" className="cv-section-kicker">How it works</p>
              <h2 className="cv-section-title">Three steps from roll to results.</h2>
              <p className="cv-section-subtitle">
                The same flow whether you are running a departmental vote or a
                campus-wide general election.
              </p>
            </div>
          </div>

          <div className="cv-steps-list">
            {STEPS.map((step, index) => (
              <motion.div key={step.number} className="cv-step-row" {...fadeUp}>
                <div className="cv-step-number" aria-hidden="true">{step.number}</div>
                <div className="cv-step-content">
                  <h3 className="cv-step-title">{step.title}</h3>
                  <p className="cv-step-desc">{step.desc}</p>
                  <ul className="cv-step-bullets">
                    {step.bullets.map((bullet) => (
                      <li key={bullet}>
                        <CheckCircle size={15} aria-hidden="true" />
                        {bullet}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="cv-step-visual" aria-hidden="true">
                  <div className="cv-step-visual-inner">
                    <span className="cv-step-visual-num">{step.number}</span>
                    <span className="cv-step-visual-label">{step.title}</span>
                    <span className="cv-step-visual-progress">
                      <span className="cv-step-visual-progress-fill" style={{ width: `${(index + 1) * 33.4}%` }} />
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ============ SECURITY ============ */}
        <section id="security" className="cv-security-band" aria-labelledby="security-title">
          <div className="cv-security-inner">
            <motion.div className="cv-security-copy" {...fadeUp}>
              <p id="security-title" className="cv-section-kicker cv-kicker-on-dark">Security &amp; trust</p>
              <h2 className="cv-security-title">Built like election infrastructure, not a survey tool.</h2>
              <p className="cv-security-sub">
                Every layer — transport, storage, tabulation, and audit — is designed so that
                no single operator, officer, or administrator can alter a ballot after it is cast.
              </p>
              <Button variant="light" size="lg" onClick={() => navigate('/demo')}>
                Explore the live demo
                <ChevronRight size={18} aria-hidden="true" />
              </Button>
            </motion.div>

            <motion.ul className="cv-security-grid" {...fadeUp}>
              {[
                { icon: Lock, title: 'Encryption in transit and at rest', desc: 'TLS protects every request in transit, and the hosted database encrypts stored records at rest.' },
                { icon: Vote, title: 'Receipts never reveal a choice', desc: 'The verification portal confirms a ballot was recorded and stays silent on which candidate it chose. Public results are totals only.' },
                { icon: FileCheck, title: 'Append-only audit trail', desc: 'Every critical event is written to an append-only log that officers and observers can review together.' },
                { icon: CheckCircle, title: 'One vote per student', desc: 'A database constraint plus an in-transaction status check rejects any second ballot in the same election.' },
              ].map((item) => (
                <li key={item.title} className="cv-security-card">
                  <span className="cv-security-card-icon" aria-hidden="true"><item.icon size={20} /></span>
                  <div>
                    <h3 className="cv-security-card-title">{item.title}</h3>
                    <p className="cv-security-card-desc">{item.desc}</p>
                  </div>
                </li>
              ))}
            </motion.ul>
          </div>
        </section>

        {/* ============ FAQ ============ */}
        <section id="faq" className="cv-public-section cv-section-tinted" aria-labelledby="faq-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="faq-title" className="cv-section-kicker">FAQ</p>
              <h2 className="cv-section-title">Questions election committees ask.</h2>
            </div>
          </div>

          <div className="cv-faq-list">
            {FAQS.map((item, index) => (
              <div key={item.q} className={`cv-faq-item ${openFaq === index ? 'is-open' : ''}`}>
                <button
                  className="cv-faq-question"
                  onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                  aria-expanded={openFaq === index}
                >
                  <span>{item.q}</span>
                  <span className="cv-faq-toggle" aria-hidden="true">
                    {openFaq === index ? <Minus size={18} /> : <Plus size={18} />}
                  </span>
                </button>
                <div className="cv-faq-answer" role="region">
                  <p>{item.a}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ============ FINAL CTA ============ */}
        <section className="cv-final-cta" aria-labelledby="cta-title">
          <motion.div className="cv-final-cta-inner" {...fadeUp}>
            <Vote size={40} className="cv-final-cta-icon" aria-hidden="true" />
            <h2 id="cta-title" className="cv-final-cta-title">
              Ready to run an election your students can trust?
            </h2>
            <p className="cv-final-cta-sub">
              Configure an election in minutes — or walk through the full platform
              with the interactive demo.
            </p>
            <div className="cv-final-cta-actions">
              <Button variant="light" size="lg" onClick={() => navigate('/demo')}>
                View live demo
                <ArrowRight size={18} aria-hidden="true" />
              </Button>
              <Button variant="ghost-on-dark" size="lg" onClick={() => navigate('/signup')}>
                Create free account
              </Button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* ============ FOOTER ============ */}
      <PublicFooter />
    </div>
  )
}

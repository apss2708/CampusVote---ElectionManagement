/**
 * Public Landing Page — CampusVote
 * Professional civic design. Zero inline styles — all via index.css cv-* classes.
 * Structure inspired by leading voting platforms (OpaVote, Simply Voting)
 * and ThemeForest election templates: trust hero → stats → features →
 * how-it-works → security → testimonials → comparison → pricing → FAQ → CTA.
 */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Menu, X, Shield, Zap, CheckCircle, BarChart3, Fingerprint, Lock, Globe,
  ChevronRight, ArrowRight, Star, Minus, Plus, Server, Users, Vote, FileCheck,
} from 'lucide-react'
import { Button, Card, Badge } from './ui'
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
  { label: 'Pricing', href: 'pricing' },
  { label: 'FAQ', href: 'faq' },
]

const STATS = [
  { value: '12+', label: 'Universities deployed' },
  { value: '250K+', label: 'Ballots verified' },
  { value: '99.99%', label: 'Election-day uptime' },
  { value: '<5 min', label: 'Average voter setup' },
]

const COMPLIANCE = [
  { icon: Lock, label: 'AES-256 encryption' },
  { icon: Shield, label: 'FERPA aligned' },
  { icon: FileCheck, label: 'WCAG 2.1 AA' },
  { icon: Server, label: 'SOC 2 practices' },
  { icon: Globe, label: 'Data residency' },
]

const FEATURES = [
  { icon: Fingerprint, label: 'Biometric check-in', desc: 'Fingerprint or facial recognition at campus kiosks ensures only eligible, verified students cast a ballot.' },
  { icon: Shield, label: 'Fraud-aware operations', desc: 'The observer desk tracks vote velocity, terminal health, and suspicious patterns in real time.' },
  { icon: FileCheck, label: 'Verifiable receipts', desc: 'Every ballot returns a cryptographic receipt any voter can independently verify after polls close.' },
  { icon: BarChart3, label: 'Live results', desc: 'Tamper-proof tabulation updates as votes land — publish a public results page the moment polls close.' },
  { icon: Zap, label: 'One-day setup', desc: 'Import the student roll via CSV or SSO, map departments, and launch voting terminals the same day.' },
  { icon: Users, label: 'Role-based controls', desc: 'Officers, observers, and auditors each get scoped permissions with a full, immutable activity log.' },
]

const STEPS = [
  {
    number: '01',
    title: 'Configure the roll',
    desc: 'Import student records via SSO or CSV, set eligibility rules per faculty or department, and schedule the voting window. Role-based invites go out to officers and observers automatically.',
    bullets: ['CSV / SSO voter import', 'Department-level eligibility', 'Officer & observer invites'],
  },
  {
    number: '02',
    title: 'Students vote securely',
    desc: 'Voters authenticate with biometrics or institutional credentials at a kiosk or their own device, cast an encrypted ballot, and receive a verifiable receipt — one vote per student, guaranteed.',
    bullets: ['Biometric or SSO login', 'Encrypted anonymous ballot', 'Verifiable receipt issued'],
  },
  {
    number: '03',
    title: 'Publish verified results',
    desc: 'Tabulation runs the moment polls close. Results go live on a public page, every receipt is independently checkable, and the full audit trail is exportable for the election committee.',
    bullets: ['Instant public results', 'Receipt verification portal', 'Exportable audit trail'],
  },
]

const TESTIMONIALS = [
  {
    quote: 'The transparency is undeniable. Students trust the process because every ballot is independently verifiable — disputes dropped to zero.',
    author: 'Dean of Students',
    org: 'Partner University',
    stars: 5,
  },
  {
    quote: 'Setup was faster than any legacy vendor we have used. We ran our first departmental election within 48 hours of onboarding.',
    author: 'Director of IT',
    org: 'Partner University',
    stars: 5,
  },
  {
    quote: 'Real-time monitoring let us catch an irregular voting pattern before it became an issue. The audit trail satisfied our election committee completely.',
    author: 'Election Committee Chair',
    org: 'Student Government',
    stars: 5,
  },
]

const COMPARISON = [
  ['Voter verification', 'Biometric + SSO', 'ID card check', 'Email link'],
  ['Ballot integrity', 'Cryptographic receipt', 'Paper signature', 'Standard database'],
  ['Fraud monitoring', 'Real-time anomaly detection', 'Manual observation', 'None'],
  ['Results publish', 'Instant, public, verifiable', 'Hand-counted, delayed', 'Auto, not verifiable'],
  ['Setup time', 'Under one day', '2–4 weeks', '1–3 weeks'],
  ['Audit trail', 'Immutable, exportable', 'Paper logbook', 'Basic logs'],
]

const PRICING = [
  {
    tier: 'Single Election',
    price: '$0',
    period: 'pilot',
    features: ['Up to 500 voters', '1 voting terminal', 'Receipt verification', 'Public results page'],
    cta: 'Run a pilot',
    variant: 'secondary',
    action: () => { window.location.href = 'mailto:contact@campusvote.edu?subject=Pilot Election' },
  },
  {
    tier: 'Annual Campus',
    price: '$2,400',
    period: '/year',
    popular: true,
    features: ['Unlimited elections', 'Unlimited terminals', 'Biometric check-in', 'Observer & audit desks', 'SSO / API access'],
    cta: 'Start annual plan',
    variant: 'primary',
    action: () => { window.location.href = 'mailto:contact@campusvote.edu?subject=Annual Campus Plan' },
  },
  {
    tier: 'Enterprise',
    price: 'Custom',
    period: '',
    features: ['Multi-campus rollout', 'Custom data residency', 'Dedicated infrastructure', 'Named support engineer'],
    cta: 'Talk to sales',
    variant: 'secondary',
    action: () => { window.location.href = 'mailto:contact@campusvote.edu?subject=Enterprise Inquiry' },
  },
]

const FAQS = [
  {
    q: 'How do students prove they are eligible to vote?',
    a: 'Each institution imports its official student roll via CSV or SSO. At the kiosk or on their device, students authenticate with biometrics or institutional credentials — the system checks eligibility in real time and allows exactly one ballot per election.',
  },
  {
    q: 'Can a student prove how they voted?',
    a: 'Yes. Every ballot returns a cryptographic receipt. After polls close, any student can enter that receipt in the public verification portal to confirm their vote was counted — without revealing who they voted for.',
  },
  {
    q: 'How is voter anonymity protected?',
    a: 'Ballots are separated from voter identity at submission. The system records that a student voted, never how they voted. Only aggregate, anonymized results are ever published.',
  },
  {
    q: 'What happens if a voting terminal goes offline?',
    a: 'Terminals operate as a mesh — if one fails, voters are routed to the nearest healthy terminal. The observer desk receives live health alerts, and every ballot is queued and synced the moment connectivity returns.',
  },
  {
    q: 'How long does deployment take?',
    a: 'Most institutions run their first election within one day: import the roll, configure departments and the voting window, then launch. Larger multi-campus rollouts typically take one to two weeks with our onboarding team.',
  },
  {
    q: 'Can observers and the press see results live?',
    a: 'Yes. Authorized observers get a live monitoring desk showing turnout, terminal health, and anomaly alerts. A public results page can be published the moment polls close, with receipt verification open to everyone.',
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
                Your students deserve an election&nbsp;no one can&nbsp;rig.
              </h1>

              <p className="cv-hero-sub">
                Biometric check-in, live fraud monitoring, and independently verifiable
                receipts — one platform for the entire election lifecycle. Deployed across
                12+ universities.
              </p>

              <div className="cv-hero-ctas">
                <Button variant="primary" size="lg" onClick={() => navigate('/demo')}>
                  View live demo
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
                <Button variant="secondary" size="lg" onClick={() => scrollTo('pricing')}>
                  See pricing
                </Button>
              </div>

              <div className="cv-hero-microtrust">
                <div className="cv-avatar-stack" aria-hidden="true">
                  <span className="cv-avatar-stack-item">DU</span>
                  <span className="cv-avatar-stack-item">SRM</span>
                  <span className="cv-avatar-stack-item">VIT</span>
                  <span className="cv-avatar-stack-item">+9</span>
                </div>
                <p className="cv-hero-microtrust-text">
                  Trusted by student unions at 12+ institutions
                </p>
              </div>
            </motion.div>

            {/* Product mockup — live-looking dashboard */}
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
                  <span className="cv-mock-titlebar-label">Election Dashboard — Student Council 2026</span>
                  <span className="cv-mock-live"><span className="cv-pill-dot" /> LIVE</span>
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
                      <span>Hourly ballot volume</span>
                      <span className="cv-mock-ok"><CheckCircle size={13} /> 0 anomalies detected</span>
                    </div>
                  </div>
                  <div className="cv-mock-terminal">
                    <Fingerprint size={32} className="cv-mock-terminal-icon" />
                    <div>
                      <p className="cv-mock-terminal-title">Terminal A-3 · Ready</p>
                      <p className="cv-mock-terminal-sub">Waiting for fingerprint check-in…</p>
                    </div>
                    <span className="cv-mock-terminal-badge">Biometric</span>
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
        <section className="cv-compliance-bar" aria-label="Security and compliance">
          <div className="cv-compliance-inner">
            {COMPLIANCE.map((item) => (
              <div key={item.label} className="cv-compliance-item">
                <item.icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ============ STATS ============ */}
        <section className="cv-stats-band" aria-label="Platform statistics">
          <div className="cv-stats-inner">
            {STATS.map((stat) => (
              <motion.div key={stat.label} className="cv-stat" {...fadeUp}>
                <span className="cv-stat-value">{stat.value}</span>
                <span className="cv-stat-label">{stat.label}</span>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ============ FEATURES ============ */}
        <section id="platform-features" className="cv-public-section" aria-labelledby="features-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="features-title" className="cv-section-kicker">Why institutions switch</p>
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
              <h2 className="cv-section-title">Three steps to absolute integrity.</h2>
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
                { icon: Lock, title: 'End-to-end encryption', desc: 'AES-256 at rest, TLS 1.3 in transit. Keys are rotated and access-logged.' },
                { icon: Shield, title: 'Ballot–voter separation', desc: 'Identity is stripped at submission. Nobody — not even admins — can link a vote to a voter.' },
                { icon: FileCheck, title: 'Immutable audit trail', desc: 'Every critical event is hash-chained and exportable for the election committee.' },
                { icon: Fingerprint, title: 'Biometric check-in', desc: 'Liveness-checked fingerprint or facial match stops impersonation at the kiosk.' },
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

        {/* ============ TESTIMONIALS ============ */}
        <section className="cv-public-section" aria-labelledby="testimonials-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="testimonials-title" className="cv-section-kicker">Institution results</p>
              <h2 className="cv-section-title">What campuses report after deployment.</h2>
            </div>
          </div>

          <div className="cv-testimonial-grid">
            {TESTIMONIALS.map((t, index) => (
              <motion.figure key={t.author} className="cv-testimonial-card" {...fadeUp} transition={{ ...fadeUp.transition, delay: index * 0.08 }}>
                <div className="cv-stars" aria-label={`${t.stars} out of 5 stars`}>
                  {Array.from({ length: t.stars }).map((_, i) => (
                    <Star key={i} size={15} fill="currentColor" aria-hidden="true" />
                  ))}
                </div>
                <blockquote className="cv-testimonial-quote">&ldquo;{t.quote}&rdquo;</blockquote>
                <figcaption className="cv-testimonial-author">
                  <span className="cv-avatar" aria-hidden="true">{t.author.split(' ').map((w) => w[0]).join('')}</span>
                  <span>
                    <strong>{t.author}</strong>
                    <span className="cv-testimonial-org">{t.org}</span>
                  </span>
                </figcaption>
              </motion.figure>
            ))}
          </div>
        </section>

        {/* ============ COMPARISON ============ */}
        <section className="cv-public-section cv-section-tinted" aria-labelledby="comparison-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="comparison-title" className="cv-section-kicker">Comparison</p>
              <h2 className="cv-section-title">CampusVote vs. the alternatives.</h2>
            </div>
          </div>

          <div className="cv-table-wrap">
            <table className="cv-table cv-table-highlight">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col" className="cv-col-highlight">CampusVote</th>
                  <th scope="col">Paper ballots</th>
                  <th scope="col">Generic tools</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row[0]}>
                    <th scope="row">{row[0]}</th>
                    <td className="cv-col-highlight">
                      <CheckCircle size={15} className="cv-table-check" aria-hidden="true" />
                      {row[1]}
                    </td>
                    <td className="cv-text-muted">{row[2]}</td>
                    <td className="cv-text-muted">{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ============ PRICING ============ */}
        <section id="pricing" className="cv-public-section" aria-labelledby="pricing-title">
          <div className="cv-section-header">
            <div className="cv-section-header-content">
              <p id="pricing-title" className="cv-section-kicker">Pricing</p>
              <h2 className="cv-section-title">Start with a pilot. Scale to the whole campus.</h2>
              <p className="cv-section-subtitle">
                Transparent plans for every stage — from a single departmental vote to a
                multi-campus deployment.
              </p>
            </div>
          </div>

          <div className="cv-pricing-grid">
            {PRICING.map((plan) => (
              <div
                key={plan.tier}
                className={`cv-pricing-card ${plan.popular ? 'is-popular' : ''}`}
              >
                {plan.popular && <span className="cv-pricing-badge">Most popular</span>}
                <p className="cv-pricing-tier">{plan.tier}</p>
                <div className="cv-pricing-price-row">
                  <span className="cv-pricing-price">{plan.price}</span>
                  {plan.period && <span className="cv-pricing-period">{plan.period}</span>}
                </div>
                <ul className="cv-pricing-features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <CheckCircle size={15} aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button variant={plan.variant} className="cv-btn-block" onClick={plan.action}>
                  {plan.cta}
                </Button>
              </div>
            ))}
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
              Spin up a pilot election in minutes — or walk through the full platform
              with our interactive demo.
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
      <footer className="cv-public-footer">
        <div className="cv-footer-inner">
          <div className="cv-footer-brand">
            <div className="cv-brand">
              <span className="cv-brand-mark" aria-hidden="true">CV</span>
              <span className="cv-brand-copy">
                <span className="cv-kicker">Campus election software</span>
                <span className="cv-brand-name">CampusVote</span>
              </span>
            </div>
            <p className="cv-footer-tagline">
              Secure, verifiable digital elections for universities and student
              organizations.
            </p>
            <div className="cv-footer-badges">
              <Badge variant="default">FERPA aligned</Badge>
              <Badge variant="default">WCAG 2.1 AA</Badge>
            </div>
          </div>

          <nav className="cv-footer-cols" aria-label="Footer">
            <div className="cv-footer-col">
              <h3 className="cv-footer-col-title">Product</h3>
              <button className="cv-footer-link" onClick={() => scrollTo('platform-features')}>Features</button>
              <button className="cv-footer-link" onClick={() => scrollTo('how-it-works')}>How it works</button>
              <button className="cv-footer-link" onClick={() => scrollTo('pricing')}>Pricing</button>
              <button className="cv-footer-link" onClick={() => navigate('/demo')}>Live demo</button>
            </div>
            <div className="cv-footer-col">
              <h3 className="cv-footer-col-title">Portals</h3>
              <button className="cv-footer-link" onClick={() => navigate('/login')}>Voter login</button>
              <button className="cv-footer-link" onClick={() => navigate('/login')}>Admin console</button>
              <button className="cv-footer-link" onClick={() => navigate('/results')}>Public results</button>
              <button className="cv-footer-link" onClick={() => navigate('/signup')}>Create account</button>
            </div>
            <div className="cv-footer-col">
              <h3 className="cv-footer-col-title">Trust</h3>
              <button className="cv-footer-link" onClick={() => scrollTo('security')}>Security</button>
              <button className="cv-footer-link" onClick={() => navigate('/privacy')}>Privacy</button>
              <button className="cv-footer-link" onClick={() => navigate('/terms')}>Terms</button>
              <a className="cv-footer-link" href="mailto:contact@campusvote.edu">Contact</a>
            </div>
          </nav>
        </div>

        <div className="cv-footer-bottom">
          <p>&copy; {new Date().getFullYear()} CampusVote. Built for democratic campuses.</p>
          <p className="cv-footer-bottom-note">contact@campusvote.edu</p>
        </div>
      </footer>
    </div>
  )
}

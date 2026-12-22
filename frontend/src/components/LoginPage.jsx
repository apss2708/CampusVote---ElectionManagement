/**
 * Login Page — CampusVote
 * Professional civic authentication using DESIGN.md tokens
 */

import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { 
  adminLogin, 
  emailLogin, 
  aadhaarLogin
} from '../api/auth.js'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Shield, Lock } from 'lucide-react'
import { 
  Button, Input, Card, Alert, Tabs 
} from './ui'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [activeTab, setActiveTab] = useState('voter') // 'voter' or 'admin'
  const [voterMethod, setVoterMethod] = useState('email') // 'email', 'aadhaar'
  
  const [adminForm, setAdminForm] = useState({ username: '', password: '' })
  const [emailForm, setEmailForm] = useState({ email: '', password: '' })
  const [aadhaarNumber, setAadhaarNumber] = useState('')
  const [aadhaarPassword, setAadhaarPassword] = useState('')
  
  const [status, setStatus] = useState(null)
  const [studentFound, setStudentFound] = useState(null)

  // Handle pre-selected method from navigation
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const method = params.get('method')
    if (method && ['aadhaar', 'email'].includes(method)) {
      setVoterMethod(method)
    }
    // Sent here when the API reports the stored session is no longer usable
    // (expired, revoked, or signed with a rotated secret).
    if (params.get('reason') === 'expired') {
      setStatus({ info: 'Your session expired. Please sign in again to continue.' })
      // Open on the tab that was signed in, so a returning officer is not
      // dropped in front of the voter form.
      const role = params.get('role')
      if (role === 'admin' || role === 'voter') setActiveTab(role)
    }
  }, [location])

  // Auto-fill demo credentials
  const fillDemoCredentials = () => {
    if (activeTab === 'admin') {
      setAdminForm({ username: 'admin', password: 'admin123' })
    } else {
      setEmailForm({ email: 'stu0001@krmangalam.edu', password: 'Vote@1234' })
    }
  }

  const handleAdminLogin = async (e) => {
    e.preventDefault()
    setStatus('loading')
    try {
      await adminLogin(adminForm)
      navigate('/app/dashboard')
    } catch (err) {
      setStatus({ error: err.error || 'Invalid admin credentials' })
    }
  }

  const handleEmailLogin = async (e) => {
    e.preventDefault()
    setStatus('loading')
    setStudentFound(null)
    try {
      await emailLogin(emailForm)
      navigate('/app/voter')
    } catch (err) {
      if (err.code === 'VOTER_NOT_FOUND_STUDENT_EXISTS') {
        setStatus({ 
          warning: 'Voter record not found, but you are a registered student.',
          message: 'Would you like to complete your voter registration?'
        })
        setStudentFound(err.data?.student || null)
      } else if (err.code === 'VOTER_NOT_FOUND' || err.status === 404) {
        setStatus({ 
          warning: 'No account associated with this email.',
          message: 'If you are a new student, you can register your voter identity now.',
          isNewUser: true
        })
        setStudentFound(null)
      } else if (err.code === 'APPROVAL_PENDING') {
        setStatus({ info: 'Your registration is still pending admin approval. Please check back later.' })
      } else {
        setStatus({ error: err.error || 'Login failed' })
      }
    }
  }

  const handleAadhaarLogin = async (e) => {
    e.preventDefault()
    setStatus('loading')
    try {
      await aadhaarLogin({
        aadharNumber: aadhaarNumber.replace(/\s/g, ''),
        password: aadhaarPassword,
      })
      navigate('/app/voter')
    } catch (err) {
      if (err.code === 'VOTER_NOT_FOUND') {
        setStatus({ error: 'No account found with this Aadhaar number.' })
      } else if (err.code === 'APPROVAL_PENDING') {
        setStatus({ info: 'Your registration is still pending admin approval. Please check back later.' })
      } else {
        setStatus({ error: err.error || err.message || 'Login failed' })
      }
    }
  }

  const mainTabs = [
    { key: 'voter', label: 'Voter Account' },
    { key: 'admin', label: 'Administrator' },
  ]

  const voterMethodTabs = [
    { key: 'email', label: 'Institutional ID' },
    { key: 'aadhaar', label: 'Aadhaar' },
  ]

  return (
    <section className="cv-public-page" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Back navigation */}
      <div className="cv-public-section" style={{ paddingTop: 'var(--cv-space-6)', paddingBottom: 'var(--cv-space-4)' }}>
        <div className="cv-container-md">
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

      {/* Main Content */}
      <main className="cv-public-main" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--cv-space-8) var(--cv-space-6)' }}>
        <div className="cv-container-md" style={{ width: '100%', maxWidth: '480px' }}>
          {/* Header */}
          <div className="cv-text-center cv-mb-8">
            <p className="cv-kicker cv-flex cv-items-center cv-justify-center cv-gap-2 cv-mb-3">
              <Lock size={16} aria-hidden="true" />
              Secure Access
            </p>
            <h1 className="cv-h2">{activeTab === 'voter' ? 'Voter Authentication' : 'Admin Portal'}</h1>
          </div>

          {/* Main Card */}
          <Card variant="panel" className="cv-overflow-hidden">
            {/* Main Tabs */}
            <Tabs
              tabs={mainTabs}
              activeTab={activeTab}
              onChange={(key) => { setActiveTab(key); setStatus(null); }}
              className="cv-border-b cv-border-subtle cv-mb-0"
            />

            <div className="cv-p-8">
              <AnimatePresence mode="wait">
                {activeTab === 'voter' ? (
                  <motion.div
                    key="voter-flow"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.2 }}
                  >
                    {/* Voter Method Tabs */}
                    <Tabs
                      tabs={voterMethodTabs}
                      activeTab={voterMethod}
                      onChange={setVoterMethod}
                      className="cv-mb-6 cv-bg-surface-muted cv-p-1 cv-rounded-xl"
                    />

                    <AnimatePresence mode="wait">
                      <motion.form
                        key={`form-${voterMethod}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        onSubmit={voterMethod === 'email' ? handleEmailLogin : handleAadhaarLogin}
                      >
                        {/* Email Login Form */}
                        {voterMethod === 'email' && (
                          <div key="email-fields" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cv-space-6)' }}>
                            <Input
                              label="Institutional Email"
                              type="email"
                              value={emailForm.email}
                              onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })}
                              placeholder="student@university.edu"
                              required
                              autoComplete="email"
                            />
                            <Input
                              label="Password"
                              type="password"
                              value={emailForm.password}
                              onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
                              placeholder="••••••••"
                              required
                              autoComplete="current-password"
                            />
                            <div style={{ textAlign: 'right' }}>
                              <button 
                                type="button" 
                                className="cv-link cv-body-sm"
                                onClick={() => setStatus({ info: 'Please contact your campus administrator to reset your password.' })}
                              >
                                Forgot password?
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Aadhaar Login Form */}
                        {voterMethod === 'aadhaar' && (
                          <div key="aadhaar-fields" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cv-space-6)' }}>
                            <p className="cv-body cv-text-muted">
                              Sign in with the Aadhaar number on your voter record, then confirm with your password.
                            </p>
                            <Input
                              label="Aadhaar Number"
                              type="text"
                              maxLength={14}
                              value={aadhaarNumber}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '').slice(0, 12)
                                const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ')
                                setAadhaarNumber(formatted)
                              }}
                              placeholder="XXXX XXXX XXXX"
                              required
                              autoComplete="off"
                              style={{ 
                                fontSize: 'clamp(1rem, 4vw, 1.25rem)', 
                                letterSpacing: '0.1em',
                                fontFamily: 'var(--cv-font-mono)',
                              }}
                            />
                            <Input
                              label="Password"
                              type="password"
                              value={aadhaarPassword}
                              onChange={(e) => setAadhaarPassword(e.target.value)}
                              placeholder="••••••••"
                              required
                              autoComplete="current-password"
                            />
                          </div>
                        )}

                        {/* Biometric / passkey login is intentionally not
                            offered here: the backend has no WebAuthn
                            ceremony endpoints, so the tab only ever failed. */}

                        <Button 
                          type="submit" 
                          variant="primary" 
                          className="cv-btn-block"
                          size="lg"
                          disabled={status === 'loading'}
                        >
                          {status === 'loading' 
                            ? 'Authenticating...' 
                            : 'Sign In'}
                        </Button>
                      </motion.form>
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.form 
                    key="admin-form"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleAdminLogin}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cv-space-6)' }}>
                      <Input
                        label="Username"
                        type="text"
                        value={adminForm.username}
                        onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value })}
                        placeholder="Admin username"
                        required
                        autoComplete="username"
                      />
                      <Input
                        label="Password"
                        type="password"
                        value={adminForm.password}
                        onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                        placeholder="••••••••"
                        required
                        autoComplete="current-password"
                      />
                      <div style={{ textAlign: 'right' }}>
                        <button 
                          type="button" 
                          className="cv-link cv-body-sm"
                          onClick={() => setStatus({ info: 'Please contact the system administrator.' })}
                        >
                          Forgot password?
                        </button>
                      </div>
                      <Button 
                        type="submit" 
                        variant="primary" 
                        className="cv-btn-block"
                        size="lg"
                        disabled={status === 'loading'}
                      >
                        {status === 'loading' ? 'Verifying...' : 'Institutional Sign In'}
                      </Button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Status Messages */}
              <AnimatePresence>
                {status?.error && (
                  <motion.div 
                    key="error"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="cv-mt-6"
                  >
                    <Alert variant="error">{status.error}</Alert>
                  </motion.div>
                )}

                {status?.success && (
                  <motion.div 
                    key="success"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="cv-mt-6"
                  >
                    <Alert variant="success">{status.success}</Alert>
                  </motion.div>
                )}

                {status?.info && (
                  <motion.div 
                    key="info"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="cv-mt-6"
                  >
                    <Alert variant="info">
                      {status.info}
                      {status.message && <p className="cv-body-sm cv-mt-3">{status.message}</p>}
                      {status.action && (
                        <Button 
                          variant="ghost" 
                          className="cv-btn-block cv-mt-4"
                          onClick={status.action}
                        >
                          Switch to Email Login
                        </Button>
                      )}
                    </Alert>
                  </motion.div>
                )}

                {status?.warning && (
                  <motion.div 
                    key="warning"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="cv-mt-6"
                  >
                    <Alert variant="warning">
                      <p className="cv-font-semibold cv-mb-2">{status.warning}</p>
                      <p className="cv-body-sm cv-mb-4">{status.message}</p>
                      <Button 
                        variant="secondary" 
                        className="cv-btn-block"
                        onClick={() => navigate('/signup', { state: { student: studentFound } })}
                      >
                        Start Registration
                      </Button>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Demo credentials hint */}
              <div className="cv-mt-8 cv-text-center">
                <button 
                  type="button" 
                  onClick={fillDemoCredentials}
                  className="cv-btn cv-btn-ghost cv-login-hint"
                  style={{ 
                    borderStyle: 'dashed', 
                    borderColor: 'var(--cv-border-subtle)',
                    borderRadius: 'var(--cv-radius-control)',
                    padding: 'var(--cv-space-3) var(--cv-space-6)',
                  }}
                >
                  ✦ Use demo credentials to explore the platform
                </button>
              </div>
            </div>
          </Card>

          {/* Security reassurance + registration link */}
          <div className="cv-mt-8 cv-text-center cv-flex cv-flex-col cv-items-center cv-gap-3">
            <div className="cv-flex cv-items-center cv-gap-2 cv-body-sm cv-text-muted">
              <Shield size={14} />
              <span>HTTPS on every request &bull; Passwords hashed with bcrypt</span>
            </div>
            <p className="cv-body-sm">
              New to the campus? <button className="cv-link" onClick={() => navigate('/signup')}>Register your vote</button>
            </p>
          </div>
        </div>
      </main>
    </section>
  )
}
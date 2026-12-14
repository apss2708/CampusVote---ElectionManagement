/**
 * Login Page — CampusVote
 * Professional civic authentication using DESIGN.md tokens
 */

import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { startAuthentication } from '@simplewebauthn/browser'
import { 
  adminLogin, 
  emailLogin, 
  aadhaarVerify, 
  getPasskeyLoginOptions, 
  verifyPasskeyLogin 
} from '../api/auth.js'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Fingerprint, Shield, Lock } from 'lucide-react'
import { 
  Button, Input, Card, Alert, Badge, Tabs 
} from './ui'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [activeTab, setActiveTab] = useState('voter') // 'voter' or 'admin'
  const [voterMethod, setVoterMethod] = useState('email') // 'email', 'aadhaar', 'biometric'
  
  const [adminForm, setAdminForm] = useState({ username: '', password: '' })
  const [emailForm, setEmailForm] = useState({ email: '', password: '' })
  const [aadhaarNumber, setAadhaarNumber] = useState('')
  const [passkeyEmail, setPasskeyEmail] = useState('')
  
  const [status, setStatus] = useState(null)
  const [studentFound, setStudentFound] = useState(null)

  // Handle pre-selected method from navigation
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const method = params.get('method')
    if (method && ['aadhaar', 'email', 'biometric'].includes(method)) {
      setVoterMethod(method)
    }
  }, [location])

  // Auto-fill demo credentials
  const fillDemoCredentials = () => {
    if (activeTab === 'admin') {
      setAdminForm({ username: 'admin', password: 'admin123' })
    } else {
      setEmailForm({ email: 'student@demo.edu', password: 'demo1234' })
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
        setStudentFound(err.student)
      } else if (err.code === 'VOTER_NOT_FOUND' || err.status === 404) {
        setStatus({ 
          warning: 'No account associated with this email.',
          message: 'If you are a new student, you can register your voter identity now.',
          isNewUser: true
        })
      } else if (err.code === 'APPROVAL_PENDING') {
        setStatus({ info: 'Your registration is still pending admin approval. Please check back later.' })
      } else {
        setStatus({ error: err.error || 'Login failed' })
      }
    }
  }

  const handleAadhaarVerify = async (e) => {
    e.preventDefault()
    setStatus('loading')
    try {
      const res = await aadhaarVerify(aadhaarNumber)
      setStatus({ success: res.message })
      // Simulation: after verification, guide to register or login via biometric
      setTimeout(() => {
        setVoterMethod('biometric')
        setStatus(null)
      }, 2000)
    } catch (err) {
      setStatus({ error: err.error || 'Identity verification failed. Please ensure the number is correct.' })
    }
  }

  const handlePasskeyLogin = async (e) => {
    e.preventDefault()
    if (!passkeyEmail) return setStatus({ error: 'Email is required for Passkey lookup' })
    
    setStatus('loading')
    try {
      // 1. Get options from backend
      const options = await getPasskeyLoginOptions(passkeyEmail)
      
      // 2. Start WebAuthn authentication
      const assertionResponse = await startAuthentication(options)
      
      // 3. Verify with backend
      await verifyPasskeyLogin(passkeyEmail, assertionResponse)
      
      navigate('/app/voter')
    } catch (err) {
      console.error(err)
      if (err.code === 'BIOMETRIC_NOT_REGISTERED' || err.status === 404) {
        setStatus({ 
          info: 'Biometric registration not found.',
          message: 'Please log in with institutional credentials to begin registration, or visit the campus administrator for biometric mapping.',
          action: () => setVoterMethod('email')
        })
      } else {
        setStatus({ error: err.error || err.message || 'Biometric authentication failed. Ensure you are using a registered device.' })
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
    { key: 'biometric', label: 'Biometric' },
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
                      <form 
                        key={`form-${voterMethod}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        onSubmit={voterMethod === 'email' ? handleEmailLogin : voterMethod === 'aadhaar' ? handleAadhaarVerify : handlePasskeyLogin}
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

                        {/* Aadhaar Verification Form */}
                        {voterMethod === 'aadhaar' && (
                          <div key="aadhaar-fields" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cv-space-6)' }}>
                            <p className="cv-body cv-text-muted">
                              Verify your identity using your 12-digit Aadhaar number for instant eligibility check.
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
                              style={{ 
                                fontSize: 'clamp(1rem, 4vw, 1.25rem)', 
                                letterSpacing: '0.1em',
                                fontFamily: 'var(--cv-font-mono)',
                              }}
                            />
                            <Alert variant="info" className="cv-bg-success-subtle cv-border-success cv-text-success" style={{ borderLeftWidth: '3px' }}>
                              <strong>Demo mode</strong> — No real data is stored or verified. Use{' '}
                              <button 
                                type="button" 
                                className="cv-link cv-body-sm cv-font-semibold"
                                onClick={() => setAadhaarNumber('0000 0000 0000')}
                              >
                                0000 0000 0000
                              </button>{' '}
                              for demo.
                            </Alert>
                          </div>
                        )}

                        {/* Biometric Login Form */}
                        {voterMethod === 'biometric' && (
                          <div key="biometric-fields" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cv-space-6)' }}>
                            <div style={{ textAlign: 'center', padding: 'var(--cv-space-4) 0' }}>
                              <div style={{ 
                                width: '80px', 
                                height: '80px', 
                                borderRadius: '50%', 
                                border: '3px solid var(--cv-brand)', 
                                margin: '0 auto var(--cv-space-4)', 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'center', 
                                background: 'var(--cv-brand-subtle)'
                              }}>
                                <Fingerprint size={36} style={{ color: 'var(--cv-brand)' }} />
                              </div>
                              <p className="cv-h4 cv-mb-2">Biometric Authentication</p>
                              <p className="cv-body cv-text-muted" style={{ maxWidth: '40ch', margin: '0 auto var(--cv-space-6)' }}>
                                Use your device's native biometric (TouchID / FaceID / Windows Hello) for the most secure login.
                              </p>
                            </div>
                            
                            <Input
                              label="Registered Email"
                              type="email"
                              value={passkeyEmail}
                              onChange={(e) => setPasskeyEmail(e.target.value)}
                              placeholder="email@example.com"
                              required
                              autoComplete="email"
                            />
                            
                            <Alert variant="info" className="cv-bg-brand-subtle cv-border-brand cv-text-brand" style={{ borderLeftWidth: '3px' }}>
                              Biometric login requires a registered device. If you haven't completed biometric registration, please{' '}
                              <button 
                                type="button" 
                                className="cv-link cv-body-sm cv-font-semibold"
                                onClick={() => setVoterMethod('email')}
                              >
                                sign in with your email
                              </button>{' '}
                              first.
                            </Alert>
                          </div>
                        )}

                        <Button 
                          type="submit" 
                          variant="primary" 
                          className="cv-btn-block"
                          size="lg"
                          disabled={status === 'loading'}
                        >
                          {status === 'loading' 
                            ? 'Authenticating...' 
                            : (voterMethod === 'aadhaar' 
                                ? 'Verify Identity' 
                                : voterMethod === 'biometric' 
                                  ? 'Sign in with Biometrics' 
                                  : 'Sign In')}
                        </Button>
                      </form>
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
              <span>256-bit encrypted &bull; Credentials never stored in plaintext</span>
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
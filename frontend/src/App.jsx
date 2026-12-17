import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useState, Suspense, lazy } from 'react'
import Landing from './components/Landing.jsx'
import PublicLanding from './components/PublicLanding.jsx'
import LegalPage from './components/LegalPage.jsx'
import VoterUI from './components/VoterUI.jsx'
import AdminPage from './components/AdminPage.jsx'
import VerificationPortal from './components/VerificationPortal.jsx'
import StudentManagement from './components/StudentManagement.jsx'
import { FormProvider } from './context/FormContext.jsx'
import { ToastProvider } from './context/ToastContext.jsx'
import CandidatePortal from './components/CandidatePortal.jsx'
import CreateAccount from './components/CreateAccount.jsx'
import LoginPage from './components/LoginPage.jsx'
import SignupPage from './components/SignupPage.jsx'
import DemoPage from './components/DemoPage.jsx'
import NotFound from './components/NotFound.jsx'
import AccountProfile from './components/AccountProfile.jsx'
import AccountSettings from './components/AccountSettings.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { Menu, X, User, Settings, LogOut, ChevronDown } from 'lucide-react'
import { getStoredAdmin, getStoredVoter, logout, isAdminSession } from './api/auth.js'
import './index.css'

const PageSuspense = ({ children }) => (
  <Suspense
    fallback={
      <div className="surface-card cv-page-loading">
        <span className="spinner" aria-hidden="true" />
        <p className="description">Loading workspace…</p>
      </div>
    }
  >
    {children}
  </Suspense>
)

const LazyVoterUI = lazy(() => import('./components/VoterUI.jsx'))
const LazyObserverDashBoard = lazy(() => import('./components/ObserverDashBoard.jsx'))
const LazyAdminPage = lazy(() => import('./components/AdminPage.jsx'))
const LazyCandidatePortal = lazy(() => import('./components/CandidatePortal.jsx'))
const LazyVerificationPortal = lazy(() => import('./components/VerificationPortal.jsx'))
const LazyStudentManagement = lazy(() => import('./components/StudentManagement.jsx'))
const LazyPublicResults = lazy(() => import('./components/PublicResults.jsx'))
const ROLE_TABS = [
  { id: 'voter', label: 'Voter', path: '/app/voter' },
  { id: 'candidate', label: 'Candidate', path: '/app/candidate' },
  { id: 'observer', label: 'Observer', path: '/app/observer' },
  { id: 'admin', label: 'Returning Officer', path: '/app/dashboard' },
  { id: 'students', label: 'Students', path: '/app/students' },
  { id: 'verify', label: 'Verify', path: '/app/verify' },
]

function deriveActiveRole(pathname) {
  if (pathname.includes('/candidate')) return 'candidate'
  if (pathname.includes('/observer')) return 'observer'
  if (pathname.includes('/dashboard')) return 'admin'
  if (pathname.includes('/students')) return 'students'
  if (pathname.includes('/voter')) return 'voter'
  if (pathname.includes('/verify')) return 'verify'
  return 'overview'
}

function ProtectedRoute({ children }) {
  const isAuthenticated = !!(getStoredAdmin() || getStoredVoter()) 
  const location = useLocation()
  
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}

function WorkspaceShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [user, setUser] = useState(null)

  useEffect(() => {
    setUser(getStoredAdmin() || getStoredVoter())
  }, [location.pathname])

  const activeRole = useMemo(() => deriveActiveRole(location.pathname), [location.pathname])
  const adminSession = useMemo(() => isAdminSession(), [location.pathname])
  const visibleTabs = useMemo(() => {
    if (adminSession) return ROLE_TABS
    return ROLE_TABS.filter((tab) => !['admin', 'students'].includes(tab.id))
  }, [adminSession])
  const topActionLabel = useMemo(() => {
    switch(activeRole) {
      case 'voter': return 'Your ballot is ready'
      case 'candidate': return 'Candidate Dashboard'
      case 'observer': return 'Live Monitoring Active'
      case 'admin': return 'Returning Officer Controls'
      case 'students': return 'Academic Records Center'
      case 'verify': return 'Receipt Verification'
      default: return 'Review Workspace'
    }
  }, [activeRole])

  return (
    <>
      <header className="cv-app-header">
        <div className="cv-app-header-inner">
          <div className="cv-app-header__top">
            <button type="button" className="cv-brand" onClick={() => navigate('/app')}>
              <span className="cv-brand-mark" aria-hidden="true">CV</span>
              <span className="cv-brand-copy">
                <span className="cv-brand-eyebrow">Campus election portal</span>
                <span className="cv-brand-name">CampusVote</span>
              </span>
            </button>

            <button
              className="cv-menu-toggle"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-expanded={isMobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>

            <nav className={`cv-role-nav${isMobileMenuOpen ? ' is-open' : ''}`} aria-label="Workspace sections">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`cv-role-tab${activeRole === tab.id ? ' is-active' : ''}`}
                  onClick={() => {
                    navigate(tab.path)
                    setIsMobileMenuOpen(false)
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <div className="cv-header-actions">
              <div className="cv-user-menu">
                <button
                  type="button"
                  className={`cv-user-chip${isUserMenuOpen ? ' is-active' : ''}`}
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                >
                  <span className="cv-user-avatar" aria-hidden="true">
                    {user ? (user.username?.[0] || user.fullName?.[0] || 'U').toUpperCase() : '?'}
                  </span>
                  <span className="cv-user-name">
                    {user ? (user.username || user.fullName || user.voterId) : 'Account'}
                  </span>
                  <ChevronDown size={14} className="cv-user-chevron" />
                </button>

                {isUserMenuOpen && (
                  <div className="cv-user-menu__panel" role="menu">
                    <button type="button" className="cv-menu-item" role="menuitem" onClick={() => { setIsUserMenuOpen(false); navigate('/app/profile'); }}>
                      <User size={16} /> <span>My Profile</span>
                    </button>
                    <button type="button" className="cv-menu-item" role="menuitem" onClick={() => { setIsUserMenuOpen(false); navigate('/app/settings'); }}>
                      <Settings size={16} /> <span>Security Settings</span>
                    </button>
                    <div className="cv-menu-divider" />
                    <button
                      type="button"
                      className="cv-menu-item cv-menu-item--danger"
                      role="menuitem"
                      onClick={async () => {
                        setIsUserMenuOpen(false)
                        await logout()
                        setUser(null)
                        navigate('/')
                      }}
                    >
                      <LogOut size={16} /> <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="cv-app-header__status">
            <span className="cv-top-status">
              <span className="cv-top-status__dot" />
              Election live — {topActionLabel}
            </span>
          </div>
        </div>
      </header>

      <main className="cv-app-main">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/voter" element={<PageSuspense><LazyVoterUI /></PageSuspense>} />
          <Route path="/candidate" element={<PageSuspense><LazyCandidatePortal /></PageSuspense>} />
          <Route path="/observer" element={<PageSuspense><LazyObserverDashBoard /></PageSuspense>} />
          <Route path="/dashboard" element={adminSession ? <PageSuspense><LazyAdminPage /></PageSuspense> : <Navigate to="/login" replace />} />
          <Route path="/verify" element={<PageSuspense><LazyVerificationPortal /></PageSuspense>} />
          <Route path="/students" element={adminSession ? <PageSuspense><LazyStudentManagement /></PageSuspense> : <Navigate to="/app/dashboard" replace />} />
          <Route path="/create" element={<CreateAccount />} />
          <Route path="/profile" element={<AccountProfile />} />
          <Route path="/settings" element={<AccountSettings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      <footer className="cv-app-footer">
        <div className="cv-app-footer__inner">
          <div className="cv-app-footer__brand">
            <span className="cv-brand-mark" aria-hidden="true">CV</span>
            <span className="cv-brand-name">CampusVote</span>
          </div>
          <nav className="cv-app-footer__links" aria-label="Footer">
            <button type="button" className="cv-footer-link" onClick={() => navigate('/about')}>
              About
            </button>
            <button type="button" className="cv-footer-link" onClick={() => navigate('/privacy')}>
              Privacy
            </button>
            <button type="button" className="cv-footer-link" onClick={() => navigate('/terms')}>
              Terms
            </button>
          </nav>
        </div>
        <div className="cv-app-footer__legal">
          <p>© {new Date().getFullYear()} CampusVote — Secure Digital Election Platform</p>
          <p className="cv-app-footer__version">v1.0.0</p>
        </div>
      </footer>
    </>
  )
}

export default function App() {
  const navigate = useNavigate()

  // The workspace is rendered from localStorage, so an expired or rotated
  // token still looks like a healthy session until an API call fails. When
  // the client detects that, it clears the session and announces it here so
  // the user is returned to sign-in instead of a workspace where every
  // button fails.
  useEffect(() => {
    const onSessionExpired = (event) => {
      if (window.location.pathname.startsWith('/login')) return
      const role = event?.detail?.role
      const query = role ? `?reason=expired&role=${encodeURIComponent(role)}` : '?reason=expired'
      navigate(`/login${query}`, { replace: true })
    }
    window.addEventListener('cv:session-expired', onSessionExpired)
    return () => window.removeEventListener('cv:session-expired', onSessionExpired)
  }, [navigate])

  return (
    <div className="cv-app-shell">
      <ToastProvider>
        <ErrorBoundary>
          <FormProvider>
            <Routes>
              <Route path="/" element={<PublicLanding />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/demo" element={<DemoPage />} />
              <Route path="/about" element={<LegalPage title="About CampusVote" body="CampusVote is an election management system for universities and student organizations. It handles the full lifecycle of an election: importing a voter roll, defining departments and candidates, opening and closing the polls, publishing results, and keeping an append-only record of every privileged action for officers and observers to review. The system records that a student voted so it can enforce one ballot per election, and stores the ballot with that voting record. What the public sees is limited: the results page publishes totals only, and the receipt verification portal confirms a ballot was recorded without returning the choice that was made." />} />
              <Route path="/privacy" element={<LegalPage title="Privacy Policy" body="CampusVote collects only what an election needs to run: the voter roll supplied by the institution (name, roll number, institutional email), the account credentials you create, and the audit events produced while the system is used. Each cast ballot is stored as a voting record that references the voter and the election — that reference is what allows the system to prove you have not already voted. Public surfaces never expose an individual choice: the results page publishes aggregate totals, and the receipt verification portal returns only confirmation that a ballot exists, not which candidate it selected. Because that link exists in the database, access is restricted to administrator roles and every privileged action is written to an append-only audit log that officers and observers can review. Passwords are stored only as salted bcrypt hashes; API tokens are short-lived and held in your browser session. Institutions remain the data controller for their own student records and can request deletion of an account at any time." />} />
              <Route path="/terms" element={<LegalPage title="Terms of Service" body="By accessing the CampusVote platform, participating institutions agree to adhere to all local, state, and federal laws regarding data collection, election integrity, and digital accessibility. The institution maintains ownership of all proprietary election data, utilizing CampusVote purely as a data processor. Election administrators bear sole responsibility for configuring lawful election parameters, configuring accurate voter rolls, and resolving voter grievances. CampusVote provides software 'as-is' for the duration of the institutional contract term." />} />
              <Route path="/results" element={<PageSuspense><LazyPublicResults /></PageSuspense>} />
              <Route path="/app/*" element={<ProtectedRoute><WorkspaceShell /></ProtectedRoute>} />

              <Route path="/voter" element={<Navigate to="/app/voter" replace />} />
              <Route path="/candidate" element={<Navigate to="/app/candidate" replace />} />
              <Route path="/observer" element={<Navigate to="/app/observer" replace />} />
              <Route path="/dashboard" element={<Navigate to="/app/dashboard" replace />} />
              <Route path="/verify" element={<Navigate to="/app/verify" replace />} />
              <Route path="/create" element={<Navigate to="/signup" replace />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </FormProvider>
        </ErrorBoundary>
      </ToastProvider>
    </div>
  )
}

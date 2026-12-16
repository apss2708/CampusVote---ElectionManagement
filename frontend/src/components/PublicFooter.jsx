/**
 * Shared footer for every public (signed-out) page.
 *
 * The landing page scrolls to in-page sections; every other public route
 * navigates back to the landing page first, then scrolls, so the same links
 * work everywhere instead of dead-ending on pages that have no such section.
 */
import { useLocation, useNavigate } from 'react-router-dom'

function scrollTo(id) {
  const target = document.getElementById(id)
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export default function PublicFooter() {
  const navigate = useNavigate()
  const location = useLocation()
  const onLanding = location.pathname === '/'

  function goSection(id) {
    if (onLanding) {
      scrollTo(id)
      return
    }
    navigate('/')
    window.setTimeout(() => scrollTo(id), 400)
  }

  return (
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
        </div>

        <nav className="cv-footer-cols" aria-label="Footer">
          <div className="cv-footer-col">
            <h3 className="cv-footer-col-title">Product</h3>
            <button className="cv-footer-link" onClick={() => goSection('platform-features')}>Features</button>
            <button className="cv-footer-link" onClick={() => goSection('how-it-works')}>How it works</button>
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
            <button className="cv-footer-link" onClick={() => goSection('security')}>Security</button>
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
  )
}

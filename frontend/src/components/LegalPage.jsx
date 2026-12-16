import PublicFooter from './PublicFooter.jsx'

export default function LegalPage({ title, body }) {
  return (
    <section className="legal-page" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1 }}>
        <div className="surface-card">
          <p className="section-kicker">CampusVote policy</p>
          <h1>{title}</h1>
          <p>{body}</p>
        </div>
      </div>
      <PublicFooter />
    </section>
  )
}

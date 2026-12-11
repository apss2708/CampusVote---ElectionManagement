/**
 * SkeletonLoading — Reusable loading skeleton components
 * Provides consistent loading states across the ElectionOS UI
 */

import { motion } from 'framer-motion'

export function SkeletonText({ className = '', lines = 3 }) {
  return (
    <div className={`skeleton-text ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton-line" style={{ width: i === lines - 1 ? '60%' : '100%' }} />
      ))}
    </div>
  )
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`skeleton-card ${className}`}>
      <div className="skeleton-line" style={{ width: '100%', height: 20 }} />
      <div className="skeleton-line" style={{ width: '80%', height: 16, marginTop: 12 }} />
      <div className="skeleton-line" style={{ width: '60%', height: 16, marginTop: 8 }} />
    </div>
  )
}

export function SkeletonStat({ className = '' }) {
  return (
    <div className={`skeleton-stat ${className}`}>
      <div className="skeleton-line" style={{ width: '70%', height: 14 }} />
      <div className="skeleton-line" style={{ width: '45%', height: 32, marginTop: 10 }} />
    </div>
  )
}

export function SkeletonTableRow({ className = '' }) {
  return (
    <div className={`skeleton-table-row ${className}`}>
      <div className="skeleton-line" style={{ width: '30%', height: 14 }} />
      <div className="skeleton-line" style={{ width: '20%', height: 14, marginTop: 10 }} />
      <div className="skeleton-line" style={{ width: '20%', height: 14, marginTop: 10 }} />
      <div className="skeleton-line" style={{ width: '30%', height: 14, marginTop: 10 }} />
    </div>
  )
}

export function EmptyState({ icon = '📭', title = 'No data available', subtitle = '', action }) {
  return (
    <div className="surface-card empty-state">
      <span className="empty-state__icon">{icon}</span>
      <h3>{title}</h3>
      {subtitle && <p>{subtitle}</p>}
      {action && (
        <button type="button" className="button button--primary" onClick={action} style={{ marginTop: 20 }}>
          {action.label || 'Try Again'}
        </button>
      )}
    </div>
  )
}

export function PageSkeleton({ sectionTitle = 'Loading...', itemCount = 4 }) {
  return (
    <section className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="workspace-sidebar__brand">
          <p className="section-kicker">Loading</p>
          <h2>{sectionTitle}</h2>
        </div>
        <div className="workspace-nav">
          {[1, 2, 3, 4].map((i) => (
            <button key={i} type="button" className="workspace-nav__item" disabled>
              <div className="skeleton-line" style={{ width: '60%', height: 14 }} />
            </button>
          ))}
        </div>
      </aside>

      <div className="workspace-main">
        <div className="workspace-header">
          <div>
            <p className="section-kicker">Loading</p>
            <h1>{sectionTitle}</h1>
          </div>
        </div>

        <div className="stats-grid">
          {[1, 2, 3, 4].map((i) => (
            <article key={i} className="surface-card stat-card">
              <SkeletonStat />
            </article>
          ))}
        </div>

        <div className="surface-card" style={{ marginTop: 24 }}>
          <div className="section-heading section-heading--compact">
            <p className="section-kicker">Content</p>
            <h2>Loading...</h2>
          </div>
          <div className="stack-list">
            {Array.from({ length: itemCount }).map((_, i) => (
              <article key={i} className="stack-list__item">
                <SkeletonText lines={2} />
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
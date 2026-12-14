/**
 * DataCard Component — CampusVote Design System
 * KPI/Stat cards from DESIGN.md
 */

const DataCard = ({ 
  className = '', 
  label, 
  value, 
  trend, 
  trendLabel, 
  icon,
  iconBg = 'brand',
  valueIsData = false,
  ...props 
}) => {
  const iconBackgrounds = {
    brand: 'var(--cv-brand-subtle)',
    success: 'var(--cv-success-subtle)',
    warning: 'var(--cv-warning-subtle)',
    danger: 'var(--cv-danger-subtle)',
    info: 'var(--cv-info-subtle)',
  };

  const iconColors = {
    brand: 'var(--cv-brand)',
    success: 'var(--cv-success)',
    warning: 'var(--cv-warning)',
    danger: 'var(--cv-danger)',
    info: 'var(--cv-info)',
  };

  return (
    <div className={`cv-data-card ${className}`} {...props}>
      {icon && (
        <div 
          className="cv-data-icon"
          style={{ 
            background: iconBackgrounds[iconBg], 
            color: iconColors[iconBg] 
          }}
        >
          {icon}
        </div>
      )}
      <p className="cv-data-label">{label}</p>
      <p className={`cv-data-value ${valueIsData ? 'cv-data-value-data' : ''}`}>
        {value}
      </p>
      {trend !== undefined && (
        <div className={`cv-data-trend ${trend >= 0 ? 'cv-data-trend-success' : 'cv-data-trend-danger'}`}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {trend >= 0 ? (
              <path d="M18 15l-6-6-6 6" />
            ) : (
              <path d="M6 9l6 6 6-6" />
            )}
          </svg>
          <span>{trendLabel || (trend >= 0 ? `+${trend}%` : `${trend}%`)}</span>
        </div>
      )}
    </div>
  );
};

export default DataCard;
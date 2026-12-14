/**
 * Alert Component — CampusVote Design System
 * All variants from DESIGN.md
 */

const Alert = ({ 
  className = '', 
  variant = 'info', 
  title, 
  children, 
  dismissible = false, 
  onDismiss,
  ...props 
}) => {
  const variants = {
    info: 'cv-alert cv-alert-info',
    success: 'cv-alert cv-alert-success',
    warning: 'cv-alert cv-alert-warning',
    error: 'cv-alert cv-alert-error',
  };

  const icons = {
    info: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      </svg>
    ),
    success: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
    warning: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    ),
    error: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M15 9l-6 6" />
        <path d="M9 9l6 6" />
      </svg>
    ),
  };

  return (
    <div className={`${variants[variant]} ${className}`} role="alert" {...props}>
      <div className="cv-alert-icon">{icons[variant]}</div>
      <div className="cv-alert-content">
        {title && <p className="cv-alert-title">{title}</p>}
        {children && <p className="cv-alert-message">{children}</p>}
      </div>
      {dismissible && (
        <button
          type="button"
          className="cv-toast-close"
          onClick={onDismiss}
          aria-label="Dismiss alert"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18" />
            <path d="M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default Alert;
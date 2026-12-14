/**
 * Badge Component — CampusVote Design System
 * All variants from DESIGN.md
 */

const Badge = ({ 
  className = '', 
  variant = 'default', 
  children,
  dot = false,
  dotColor,
  ...props 
}) => {
  const variants = {
    default: 'cv-badge cv-badge-default',
    brand: 'cv-badge cv-badge-brand',
    success: 'cv-badge cv-badge-success',
    warning: 'cv-badge cv-badge-warning',
    danger: 'cv-badge cv-badge-danger',
    info: 'cv-badge cv-badge-info',
  };

  return (
    <span className={`${variants[variant]} ${className}`} {...props}>
      {dot && (
        <span 
          className="cv-badge-dot" 
          style={{ 
            width: '6px', 
            height: '6px', 
            borderRadius: '50%', 
            background: dotColor || 'currentColor',
            flexShrink: 0 
          }} 
          aria-hidden="true" 
        />
      )}
      {children}
    </span>
  );
};

export default Badge;
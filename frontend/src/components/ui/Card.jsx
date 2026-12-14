/**
 * Card Component — CampusVote Design System
 * All elevation levels from DESIGN.md
 */

const Card = ({ 
  className = '', 
  variant = 'default', 
  children, 
  padding = 'default',
  ...props 
}) => {
  const variants = {
    default: 'cv-card cv-card-padded',
    elevated: 'cv-card-elevated cv-card-padded',
    panel: 'cv-card-panel cv-card-padded-lg',
    hero: 'cv-card-hero cv-card-padded-xl',
    none: '', // No styling, just wrapper
  };

  const paddingClasses = {
    default: 'cv-card-padded',
    sm: 'cv-card-padded',
    md: 'cv-card-padded',
    lg: 'cv-card-padded-lg',
    xl: 'cv-card-padded-xl',
    none: '',
  };

  const baseClasses = `${variants[variant]} ${paddingClasses[padding]} ${className}`;

  return (
    <div className={baseClasses} {...props}>
      {children}
    </div>
  );
};

export default Card;
/**
 * Avatar Component — CampusVote Design System
 * All sizes from DESIGN.md
 */

const Avatar = ({ 
  className = '', 
  src, 
  alt, 
  name, 
  size = 'md',
  status,
  ...props 
}) => {
  const sizes = {
    xs: 'cv-avatar-xs',
    sm: 'cv-avatar-sm',
    md: 'cv-avatar-md',
    lg: 'cv-avatar-lg',
    xl: 'cv-avatar-xl',
    '2xl': 'cv-avatar-2xl',
  };

  const sizeClass = sizes[size] || sizes.md;

  const getInitials = (name) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className={`cv-avatar ${sizeClass} ${className}`} {...props}>
      {src ? (
        <img src={src} alt={alt || name || 'Avatar'} />
      ) : (
        getInitials(name)
      )}
      {status && (
        <span 
          className={`cv-avatar-status cv-avatar-status-${status}`}
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: '20%',
            height: '20%',
            minWidth: '8px',
            minHeight: '8px',
            borderRadius: '50%',
            border: '2px solid var(--cv-surface)',
            background: 
              status === 'online' ? 'var(--cv-success)' :
              status === 'away' ? 'var(--cv-warning)' :
              status === 'busy' ? 'var(--cv-danger)' :
              'var(--cv-text-subtle)',
          }}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
};

export default Avatar;
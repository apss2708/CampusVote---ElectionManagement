/**
 * Skeleton Loading Components — CampusVote Design System
 * From DESIGN.md
 */

const Skeleton = ({ 
  variant = 'text', 
  className = '', 
  ...props 
}) => {
  const variants = {
    text: 'cv-skeleton cv-skeleton-text',
    'text-sm': 'cv-skeleton cv-skeleton-text-sm',
    title: 'cv-skeleton cv-skeleton-title',
    card: 'cv-skeleton cv-skeleton-card',
    avatar: 'cv-skeleton cv-skeleton-avatar',
    button: 'cv-skeleton cv-skeleton-btn',
    round: 'cv-skeleton cv-skeleton-round',
  };

  return (
    <div className={`${variants[variant]} ${className}`} {...props} />
  );
};

const SkeletonCard = ({ className = '', lines = 3 }) => (
  <div className={`cv-card cv-card-padded ${className}`}>
    <Skeleton variant="title" />
    {Array.from({ length: lines }).map((_, i) => (
      <Skeleton key={i} variant="text-sm" style={{ marginTop: 'var(--cv-space-3)' }} />
    ))}
  </div>
);

const SkeletonTable = ({ className = '', rows = 5, columns = 4 }) => (
  <div className={`cv-table-wrapper ${className}`}>
    <table className="cv-table">
      <thead>
        <tr>
          {Array.from({ length: columns }).map((_, i) => (
            <th key={i}><Skeleton variant="text-sm" /></th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }).map((_, row) => (
          <tr key={row}>
            {Array.from({ length: columns }).map((_, col) => (
              <td key={col}><Skeleton variant="text-sm" /></td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const SkeletonList = ({ className = '', items = 5 }) => (
  <div className={`${className}`}>
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="cv-list-item">
        <Skeleton variant="avatar" className="cv-avatar-md" />
        <div className="cv-list-content">
          <Skeleton variant="title" style={{ width: '40%' }} />
          <Skeleton variant="text-sm" style={{ marginTop: 'var(--cv-space-1)', width: '60%' }} />
        </div>
      </div>
    ))}
  </div>
);

export { Skeleton, SkeletonCard, SkeletonTable, SkeletonList };
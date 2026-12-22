/**
 * Table Component — CampusVote Design System
 * From DESIGN.md
 */

const Table = ({ 
  className = '', 
  columns, 
  data, 
  keyField = 'id',
  onRowClick,
  emptyMessage = 'No data available',
  striped = true,
  hover = true,
  ...props 
}) => {
  if (!data || data.length === 0) {
    return (
      <div className="cv-empty" style={{ padding: 'var(--cv-space-12)' }}>
        <div className="cv-empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </div>
        <p className="cv-empty-title">No Data</p>
        <p className="cv-empty-message">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={`cv-table-wrapper ${hover ? 'cv-table-hover' : ''} ${className}`} {...props}>
      <table className="cv-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ width: col.width, textAlign: col.align }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr 
              key={row[keyField] || index}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              style={{ 
                cursor: onRowClick ? 'pointer' : 'default',
                background: striped && index % 2 === 1 ? 'var(--cv-surface-muted)' : undefined
              }}
            >
              {columns.map((col) => (
                <td 
                  key={`${row[keyField] || index}-${col.key}`}
                  style={{ textAlign: col.align }}
                >
                  {col.render ? col.render(row[col.key], row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default Table;
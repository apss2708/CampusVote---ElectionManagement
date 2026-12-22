/**
 * Tabs Component — CampusVote Design System
 * From DESIGN.md
 */

import Badge from './Badge.jsx';

const Tabs = ({ 
  tabs, 
  activeTab, 
  onChange, 
  className = '',
  ...props 
}) => {
  return (
    <div className={`cv-tabs ${className}`} {...props} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={activeTab === tab.key}
          aria-controls={`${tab.key}-panel`}
          id={`${tab.key}-tab`}
          className={`cv-tab ${activeTab === tab.key ? 'cv-tab-active' : ''}`}
          onClick={() => onChange(tab.key)}
        >
          {tab.icon && <span style={{ marginRight: 'var(--cv-space-2)' }}>{tab.icon}</span>}
          {tab.label}
          {tab.badge && <Badge variant="brand" style={{ marginLeft: 'var(--cv-space-2)' }}>{tab.badge}</Badge>}
        </button>
      ))}
    </div>
  );
};

export default Tabs;
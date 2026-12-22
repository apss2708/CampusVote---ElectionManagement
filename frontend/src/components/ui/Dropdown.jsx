/**
 * Dropdown Menu Component — CampusVote Design System
 * From DESIGN.md
 */

import React, { useRef, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const Dropdown = ({ 
  trigger, 
  items, 
  align = 'right',
  ...props 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);

  const toggle = () => setIsOpen(!isOpen);
  const close = () => setIsOpen(false);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target) &&
          dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        close();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen]);

  const dropdownContent = isOpen ? (
    <div 
      ref={dropdownRef}
      className="cv-dropdown"
      style={{ 
        [align === 'left' ? 'left' : 'right']: 0,
        minWidth: '200px'
      }}
      {...props}
    >
      {items.map((item, index) => (
        <React.Fragment key={index}>
          {item.divider && (
            <div className="cv-dropdown-divider" />
          )}
          {!item.divider && (
            <button
              type="button"
              className={`cv-dropdown-item ${item.danger ? 'cv-dropdown-item-danger' : ''}`}
              onClick={() => {
                item.onClick?.();
                if (!item.keepOpen) close();
              }}
              disabled={item.disabled}
            >
              {item.icon && <span style={{ marginRight: 'var(--cv-space-2)' }}>{item.icon}</span>}
              {item.label}
              {item.shortcut && (
                <span className="cv-caption" style={{ marginLeft: 'auto', opacity: 0.6 }}>
                  {item.shortcut}
                </span>
              )}
            </button>
          )}
        </React.Fragment>
      ))}
    </div>
  ) : null;

  return (
    <>
      <div ref={triggerRef} onClick={toggle}>
        {trigger}
      </div>
      {isOpen && createPortal(dropdownContent, document.body)}
    </>
  );
};

export default Dropdown;
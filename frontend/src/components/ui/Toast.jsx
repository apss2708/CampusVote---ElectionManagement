/**
 * Toast Notification System — CampusVote Design System
 * From DESIGN.md
 */

import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback(
    ({ message, title, type = 'info', duration = 5000 }) => {
      const id = Math.random().toString(36).slice(2, 9);
      setToasts((prev) => [...prev, { id, message, title, type, duration }]);

      if (duration > 0) {
        setTimeout(() => dismissToast(id), duration);
      }
      return id;
    },
    []
  );

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const value = { toasts, showToast, dismissToast };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div 
        className="cv-toast-container"
        style={{
          position: 'fixed',
          top: 'var(--cv-space-6)',
          right: 'var(--cv-space-6)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--cv-space-2)',
          pointerEvents: 'none',
          maxWidth: '480px',
        }}
      >
        {toasts.map((toast) => (
          <Toast 
            key={toast.id}
            {...toast}
            onDismiss={() => dismissToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ id, message, title, type = 'info', duration = 5000, onDismiss }) {
  const variants = {
    info: 'cv-toast cv-toast-info',
    success: 'cv-toast cv-toast-success',
    warning: 'cv-toast cv-toast-warning',
    error: 'cv-toast cv-toast-error',
  };

  const icons = {
    info: (
      <svg className="cv-toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      </svg>
    ),
    success: (
      <svg className="cv-toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
    warning: (
      <svg className="cv-toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    ),
    error: (
      <svg className="cv-toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M15 9l-6 6" />
        <path d="M9 9l6 6" />
      </svg>
    ),
  };

  return (
    <div 
      className={variants[type]} 
      role="alert"
      style={{ pointerEvents: 'auto' }}
    >
      <div className="cv-toast-icon">{icons[type]}</div>
      <div className="cv-toast-content">
        {title && <p className="cv-toast-title">{title}</p>}
        <p className="cv-toast-message">{message}</p>
      </div>
      <button
        type="button"
        className="cv-toast-close"
        onClick={onDismiss}
        aria-label="Dismiss notification"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 6L6 18" />
          <path d="M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export default ToastProvider;
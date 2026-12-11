/**
 * ToastContext — Toast notification provider and hook
 * Usage:
 *   <ToastProvider>{children}</ToastProvider>
 *   const { showToast, dismissToast } = useToast()
 *   showToast({ message: 'Saved successfully', type: 'success' })
 */

import { createContext, useContext, useState, useCallback, useEffect } from 'react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const showToast = useCallback(
    ({ message, type = 'info', duration = 5000 }) => {
      const id = Math.random().toString(36).slice(2, 9)
      setToasts((prev) => [...prev, { id, message, type, duration }])

      if (duration > 0) {
        setTimeout(() => {
          dismissToast(id)
        }, duration)
      }

      return id
    },
    []
  )

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const value = { toasts, showToast, dismissToast }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed top-4 right-4 z-[10000] flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto">
            <Toast
              id={toast.id}
              message={toast.message}
              type={toast.type}
              duration={toast.duration}
              onDismiss={() => dismissToast(toast.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}

export default ToastProvider

function Toast({ id, message, type = 'info', duration = 5000, onDismiss }) {
  const variants = {
    info: 'bg-cv-surface-1 border border-cv-line-strong shadow-md text-cv-ink',
    success: 'bg-cv-success-50 border border-cv-success-200 text-cv-success-700',
    warning: 'bg-cv-warning-50 border border-cv-warning-200 text-cv-warning-700',
    error: 'bg-cv-danger-50 border border-cv-danger-200 text-cv-danger-700',
  }

  const icons = {
    info: 'ℹ️',
    success: '✓',
    warning: '⚠️',
    error: '✕',
  }

  return (
    <div className={`rounded-cv-control border p-4 shadow-lg flex items-start gap-3 ${variants[type]}`} role="alert">
      <span className="flex-shrink-0 mt-0.5 text-sm">{icons[type]}</span>
      <div className="flex-1">
        <p className="font-semibold text-cv-ink">{message}</p>
      </div>
      <button type="button" className="flex-shrink-0 ml-2 text-cv-ink-soft hover:text-cv-danger-700" onClick={onDismiss} aria-label="Dismiss toast">
        ✕
      </button>
    </div>
  )
}

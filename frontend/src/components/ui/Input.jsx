/**
 * Input Component — CampusVote Design System
 * All variants and states from DESIGN.md
 */

import { forwardRef, useId } from 'react';

const Input = forwardRef((
  {
    className = '',
    type = 'text',
    label,
    error,
    helper,
    required = false,
    disabled = false,
    id,
    ...props
  },
  ref
) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = helper && !error ? `${inputId}-helper` : undefined;

  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="cv-field" style={{ width: '100%' }}>
      {label && (
        <label htmlFor={inputId} className="cv-label">
          {label}
          {required && <span className="cv-text-danger" aria-hidden="true"> *</span>}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        type={type}
        className={`cv-input ${error ? 'cv-input-error' : ''} ${className}`}
        disabled={disabled}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy}
        aria-required={required}
        {...props}
      />
      {error && (
        <p id={errorId} className="cv-error" role="alert">
          {error}
        </p>
      )}
      {helper && !error && (
        <p id={helperId} className="cv-help">
          {helper}
        </p>
      )}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;
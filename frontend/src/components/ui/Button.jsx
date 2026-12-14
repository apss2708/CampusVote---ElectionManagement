/**
 * Button Component — CampusVote Design System
 * All variants, sizes, and states from DESIGN.md
 */

import { forwardRef } from 'react';

const Button = forwardRef((
  {
    className = '',
    variant = 'primary',
    size = 'md',
    disabled = false,
    isLoading = false,
    children,
    'aria-busy': ariaBusy,
    ...props
  },
  ref
) => {
  const variants = {
    primary: 'cv-btn cv-btn-primary',
    secondary: 'cv-btn cv-btn-secondary',
    ghost: 'cv-btn cv-btn-ghost',
    light: 'cv-btn cv-btn-light',
    'ghost-on-dark': 'cv-btn cv-btn-ghost-on-dark',
    danger: 'cv-btn cv-btn-danger',
    'danger-ghost': 'cv-btn cv-btn-danger-ghost',
  };

  const sizes = {
    sm: 'cv-btn-sm',
    md: '',
    lg: 'cv-btn-lg',
  };

  const baseClasses = `cv-btn ${variants[variant]} ${sizes[size]} ${className}`;

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || isLoading}
      aria-busy={isLoading || ariaBusy}
      className={baseClasses}
      {...props}
    >
      {isLoading && (
        <svg
          className="animate-spin"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
      )}
      {children}
    </button>
  );
});

Button.displayName = 'Button';

export default Button;
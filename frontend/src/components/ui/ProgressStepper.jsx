/**
 * Progress Stepper Component — CampusVote Design System
 * From DESIGN.md
 */

const ProgressStepper = ({ 
  steps, 
  currentStep, 
  className = '',
  ...props 
}) => {
  return (
    <div className={`cv-progress ${className}`} {...props}>
      {steps.map((step, index) => {
        const isActive = index === currentStep;
        const isDone = index < currentStep;
        
        return (
          <div key={step.key || index} className="cv-progress-step">
            <div className={`cv-progress-dot ${isDone ? 'cv-progress-dot-done' : isActive ? 'cv-progress-dot-active' : 'cv-progress-dot-pending'}`}>
              {isDone ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                index + 1
              )}
            </div>
            <span className={`cv-progress-label ${isActive ? 'cv-progress-step-active' : ''}`}>
              {step.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export default ProgressStepper;
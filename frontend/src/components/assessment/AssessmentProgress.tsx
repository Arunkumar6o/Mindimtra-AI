import React from 'react';
import { Check } from 'lucide-react';
import {
  ASSESSMENT_STEPS,
  type AssessmentStepNumber
} from '../../types/assessment';

interface AssessmentProgressProps {
  currentStep: AssessmentStepNumber;
  completedSteps: AssessmentStepNumber[];
  onStepClick?: (step: AssessmentStepNumber) => void;
}

export const AssessmentProgress: React.FC<AssessmentProgressProps> = ({
  currentStep,
  completedSteps,
  onStepClick
}) => {
  return (
    <>
      {/* Desktop Vertical Progress Stepper */}
      <nav aria-label="Assessment steps" className="hidden lg:block relative space-y-6">
        {ASSESSMENT_STEPS.map((item, idx) => {
          const isCompleted = completedSteps.includes(item.step) && item.step !== currentStep;
          const isCurrent = item.step === currentStep;
          const isClickable = Boolean(onStepClick && (isCompleted || item.step < currentStep));
          const isLast = idx === ASSESSMENT_STEPS.length - 1;

          return (
            <div key={item.step} className="relative flex items-start gap-3.5">
              {/* Vertical connector line */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[13px] top-7 bottom-[-24px] w-0.5 transition-colors duration-300 ${
                    isCompleted || item.step < currentStep ? 'bg-[#2D6A4F]' : 'bg-[#e5ebe6]'
                  }`}
                />
              )}

              {/* Step Node */}
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(item.step)}
                className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                  isCompleted
                    ? 'bg-[#2D6A4F] text-white shadow-xs'
                    : isCurrent
                      ? 'bg-white border-2 border-[#2D6A4F] ring-4 ring-[#D8F3DC]'
                      : 'bg-slate-100 border border-slate-300'
                } ${isClickable ? 'cursor-pointer hover:scale-105' : 'cursor-default'}`}
              >
                {isCompleted ? (
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                ) : isCurrent ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2D6A4F]" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-300" />
                )}
              </button>

              {/* Step Text */}
              <div
                onClick={() => isClickable && onStepClick?.(item.step)}
                className={`pt-0.5 space-y-0.5 ${isClickable ? 'cursor-pointer' : ''}`}
              >
                <p
                  className={`text-xs font-bold transition-colors ${
                    isCurrent
                      ? 'text-[#1B4332]'
                      : isCompleted
                        ? 'text-[#2D6A4F]'
                        : 'text-slate-400'
                  }`}
                >
                  {item.title}
                </p>
                <p
                  className={`text-[11px] leading-relaxed transition-colors ${
                    isCurrent || isCompleted ? 'text-[#557B69]' : 'text-slate-400'
                  }`}
                >
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Mobile & Tablet Horizontal Progress Bar */}
      <div className="lg:hidden space-y-3">
        <div className="flex items-center justify-between gap-2">
          {ASSESSMENT_STEPS.map((item, idx) => {
            const isCompleted = completedSteps.includes(item.step) && item.step !== currentStep;
            const isCurrent = item.step === currentStep;
            const isClickable = Boolean(onStepClick && (isCompleted || item.step < currentStep));

            return (
              <React.Fragment key={item.step}>
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && onStepClick?.(item.step)}
                  title={item.title}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-all ${
                    isCompleted
                      ? 'bg-[#2D6A4F] text-white'
                      : isCurrent
                        ? 'bg-white border-2 border-[#2D6A4F] ring-4 ring-[#D8F3DC] text-[#1B4332]'
                        : 'bg-slate-100 border border-slate-300 text-slate-400'
                  } ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {isCompleted ? <Check className="w-4 h-4 stroke-[2.75]" /> : item.step}
                </button>
                {idx < ASSESSMENT_STEPS.length - 1 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full transition-colors ${
                      item.step < currentStep ? 'bg-[#2D6A4F]' : 'bg-[#e5ebe6]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-[#1B4332]">
            Step {currentStep}: {ASSESSMENT_STEPS[currentStep - 1].title}
          </span>
          <span className="text-[#557B69] font-medium">
            {currentStep} of {ASSESSMENT_STEPS.length}
          </span>
        </div>
      </div>
    </>
  );
};

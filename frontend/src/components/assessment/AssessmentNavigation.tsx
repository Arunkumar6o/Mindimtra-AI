import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, SkipForward } from 'lucide-react';
import type { AssessmentStepNumber } from '../../types/assessment';

interface AssessmentNavigationProps {
  currentStep: AssessmentStepNumber;
  totalSteps?: number;
  isSubmitting: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
  onSkipAndSubmit?: () => void;
}

export const AssessmentNavigation: React.FC<AssessmentNavigationProps> = ({
  currentStep,
  totalSteps = 6,
  isSubmitting,
  onBack,
  onNext,
  onSubmit,
  onSkipAndSubmit
}) => {
  const isFirstStep = currentStep === 1;
  const isLastStep = currentStep === totalSteps;

  return (
    <div className="pt-6 mt-6 border-t border-[#e5ebe6] flex flex-wrap items-center justify-between gap-3">
      <div>
        {!isFirstStep && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#1B4332] bg-white hover:bg-[#f4f7f5] border border-[#e5ebe6] transition-all cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="hidden sm:inline-block text-xs font-medium text-[#557B69] mr-1">
          Step {currentStep} of {totalSteps}
        </span>

        {isLastStep ? (
          <>
            {onSkipAndSubmit && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onSkipAndSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#f4f7f5] border border-[#e5ebe6] text-[#557B69] hover:text-[#1B4332] font-semibold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <SkipForward className="w-4 h-4" />
                <span>Skip & Complete</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onSubmit}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#2D6A4F]/20 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing & Saving...</span>
                </>
              ) : (
                <>
                  <span>Complete Assessment</span>
                  <CheckCircle2 className="w-4 h-4" />
                </>
              )}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onNext}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#2D6A4F]/20 transition-all cursor-pointer disabled:opacity-60"
          >
            <span>Next</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

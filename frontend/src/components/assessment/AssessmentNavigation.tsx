import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import type { AssessmentStepNumber } from '../../types/assessment';

interface AssessmentNavigationProps {
  currentStep: AssessmentStepNumber;
  totalSteps?: number;
  isSubmitting: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

export const AssessmentNavigation: React.FC<AssessmentNavigationProps> = ({
  currentStep,
  totalSteps = 5,
  isSubmitting,
  onBack,
  onNext,
  onSubmit
}) => {
  const isFirstStep = currentStep === 1;
  const isLastStep = currentStep === totalSteps;

  return (
    <div className="pt-6 mt-6 border-t border-[#e5ebe6] flex items-center justify-between gap-4">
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

      <div className="flex items-center gap-3">
        <span className="hidden sm:inline-block text-xs font-medium text-[#557B69]">
          Step {currentStep} of {totalSteps}
        </span>

        {isLastStep ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSubmit}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#2D6A4F]/20 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Assessment...</span>
              </>
            ) : (
              <>
                <span>Complete Assessment</span>
                <CheckCircle2 className="w-4 h-4" />
              </>
            )}
          </button>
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

import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, Loader2, Sprout } from 'lucide-react';
import { AssessmentSidebar } from './AssessmentSidebar';
import { AssessmentNavigation } from './AssessmentNavigation';
import { GeneralDetailsStep } from './GeneralDetailsStep';
import { PhysicalWellbeingStep } from './PhysicalWellbeingStep';
import { WHO5AssessmentStep } from './WHO5AssessmentStep';
import { SelfAnalysisStep } from './SelfAnalysisStep';
import { WellnessPreferencesStep } from './WellnessPreferencesStep';
import { FreeTextReflectionsStep } from './FreeTextReflectionsStep';
import { useLanguage } from '../../context/LanguageContext';
import {
  createInitialAssessmentFormData,
  loadAssessmentDraft,
  saveAssessmentDraft,
  submitInitialAssessment,
  validateAssessmentStep
} from '../../services/assessmentService';
import {
  ASSESSMENT_STEPS,
  type AssessmentStepNumber,
  type AuthUser,
  type InitialAssessmentFormData,
  type StoredInitialAssessmentRecord
} from '../../types/assessment';

interface AssessmentLayoutProps {
  user: AuthUser;
  onCompleted: (record: StoredInitialAssessmentRecord) => void;
  onLogout: () => void;
}

export const AssessmentLayout: React.FC<AssessmentLayoutProps> = ({
  user,
  onCompleted,
  onLogout
}) => {
  const { currentLanguage, setLanguage } = useLanguage();
  const userKey = user.id || user.email;
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [isLoadingDraft, setIsLoadingDraft] = useState<boolean>(true);
  const [currentStep, setCurrentStep] = useState<AssessmentStepNumber>(1);
  const [formData, setFormData] = useState<InitialAssessmentFormData>(() =>
    createInitialAssessmentFormData(currentLanguage)
  );
  const [completedSteps, setCompletedSteps] = useState<AssessmentStepNumber[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Restore any in-progress draft from Supabase on mount / user change
  useEffect(() => {
    let cancelled = false;

    const restoreDraft = async () => {
      setIsLoadingDraft(true);
      const draft = await loadAssessmentDraft(user, currentLanguage);
      if (cancelled) return;

      if (draft) {
        setCurrentStep(draft.currentStep);
        setFormData(draft.data);
        if (draft.data.generalDetails.preferredLanguage) {
          setLanguage(draft.data.generalDetails.preferredLanguage);
        }
        const done: AssessmentStepNumber[] = [];
        for (
          let s = 1 as AssessmentStepNumber;
          s < draft.currentStep;
          s = (s + 1) as AssessmentStepNumber
        ) {
          if (!validateAssessmentStep(s, draft.data)) {
            done.push(s);
          }
        }
        setCompletedSteps(done);
      } else {
        setCurrentStep(1);
        setFormData(createInitialAssessmentFormData(currentLanguage));
        setCompletedSteps([]);
      }

      setIsLoadingDraft(false);
    };

    void restoreDraft();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userKey]);

  // Debounced sync of in-progress draft to Supabase (zero localStorage)
  useEffect(() => {
    if (isLoadingDraft || isSubmitting) return;
    const timer = setTimeout(() => {
      void saveAssessmentDraft(user, currentStep, formData);
    }, 600);
    return () => clearTimeout(timer);
  }, [user, currentStep, formData, isLoadingDraft, isSubmitting]);

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    setSubmitError(null);
    const err = validateAssessmentStep(currentStep, formData);
    if (err) {
      setValidationError(err);
      scrollToTop();
      return;
    }

    setValidationError(null);
    setCompletedSteps((prev) => (prev.includes(currentStep) ? prev : [...prev, currentStep]));

    if (currentStep < 6) {
      const nextStep = (currentStep + 1) as AssessmentStepNumber;
      setCurrentStep(nextStep);
      void saveAssessmentDraft(user, nextStep, formData);
      scrollToTop();
    }
  };

  const handleBack = () => {
    setValidationError(null);
    setSubmitError(null);
    if (currentStep > 1) {
      const prevStep = (currentStep - 1) as AssessmentStepNumber;
      setCurrentStep(prevStep);
      void saveAssessmentDraft(user, prevStep, formData);
      scrollToTop();
    }
  };

  const handleJumpToStep = (step: AssessmentStepNumber) => {
    if (isSubmitting) return;
    if (step < currentStep || completedSteps.includes(step)) {
      setValidationError(null);
      setSubmitError(null);
      setCurrentStep(step);
      scrollToTop();
    }
  };

  const handleSubmit = async (skipOptionalFreeText = false) => {
    setSubmitError(null);
    const err = validateAssessmentStep(5, formData);
    if (err) {
      setValidationError(err);
      setCurrentStep(5);
      scrollToTop();
      return;
    }

    setValidationError(null);
    setIsSubmitting(true);

    const result = await submitInitialAssessment(user, formData, { skipOptionalFreeText });

    setIsSubmitting(false);

    if (!result.success || !result.record) {
      setSubmitError(
        result.error ||
          'Unable to save your assessment right now. Your answers are preserved—please try again.'
      );
      scrollToTop();
      return;
    }

    onCompleted(result.record);
  };

  if (isLoadingDraft) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#f4f7f5]">
        <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-sm p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2D6A4F] text-white flex items-center justify-center mx-auto shadow-md">
            <Sprout className="w-6 h-6 text-emerald-100" />
          </div>
          <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#1B4332]">
            <Loader2 className="w-4 h-4 animate-spin text-[#2D6A4F]" />
            <span>Loading your wellness check-in...</span>
          </div>
        </div>
      </div>
    );
  }

  const activeStepMeta = ASSESSMENT_STEPS[currentStep - 1];

  return (
    <div className="min-h-screen bg-[#f4f7f5] py-5 sm:py-8 lg:py-10 px-3 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-6xl bg-white rounded-3xl border border-[#e5ebe6] shadow-xl shadow-emerald-950/5 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <AssessmentSidebar
          user={user}
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepClick={handleJumpToStep}
          onLogout={onLogout}
        />

        <main
          ref={scrollContainerRef}
          className="lg:col-span-8 bg-white p-5 sm:p-8 lg:p-10 flex flex-col justify-between min-h-[620px]"
        >
          <div className="space-y-6">
            <div className="pb-4 border-b border-[#e5ebe6] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                  Step {currentStep} of 6
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B4332] tracking-tight mt-0.5">
                  {activeStepMeta.title}
                </h2>
              </div>
              <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[11px] font-semibold text-[#2D6A4F]">
                Initial Onboarding
              </span>
            </div>

            {(validationError || submitError) && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2.5 animate-fadeIn"
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{submitError || validationError}</span>
              </div>
            )}

            <div key={currentStep} className="animate-slideInRight">
              {currentStep === 1 && (
                <GeneralDetailsStep
                  user={user}
                  data={formData.generalDetails}
                  onChange={(generalDetails) =>
                    setFormData((prev) => ({ ...prev, generalDetails }))
                  }
                />
              )}

              {currentStep === 2 && (
                <PhysicalWellbeingStep
                  data={formData.physicalWellbeing}
                  onChange={(physicalWellbeing) =>
                    setFormData((prev) => ({ ...prev, physicalWellbeing }))
                  }
                />
              )}

              {currentStep === 3 && (
                <WHO5AssessmentStep
                  responses={formData.who5Responses}
                  onChange={(who5Responses) =>
                    setFormData((prev) => ({ ...prev, who5Responses }))
                  }
                />
              )}

              {currentStep === 4 && (
                <SelfAnalysisStep
                  data={formData.selfAnalysis}
                  onChange={(selfAnalysis) =>
                    setFormData((prev) => ({ ...prev, selfAnalysis }))
                  }
                />
              )}

              {currentStep === 5 && (
                <WellnessPreferencesStep
                  data={formData.wellnessPreferences}
                  onChange={(wellnessPreferences) =>
                    setFormData((prev) => ({ ...prev, wellnessPreferences }))
                  }
                />
              )}

              {currentStep === 6 && (
                <FreeTextReflectionsStep
                  data={formData.freeTextReflections}
                  onChange={(freeTextReflections) =>
                    setFormData((prev) => ({ ...prev, freeTextReflections }))
                  }
                />
              )}
            </div>
          </div>

          <AssessmentNavigation
            currentStep={currentStep}
            totalSteps={6}
            isSubmitting={isSubmitting}
            onBack={handleBack}
            onNext={handleNext}
            onSubmit={() => void handleSubmit(false)}
            onSkipAndSubmit={() => void handleSubmit(true)}
          />
        </main>
      </div>
    </div>
  );
};

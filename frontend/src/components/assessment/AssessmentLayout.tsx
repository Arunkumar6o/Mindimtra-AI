import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle } from 'lucide-react';
import { AssessmentSidebar } from './AssessmentSidebar';
import { AssessmentNavigation } from './AssessmentNavigation';
import { GeneralDetailsStep } from './GeneralDetailsStep';
import { PhysicalWellbeingStep } from './PhysicalWellbeingStep';
import { WHO5AssessmentStep } from './WHO5AssessmentStep';
import { SelfAnalysisStep } from './SelfAnalysisStep';
import { WellnessPreferencesStep } from './WellnessPreferencesStep';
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

  const [currentStep, setCurrentStep] = useState<AssessmentStepNumber>(() => {
    const draft = loadAssessmentDraft(userKey, currentLanguage);
    return draft?.currentStep || 1;
  });

  const [formData, setFormData] = useState<InitialAssessmentFormData>(() => {
    const draft = loadAssessmentDraft(userKey, currentLanguage);
    return draft?.data || createInitialAssessmentFormData(currentLanguage);
  });

  const [completedSteps, setCompletedSteps] = useState<AssessmentStepNumber[]>(() => {
    const draft = loadAssessmentDraft(userKey, currentLanguage);
    if (!draft) return [];
    const done: AssessmentStepNumber[] = [];
    for (let s = 1 as AssessmentStepNumber; s < draft.currentStep; s = (s + 1) as AssessmentStepNumber) {
      if (!validateAssessmentStep(s, draft.data)) {
        done.push(s);
      }
    }
    return done;
  });

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Sync preferredLanguage from draft if restored
  useEffect(() => {
    const draft = loadAssessmentDraft(userKey, currentLanguage);
    if (draft?.data.generalDetails.preferredLanguage) {
      setLanguage(draft.data.generalDetails.preferredLanguage);
    }
    // Run only when userKey changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userKey]);

  // Persist in-progress draft on every answer/step change (never marks completed)
  useEffect(() => {
    saveAssessmentDraft(userKey, currentStep, formData);
  }, [userKey, currentStep, formData]);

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

    if (currentStep < 5) {
      setCurrentStep((currentStep + 1) as AssessmentStepNumber);
      scrollToTop();
    }
  };

  const handleBack = () => {
    setValidationError(null);
    setSubmitError(null);
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as AssessmentStepNumber);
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

  const handleSubmit = async () => {
    setSubmitError(null);
    const err = validateAssessmentStep(5, formData);
    if (err) {
      setValidationError(err);
      scrollToTop();
      return;
    }

    setValidationError(null);
    setIsSubmitting(true);

    const result = await submitInitialAssessment(user, formData);

    setIsSubmitting(false);

    if (!result.success || !result.record) {
      // Preserve all answers & remain incomplete on Supabase failure
      setSubmitError(
        result.error ||
          'Unable to save your assessment right now. Your answers are preserved—please try again.'
      );
      scrollToTop();
      return;
    }

    onCompleted(result.record);
  };

  const activeStepMeta = ASSESSMENT_STEPS[currentStep - 1];

  return (
    <div className="min-h-screen bg-[#f4f7f5] py-5 sm:py-8 lg:py-10 px-3 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-6xl bg-white rounded-3xl border border-[#e5ebe6] shadow-xl shadow-emerald-950/5 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Sidebar: Branding + Vertical Progress */}
        <AssessmentSidebar
          user={user}
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepClick={handleJumpToStep}
          onLogout={onLogout}
        />

        {/* Right Section: Step Questions & Navigation */}
        <main
          ref={scrollContainerRef}
          className="lg:col-span-8 bg-white p-5 sm:p-8 lg:p-10 flex flex-col justify-between min-h-[620px]"
        >
          <div className="space-y-6">
            {/* Step Heading */}
            <div className="pb-4 border-b border-[#e5ebe6] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                  Step {currentStep} of 5
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B4332] tracking-tight mt-0.5">
                  {activeStepMeta.title}
                </h2>
              </div>
              <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[11px] font-semibold text-[#2D6A4F]">
                Initial Onboarding
              </span>
            </div>

            {/* Validation or Submission Error Alert */}
            {(validationError || submitError) && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2.5 animate-fadeIn"
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{submitError || validationError}</span>
              </div>
            )}

            {/* Step Content */}
            <div key={currentStep}>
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
            </div>
          </div>

          {/* Bottom Navigation */}
          <AssessmentNavigation
            currentStep={currentStep}
            isSubmitting={isSubmitting}
            onBack={handleBack}
            onNext={handleNext}
            onSubmit={handleSubmit}
          />
        </main>
      </div>
    </div>
  );
};

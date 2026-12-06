import React from 'react';
import { Sprout, ShieldCheck, LogOut } from 'lucide-react';
import { AssessmentProgress } from './AssessmentProgress';
import type { AssessmentStepNumber, AuthUser } from '../../types/assessment';

interface AssessmentSidebarProps {
  user: AuthUser;
  currentStep: AssessmentStepNumber;
  completedSteps: AssessmentStepNumber[];
  onStepClick?: (step: AssessmentStepNumber) => void;
  onLogout: () => void;
}

export const AssessmentSidebar: React.FC<AssessmentSidebarProps> = ({
  user,
  currentStep,
  completedSteps,
  onStepClick,
  onLogout
}) => {
  return (
    <aside className="lg:col-span-4 bg-[#f8faf8] border-b lg:border-b-0 lg:border-r border-[#e5ebe6] p-6 sm:p-8 flex flex-col justify-between gap-6">
      <div className="space-y-6">
        {/* Existing MindMitra Branding */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F] flex items-center justify-center text-white shadow-md shadow-emerald-900/10 shrink-0">
              <Sprout className="w-6 h-6 text-emerald-100" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#1B4332] tracking-tight leading-none font-serif">
                MindMitra.AI
              </h1>
              <p className="text-[10px] text-[#40916C] font-medium mt-1 leading-tight">
                A Calmer You, A Brighter Tomorrow
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 px-2.5 py-1.5 rounded-xl bg-white border border-[#e5ebe6] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {/* Assessment Welcome Title */}
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#1B4332] tracking-tight leading-tight">
            Take care of your mental well-being
          </h2>
          <p className="text-xs text-[#557B69] leading-relaxed">
            Follow 6 quick steps (step 6 is optional) to share your baseline so we can personalize your MindMitra experience.
          </p>
        </div>

        {/* Vertical / Responsive Progress Indicator */}
        <AssessmentProgress
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepClick={onStepClick}
        />
      </div>

      {/* Footer Session & Privacy Info */}
      <div className="hidden lg:block pt-5 border-t border-[#e5ebe6] space-y-3">
        <div className="flex items-center gap-2 text-[11px] text-[#2D6A4F] font-semibold">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Private, encrypted & non-diagnostic</span>
        </div>
        <div className="flex items-center justify-between gap-2 bg-white border border-[#e5ebe6] rounded-2xl px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#1B4332] truncate">{user.name}</p>
            <p className="text-[10px] text-[#557B69] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

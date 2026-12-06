import React from 'react';
import { Info, Check } from 'lucide-react';
import { QuestionHeader } from './AssessmentCard';
import {
  WHO5_OPTIONS,
  WHO5_QUESTIONS,
  type WHO5QuestionId,
  type WHO5ResponsesMap
} from '../../types/assessment';

interface WHO5AssessmentStepProps {
  responses: WHO5ResponsesMap;
  onChange: (updated: WHO5ResponsesMap) => void;
}

export const WHO5AssessmentStep: React.FC<WHO5AssessmentStepProps> = ({
  responses,
  onChange
}) => {
  const handleSelect = (questionId: WHO5QuestionId, score: number) => {
    onChange({
      ...responses,
      [questionId]: score
    });
  };

  const answeredCount = WHO5_QUESTIONS.filter(
    (q) => typeof responses[q.id] === 'number'
  ).length;

  return (
    <div className="space-y-7 animate-fadeIn">
      {/* WHO-5 Context & Non-Diagnostic Notice */}
      <div className="p-4 rounded-2xl bg-[#E8F5E9]/80 border border-[#d8e8dc] flex items-start gap-3">
        <Info className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-[#1B4332]">
          <p className="font-bold">
            WHO-5 Well-Being Index (Past Two Weeks)
          </p>
          <p className="text-[#557B69] leading-relaxed">
            Please indicate for each of the five statements how you have been feeling over the{' '}
            <strong className="text-[#1B4332]">past two weeks</strong>. This is a validated general
            well-being measure and not a clinical diagnosis.
          </p>
          <p className="text-[11px] font-semibold text-[#2D6A4F] pt-0.5">
            Completed: {answeredCount} of {WHO5_QUESTIONS.length} statements
          </p>
        </div>
      </div>

      {/* 5 Official WHO-5 Questions */}
      <div className="space-y-6">
        {WHO5_QUESTIONS.map((question, idx) => {
          const selectedScore = responses[question.id];
          const numBadge = `0${idx + 1}`;

          return (
            <section
              key={question.id}
              className="p-5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-4"
            >
              <QuestionHeader
                number={numBadge}
                title={question.text}
                subtitle={question.helper}
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {WHO5_OPTIONS.map((option) => {
                  const isSelected = selectedScore === option.score;
                  return (
                    <button
                      key={option.score}
                      type="button"
                      onClick={() => handleSelect(question.id, option.score)}
                      aria-pressed={isSelected}
                      className={`relative text-left px-3.5 py-3 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#2D6A4F] border-[#1B4332] text-white shadow-sm'
                          : 'bg-white border-[#e5ebe6] text-slate-700 hover:border-[#2D6A4F]/50 hover:bg-[#f2f9f4]'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-snug">
                        {option.label}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0 stroke-[2.75]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { QuestionHeader } from './AssessmentCard';
import {
  OPTIONAL_ASSESSMENT_FREETEXT_QUESTIONS,
  type FreeTextReflectionsData
} from '../../types/assessment';

interface FreeTextReflectionsStepProps {
  data: FreeTextReflectionsData;
  onChange: (updated: FreeTextReflectionsData) => void;
}

export const FreeTextReflectionsStep: React.FC<FreeTextReflectionsStepProps> = ({
  data,
  onChange
}) => {
  const answeredCount = OPTIONAL_ASSESSMENT_FREETEXT_QUESTIONS.filter(
    (q) => (data[q.key] || '').trim().length > 0
  ).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Optional & Privacy Notice */}
      <div className="p-4 rounded-2xl bg-[#E8F5E9]/80 border border-[#d8e8dc] flex items-start gap-3">
        <Sparkles className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-[#1B4332]">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold">Open Reflections (Optional)</p>
            <span className="px-2 py-0.5 rounded-full bg-white border border-[#d8e8dc] text-[10px] font-bold text-[#2D6A4F]">
              Skip any or all
            </span>
          </div>
          <p className="text-[#557B69] leading-relaxed">
            If you feel comfortable sharing in your own words, these responses help tailor your
            emotional support profile. You can also skip this step completely.
          </p>
          <p className="text-[11px] font-semibold text-[#2D6A4F] flex items-center gap-1 pt-0.5">
            <Lock className="w-3 h-3 shrink-0" />
            <span>
              Encrypted securely and scrubbed of personal identifiers ({answeredCount}/3 answered)
            </span>
          </p>
        </div>
      </div>

      {/* 3 Optional Descriptive Questions */}
      <div className="space-y-5">
        {OPTIONAL_ASSESSMENT_FREETEXT_QUESTIONS.map((item) => {
          const val = data[item.key] || '';
          return (
            <section
              key={item.key}
              className="p-5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-3"
            >
              <QuestionHeader
                number={item.number}
                title={item.question}
                subtitle="Optional — leave blank if you prefer not to answer"
              />

              <textarea
                rows={3}
                maxLength={1200}
                value={val}
                onChange={(e) =>
                  onChange({
                    ...data,
                    [item.key]: e.target.value
                  })
                }
                placeholder={item.placeholder}
                className="w-full p-3.5 rounded-xl bg-white border border-[#e5ebe6] text-xs sm:text-sm text-[#1B4332] placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] transition-all resize-none leading-relaxed"
              />

              <div className="flex justify-between items-center text-[10px] text-[#557B69]">
                <span>{val.trim() ? 'Ready to include' : 'Skipped unless you add text'}</span>
                <span>{val.length}/1200</span>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

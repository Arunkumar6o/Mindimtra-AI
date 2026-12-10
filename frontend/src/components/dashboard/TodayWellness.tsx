import React, { useState, useEffect } from 'react';
import { Check, Flame } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  getWellnessGoals,
  toggleGoalCompletion,
  type WellnessGoalRecord
} from '../../services/sanctuaryDbService';
import { useCountUp } from '../../hooks/useCountUp';

interface TodayWellnessProps {
  userId?: string;
  onOpenGoals?: () => void;
}

export const TodayWellness: React.FC<TodayWellnessProps> = ({
  userId = '',
  onOpenGoals
}) => {
  const { t } = useLanguage();
  const [goals, setGoals] = useState<WellnessGoalRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    let cancelled = false;
    void getWellnessGoals(userId).then((loaded) => {
      if (!cancelled) {
        setGoals(loaded);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleToggle = async (goalId: string) => {
    const updated = await toggleGoalCompletion(userId, goalId, todayStr);
    setGoals(updated);
  };

  const visibleGoals = goals.slice(0, 4);
  const completedCount = goals.filter((g) => g.completed_days.includes(todayStr)).length;
  const progressPercent = goals.length > 0 ? Math.round((completedCount / goals.length) * 100) : 0;
  const animatedPercent = useCountUp(progressPercent, 650);

  const strokeWidth = 8;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference;

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-4 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#1B4332]">
            {t('today_wellness', "Today's Wellness")}
          </h2>
          <p className="text-xs text-slate-500 font-medium">Daily self-care habits</p>
        </div>

        {onOpenGoals && (
          <button
            type="button"
            onClick={onOpenGoals}
            className="text-xs font-semibold text-[#2D6A4F] hover:underline cursor-pointer shrink-0"
          >
            All Goals
          </button>
        )}
      </div>

      {/* Progress Ring & Checklist Content */}
      <div className="flex items-center gap-5">
        <div className="relative flex items-center justify-center shrink-0">
          <svg className="w-24 h-24 transform -rotate-90">
            <circle
              cx="48"
              cy="48"
              r={radius}
              stroke="#e2e8e4"
              strokeWidth={strokeWidth}
              fill="transparent"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              stroke="#2D6A4F"
              strokeWidth={strokeWidth}
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute text-center">
            <span className="text-lg font-black text-[#1B4332]">{animatedPercent}%</span>
            <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-tight">
              Daily Goals
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 min-w-0">
          {isLoading ? (
            <div className="space-y-2">
              <div className="h-4 rounded-lg skeleton-shimmer" />
              <div className="h-4 w-5/6 rounded-lg skeleton-shimmer" />
              <div className="h-4 w-2/3 rounded-lg skeleton-shimmer" />
            </div>
          ) : visibleGoals.length === 0 ? (
            <p className="text-xs text-slate-400">No daily goals set yet.</p>
          ) : (
            visibleGoals.map((goal) => {
              const completed = goal.completed_days.includes(todayStr);
              return (
                <button
                  type="button"
                  key={goal.id}
                  onClick={() => void handleToggle(goal.id)}
                  className="w-full flex items-center justify-between gap-2 cursor-pointer group text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all shrink-0 ${
                        completed
                          ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white'
                          : 'border-slate-300 bg-white group-hover:border-[#2D6A4F]'
                      }`}
                    >
                      {completed && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>

                    <span
                      className={`text-xs font-medium transition-colors select-none truncate ${
                        completed
                          ? 'text-slate-800 line-through decoration-slate-300'
                          : 'text-slate-600 group-hover:text-slate-900'
                      }`}
                    >
                      {goal.title}
                    </span>
                  </div>

                  {goal.streak > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 shrink-0">
                      <Flame className="w-3 h-3" />
                      {goal.streak}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import { Award, ArrowRight, CheckCircle2, Target } from 'lucide-react';
import type {
  ActivityLogRecord,
  JournalEntryRecord,
  MoodEntryRecord,
  WellnessGoalRecord
} from '../../services/sanctuaryDbService';
import { computeAchievementBadges } from '../../utils/wellnessAchievements';
import { useCountUp } from '../../hooks/useCountUp';

interface AchievementsSummaryCardProps {
  moodEntries: MoodEntryRecord[];
  activityLogs: ActivityLogRecord[];
  journalEntries: JournalEntryRecord[];
  goals: WellnessGoalRecord[];
  isLoading?: boolean;
  onOpenActivities: () => void;
}

export const AchievementsSummaryCard: React.FC<AchievementsSummaryCardProps> = ({
  moodEntries,
  activityLogs,
  journalEntries,
  goals,
  isLoading = false,
  onOpenActivities
}) => {
  const badges = useMemo(
    () => computeAchievementBadges(moodEntries, activityLogs, journalEntries, goals),
    [moodEntries, activityLogs, journalEntries, goals]
  );

  const earnedBadges = badges.filter((b) => b.earned);
  const nextBadge = badges.find((b) => !b.earned) || null;
  const activeGoalsCount = goals.filter((g) => g.completed_days.length > 0).length;
  const animatedEarned = useCountUp(earnedBadges.length, 600);
  const animatedGoals = useCountUp(activeGoalsCount, 600);

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive flex flex-col justify-between space-y-4 h-full">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1B4332]">Wellness Badges &amp; Milestones</h3>
            <p className="text-xs text-slate-500">Gentle milestones earned from self-care moments</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenActivities}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#2D6A4F] hover:underline cursor-pointer shrink-0"
        >
          <span>My Activity</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          <div className="h-14 rounded-2xl skeleton-shimmer" />
          <div className="h-14 rounded-2xl skeleton-shimmer" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Earned Badges
              </span>
              <div className="text-2xl font-black text-[#1B4332]">
                {animatedEarned}/{badges.length}
              </div>
              <p className="text-[10px] text-[#2D6A4F] font-semibold">
                Personal care milestones
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <Target className="w-3 h-3 text-[#2D6A4F]" />
                Goals Practiced
              </span>
              <div className="text-2xl font-black text-[#1B4332]">
                {animatedGoals}/{goals.length}
              </div>
              <p className="text-[10px] text-slate-500">Habit goals started</p>
            </div>
          </div>

          <div className="space-y-2">
            {earnedBadges.slice(0, 2).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#E8F5E9]/70 border border-[#d8e8dc] text-xs"
              >
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1B4332]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2D6A4F]" />
                  {b.title}
                </span>
                <span className="text-[10px] font-bold text-[#2D6A4F]">Unlocked ✨</span>
              </div>
            ))}
            {nextBadge && (
              <div className="px-3 py-2 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">Next: {nextBadge.title}</span>
                  <span className="font-bold text-[#2D6A4F]">{nextBadge.progressLabel}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-1.5 bg-[#2D6A4F] rounded-full transition-all duration-700"
                    style={{ width: `${nextBadge.progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

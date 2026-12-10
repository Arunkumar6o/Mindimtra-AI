import React, { useMemo } from 'react';
import { BarChart3, Sparkles, ArrowRight } from 'lucide-react';
import type {
  ActivityLogRecord,
  MoodEntryRecord,
  WellnessGoalRecord
} from '../../services/sanctuaryDbService';
import type { AiMemoryItem, FinalRankingRecord } from '../../services/emotionalAnalysisApi';
import { getPersonalizedDailySuggestions } from '../../utils/wellnessAchievements';
import type { SidebarTab } from './Sidebar';

interface LatestReportPreviewCardProps {
  ranking: FinalRankingRecord | null;
  moodEntries: MoodEntryRecord[];
  activityLogs: ActivityLogRecord[];
  goals: WellnessGoalRecord[];
  memories: AiMemoryItem[];
  onNavigateTab: (tab: SidebarTab) => void;
}

export const LatestReportPreviewCard: React.FC<LatestReportPreviewCardProps> = ({
  ranking,
  moodEntries,
  activityLogs,
  goals,
  memories,
  onNavigateTab
}) => {
  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekMoods = moodEntries.filter((m) => new Date(m.recorded_at).getTime() >= weekCutoff);
  const weekAvgMood =
    weekMoods.length > 0
      ? (weekMoods.reduce((sum, m) => sum + m.mood_score, 0) / weekMoods.length).toFixed(1)
      : null;

  const suggestions = useMemo(
    () => getPersonalizedDailySuggestions(ranking, memories, activityLogs, goals),
    [ranking, memories, activityLogs, goals]
  );

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive flex flex-col justify-between space-y-4 h-full">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1B4332]">Weekly Pulse &amp; Next Steps</h3>
            <p className="text-xs text-slate-500">Tailored from your check-ins, goals &amp; preferences</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('weekly-report')}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#2D6A4F] hover:underline cursor-pointer shrink-0"
        >
          <span>Full Report</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            7-Day Mood Avg
          </span>
          <strong className="text-lg font-black text-[#1B4332]">
            {weekAvgMood ? `${weekAvgMood}/10` : '--'}
          </strong>
          <span className="block text-[10px] text-slate-500">
            {weekMoods.length > 0 ? `${weekMoods.length} check-in(s)` : 'No check-ins this week'}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Support Focus
          </span>
          <strong className="text-xs font-extrabold text-[#1B4332] block truncate pt-1">
            {ranking?.support_category || 'Assessment Pending'}
          </strong>
          <span className="block text-[10px] text-[#2D6A4F]">
            {ranking?.created_at
              ? `Updated ${new Date(ranking.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
              : 'Ready when you check in'}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2D6A4F]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Personalized Suggestions for Today</span>
        </div>

        {suggestions.map((sug) => (
          <button
            key={sug.id}
            type="button"
            onClick={() => onNavigateTab(sug.actionTab)}
            className="w-full p-3 rounded-2xl bg-[#f8faf8] hover:bg-[#E8F5E9] border border-[#e5ebe6] hover:border-[#2D6A4F]/30 flex items-center justify-between gap-3 text-left transition-all cursor-pointer btn-press group"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1B4332] truncate">{sug.title}</p>
              <p className="text-[10px] text-slate-500 truncate">{sug.reason}</p>
            </div>
            <span className="text-[11px] font-bold text-[#2D6A4F] shrink-0 group-hover:translate-x-0.5 transition-transform">
              {sug.ctaLabel} →
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

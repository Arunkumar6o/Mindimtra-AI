import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart3,
  Printer,
  RefreshCw,
  Sparkles,
  Calendar,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertCircle,
  CheckCircle2,
  Heart,
  Activity
} from 'lucide-react';
import {
  getMoodEntriesFromDb,
  getActivityLogsFromDb,
  type MoodEntryRecord,
  type ActivityLogRecord
} from '../../../services/sanctuaryDbService';
import {
  analyzeCompleteConversationViaBackend,
  getFinalRankingHistoryViaBackend,
  type ConversationAnalysisResult,
  type FinalRankingRecord
} from '../../../services/emotionalAnalysisApi';
import { getStoredUserMessages } from '../../../services/unifiedAnalysisService';
import { useCountUp } from '../../../hooks/useCountUp';

interface WeeklyReportSectionProps {
  user: { id?: string; email?: string; name?: string } | null;
}

export const WeeklyReportSection: React.FC<WeeklyReportSectionProps> = ({ user }) => {
  const userId = user?.id || '';
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

  const [moods, setMoods] = useState<MoodEntryRecord[]>([]);
  const [activities, setActivities] = useState<ActivityLogRecord[]>([]);
  const [rankingHistory, setRankingHistory] = useState<FinalRankingRecord[]>([]);
  const [convAnalysis, setConvAnalysis] = useState<ConversationAnalysisResult | null>(null);

  const loadReportData = useCallback(async () => {
    if (!userId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [moodList, actList, rankRes, msgBundle] = await Promise.all([
        getMoodEntriesFromDb(userId),
        getActivityLogsFromDb(userId),
        getFinalRankingHistoryViaBackend(12).catch(() => ({ success: true, history: [] })),
        getStoredUserMessages(userId).catch(() => null)
      ]);
      setMoods(moodList);
      setActivities(actList);
      setRankingHistory(rankRes.history || []);
      setConvAnalysis(msgBundle?.latestConversationAnalysis || null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load wellness report metrics right now.');
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadReportData();
  }, [loadReportData]);

  const handleGenerateReflectionSummary = async () => {
    if (isGeneratingSummary) return;
    setIsGeneratingSummary(true);
    setErrorMsg(null);
    try {
      const res = await analyzeCompleteConversationViaBackend();
      if (res.analysis) setConvAnalysis(res.analysis);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not refresh your AI reflection summary.');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const daysWindow = period === 'weekly' ? 7 : 30;
  const nowMs = useMemo(() => Date.now(), []);
  const currentStart = nowMs - daysWindow * 24 * 60 * 60 * 1000;
  const prevStart = nowMs - daysWindow * 2 * 24 * 60 * 60 * 1000;

  const currentMoods = useMemo(
    () => moods.filter((m) => new Date(m.recorded_at).getTime() >= currentStart),
    [moods, currentStart]
  );
  const previousMoods = useMemo(
    () =>
      moods.filter((m) => {
        const ts = new Date(m.recorded_at).getTime();
        return ts >= prevStart && ts < currentStart;
      }),
    [moods, prevStart, currentStart]
  );

  const currentActivities = useMemo(
    () => activities.filter((a) => new Date(a.completed_at).getTime() >= currentStart),
    [activities, currentStart]
  );
  const previousActivities = useMemo(
    () =>
      activities.filter((a) => {
        const ts = new Date(a.completed_at).getTime();
        return ts >= prevStart && ts < currentStart;
      }),
    [activities, prevStart, currentStart]
  );

  const avgMoodCurrent = useMemo(() => {
    if (currentMoods.length === 0) return null;
    const sum = currentMoods.reduce((acc, m) => acc + m.mood_score, 0);
    return Number((sum / currentMoods.length).toFixed(1));
  }, [currentMoods]);

  const avgMoodPrevious = useMemo(() => {
    if (previousMoods.length === 0) return null;
    const sum = previousMoods.reduce((acc, m) => acc + m.mood_score, 0);
    return Number((sum / previousMoods.length).toFixed(1));
  }, [previousMoods]);

  const latestRanking = rankingHistory[0] || null;
  const animatedCheckIns = useCountUp(currentMoods.length, 600);
  const animatedActivities = useCountUp(currentActivities.length, 600);
  const animatedWho5 = useCountUp(latestRanking?.who5_percentage ?? 0, 600);

  // Day-of-week activity distribution (Mon-Sun)
  const dayBuckets = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const counts = new Array(7).fill(0);
    currentActivities.forEach((act) => {
      const jsDay = new Date(act.completed_at).getDay(); // 0=Sun..6=Sat
      const idx = jsDay === 0 ? 6 : jsDay - 1;
      counts[idx] += 1;
    });
    const maxVal = Math.max(1, ...counts);
    return labels.map((label, i) => ({ label, count: counts[i], pct: Math.round((counts[i] / maxVal) * 100) }));
  }, [currentActivities]);

  // Emotion distribution from latest ranking / conversation
  const emotionBars = useMemo(() => {
    const source =
      (latestRanking?.combined_profile?.combined_emotions as Record<string, number> | undefined) ||
      (convAnalysis?.grouped_emotions as Record<string, number> | undefined) ||
      {};
    return Object.entries(source)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [latestRanking, convAnalysis]);

  // Mood trend SVG path (chronological)
  const moodTrendPoints = useMemo(() => {
    const sorted = [...currentMoods]
      .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
      .slice(-12);
    const w = 520;
    const h = 130;
    const padX = 20;
    const padY = 18;
    return sorted.map((m, i) => ({
      x: sorted.length <= 1 ? w / 2 : padX + (i / (sorted.length - 1)) * (w - 2 * padX),
      y: h - padY - ((Math.max(1, Math.min(10, m.mood_score)) - 1) / 9) * (h - 2 * padY),
      label: new Date(m.recorded_at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
      score: m.mood_score
    }));
  }, [currentMoods]);

  const moodDelta =
    avgMoodCurrent !== null && avgMoodPrevious !== null
      ? Number((avgMoodCurrent - avgMoodPrevious).toFixed(1))
      : null;
  const activityDelta =
    previousActivities.length > 0 ? currentActivities.length - previousActivities.length : null;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Bar */}
      <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] flex items-center justify-center shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#1B4332]">
              {period === 'weekly' ? 'Weekly Wellness Report' : 'Monthly Wellness Overview'}
            </h2>
            <p className="text-xs text-slate-500">
              Generated directly from your check-ins, completed wellness activities, and reflection history
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex p-1 rounded-xl bg-[#f4f7f5] border border-[#e5ebe6]">
            <button
              type="button"
              onClick={() => setPeriod('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                period === 'weekly' ? 'bg-[#2D6A4F] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              7-Day Weekly
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                period === 'monthly' ? 'bg-[#2D6A4F] text-white shadow-xs' : 'text-slate-600'
              }`}
            >
              30-Day Monthly
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerateReflectionSummary()}
            disabled={isGeneratingSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold btn-press cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingSummary ? 'animate-spin' : ''}`} />
            <span>Refresh Summary</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-xs btn-press cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadReportData()}
            className="px-3 py-1 rounded-lg bg-white border border-amber-200 font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-3xl skeleton-shimmer" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs card-interactive space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mood Check-Ins
              </span>
              <div className="text-3xl font-black text-[#1B4332]">{animatedCheckIns}</div>
              <p className="text-[11px] text-slate-500">
                {period === 'weekly' ? 'Logged in past 7 days' : 'Logged in past 30 days'}
              </p>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs card-interactive space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Average Mood
              </span>
              <div className="text-3xl font-black text-[#1B4332]">
                {avgMoodCurrent !== null ? `${avgMoodCurrent}/10` : '--'}
              </div>
              {moodDelta !== null ? (
                <p className="text-[11px] font-semibold flex items-center gap-1 text-[#2D6A4F]">
                  {moodDelta > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : moodDelta < 0 ? <TrendingDown className="w-3.5 h-3.5 text-amber-600" /> : <Minus className="w-3.5 h-3.5" />}
                  <span>{moodDelta > 0 ? `+${moodDelta}` : moodDelta} vs prior period</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">No prior period baseline yet</p>
              )}
            </div>

            <div className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs card-interactive space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Activities Completed
              </span>
              <div className="text-3xl font-black text-[#1B4332]">{animatedActivities}</div>
              {activityDelta !== null ? (
                <p className="text-[11px] font-semibold text-[#2D6A4F]">
                  {activityDelta >= 0 ? `+${activityDelta}` : activityDelta} vs prior period
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">Mindful & breathing sessions</p>
              )}
            </div>

            <div className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs card-interactive space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Latest WHO-5 Score
              </span>
              <div className="text-3xl font-black text-[#1B4332]">
                {latestRanking?.who5_percentage !== null && latestRanking?.who5_percentage !== undefined
                  ? `${animatedWho5}%`
                  : '--'}
              </div>
              <p className="text-[11px] text-[#2D6A4F] font-semibold truncate">
                {latestRanking?.support_category || 'Pending ranking'}
              </p>
            </div>
          </div>

          {/* Reflection Narrative & Suggestions */}
          <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Sparkles className="w-4 h-4 text-[#2D6A4F]" />
              <h3 className="text-base font-bold text-[#1B4332]">
                {period === 'weekly' ? 'Weekly Reflection Summary' : 'Monthly Reflection Summary'}
              </h3>
            </div>

            {convAnalysis ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#f8faf8] p-4 rounded-2xl border border-[#e5ebe6]">
                    {convAnalysis.summary}
                  </p>
                  {convAnalysis.recurring_themes?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 mr-1">Recurring focus areas:</span>
                      {convAnalysis.recurring_themes.map((theme) => (
                        <span
                          key={theme}
                          className="px-2.5 py-0.5 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] text-[11px] font-semibold"
                        >
                          {theme}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-[#f8faf8] rounded-2xl p-4 border border-[#e5ebe6] space-y-2.5">
                  <h4 className="text-xs font-bold text-[#1B4332] uppercase tracking-wider">
                    Personalized Next Steps
                  </h4>
                  {(latestRanking?.combined_profile?.recommended_next_steps?.length
                    ? latestRanking.combined_profile.recommended_next_steps.slice(0, 3)
                    : [
                        'Continue brief daily mood check-ins to track emotional clarity.',
                        'Try a 3-minute guided breath session after busy tasks.',
                        'Write one private reflection note in MY MIRROR before bed.'
                      ]
                  ).map((step: string, i: number) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">
                No conversation summary generated for this period yet. Chat with your AI Companion or click &ldquo;Refresh Summary&rdquo; above once you have shared reflections.
              </p>
            )}
          </div>

          {/* Visualizations Row: Emotion Distribution + Activity Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#2D6A4F]" />
                  <h3 className="text-sm font-bold text-[#1B4332]">Emotion Distribution</h3>
                </div>
                <span className="text-[11px] text-slate-400">From recorded insights</span>
              </div>

              {emotionBars.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No emotion distribution data recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {emotionBars.map(([label, pct]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">{label}</span>
                        <span className="font-bold text-[#1B4332]">{Math.round(pct)}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-2 bg-[#2D6A4F] rounded-full transition-all duration-700"
                          style={{ width: `${Math.min(100, Math.round(pct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#2D6A4F]" />
                  <h3 className="text-sm font-bold text-[#1B4332]">Activity Completion Rhythm</h3>
                </div>
                <span className="text-[11px] text-slate-400">{currentActivities.length} sessions</span>
              </div>

              {currentActivities.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Complete any exercise in My Activity or Meditation to populate your activity chart.
                </p>
              ) : (
                <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
                  {dayBuckets.map((b) => (
                    <div key={b.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[10px] font-bold text-[#1B4332]">
                        {b.count > 0 ? b.count : ''}
                      </span>
                      <div className="w-full max-w-[32px] h-24 bg-[#f4f7f5] rounded-xl flex items-end overflow-hidden border border-[#e5ebe6]">
                        <div
                          className="w-full bg-[#2D6A4F] rounded-t-lg transition-all duration-700"
                          style={{ height: `${b.count > 0 ? Math.max(18, b.pct) : 0}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">{b.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Mood Historical Trend + Report Archive */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-[#1B4332]">Mood Trend ({period === 'weekly' ? '7 Days' : '30 Days'})</h3>
                <span className="text-[11px] text-slate-400">{currentMoods.length} check-in(s)</span>
              </div>

              {moodTrendPoints.length < 2 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Record at least 2 mood check-ins during this period to visualize your mood curve.
                </p>
              ) : (
                <svg viewBox="0 0 520 130" className="w-full h-36 overflow-visible">
                  <path
                    d={moodTrendPoints
                      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                      .join(' ')}
                    fill="none"
                    stroke="#2D6A4F"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {moodTrendPoints.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="4" fill="#2D6A4F" stroke="#fff" strokeWidth="1.5">
                      <title>{`${p.label}: Mood ${p.score}/10`}</title>
                    </circle>
                  ))}
                </svg>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Calendar className="w-4 h-4 text-[#2D6A4F]" />
                <h3 className="text-sm font-bold text-[#1B4332]">Previous Report Snapshots</h3>
              </div>

              {rankingHistory.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No saved snapshots yet.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {rankingHistory.map((item, i) => (
                    <div
                      key={item.id || i}
                      className="p-3 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#1B4332]">{item.support_category}</p>
                        <p className="text-[10px] text-slate-500">
                          {new Date(item.created_at).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-white border border-[#d8e8dc] font-bold text-[#2D6A4F]">
                        {item.who5_percentage ?? '--'}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default WeeklyReportSection;

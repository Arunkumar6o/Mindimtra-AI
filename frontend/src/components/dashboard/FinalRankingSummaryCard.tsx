import React, { useState, useEffect } from 'react';
import {
  Award,
  ArrowRight,
  Calendar,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertCircle,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import {
  getLatestFinalRankingViaBackend,
  getFinalRankingHistoryViaBackend,
  type FinalRankingRecord
} from '../../services/emotionalAnalysisApi';
import { useCountUp } from '../../hooks/useCountUp';

interface FinalRankingSummaryCardProps {
  onOpenFinalRanking: () => void;
}

function getCategoryStyles(category: FinalRankingRecord['support_category']) {
  if (category === 'Higher Support Needs') {
    return {
      badge: 'bg-rose-600 text-white',
      border: 'border-rose-200',
      softBg: 'bg-rose-50/70'
    };
  }
  if (category === 'Moderate Support Needs') {
    return {
      badge: 'bg-amber-600 text-white',
      border: 'border-amber-200',
      softBg: 'bg-amber-50/70'
    };
  }
  if (category === 'General Wellness Support') {
    return {
      badge: 'bg-[#2D6A4F] text-white',
      border: 'border-[#d8e8dc]',
      softBg: 'bg-[#E8F5E9]/70'
    };
  }
  return {
    badge: 'bg-slate-600 text-white',
    border: 'border-slate-200',
    softBg: 'bg-slate-50'
  };
}

export const FinalRankingSummaryCard: React.FC<FinalRankingSummaryCardProps> = ({
  onOpenFinalRanking
}) => {
  const [ranking, setRanking] = useState<FinalRankingRecord | null>(null);
  const [history, setHistory] = useState<FinalRankingRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSummary = () => {
    setIsLoading(true);
    setErrorMsg(null);
    void Promise.all([
      getLatestFinalRankingViaBackend(false),
      getFinalRankingHistoryViaBackend(5).catch(() => ({ success: true, history: [] }))
    ])
      .then(([latestRes, histRes]) => {
        setRanking(latestRes.latest || null);
        setHistory(histRes.history || []);
      })
      .catch((err: any) => {
        setErrorMsg(err?.message || 'Unable to load latest Final Ranking.');
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const previousRanking =
    history.find(
      (item) =>
        item.id !== ranking?.id &&
        item.who5_percentage !== null &&
        item.who5_percentage !== undefined
    ) || null;

  const animatedWho5Pct = useCountUp(ranking?.who5_percentage ?? 0, 700);
  const who5Delta =
    ranking?.who5_percentage !== null &&
    ranking?.who5_percentage !== undefined &&
    previousRanking?.who5_percentage !== null &&
    previousRanking?.who5_percentage !== undefined
      ? ranking.who5_percentage - previousRanking.who5_percentage
      : null;

  const styles = getCategoryStyles(ranking?.support_category || 'Insufficient Data');

  const dominantPatterns: string[] = ranking?.is_sufficient_data
    ? Object.entries(ranking.combined_profile?.combined_emotions || {})
        .sort((a, b) => b[1] - a[1])
        .filter(([, val]) => val > 5)
        .slice(0, 3)
        .map(([grp]) => grp)
    : ((ranking?.assessment_profile?.roberta_freetext?.dominant_emotions as string[] | undefined)?.slice(0, 3) ??
      (ranking?.chatbot_profile?.dominant_emotions as string[] | undefined)?.slice(0, 3) ??
      []);

  const progress = ranking?.combined_profile?.progress_since_previous;

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1B4332]">Final Wellness Ranking</h3>
            <p className="text-xs text-slate-500">
              Combined overview from your assessment & conversations
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenFinalRanking}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-xs btn-press cursor-pointer"
          >
            <span>Open Final Ranking</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 h-28 rounded-2xl skeleton-shimmer" />
          <div className="md:col-span-3 h-28 rounded-2xl skeleton-shimmer" />
          <div className="md:col-span-5 h-28 rounded-2xl skeleton-shimmer" />
        </div>
      ) : errorMsg ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Wellness Insights Notice</p>
              <p className="text-amber-800">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadSummary}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer shrink-0 btn-press"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : !ranking || !ranking.is_sufficient_data ? (
        <div className="p-5 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
              {ranking?.combined_profile?.status_message || 'Insufficient data for a reliable combined profile'}
            </span>
            <p className="text-xs font-semibold text-[#1B4332]">
              Complete your initial assessment and share reflections with your AI Companion to unlock your Final Ranking.
            </p>
            {ranking?.who5_raw_score !== null && ranking?.who5_raw_score !== undefined && (
              <p className="text-[11px] text-[#557B69]">
                Latest WHO-5 Baseline: <strong>{ranking.who5_raw_score}/25 ({ranking.who5_percentage}%)</strong>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenFinalRanking}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold shrink-0 cursor-pointer transition-colors"
          >
            View Data Status →
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Support Category + Confidence */}
          <div className={`md:col-span-4 p-4 rounded-2xl border ${styles.border} ${styles.softBg} space-y-2`}>
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">
              Wellness-Support Profile
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${styles.badge}`}>
                {ranking.support_category}
              </span>
              <span className="text-[11px] font-semibold text-slate-600">
                Confidence: <strong>{ranking.data_confidence_level}</strong>
              </span>
            </div>
            <p className="text-[11px] text-slate-600 flex items-center gap-1.5 pt-1">
              <Calendar className="w-3.5 h-3.5 text-[#2D6A4F]" />
              <span>
                Last updated:{' '}
                {new Date(ranking.created_at).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            </p>
          </div>

          {/* Separate WHO-5 Result + Historical Comparison */}
          <div className="md:col-span-3 p-4 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">
                Latest WHO-5 Result
              </span>
              {who5Delta !== null && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    who5Delta > 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : who5Delta < 0
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {who5Delta > 0 ? `+${who5Delta}%` : `${who5Delta}%`} vs prev
                </span>
              )}
            </div>
            <div className="text-2xl font-black text-[#1B4332]">
              {ranking.who5_percentage !== null && ranking.who5_percentage !== undefined
                ? `${animatedWho5Pct}%`
                : '--%'}
            </div>
            <p className="text-[11px] font-semibold text-[#2D6A4F]">
              {ranking.who5_raw_score ?? '--'}/25 • {ranking.who5_category || 'Measured'}
            </p>
            <p className="text-[10px] text-slate-400">
              {previousRanking
                ? `Previous: ${previousRanking.who5_percentage}% (${new Date(previousRanking.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })})`
                : 'Well-being Index'}
            </p>
          </div>

          {/* Dominant Emotional Patterns & Progress */}
          <div className="md:col-span-5 p-4 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] space-y-2 flex flex-col justify-between">
            <div className="space-y-1.5">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">
                Dominant Emotional Patterns
              </span>
              <div className="flex flex-wrap gap-1.5">
                {dominantPatterns.length > 0 ? (
                  dominantPatterns.map((pat) => (
                    <span
                      key={pat}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#d8e8dc] text-[11px] font-bold text-[#1B4332]"
                    >
                      <Sparkles className="w-3 h-3 text-[#2D6A4F]" />
                      {pat}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">Balanced expression</span>
                )}
              </div>
            </div>

            {progress && (
              <div className="pt-2 border-t border-slate-200/70 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                {progress.direction === 'Easing Support Load' ? (
                  <TrendingDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : progress.direction === 'Increased Support Signals' ? (
                  <TrendingUp className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : (
                  <Minus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                <span>
                  Progress vs previous: <strong>{progress.direction}</strong>
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  LogOut,
  MessageSquareHeart,
  Quote,
  Sprout
} from 'lucide-react';
import {
  generateFinalRankingViaBackend,
  type FinalRankingRecord
} from '../../services/emotionalAnalysisApi';
import { completeRankingOnboarding } from '../../services/assessmentService';
import type { AuthUser, StoredInitialAssessmentRecord } from '../../types/assessment';

interface PostChatbotRankingPageProps {
  user: AuthUser;
  assessmentRecord?: StoredInitialAssessmentRecord | null;
  onContinueToDashboard: () => void;
  onLogout: () => void;
}

function getTierVisuals(category: FinalRankingRecord['support_category']) {
  if (category === 'Higher Support Needs') {
    return {
      stroke: '#E11D48',
      track: '#FFE4E6',
      badgeBg: 'bg-rose-600 text-white',
      ringPct: 38
    };
  }
  if (category === 'Moderate Support Needs') {
    return {
      stroke: '#D97706',
      track: '#FEF3C7',
      badgeBg: 'bg-amber-600 text-white',
      ringPct: 68
    };
  }
  if (category === 'General Wellness Support') {
    return {
      stroke: '#2D6A4F',
      track: '#D8F3DC',
      badgeBg: 'bg-[#2D6A4F] text-white',
      ringPct: 90
    };
  }
  return {
    stroke: '#64748B',
    track: '#E2E8F0',
    badgeBg: 'bg-slate-600 text-white',
    ringPct: 25
  };
}

export const PostChatbotRankingPage: React.FC<PostChatbotRankingPageProps> = ({
  user,
  assessmentRecord,
  onContinueToDashboard,
  onLogout
}) => {
  const [ranking, setRanking] = useState<FinalRankingRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isContinuing, setIsContinuing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const firstName = user.name ? user.name.split(' ')[0] : 'Friend';

  useEffect(() => {
    let cancelled = false;
    void generateFinalRankingViaBackend(true)
      .then((res) => {
        if (!cancelled) {
          setRanking(res.ranking);
          setErrorMsg(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Unable to load your wellness summary right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user.id]);

  const handleNextToDashboard = async () => {
    if (isContinuing) return;
    setErrorMsg(null);
    setIsContinuing(true);
    const res = await completeRankingOnboarding(user);
    setIsContinuing(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Unable to continue. Please try again.');
      return;
    }
    onContinueToDashboard();
  };

  const tierVisuals = getTierVisuals(ranking?.support_category || 'Insufficient Data');

  const radius = 88;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (tierVisuals.ringPct / 100) * circumference;

  const who5Pct = ranking?.who5_percentage ?? assessmentRecord?.who5Percentage ?? 0;
  const who5Raw = ranking?.who5_raw_score ?? assessmentRecord?.who5RawScore ?? 0;
  const who5Cat = ranking?.who5_category ?? assessmentRecord?.scoreCategory ?? 'Well-being';
  const miniRadius = 28;
  const miniCirc = 2 * Math.PI * miniRadius;
  const assessOffset = miniCirc - (Math.min(100, Math.max(0, who5Pct)) / 100) * miniCirc;

  const chatPosPct = Number(
    ranking?.chatbot_profile?.positive_negative_balance?.positive_percent ?? 0
  );
  const chatNeutralPct = Number(
    ranking?.chatbot_profile?.positive_negative_balance?.neutral_percent ?? 0
  );
  const chatWellnessBalance = ranking?.chatbot_profile?.available
    ? Math.min(100, Math.round(chatPosPct + chatNeutralPct * 0.7))
    : 0;
  const chatOffset = miniCirc - (chatWellnessBalance / 100) * miniCirc;

  const matchedQuotes = ranking?.combined_profile?.matched_quotes || [];

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-800 font-sans py-6 sm:py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Minimal Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#2D6A4F] flex items-center justify-center text-white shadow-xs">
              <Sprout className="w-5 h-5 text-emerald-100" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#1B4332] leading-none font-serif">
                MindMitra.AI
              </h1>
              <p className="text-[11px] text-[#557B69] mt-0.5">Personal Wellness Summary</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-[#e5ebe6] text-slate-600 hover:text-rose-700 text-xs font-semibold transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </header>

        {/* Minimal Step Progress */}
        <div className="bg-white border border-[#e5ebe6] rounded-2xl px-5 py-3 flex items-center justify-center gap-3 text-xs flex-wrap">
          <span className="inline-flex items-center gap-1 text-[#2D6A4F] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> Assessment
          </span>
          <span className="text-slate-300">→</span>
          <span className="inline-flex items-center gap-1 text-[#2D6A4F] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> Companion Chat
          </span>
          <span className="text-slate-300">→</span>
          <span className="px-3 py-1 rounded-full bg-[#E8F5E9] text-[#1B4332] font-bold">
            Final Ranking
          </span>
          <span className="text-slate-300">→</span>
          <span className="text-slate-400">Dashboard</span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLoading ? (
          <div className="bg-white border border-[#e5ebe6] rounded-3xl p-14 text-center space-y-3 shadow-xs">
            <Loader2 className="w-7 h-7 animate-spin text-[#2D6A4F] mx-auto" />
            <p className="text-xs font-semibold text-[#1B4332]">
              Preparing your personal wellness summary, {firstName}...
            </p>
          </div>
        ) : (
          <>
            {/* Centerpiece: Round-Shape Final Ranking UI */}
            <div className="bg-white border border-[#e5ebe6] rounded-3xl p-8 sm:p-10 shadow-xs text-center space-y-5">
              <div className="space-y-1">
                <p className="text-xs text-[#557B69] font-medium">
                  Here is where things stand today, {firstName}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1B4332]">
                  Your Final Wellness Ranking
                </h2>
              </div>

              {/* Clean Round Radial Dial */}
              <div className="relative w-52 h-52 sm:w-56 sm:h-56 mx-auto flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 212 212">
                  <circle
                    cx="106"
                    cy="106"
                    r={radius}
                    stroke={tierVisuals.track}
                    strokeWidth="14"
                    fill="transparent"
                  />
                  <circle
                    cx="106"
                    cy="106"
                    r={radius}
                    stroke={tierVisuals.stroke}
                    strokeWidth="14"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-700 ease-out"
                  />
                </svg>

                <div className="absolute inset-6 rounded-full bg-[#f8faf8] border border-[#e5ebe6] flex flex-col items-center justify-center p-4 space-y-2">
                  <Award className="w-6 h-6 text-[#2D6A4F]" />
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold leading-tight ${tierVisuals.badgeBg}`}
                  >
                    {ranking?.is_sufficient_data ? ranking.support_category : 'Getting Started'}
                  </span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                {ranking?.chatbot_profile?.summary ||
                  'Your initial reflections and check-in responses have been saved to guide your daily MindMitra journey.'}
              </p>
            </div>

            {/* Below Round UI: Minimal Individual Assessment & Chatbot Rankings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Individual Assessment Ranking */}
              <div className="bg-white border border-[#e5ebe6] rounded-3xl p-6 shadow-xs flex items-center gap-4">
                <div className="relative w-18 h-18 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 72 72">
                    <circle cx="36" cy="36" r={miniRadius} stroke="#e2e8e4" strokeWidth="6" fill="transparent" />
                    <circle
                      cx="36"
                      cy="36"
                      r={miniRadius}
                      stroke="#2D6A4F"
                      strokeWidth="6"
                      strokeDasharray={miniCirc}
                      strokeDashoffset={assessOffset}
                      strokeLinecap="round"
                      fill="transparent"
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold text-[#1B4332]">{who5Pct}%</span>
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D6A4F]">
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Assessment Ranking</span>
                  </div>
                  <p className="text-sm font-bold text-[#1B4332]">{who5Cat}</p>
                  <p className="text-xs text-slate-500">
                    Well-being Index: {who5Raw} / 25
                  </p>
                </div>
              </div>

              {/* Individual Chatbot Ranking */}
              <div className="bg-white border border-[#e5ebe6] rounded-3xl p-6 shadow-xs flex items-center gap-4">
                <div className="relative w-18 h-18 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 72 72">
                    <circle cx="36" cy="36" r={miniRadius} stroke="#e2e8e4" strokeWidth="6" fill="transparent" />
                    <circle
                      cx="36"
                      cy="36"
                      r={miniRadius}
                      stroke="#2D6A4F"
                      strokeWidth="6"
                      strokeDasharray={miniCirc}
                      strokeDashoffset={chatOffset}
                      strokeLinecap="round"
                      fill="transparent"
                    />
                  </svg>
                  <span className="absolute text-xs font-extrabold text-[#1B4332]">
                    {ranking?.chatbot_profile?.available ? `${chatWellnessBalance}%` : '--'}
                  </span>
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D6A4F]">
                    <MessageSquareHeart className="w-3.5 h-3.5" />
                    <span>Chatbot Ranking</span>
                  </div>
                  <p className="text-sm font-bold text-[#1B4332] truncate">
                    {ranking?.chatbot_profile?.dominant_emotions?.[0] || 'Reflective'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {ranking?.chatbot_profile?.available
                      ? `${ranking.chatbot_profile.message_count_analyzed} reflection(s) analyzed`
                      : 'Ready for your next chat'}
                  </p>
                </div>
              </div>
            </div>

            {/* Matched Quotes Below Rankings */}
            {matchedQuotes.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {matchedQuotes.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-[#e5ebe6] rounded-2xl p-5 shadow-xs card-interactive flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <Quote className="w-4 h-4 text-[#2D6A4F]/50" />
                      <p className="text-xs font-serif italic text-[#1B4332] leading-relaxed">
                        "{item.quote}"
                      </p>
                    </div>
                    <p className="text-[11px] font-medium text-[#557B69]">— {item.author}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Clean Next Button */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={isLoading || isContinuing}
            onClick={() => void handleNextToDashboard()}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-sm shadow-md shadow-[#2D6A4F]/20 btn-press cursor-pointer disabled:opacity-50"
          >
            {isContinuing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening Dashboard...</span>
              </>
            ) : (
              <>
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PostChatbotRankingPage;

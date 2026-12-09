import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  GitCompare,
  Loader2,
  MessageSquareHeart,
  Quote,
  RefreshCw,
  Send,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Minus,
  AlertTriangle
} from 'lucide-react';
import {
  analyzeCompleteConversationViaBackend,
  analyzeSingleChatMessageViaBackend,
  generateFinalRankingViaBackend,
  getLatestFinalRankingViaBackend,
  type ConversationAnalysisResult,
  type FinalRankingRecord
} from '../../../services/emotionalAnalysisApi';
import {
  getStoredUserMessages,
  type StoredMessage
} from '../../../services/unifiedAnalysisService';

export type AnalysisHubTab = 'chatbot-analysis' | 'final-ranking';

interface EmotionalAnalysisHubProps {
  user?: { id?: string; email?: string; name?: string } | null;
  initialTab?: AnalysisHubTab;
  onTabChange?: (tab: AnalysisHubTab) => void;
}

function getTierVisuals(category: FinalRankingRecord['support_category']) {
  if (category === 'Higher Support Needs') {
    return { stroke: '#E11D48', track: '#FFE4E6', badge: 'bg-rose-600 text-white', pct: 38 };
  }
  if (category === 'Moderate Support Needs') {
    return { stroke: '#D97706', track: '#FEF3C7', badge: 'bg-amber-600 text-white', pct: 68 };
  }
  if (category === 'General Wellness Support') {
    return { stroke: '#2D6A4F', track: '#D8F3DC', badge: 'bg-[#2D6A4F] text-white', pct: 90 };
  }
  return { stroke: '#64748B', track: '#E2E8F0', badge: 'bg-slate-600 text-white', pct: 25 };
}

export const EmotionalAnalysisHub: React.FC<EmotionalAnalysisHubProps> = ({
  user,
  initialTab = 'chatbot-analysis',
  onTabChange
}) => {
  const [activeTab, setActiveTab] = useState<AnalysisHubTab>(initialTab);
  const userId = user?.id || '';

  // Chatbot Analysis State
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [convAnalysis, setConvAnalysis] = useState<ConversationAnalysisResult | null>(null);
  const [isLoadingChat, setIsLoadingChat] = useState(true);
  const [isRunningChatAnalysis, setIsRunningChatAnalysis] = useState(false);
  const [quickReflectionText, setQuickReflectionText] = useState('');
  const [isAnalyzingSingle, setIsAnalyzingSingle] = useState(false);

  // Final Ranking State
  const [finalRanking, setFinalRanking] = useState<FinalRankingRecord | null>(null);
  const [isLoadingRanking, setIsLoadingRanking] = useState(true);
  const [isComputingRanking, setIsComputingRanking] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const switchTab = (tab: AnalysisHubTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadChatbotData = useCallback(async () => {
    if (!userId) return;
    setIsLoadingChat(true);
    try {
      const bundle = await getStoredUserMessages(userId);
      setMessages(bundle.allUserMessages);
      setConvAnalysis(bundle.latestConversationAnalysis);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load conversation insights.');
    } finally {
      setIsLoadingChat(false);
    }
  }, [userId]);

  const loadFinalRankingData = useCallback(async () => {
    if (!userId) return;
    setIsLoadingRanking(true);
    try {
      const res = await getLatestFinalRankingViaBackend(false);
      setFinalRanking(res.latest);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load wellness ranking.');
    } finally {
      setIsLoadingRanking(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    void Promise.all([
      getStoredUserMessages(userId).catch((err: any) => {
        if (!cancelled) setErrorMsg(err?.message || 'Unable to load conversation insights.');
        return null;
      }),
      getLatestFinalRankingViaBackend(false).catch((err: any) => {
        if (!cancelled) setErrorMsg(err?.message || 'Unable to load wellness ranking.');
        return null;
      })
    ]).then(([bundle, rankRes]) => {
      if (cancelled) return;
      if (bundle) {
        setMessages(bundle.allUserMessages);
        setConvAnalysis(bundle.latestConversationAnalysis);
      }
      if (rankRes) {
        setFinalRanking(rankRes.latest);
      }
      setIsLoadingChat(false);
      setIsLoadingRanking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleAnalyzeSingleReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReflectionText.trim() || isAnalyzingSingle) return;

    setIsAnalyzingSingle(true);
    setErrorMsg(null);
    try {
      await analyzeSingleChatMessageViaBackend({
        text: quickReflectionText.trim(),
        source: 'emotion_classifier'
      });
      setQuickReflectionText('');
      const convRes = await analyzeCompleteConversationViaBackend();
      if (convRes.analysis) setConvAnalysis(convRes.analysis);
      await loadChatbotData();
      showToast('Reflection saved and emotional pattern updated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to analyze reflection.');
    } finally {
      setIsAnalyzingSingle(false);
    }
  };

  const handleRunFullConversationAnalysis = async () => {
    if (isRunningChatAnalysis) return;
    setIsRunningChatAnalysis(true);
    setErrorMsg(null);
    try {
      const res = await analyzeCompleteConversationViaBackend();
      setConvAnalysis(res.analysis);
      await loadChatbotData();
      showToast('Conversation summary updated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update conversation summary.');
    } finally {
      setIsRunningChatAnalysis(false);
    }
  };

  const handleComputeFinalRanking = async () => {
    if (isComputingRanking) return;
    setIsComputingRanking(true);
    setErrorMsg(null);
    try {
      const res = await generateFinalRankingViaBackend(true);
      setFinalRanking(res.ranking);
      await loadFinalRankingData();
      showToast(
        res.ranking.is_sufficient_data
          ? `Ranking refreshed: ${res.ranking.support_category}`
          : 'Ranking status checked.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update Final Ranking.');
    } finally {
      setIsComputingRanking(false);
    }
  };

  const tierVisuals = getTierVisuals(finalRanking?.support_category || 'Insufficient Data');
  const ringR = 54;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (tierVisuals.pct / 100) * ringC;

  return (
    <div className="space-y-6 animate-fadeIn max-w-5xl mx-auto">
      {/* Minimal Header + Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#1B4332] tracking-tight">
            {activeTab === 'chatbot-analysis' ? 'Chatbot Analysis' : 'Final Ranking'}
          </h2>
          <p className="text-xs text-[#557B69] mt-0.5">
            {activeTab === 'chatbot-analysis'
              ? 'Emotional themes and mood patterns across your conversations'
              : 'Combined wellness overview from your assessment and conversations'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Analysis tabs"
          className="bg-white border border-[#e5ebe6] rounded-2xl p-1.5 flex items-center gap-1.5 shadow-2xs shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chatbot-analysis'}
            onClick={() => switchTab('chatbot-analysis')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold btn-press cursor-pointer ${
              activeTab === 'chatbot-analysis'
                ? 'bg-[#2D6A4F] text-white shadow-2xs'
                : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Chatbot Analysis</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'final-ranking'}
            onClick={() => switchTab('final-ranking')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold btn-press cursor-pointer ${
              activeTab === 'final-ranking'
                ? 'bg-[#2D6A4F] text-white shadow-2xs'
                : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Final Ranking</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-xs font-semibold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: CHATBOT ANALYSIS (MINIMALISTIC) */}
      {activeTab === 'chatbot-analysis' && (
        <div key="tab-chatbot" className="space-y-6 animate-slideInLeft">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={handleAnalyzeSingleReflection}
              className="lg:col-span-5 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4"
            >
              <h3 className="text-sm font-bold text-[#1B4332] flex items-center gap-2">
                <MessageSquareHeart className="w-4 h-4 text-[#2D6A4F]" />
                <span>Quick Check-In</span>
              </h3>

              <textarea
                rows={4}
                value={quickReflectionText}
                onChange={(e) => setQuickReflectionText(e.target.value)}
                placeholder="Write a brief reflection on how you feel..."
                className="w-full p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] resize-none leading-relaxed"
              />

              <button
                type="submit"
                disabled={!quickReflectionText.trim() || isAnalyzingSingle}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isAnalyzingSingle ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Save Check-In</span>
                  </>
                )}
              </button>
            </form>

            {/* Holistic Conversation Summary */}
            <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-[#1B4332]">Conversation Summary</h3>
                <button
                  type="button"
                  onClick={() => void handleRunFullConversationAnalysis()}
                  disabled={isRunningChatAnalysis || messages.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#2D6A4F] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningChatAnalysis ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {isLoadingChat ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#2D6A4F]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading...</span>
                </div>
              ) : !convAnalysis ? (
                <div className="p-6 rounded-2xl bg-[#f8faf8] text-center text-xs text-slate-500">
                  Chat with MindMitra or add a reflection on the left to view your conversation patterns.
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#f8faf8] p-4 rounded-2xl border border-[#e5ebe6]">
                    {convAnalysis.summary}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6]">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Balance</span>
                      <strong className="text-[#1B4332]">
                        {convAnalysis.positive_negative_balance.dominant_valence}
                      </strong>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6]">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Trajectory</span>
                      <strong className="text-[#1B4332]">
                        {convAnalysis.emotional_shifts.direction}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {Object.entries(convAnalysis.grouped_emotions || {})
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5)
                      .map(([label, pct]) => (
                        <div key={label} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-medium text-slate-700">{label}</span>
                            <span className="font-bold text-[#1B4332]">{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-1.5 bg-[#2D6A4F] rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Individual Message Timeline */}
          <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#1B4332] border-b border-slate-100 pb-3">
              Recent Reflections ({messages.length})
            </h3>

            {messages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No reflections recorded yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {[...messages].reverse().map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-medium text-slate-800 line-clamp-2">"{m.content}"</p>
                      <span className="text-[10px] text-slate-400">
                        {new Date(m.created_at).toLocaleString()}
                      </span>
                    </div>

                    <span className="px-3 py-1 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-[11px] font-bold shrink-0 self-start sm:self-center">
                      {m.roberta_analysis?.primary_emotion || m.detected_emotion || 'Processing'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FINAL RANKING (MINIMALISTIC + ROUND SHAPE UI) */}
      {activeTab === 'final-ranking' && (
        <div className="space-y-6 animate-fadeIn">
          {isLoadingRanking ? (
            <div className="bg-white rounded-3xl p-12 border border-[#e5ebe6] flex items-center justify-center gap-2 text-xs font-bold text-[#2D6A4F]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading your wellness ranking...</span>
            </div>
          ) : !finalRanking ? (
            <div className="bg-white rounded-3xl p-10 border border-[#e5ebe6] text-center space-y-3">
              <p className="text-sm font-bold text-[#1B4332]">
                Insufficient data for a reliable combined profile
              </p>
              <p className="text-xs text-slate-500">
                Complete your assessment and share a reflection in the companion chat first.
              </p>
              <button
                type="button"
                onClick={() => void handleComputeFinalRanking()}
                className="px-5 py-2.5 rounded-xl bg-[#2D6A4F] text-white text-xs font-bold cursor-pointer"
              >
                Check Status
              </button>
            </div>
          ) : (
            <>
              {/* Clean Round-Shape Final Ranking Hero */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e5ebe6] shadow-xs card-interactive space-y-5 animate-slideInRight">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 128 128">
                        <circle
                          cx="64"
                          cy="64"
                          r={ringR}
                          stroke={tierVisuals.track}
                          strokeWidth="11"
                          fill="transparent"
                        />
                        <circle
                          cx="64"
                          cy="64"
                          r={ringR}
                          stroke={tierVisuals.stroke}
                          strokeWidth="11"
                          strokeDasharray={ringC}
                          strokeDashoffset={ringOffset}
                          strokeLinecap="round"
                          fill="transparent"
                          className="transition-all duration-700"
                        />
                      </svg>
                      <div className="absolute inset-4 rounded-full bg-[#f8faf8] border border-[#e5ebe6] flex flex-col items-center justify-center text-center p-1">
                        <Award className="w-5 h-5 text-[#2D6A4F]" />
                        <span className="text-[10px] font-bold text-[#1B4332] mt-0.5">
                          {finalRanking.data_confidence_level}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-center sm:text-left">
                      <span
                        className={`inline-block px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold ${tierVisuals.badge}`}
                      >
                        {finalRanking.is_sufficient_data
                          ? finalRanking.support_category
                          : 'Insufficient data for a reliable combined profile'}
                      </span>
                      <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed">
                        {finalRanking.chatbot_profile?.summary || finalRanking.combined_profile.explanation}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Calendar className="w-3 h-3" />
                        Updated {new Date(finalRanking.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleComputeFinalRanking()}
                    disabled={isComputingRanking}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#f4f7f5] hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#1B4332] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 shrink-0 self-center md:self-start"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isComputingRanking ? 'animate-spin' : ''}`} />
                    <span>{isComputingRanking ? 'Updating...' : 'Refresh'}</span>
                  </button>
                </div>

                {finalRanking.combined_profile.progress_since_previous && (
                  <div className="pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-[#1B4332]">
                    {finalRanking.combined_profile.progress_since_previous.direction === 'Easing Support Load' ? (
                      <TrendingDown className="w-4 h-4 text-emerald-700" />
                    ) : finalRanking.combined_profile.progress_since_previous.direction === 'Increased Support Signals' ? (
                      <TrendingUp className="w-4 h-4 text-amber-700" />
                    ) : (
                      <Minus className="w-4 h-4 text-slate-500" />
                    )}
                    <span>
                      Trend since last check:{' '}
                      <strong>{finalRanking.combined_profile.progress_since_previous.direction}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Below Round UI: Individual Assessment & Chatbot Ranking Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Assessment Ranking Card */}
                <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1B4332] flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-[#2D6A4F]" />
                      <span>Assessment Ranking</span>
                    </h3>
                    <span className="text-xs font-bold text-[#2D6A4F]">
                      {finalRanking.who5_percentage ?? '--'}%
                    </span>
                  </div>

                  {!finalRanking.assessment_profile.available ? (
                    <p className="text-xs text-slate-500">{finalRanking.assessment_profile.note}</p>
                  ) : (
                    <div className="space-y-2.5 text-xs text-slate-600">
                      <p className="font-bold text-[#1B4332] text-sm">{finalRanking.who5_category}</p>
                      <p>Well-being score: {finalRanking.who5_raw_score}/25</p>
                      {finalRanking.assessment_profile.roberta_freetext?.dominant_emotions?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {finalRanking.assessment_profile.roberta_freetext.dominant_emotions.map((em: string) => (
                            <span
                              key={em}
                              className="px-2.5 py-0.5 rounded-full bg-[#f4f7f5] border border-[#e5ebe6] text-[11px] font-semibold text-[#1B4332]"
                            >
                              {em}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Chatbot Ranking Card */}
                <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1B4332] flex items-center gap-2">
                      <MessageSquareHeart className="w-4 h-4 text-[#2D6A4F]" />
                      <span>Chatbot Ranking</span>
                    </h3>
                    <span className="text-xs font-bold text-[#2D6A4F]">
                      {finalRanking.chatbot_profile.available
                        ? `${finalRanking.chatbot_profile.message_count_analyzed} msgs`
                        : 'Pending'}
                    </span>
                  </div>

                  {!finalRanking.chatbot_profile.available ? (
                    <p className="text-xs text-slate-500">{finalRanking.chatbot_profile.note}</p>
                  ) : (
                    <div className="space-y-2.5 text-xs text-slate-600">
                      <p className="font-bold text-[#1B4332] text-sm">
                        {finalRanking.chatbot_profile.positive_negative_balance?.dominant_valence}
                      </p>
                      <p>
                        Emotional trajectory:{' '}
                        <strong>{finalRanking.chatbot_profile.emotional_shifts?.direction}</strong>
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(finalRanking.chatbot_profile.dominant_emotions || []).map((em: string) => (
                          <span
                            key={em}
                            className="px-2.5 py-0.5 rounded-full bg-[#f4f7f5] border border-[#e5ebe6] text-[11px] font-semibold text-[#1B4332]"
                          >
                            {em}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Key Insights & Differences + Recommended Next Steps */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
                  <h3 className="text-sm font-bold text-[#1B4332]">Emotional Highlights</h3>

                  {finalRanking.combined_profile.consistent_patterns.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {finalRanking.combined_profile.consistent_patterns.map((p, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {finalRanking.combined_profile.differences_and_conflicts.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
                      <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                        <GitCompare className="w-3.5 h-3.5" />
                        <span>Mixed Signals Noticed</span>
                      </span>
                      {finalRanking.combined_profile.differences_and_conflicts.map((c, i) => (
                        <p key={i} className="text-xs text-amber-900">• {c}</p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-3">
                  <h3 className="text-sm font-bold text-[#1B4332] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#2D6A4F]" />
                    <span>Gentle Next Steps</span>
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {finalRanking.combined_profile.recommended_next_steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-bold text-[#2D6A4F]">{idx + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Matched Quotes Below */}
              {finalRanking.combined_profile.matched_quotes &&
                finalRanking.combined_profile.matched_quotes.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {finalRanking.combined_profile.matched_quotes.map((q, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-2xl p-5 border border-[#e5ebe6] shadow-xs flex flex-col justify-between space-y-2"
                      >
                        <div className="space-y-2">
                          <Quote className="w-4 h-4 text-[#2D6A4F]/50" />
                          <p className="text-xs font-serif italic text-[#1B4332] leading-relaxed">
                            "{q.quote}"
                          </p>
                        </div>
                        <p className="text-[11px] font-medium text-[#557B69]">— {q.author}</p>
                      </div>
                    ))}
                  </div>
                )}

              <p className="text-[11px] text-slate-500 text-center px-4">
                {finalRanking.combined_profile.disclaimer}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default EmotionalAnalysisHub;

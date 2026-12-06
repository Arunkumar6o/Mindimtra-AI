import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  User,
  Send,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Lightbulb,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sprout,
  LogOut,
  RotateCcw,
  MessageSquareHeart
} from 'lucide-react';
import {
  resolveUserId,
  saveConversationMessage,
  getStoredUserMessages,
  runUnifiedEmotionalAnalysis,
  getLatestAnalysis,
  getConcernLevel,
  clearUserConversationHistory,
  type UnifiedAnalysisResult
} from '../../services/unifiedAnalysisService';
import { classifyEmotionText } from '../../services/emotionModelService';
import { sendCompanionMessage } from '../../services/geminiCompanionService';
import { getUserPreferences } from '../../services/sanctuaryDbService';
import { completeChatbotOnboarding } from '../../services/assessmentService';
import type { AuthUser, StoredInitialAssessmentRecord } from '../../types/assessment';

interface ChatMessage {
  id: string;
  sender: 'user' | 'gemini';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
  scrubbed?: boolean;
}

interface AICompanionPageProps {
  user: AuthUser;
  isOnboarding: boolean;
  assessmentRecord?: StoredInitialAssessmentRecord | null;
  onCompleteOnboarding: () => void;
  onBackToDashboard?: () => void;
  onLogout: () => void;
}

const ONBOARDING_STARTER_PROMPTS = [
  'I just completed my wellness check-in and want to talk about my stress.',
  'Can you suggest a calming way to start my routine?',
  'I have been feeling tired or overwhelmed lately.',
  'I am feeling hopeful and want to build healthier habits.'
];

const REGULAR_STARTER_PROMPTS = [
  "I'm feeling anxious about an upcoming deadline.",
  'Can you suggest a quick 2-minute grounding exercise?',
  'I feel emotionally exhausted today.',
  'How do I deal with racing thoughts at night?'
];

function buildInitialWelcomeMessage(
  userName: string,
  isOnboarding: boolean
): ChatMessage {
  const firstName = userName ? userName.split(' ')[0] : 'Friend';
  return {
    id: 'init_welcome',
    sender: 'gemini',
    text: isOnboarding
      ? `Welcome, ${firstName}! Thank you for completing your initial wellness assessment. Before we open your dashboard, I'd love to check in with you briefly. How are you feeling right now, or what's one thing on your mind today?`
      : `Hello ${firstName}! I'm MindMitra, your compassionate AI companion for emotional well-being. I'm here to listen, support, and help you reflect in a safe, judgment-free space. How are you feeling today?`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    suggestedActions: isOnboarding
      ? [
          'I feel a bit stressed lately',
          'Help me build a calm daily routine',
          'I want to focus on better sleep'
        ]
      : [
          'I feel overwhelmed with work',
          'Help me calm my anxious mind',
          'I want to practice mindfulness'
        ]
  };
}

export const AICompanionPage: React.FC<AICompanionPageProps> = ({
  user,
  isOnboarding,
  assessmentRecord,
  onCompleteOnboarding,
  onBackToDashboard,
  onLogout
}) => {
  const userId = resolveUserId(user);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const msgCounterRef = useRef<number>(0);

  const nextMsgId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildInitialWelcomeMessage(user.name, isOnboarding)
  ]);
  const [inputMsg, setInputMsg] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [unifiedAnalysis, setUnifiedAnalysis] = useState<UnifiedAnalysisResult | null>(null);
  const [hasCompletedInteraction, setHasCompletedInteraction] = useState<boolean>(false);
  const [isCompletingOnboarding, setIsCompletingOnboarding] = useState<boolean>(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    let cancelled = false;

    const loadCompanionHistory = async () => {
      try {
        const stored = await getStoredUserMessages(userId);
        if (cancelled) return;

        const companionHistory = stored.allMessages.filter((m) => m.source === 'gemini_companion');

        if (companionHistory.length > 0) {
          setMessages(
            companionHistory.map((m) => ({
              id: m.id,
              sender: m.role === 'assistant' ? 'gemini' : 'user',
              text: m.content,
              timestamp: m.timestamp,
              scrubbed: false
            }))
          );

          const hasUserMsg = companionHistory.some((m) => m.role === 'user');
          const hasBotReply = companionHistory.some((m) => m.role === 'assistant');
          if (hasUserMsg && hasBotReply) {
            setHasCompletedInteraction(true);
          }
        } else {
          setMessages([buildInitialWelcomeMessage(user.name, isOnboarding)]);
          setHasCompletedInteraction(false);
        }

        const latest = await getLatestAnalysis(userId);
        if (!cancelled && latest) {
          setUnifiedAnalysis(latest);
        }
      } catch (err) {
        console.warn('Error loading AI Companion history:', err);
      }
    };

    void loadCompanionHistory();

    return () => {
      cancelled = true;
    };
  }, [userId, user.name, isOnboarding]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputMsg).trim();
    if (!text || isTyping) return;

    setOnboardingError(null);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMessage: ChatMessage = {
      id: nextMsgId('user'),
      sender: 'user',
      text,
      timestamp: timeStr
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInputMsg('');
    setIsTyping(true);

    let detectedEmotion = 'Calmness / Equilibrium';
    let detectedConfidence = 70.0;
    try {
      const classified = await classifyEmotionText(text);
      detectedEmotion = classified.primary_emotion;
      detectedConfidence = classified.confidence;
    } catch {
      // Silently proceed if model still warming up
    }

    // 1. Save user message with source='gemini_companion'
    try {
      await saveConversationMessage({
        userId,
        source: 'gemini_companion',
        role: 'user',
        content: text,
        detectedEmotion,
        emotionConfidence: detectedConfidence
      });
    } catch (err) {
      console.warn('Error saving companion user message:', err);
    }

    let botText = '';
    let suggestedActions = [
      'Log this session in Mood Tracker',
      'Try a 2-minute Guided Breathing session',
      'Read Resilience Affirmation'
    ];
    let isScrubbed = false;

    try {
      const prefs = await getUserPreferences(userId).catch(() => null);
      const style = prefs?.communication_style || 'empathetic';

      const companionResult = await sendCompanionMessage(text, { style });
      botText = companionResult.replyText;
      suggestedActions = companionResult.suggestedActions;
      isScrubbed = companionResult.isScrubbed;
    } catch {
      botText =
        'Thank you for opening up to me. Hearing your thoughts helps us find steady ground together. When feelings swirl, grounding yourself in the present moment is deeply restorative. How does your body feel right now as we talk?';
    }

    const geminiMsg: ChatMessage = {
      id: nextMsgId('gemini'),
      sender: 'gemini',
      text: botText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      suggestedActions,
      scrubbed: isScrubbed
    };

    setMessages((prev) => [...prev, geminiMsg]);
    setIsTyping(false);

    // 2. Save companion assistant response
    try {
      await saveConversationMessage({
        userId,
        source: 'gemini_companion',
        role: 'assistant',
        content: botText
      });
    } catch {
      // Ignore secondary save warnings
    }

    // Initial onboarding interaction completed (user sent a reflection & received reply)
    setHasCompletedInteraction(true);

    // 3. Update unified analysis incorporating companion reflection
    try {
      const updated = await runUnifiedEmotionalAnalysis({ userId });
      setUnifiedAnalysis(updated);
      if (!isOnboarding) {
        showToast('Your companion reflection has been incorporated into your well-being score!');
      }
    } catch {
      // Non-fatal analysis sync
    }
  };

  const handleFinishOnboarding = async () => {
    if (!hasCompletedInteraction || isCompletingOnboarding) return;

    setOnboardingError(null);
    setIsCompletingOnboarding(true);

    const res = await completeChatbotOnboarding(user);

    setIsCompletingOnboarding(false);

    if (!res.success) {
      setOnboardingError(
        res.error || 'Could not complete AI Companion onboarding. Please try again.'
      );
      return;
    }

    onCompleteOnboarding();
  };

  const handleClearHistory = async () => {
    if (
      window.confirm(
        'Reset conversation history? This clears previous messages so your companion chat starts fresh.'
      )
    ) {
      await clearUserConversationHistory(userId);
      setMessages([buildInitialWelcomeMessage(user.name, isOnboarding)]);
      setHasCompletedInteraction(false);
      showToast('Conversation history reset.');
    }
  };

  const concernInfo = unifiedAnalysis
    ? getConcernLevel(unifiedAnalysis.overall_score)
    : getConcernLevel(3.5);

  const starterPrompts = isOnboarding ? ONBOARDING_STARTER_PROMPTS : REGULAR_STARTER_PROMPTS;

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-800 font-sans py-5 sm:py-8 px-3 sm:px-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 animate-fadeIn bg-[#1B4332] text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 border border-emerald-500/40 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <header className="bg-white border border-[#e5ebe6] rounded-3xl px-5 sm:px-6 py-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F] flex items-center justify-center text-white shadow-md shadow-emerald-900/10 shrink-0">
              <Sprout className="w-6 h-6 text-emerald-100" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-[#1B4332] tracking-tight leading-none font-serif">
                  MindMitra.AI
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] text-[10px] font-bold">
                  <MessageSquareHeart className="w-3 h-3" />
                  <span>AI Companion</span>
                </span>
              </div>
              <p className="text-[11px] text-[#557B69] mt-1">
                {isOnboarding
                  ? 'Initial Companion Check-In — Final step before entering your dashboard'
                  : 'Private, non-judgmental reflective support'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[11px] font-semibold text-[#2D6A4F]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Private & Encrypted</span>
            </span>

            {!isOnboarding && onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Dashboard</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-[#e5ebe6] text-slate-600 hover:text-rose-700 text-xs font-semibold transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {/* Onboarding Progress Strip (Shown only during onboarding) */}
        {isOnboarding && (
          <div className="bg-white border border-[#e5ebe6] rounded-2xl px-5 py-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#2D6A4F]">
                <CheckCircle2 className="w-4 h-4" />
                <span>1. Initial Assessment</span>
              </span>
              <span className="text-slate-300">→</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#1B4332] bg-[#E8F5E9] px-3 py-1 rounded-full border border-[#d8e8dc]">
                <span className="w-2 h-2 rounded-full bg-[#2D6A4F] animate-pulse" />
                <span>2. AI Companion Check-In</span>
              </span>
              <span className="text-slate-300">→</span>
              <span className="text-slate-400 font-medium">3. Personal Dashboard</span>
            </div>

            {assessmentRecord && (
              <span className="text-[11px] font-semibold text-[#557B69]">
                Baseline WHO-5: <strong className="text-[#1B4332]">{assessmentRecord.who5Percentage}%</strong>
              </span>
            )}
          </div>
        )}

        {/* Onboarding Error Banner */}
        {onboardingError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2.5 animate-fadeIn"
          >
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{onboardingError}</span>
          </div>
        )}

        {/* Main Chat Container */}
        <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-sm overflow-hidden flex flex-col h-[560px]">
          {/* Chat Subheader */}
          <div className="px-5 py-3.5 bg-[#f8faf8] border-b border-[#e5ebe6] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#1B4332] font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2D6A4F] animate-pulse" />
              <span>MindMitra Empathetic Companion</span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-[#E8F5E9] text-[#2D6A4F] border border-[#d8e8dc] rounded-full flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Compassionate Guide</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!isOnboarding && (
                <>
                  <span className="text-[11px] text-slate-600 bg-white border border-[#e5ebe6] px-2.5 py-1 rounded-full font-medium">
                    Well-being Score:{' '}
                    <strong className={concernInfo.textColor}>
                      {unifiedAnalysis?.overall_score?.toFixed(1) || '3.5'}/10
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleClearHistory()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-[#e5ebe6] text-slate-600 hover:text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </>
              )}
              {isOnboarding && (
                <span className="text-[11px] text-[#557B69] font-medium">
                  Send a message below to complete your check-in
                </span>
              )}
            </div>
          </div>

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#fafcfb]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-2xl ${
                  msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                    msg.sender === 'user'
                      ? 'bg-[#2D6A4F] text-white'
                      : 'bg-[#1B4332] text-emerald-100'
                  }`}
                >
                  {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div className="space-y-1.5 max-w-lg">
                  <div
                    className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-[#2D6A4F] text-white rounded-tr-none shadow-xs'
                        : 'bg-white border border-[#e5ebe6] text-slate-800 rounded-tl-none shadow-2xs'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {msg.suggestedActions.map((action, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleSendMessage(action)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#2D6A4F] text-[10px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          <span>{action}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className={`text-[10px] text-slate-400 flex items-center gap-1.5 ${
                      msg.sender === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <span>{msg.timestamp}</span>
                    {msg.sender === 'user' && (
                      <span className="text-[#2D6A4F] font-semibold">• Saved to Reflections</span>
                    )}
                    {msg.scrubbed && (
                      <span className="text-[#2D6A4F] font-semibold">• Confidential</span>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex gap-3 mr-auto">
                <div className="w-8 h-8 rounded-xl bg-[#1B4332] flex items-center justify-center text-emerald-100 shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e5ebe6] text-slate-600 text-xs flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#2D6A4F]" />
                  <span>MindMitra is reflecting...</span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Starter Prompts */}
          <div className="px-4 py-2.5 bg-white border-t border-[#e5ebe6] overflow-x-auto flex items-center gap-2">
            <span className="text-[10px] text-slate-500 shrink-0 font-medium flex items-center gap-1">
              <Lightbulb className="w-3 h-3 text-amber-500" />
              <span>Starters:</span>
            </span>
            {starterPrompts.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void handleSendMessage(prompt)}
                disabled={isTyping}
                className="px-2.5 py-1 rounded-full bg-[#f4f7f5] hover:bg-[#E8F5E9] border border-[#e5ebe6] text-slate-700 hover:text-[#2D6A4F] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Message Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="p-3.5 bg-white border-t border-[#e5ebe6] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              placeholder="Share your thoughts and reflections here..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] text-slate-800 text-xs sm:text-sm focus:outline-none focus:border-[#2D6A4F] focus:bg-white transition-all placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!inputMsg.trim() || isTyping}
              className="px-5 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <span>Send</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Onboarding Completion Action Bar */}
        {isOnboarding && (
          <div className="bg-white border border-[#e5ebe6] rounded-3xl p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <p className="text-xs sm:text-sm font-bold text-[#1B4332]">
                {hasCompletedInteraction
                  ? 'Initial AI Companion check-in complete!'
                  : 'Complete your first AI Companion check-in to unlock your dashboard'}
              </p>
              <p className="text-[11px] text-[#557B69]">
                {hasCompletedInteraction
                  ? 'You can continue chatting here or proceed directly to your MindMitra dashboard.'
                  : 'Send at least one message above so MindMitra can greet and support you before continuing.'}
              </p>
            </div>

            <button
              type="button"
              disabled={!hasCompletedInteraction || isCompletingOnboarding || isTyping}
              onClick={() => void handleFinishOnboarding()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#2D6A4F]/20 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
            >
              {isCompletingOnboarding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Finishing Onboarding...</span>
                </>
              ) : (
                <>
                  <span>Complete Onboarding & Enter Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

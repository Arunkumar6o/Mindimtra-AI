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
  MessageSquareHeart,
  MessageSquare,
  Mic,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  resolveUserId,
  getStoredUserMessages,
  runCompleteConversationAnalysis,
  clearUserConversationHistory,
  type UnifiedConversationAnalysis
} from '../../services/unifiedAnalysisService';
import { generateFinalRankingViaBackend } from '../../services/emotionalAnalysisApi';
import { sendCompanionMessage } from '../../services/geminiCompanionService';
import { getUserPreferences } from '../../services/sanctuaryDbService';
import { completeChatbotOnboarding } from '../../services/assessmentService';
import { useLanguage } from '../../context/LanguageContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { useVoiceConversation } from '../../hooks/useVoiceConversation';
import { VoiceChatControls } from './VoiceChatControls';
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

function buildAssessmentStarterPrompts(
  isOnboarding: boolean,
  assessmentRecord?: StoredInitialAssessmentRecord | null
): string[] {
  const physical = assessmentRecord?.customResponses?.physicalWellbeing;
  const selfAnalysis = assessmentRecord?.customResponses?.selfAnalysis;
  const prefs = assessmentRecord?.customResponses?.wellnessPreferences;

  const prompts: string[] = [];
  if (selfAnalysis?.stressFrequency) {
    prompts.push(`I rated my stress as "${selfAnalysis.stressFrequency}" — help me manage it.`);
  }
  if (physical?.sleepQuality) {
    prompts.push(`My sleep felt "${physical.sleepQuality}" lately — how can I unwind tonight?`);
  }
  if (selfAnalysis?.emotionalChallenges?.length) {
    prompts.push(`I'd like support with ${selfAnalysis.emotionalChallenges[0].toLowerCase()}.`);
  }
  if (selfAnalysis?.improvementAreas?.length) {
    prompts.push(`Let's work on ${selfAnalysis.improvementAreas[0].toLowerCase()} today.`);
  } else if (prefs?.wellnessGoals?.length) {
    prompts.push(`Help me take a gentle step toward ${prefs.wellnessGoals[0].toLowerCase()}.`);
  }

  if (prompts.length >= 3) {
    return prompts.slice(0, 4);
  }
  return isOnboarding ? ONBOARDING_STARTER_PROMPTS : REGULAR_STARTER_PROMPTS;
}

function buildInitialWelcomeMessage(
  userName: string,
  isOnboarding: boolean,
  assessmentRecord?: StoredInitialAssessmentRecord | null
): ChatMessage {
  const firstName = userName ? userName.split(' ')[0] : 'Friend';
  const physical = assessmentRecord?.customResponses?.physicalWellbeing;
  const selfAnalysis = assessmentRecord?.customResponses?.selfAnalysis;
  const challenges = selfAnalysis?.emotionalChallenges || [];
  const improvements = selfAnalysis?.improvementAreas || [];

  let tailoredQuestion = "How are you feeling right now, or what's weighing on your mind today?";
  if (selfAnalysis?.stressFrequency && /often|frequent|always|sometimes/i.test(selfAnalysis.stressFrequency)) {
    tailoredQuestion = `Your check-in noted you experience stress "${selfAnalysis.stressFrequency.toLowerCase()}". What has been the biggest source of tension for you today?`;
  } else if (physical?.sleepQuality && /poor|restless|fragmented|fair/i.test(physical.sleepQuality)) {
    tailoredQuestion = `Your assessment mentioned your sleep quality has been "${physical.sleepQuality.toLowerCase()}". How rested did you feel waking up today?`;
  } else if (challenges.length > 0) {
    tailoredQuestion = `In your wellness assessment, ${challenges[0].toLowerCase()} came up as a focus area. How has that been feeling for you today?`;
  } else if (improvements.length > 0) {
    tailoredQuestion = `Since you want to focus on ${improvements[0].toLowerCase()}, how is your energy and emotional balance right now?`;
  }

  const starterActions = buildAssessmentStarterPrompts(isOnboarding, assessmentRecord).slice(0, 3);

  return {
    id: 'init_welcome',
    sender: 'gemini',
    text: isOnboarding
      ? `Welcome, ${firstName}! Thank you for completing your wellness assessment. Based on what you shared, I'm here strictly to support your emotional well-being.\n\n${tailoredQuestion}`
      : `Hello ${firstName}! I'm MindMitra, your wellness companion grounded in your check-in profile.\n\n${tailoredQuestion}`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    suggestedActions: starterActions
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
  const { currentLanguage } = useLanguage();
  const userId = resolveUserId(user);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const msgCounterRef = useRef<number>(0);

  const nextMsgId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}_${msgCounterRef.current}`;
  };

  const [chatMode, setChatMode] = useState<'text' | 'voice'>('text');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const conversationIdRef = useRef<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildInitialWelcomeMessage(user.name, isOnboarding, assessmentRecord)
  ]);
  const [inputMsg, setInputMsg] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [convAnalysis, setConvAnalysis] = useState<UnifiedConversationAnalysis | null>(null);
  const [hasCompletedInteraction, setHasCompletedInteraction] = useState<boolean>(false);
  const [isCompletingOnboarding, setIsCompletingOnboarding] = useState<boolean>(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [failedTextMessage, setFailedTextMessage] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const tts = useSpeechSynthesis({ language: currentLanguage });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  useEffect(() => {
    let cancelled = false;

    const loadCompanionHistory = async () => {
      try {
        const stored = await getStoredUserMessages(userId);
        if (cancelled) return;

        const existingConvId = stored.allMessages.find((m) => m.conversation_id)?.conversation_id;
        if (existingConvId) {
          conversationIdRef.current = existingConvId;
          setConversationId(existingConvId);
        }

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
          setMessages([buildInitialWelcomeMessage(user.name, isOnboarding, assessmentRecord)]);
          setHasCompletedInteraction(false);
        }

        if (stored.latestConversationAnalysis) {
          setConvAnalysis(stored.latestConversationAnalysis);
        }
      } catch (err) {
        console.warn('Error loading AI Companion history:', err);
      }
    };

    void loadCompanionHistory();

    return () => {
      cancelled = true;
    };
  }, [userId, user.name, isOnboarding, assessmentRecord]);

  useEffect(() => {
    if (chatMode === 'text') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping, chatMode]);

  const sendTurn = async (text: string, mode: 'text' | 'voice') => {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new Error('Cannot send an empty message.');
    }

    const userMsgId = nextMsgId('user');
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMessage: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: trimmed,
      timestamp: timeStr
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsTyping(true);
    setChatError(null);
    setFailedTextMessage(null);

    try {
      const prefs = await getUserPreferences(userId).catch(() => null);
      const style = prefs?.communication_style || 'empathetic';

      const companionResult = await sendCompanionMessage(trimmed, {
        style,
        conversationId: conversationIdRef.current,
        inputMode: mode
      });

      const resolvedConvId = companionResult.conversationId || conversationIdRef.current;
      if (resolvedConvId) {
        conversationIdRef.current = resolvedConvId;
        setConversationId(resolvedConvId);
      }

      const geminiMsg: ChatMessage = {
        id: companionResult.assistantMessageId || nextMsgId('gemini'),
        sender: 'gemini',
        text: companionResult.replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggestedActions: companionResult.suggestedActions,
        scrubbed: companionResult.isScrubbed
      };

      setMessages((prev) =>
        prev.map((m) =>
          m.id === userMsgId && companionResult.userMessageId
            ? { ...m, id: companionResult.userMessageId }
            : m
        ).concat(geminiMsg)
      );
      setIsTyping(false);
      setHasCompletedInteraction(true);

      if (!isOnboarding) {
        try {
          const updated = await runCompleteConversationAnalysis(resolvedConvId);
          if (updated) setConvAnalysis(updated);
        } catch {
          // Non-fatal background sync
        }
      }

      return { replyText: companionResult.replyText };
    } catch (err: unknown) {
      // Remove optimistic user message since Gemini/backend did not succeed & let caller retry cleanly
      setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
      setIsTyping(false);
      throw err;
    }
  };

  const voiceConv = useVoiceConversation({
    language: currentLanguage,
    tts,
    onSubmitTranscript: async (transcript) => sendTurn(transcript, 'voice')
  });

  const handleSwitchMode = (nextMode: 'text' | 'voice') => {
    if (nextMode === chatMode) return;
    if (nextMode === 'text') {
      voiceConv.endConversation();
    } else {
      tts.stop();
      setChatError(null);
      setFailedTextMessage(null);
    }
    setChatMode(nextMode);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputMsg).trim();
    if (!text || isTyping) return;

    setOnboardingError(null);
    if (!textToSend) setInputMsg('');

    try {
      await sendTurn(text, 'text');
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'MindMitra could not respond right now. Please try again.';
      setChatError(msg);
      setFailedTextMessage(text);
    }
  };

  const handleFinishOnboarding = async () => {
    if (!hasCompletedInteraction || isCompletingOnboarding) return;

    voiceConv.endConversation();
    tts.stop();
    setOnboardingError(null);
    setIsCompletingOnboarding(true);

    try {
      await runCompleteConversationAnalysis(conversationIdRef.current).catch(() => null);
      await generateFinalRankingViaBackend(true).catch(() => null);
    } catch {
      // Non-fatal pre-computation before transition
    }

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
      voiceConv.endConversation();
      tts.stop();
      await clearUserConversationHistory(userId);
      conversationIdRef.current = undefined;
      setConversationId(undefined);
      setChatError(null);
      setFailedTextMessage(null);
      setMessages([buildInitialWelcomeMessage(user.name, isOnboarding, assessmentRecord)]);
      setHasCompletedInteraction(false);
      showToast('Conversation history reset.');
    }
  };

  const latestAssistantMsg = [...messages].reverse().find((m) => m.sender === 'gemini') || null;

  const starterPrompts = buildAssessmentStarterPrompts(isOnboarding, assessmentRecord);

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
        <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-sm overflow-hidden flex flex-col min-h-[560px] lg:h-[620px]">
          {/* Chat Subheader */}
          <div className="px-5 py-3.5 bg-[#f8faf8] border-b border-[#e5ebe6] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#1B4332] font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2D6A4F] animate-pulse" />
              <span>MindMitra Empathetic Companion</span>
              <span className="hidden sm:inline-flex px-2 py-0.5 text-[10px] font-bold bg-[#E8F5E9] text-[#2D6A4F] border border-[#d8e8dc] rounded-full items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Compassionate Guide</span>
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Text Chat / Voice Chat Switch */}
              <div
                role="tablist"
                aria-label="Conversation interaction mode"
                className="inline-flex items-center p-1 rounded-xl bg-white border border-[#d8e8dc] shadow-2xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={chatMode === 'text'}
                  onClick={() => handleSwitchMode('text')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold btn-press cursor-pointer ${
                    chatMode === 'text'
                      ? 'bg-[#2D6A4F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Text Chat</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chatMode === 'voice'}
                  onClick={() => handleSwitchMode('voice')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold btn-press cursor-pointer ${
                    chatMode === 'voice'
                      ? 'bg-[#2D6A4F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voice Chat</span>
                </button>
              </div>

              {tts.isSpeaking && chatMode === 'text' && (
                <button
                  type="button"
                  onClick={tts.stop}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop Audio</span>
                </button>
              )}

              {!isOnboarding && (
                <>
                  {convAnalysis?.dominant_emotions?.[0] && (
                    <span className="text-[11px] text-slate-600 bg-white border border-[#e5ebe6] px-2.5 py-1 rounded-full font-medium">
                      Tone:{' '}
                      <strong className="text-[#2D6A4F]">
                        {convAnalysis.dominant_emotions[0]}
                      </strong>
                    </span>
                  )}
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
                <span className="hidden md:inline text-[11px] text-[#557B69] font-medium">
                  Send a message below to complete your check-in
                </span>
              )}
            </div>
          </div>

          {chatMode === 'voice' ? (
            <div key="voice-panel" className="flex-1 flex flex-col min-h-0 animate-slideInRight">
            <VoiceChatControls
              voiceState={voiceConv.state}
              isConversationActive={voiceConv.isActive}
              isSpeechRecognitionSupported={voiceConv.isSpeechRecognitionSupported}
              isSpeechSynthesisSupported={voiceConv.isSpeechSynthesisSupported}
              isMuted={voiceConv.isMuted}
              isSpeaking={tts.isSpeaking}
              liveTranscript={voiceConv.liveTranscript}
              lastUserTranscript={voiceConv.lastUserTranscript}
              onStartConversation={voiceConv.startConversation}
              onEndConversation={voiceConv.endConversation}
              onToggleMute={voiceConv.toggleMute}
              onReplayLastReply={() => {
                if (latestAssistantMsg) {
                  tts.speak(latestAssistantMsg.text, latestAssistantMsg.id);
                }
              }}
              onSwitchToText={() => handleSwitchMode('text')}
              onRetryFailedTurn={voiceConv.retryLastTurn}
              canRetryFailedTurn={Boolean(voiceConv.lastFailedTranscript)}
              latestAssistantReply={
                latestAssistantMsg
                  ? {
                      text: latestAssistantMsg.text
                    }
                  : null
              }
              voices={tts.voices}
              selectedVoiceURI={tts.selectedVoiceURI}
              onVoiceChange={tts.setSelectedVoiceURI}
              speechRate={tts.rate}
              onSpeechRateChange={tts.setRate}
              errorMessage={voiceConv.error || tts.error}
              onDismissError={() => {
                voiceConv.clearError();
                tts.clearError();
              }}
            />
            </div>
          ) : (
            <div key="text-panel" className="flex-1 flex flex-col min-h-0 animate-slideInLeft">
              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#fafcfb]">
                {messages.map((msg) => {
                  const isThisMsgSpeaking = tts.isSpeaking && tts.speakingMessageId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 max-w-2xl animate-slideUp ${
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
                        {msg.sender === 'user' ? (
                          <User className="w-4 h-4" />
                        ) : (
                          <Bot className="w-4 h-4" />
                        )}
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
                          className={`text-[10px] text-slate-400 flex items-center gap-2 ${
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
                          {msg.sender === 'gemini' && tts.isSupported && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isThisMsgSpeaking) {
                                  tts.stop();
                                } else {
                                  tts.speak(msg.text, msg.id);
                                }
                              }}
                              aria-label={isThisMsgSpeaking ? 'Stop audio playback' : 'Listen to response'}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold transition-colors cursor-pointer ${
                                isThisMsgSpeaking
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                  : 'bg-white border-[#e5ebe6] text-[#2D6A4F] hover:bg-[#E8F5E9]'
                              }`}
                            >
                              {isThisMsgSpeaking ? (
                                <>
                                  <VolumeX className="w-3 h-3" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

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

                {chatError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-2 animate-fadeIn"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{chatError}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {failedTextMessage && (
                        <button
                          type="button"
                          onClick={() => void handleSendMessage(failedTextMessage)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setChatError(null);
                          setFailedTextMessage(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 cursor-pointer"
                      >
                        Dismiss
                      </button>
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
                  className="px-5 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs sm:text-sm shadow-xs btn-press flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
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
                  <span>Complete Check-In & View Final Ranking</span>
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

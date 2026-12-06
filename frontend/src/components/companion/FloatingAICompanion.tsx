import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  User,
  Send,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Lightbulb,
  X,
  RotateCcw,
  MessageSquareHeart,
  Sprout
} from 'lucide-react';
import {
  resolveUserId,
  saveConversationMessage,
  getStoredUserMessages,
  runUnifiedEmotionalAnalysis,
  clearUserConversationHistory
} from '../../services/unifiedAnalysisService';
import { classifyEmotionText } from '../../services/emotionModelService';
import { sendCompanionMessage } from '../../services/geminiCompanionService';
import { getUserPreferences } from '../../services/sanctuaryDbService';
import type { AuthUser } from '../../types/assessment';

interface ChatMessage {
  id: string;
  sender: 'user' | 'gemini';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
  scrubbed?: boolean;
}

interface FloatingAICompanionProps {
  user: AuthUser;
}

const STARTER_PROMPTS = [
  "I'm feeling anxious about an upcoming deadline.",
  'Suggest a quick 2-minute grounding exercise.',
  'I feel emotionally exhausted today.',
  'How do I calm racing thoughts at night?'
];

function createWelcomeMessage(userName: string): ChatMessage {
  const firstName = userName ? userName.split(' ')[0] : 'Friend';
  return {
    id: 'init_welcome',
    sender: 'gemini',
    text: `Hello ${firstName}! I'm MindMitra, your compassionate AI companion. How are you feeling right now?`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    suggestedActions: [
      'I feel overwhelmed with work',
      'Help me calm my anxious mind',
      'I want to practice mindfulness'
    ]
  };
}

export const FloatingAICompanion: React.FC<FloatingAICompanionProps> = ({ user }) => {
  const userId = resolveUserId(user);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(user.name)
  ]);
  const [inputMsg, setInputMsg] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<number>(0);

  const nextId = (prefix: string) => {
    counterRef.current += 1;
    return `${prefix}_${counterRef.current}`;
  };

  // Load saved companion conversation from Supabase whenever modal opens or user changes
  useEffect(() => {
    if (!isOpen || !userId) return;
    let cancelled = false;

    const loadHistory = async () => {
      try {
        const stored = await getStoredUserMessages(userId);
        if (cancelled) return;

        const companionHistory = stored.allMessages.filter(
          (m) => m.source === 'gemini_companion'
        );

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
        } else {
          setMessages([createWelcomeMessage(user.name)]);
        }
      } catch (err) {
        console.warn('Error loading companion chat history:', err);
      }
    };

    void loadHistory();

    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, user.name]);

  // Close modal with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isTyping]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputMsg).trim();
    if (!text || isTyping) return;

    const userMessage: ChatMessage = {
      id: nextId('user'),
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
      // Model still warming up
    }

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
      console.warn('Error saving companion message:', err);
    }

    let botText = '';
    let suggestedActions = [
      'Try a 2-minute Guided Breathing session',
      'Notice 5 things around you',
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
        'Thank you for sharing that with me. Taking a gentle breath right now can give your mind some breathing room. How does your body feel in this moment?';
    }

    const geminiMsg: ChatMessage = {
      id: nextId('gemini'),
      sender: 'gemini',
      text: botText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      suggestedActions,
      scrubbed: isScrubbed
    };

    setMessages((prev) => [...prev, geminiMsg]);
    setIsTyping(false);

    try {
      await saveConversationMessage({
        userId,
        source: 'gemini_companion',
        role: 'assistant',
        content: botText
      });
      await runUnifiedEmotionalAnalysis({ userId });
    } catch {
      // Non-blocking sync
    }
  };

  const handleResetChat = async () => {
    if (window.confirm('Clear your companion chat history and start fresh?')) {
      await clearUserConversationHistory(userId);
      setMessages([createWelcomeMessage(user.name)]);
    }
  };

  return (
    <>
      {/* Floating Circle AI Companion Button across the entire website */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Open MindMitra AI Companion"
        title="Chat with MindMitra AI Companion"
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-[#2D6A4F] hover:bg-[#1B4332] text-white shadow-xl shadow-emerald-950/25 border-2 border-emerald-200/50 flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer group"
      >
        <MessageSquareHeart className="w-6 h-6 text-emerald-50 group-hover:scale-110 transition-transform" />
        <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#2D6A4F] animate-pulse" />
      </button>

      {/* Centered Mobile-Structure Modal with Blurred Background */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="MindMitra AI Companion"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fadeIn"
        >
          {/* Mobile Phone Layout Container */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] h-[min(680px,88vh)] rounded-[2.25rem] bg-white border-[3px] border-[#d8e8dc] shadow-2xl shadow-emerald-950/30 flex flex-col overflow-hidden relative"
          >
            {/* Mobile Top Notch & App Header */}
            <div className="bg-gradient-to-r from-[#1B4332] to-[#2D6A4F] text-white px-4 pt-3 pb-3.5 shrink-0">
              {/* Subtle mobile speaker pill */}
              <div className="w-12 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Sprout className="w-5 h-5 text-emerald-100" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold tracking-tight leading-none truncate font-serif">
                      MindMitra AI
                    </h2>
                    <p className="text-[10px] text-emerald-100/90 mt-1 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                      <span>Empathetic Companion</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleResetChat()}
                    title="Reset chat history"
                    aria-label="Reset chat history"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-emerald-100 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close"
                    aria-label="Close AI Companion"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </div>

            {/* Privacy Sub-bar */}
            <div className="px-4 py-1.5 bg-[#E8F5E9] border-b border-[#d8e8dc] flex items-center justify-between text-[10px] text-[#2D6A4F] font-semibold shrink-0">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Private & Encrypted</span>
              </span>
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Compassionate Guide</span>
              </span>
            </div>

            {/* Mobile Chat Feed */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#fafcfb]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2 ${
                    msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                      msg.sender === 'user'
                        ? 'bg-[#2D6A4F] text-white'
                        : 'bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332]'
                    }`}
                  >
                    {msg.sender === 'user' ? (
                      <User className="w-3.5 h-3.5" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div className="space-y-1 max-w-[80%]">
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-[#2D6A4F] text-white rounded-tr-xs shadow-xs'
                          : 'bg-white border border-[#e5ebe6] text-slate-800 rounded-tl-xs shadow-2xs'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>

                    {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {msg.suggestedActions.map((action, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void handleSendMessage(action)}
                            className="px-2 py-1 rounded-lg bg-white hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#2D6A4F] text-[10px] font-semibold transition-colors cursor-pointer text-left"
                          >
                            {action}
                          </button>
                        ))}
                      </div>
                    )}

                    <div
                      className={`text-[9px] text-slate-400 flex items-center gap-1 ${
                        msg.sender === 'user' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {msg.scrubbed && (
                        <span className="text-[#2D6A4F] font-semibold">• Confidential</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className="flex gap-2 mr-auto">
                  <div className="w-7 h-7 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-tl-xs bg-white border border-[#e5ebe6] text-slate-600 text-xs flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 animate-spin text-[#2D6A4F]" />
                    <span>Thinking...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Horizontal Starter Prompts */}
            <div className="px-3 py-2 bg-white border-t border-[#e5ebe6] overflow-x-auto flex items-center gap-1.5 shrink-0">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              {STARTER_PROMPTS.map((prompt, idx) => (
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

            {/* Mobile Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
              className="p-3 bg-white border-t border-[#e5ebe6] flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Type your message..."
                className="flex-1 px-4 py-2.5 rounded-full bg-[#f4f7f5] border border-[#e5ebe6] text-slate-800 text-xs focus:outline-none focus:border-[#2D6A4F] focus:bg-white transition-all placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!inputMsg.trim() || isTyping}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-[#2D6A4F] hover:bg-[#1B4332] text-white flex items-center justify-center shadow-sm transition-all disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

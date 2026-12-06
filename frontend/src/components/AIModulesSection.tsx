import React, { useState, useEffect } from 'react';
import {
  BrainCircuit,
  Sparkles,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Award,
  ShieldCheck
} from 'lucide-react';
import {
  analyzeCompleteConversationViaBackend,
  analyzeSingleChatMessageViaBackend,
  getBackendModelStatus,
  type ConversationAnalysisResult
} from '../services/emotionalAnalysisApi';
import { getStoredUserMessages, resolveUserId } from '../services/unifiedAnalysisService';

interface AIModulesSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  onOpenChatbotAnalysis?: () => void;
  onOpenFinalRanking?: () => void;
}

const SAMPLE_PROMPTS = [
  'I feel quite overwhelmed with my workload today, but I am trying to stay hopeful.',
  'I had a peaceful conversation with a friend and felt calm afterwards.',
  'I feel pressure about upcoming deadlines and trouble sleeping.'
];

export const AIModulesSection: React.FC<AIModulesSectionProps> = ({
  user,
  onOpenChatbotAnalysis,
  onOpenFinalRanking
}) => {
  const userId = resolveUserId(user);

  const [modelReady, setModelReady] = useState<{ loaded: boolean; name: string }>({
    loaded: false,
    name: 'Backend Emotion Engine'
  });
  const [inputText, setInputText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [latestMessageResult, setLatestMessageResult] = useState<Record<string, any> | null>(null);
  const [convAnalysis, setConvAnalysis] = useState<ConversationAnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Voice Input
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getBackendModelStatus()
      .then((res) => {
        if (!cancelled) {
          setModelReady({ loaded: res.loaded, name: res.model_identifier });
        }
      })
      .catch(() => {
        // Backend status check non-fatal
      });

    if (userId) {
      void getStoredUserMessages(userId)
        .then((bundle) => {
          if (!cancelled && bundle.latestConversationAnalysis) {
            setConvAnalysis(bundle.latestConversationAnalysis);
          }
        })
        .catch(() => {
          // Non-fatal
        });
    }

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (isListening || !SpeechRecognition) {
      setIsListening(false);
      if (!SpeechRecognition) {
        setVoiceNotice('Speech recognition is not supported in this browser.');
        setTimeout(() => setVoiceNotice(''), 3000);
      }
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice('Listening...');
      };
      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript) setInputText(transcript);
      };
      recognition.onerror = () => {
        setIsListening(false);
        setVoiceNotice('Microphone permission unavailable.');
        setTimeout(() => setVoiceNotice(''), 3000);
      };
      recognition.onend = () => {
        setIsListening(false);
        setVoiceNotice('Voice converted to text.');
        setTimeout(() => setVoiceNotice(''), 2500);
      };
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleAnalyze = async (textOverride?: string) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || isAnalyzing) return;

    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const msgRes = await analyzeSingleChatMessageViaBackend({
        text,
        source: 'emotion_classifier'
      });
      setLatestMessageResult(msgRes.analysis);

      const convRes = await analyzeCompleteConversationViaBackend(msgRes.conversation_id);
      if (convRes.analysis) {
        setConvAnalysis(convRes.analysis);
      }
      showToast('Reflection saved and emotional insights updated!');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reach emotional analysis service.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6 bg-white border border-[#e5ebe6] shadow-xs rounded-3xl p-6 sm:p-8">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 animate-fadeIn bg-[#1B4332] text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 border border-emerald-500/40">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#E8F5E9] text-[#2D6A4F] border border-[#d8e8dc]">
              <Sparkles className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-[#1B4332]">Quick Reflection & Emotion Check-In</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Reflect on how you feel right now for supportive emotional insights.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenChatbotAnalysis && (
            <button
              type="button"
              onClick={onOpenChatbotAnalysis}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f4f7f5] hover:bg-[#E8F5E9] border border-[#e5ebe6] text-xs font-bold text-[#1B4332] cursor-pointer transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#2D6A4F]" />
              <span>Chatbot Analysis</span>
            </button>
          )}
          {onOpenFinalRanking && (
            <button
              type="button"
              onClick={onOpenFinalRanking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Final Ranking</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form (7 cols) */}
        <div className="lg:col-span-7 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1B4332] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#2D6A4F]" />
              <span>Write or Speak a Reflection</span>
            </span>

            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isListening
                  ? 'bg-rose-100 text-rose-700 border border-rose-300'
                  : 'bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#2D6A4F] border border-[#d8e8dc]'
              }`}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isListening ? 'Stop' : 'Voice Input'}</span>
            </button>
          </div>

          {voiceNotice && (
            <div className="p-2.5 rounded-xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-xs flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#2D6A4F]" />
              <span>{voiceNotice}</span>
            </div>
          )}

          <textarea
            rows={4}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Share what's on your mind right now..."
            className="w-full p-3.5 rounded-xl bg-white border border-[#e5ebe6] text-slate-800 text-xs sm:text-sm focus:outline-none focus:border-[#2D6A4F] resize-none leading-relaxed"
          />

          <div className="space-y-1.5">
            <span className="text-[11px] text-slate-500 font-medium">Quick Prompts:</span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((prompt, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setInputText(prompt);
                    void handleAnalyze(prompt);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#E8F5E9] border border-slate-200 text-[11px] text-slate-700 hover:text-[#2D6A4F] transition-colors text-left cursor-pointer truncate max-w-full"
                >
                  "{prompt.slice(0, 44)}..."
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {modelReady.loaded ? 'Emotion Analysis Ready' : 'Warming up...'}
            </span>
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={isAnalyzing || !inputText.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <BrainCircuit className="w-4 h-4" />
                  <span>Analyze Feelings</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Result Summary (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] p-5 space-y-4">
          <h3 className="text-xs font-bold text-[#1B4332] border-b border-slate-200 pb-2.5">
            Latest Reflection & Conversation State
          </h3>

          {latestMessageResult ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-white border border-[#d8e8dc] space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Detected Primary Emotion
                </span>
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-[#1B4332]">
                    {latestMessageResult.primary_emotion}
                  </strong>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-xs font-bold">
                    {latestMessageResult.confidence_score}% ({latestMessageResult.raw_top_label})
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 pt-1">
                  {latestMessageResult.empathetic_insight}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Submit a reflection on the left to view your detected feelings immediately.
            </p>
          )}

          {convAnalysis && (
            <div className="p-3.5 rounded-2xl bg-white border border-[#e5ebe6] space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Conversation Trend ({convAnalysis.message_count_analyzed} messages)
              </span>
              <p className="text-xs font-bold text-[#1B4332]">
                {convAnalysis.dominant_emotions.join(', ')} • {convAnalysis.emotional_shifts.direction}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">{convAnalysis.summary}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AIModulesSection;

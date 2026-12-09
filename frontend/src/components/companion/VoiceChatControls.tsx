import React, { useState } from 'react';
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquare,
  Mic,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VoiceWaveform, type VoiceInteractionState } from './VoiceWaveform';

interface VoiceChatControlsProps {
  voiceState: VoiceInteractionState;
  isConversationActive: boolean;
  isSpeechRecognitionSupported: boolean;
  isSpeechSynthesisSupported: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  liveTranscript: string;
  lastUserTranscript: string;
  onStartConversation: () => void;
  onEndConversation: () => void;
  onToggleMute: () => void;
  onReplayLastReply: () => void;
  onSwitchToText: () => void;
  onRetryFailedTurn: () => void;
  canRetryFailedTurn: boolean;
  latestAssistantReply?: {
    text: string;
  } | null;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  onVoiceChange: (uri: string) => void;
  speechRate: number;
  onSpeechRateChange: (rate: number) => void;
  errorMessage: string | null;
  onDismissError: () => void;
}

const STATE_COPY: Record<
  VoiceInteractionState,
  { badge: string; headline: string; helper: string }
> = {
  idle: {
    badge: 'Voice Conversation Ready',
    headline: 'Tap Start Voice Conversation to talk naturally with MindMitra.',
    helper: 'No Send button needed — speak freely, pause when done, and MindMitra replies aloud.',
  },
  listening: {
    badge: 'Listening',
    headline: "I'm listening...",
    helper: 'Speak naturally — when you finish speaking, MindMitra responds automatically.',
  },
  processing: {
    badge: 'Thinking',
    headline: 'Let me think about that...',
    helper: 'Reflecting carefully on what you just shared.',
  },
  speaking: {
    badge: 'AI Speaking',
    headline: "I'm here with you.",
    helper: 'Listening resumes automatically as soon as MindMitra finishes speaking.',
  },
  reconnecting: {
    badge: 'Reconnecting Mic',
    headline: 'Preparing microphone for your next thought...',
    helper: 'Resuming hands-free listening.',
  },
  error: {
    badge: 'Voice Attention Needed',
    headline: 'Voice conversation hit an interruption.',
    helper: 'Retry below or switch seamlessly to Text Chat — your history stays intact.',
  },
};

export const VoiceChatControls: React.FC<VoiceChatControlsProps> = ({
  voiceState,
  isConversationActive,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  isMuted,
  isSpeaking,
  liveTranscript,
  lastUserTranscript,
  onStartConversation,
  onEndConversation,
  onToggleMute,
  onReplayLastReply,
  onSwitchToText,
  onRetryFailedTurn,
  canRetryFailedTurn,
  latestAssistantReply,
  voices,
  selectedVoiceURI,
  onVoiceChange,
  speechRate,
  onSpeechRateChange,
  errorMessage,
  onDismissError,
}) => {
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const copy = STATE_COPY[voiceState];

  return (
    <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#fafcfb] space-y-5">
      {/* Privacy & Voice Settings Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#E8F5E9]/70 border border-[#d8e8dc] rounded-2xl px-4 py-2.5 text-[11px] text-[#2D6A4F]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Private two-way voice conversation — your voice stays private, no raw audio is recorded, and reflections stay encrypted.
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowVoiceSettings((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#d8e8dc] text-[#1B4332] font-semibold hover:bg-[#f4f7f5] transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Voice Settings</span>
        </button>
      </div>

      {/* Collapsible Voice & Rate Settings */}
      {showVoiceSettings && (
        <div className="bg-white border border-[#e5ebe6] rounded-2xl p-4 shadow-2xs space-y-3 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#1B4332]">Companion Voice Preferences</p>
              <p className="text-[11px] text-slate-500">
                Select a voice and speaking pace for MindMitra spoken responses.
              </p>
            </div>
            {!isSpeechSynthesisSupported && (
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                Text-to-Speech unavailable in this browser
              </span>
            )}
          </div>

          {isSpeechSynthesisSupported && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">Voice</span>
                <select
                  value={selectedVoiceURI}
                  onChange={(e) => onVoiceChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] text-xs text-slate-800 focus:outline-none focus:border-[#2D6A4F]"
                >
                  {voices.length === 0 ? (
                    <option value="">System Default Voice</option>
                  ) : (
                    voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))
                  )}
                </select>
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span>Speech Pace</span>
                  <span className="text-[#2D6A4F]">{speechRate.toFixed(2)}x</span>
                </div>
                <div className="flex items-center gap-2">
                  {[
                    { label: 'Calm', value: 0.85 },
                    { label: 'Balanced', value: 0.95 },
                    { label: 'Clear', value: 1.1 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onSpeechRateChange(preset.value)}
                      className={`flex-1 py-2 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                        Math.abs(speechRate - preset.value) < 0.04
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-[#f8faf8] text-slate-700 border-[#e5ebe6] hover:bg-[#E8F5E9]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unsupported Browser Fallback */}
      {!isSpeechRecognitionSupported && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Continuous Voice Conversation is not supported in this browser</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Please use Chrome or Edge for live two-way speech recognition, or switch back to Text Chat to type seamlessly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSwitchToText}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Switch to Text Chat</span>
          </button>
        </div>
      )}

      {/* Explicit Error & Retry Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn"
        >
          <div className="flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {canRetryFailedTurn && (
              <button
                type="button"
                onClick={onRetryFailedTurn}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2D6A4F] text-white text-[11px] font-semibold hover:bg-[#1B4332] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onSwitchToText}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#d8e8dc] text-[#2D6A4F] text-[11px] font-semibold hover:bg-[#E8F5E9] cursor-pointer"
            >
              <MessageSquare className="w-3 h-3" />
              <span>Switch to Text Chat</span>
            </button>
          </div>
        </div>
      )}

      {/* Centered Two-Way Conversation Stage */}
      <div className="bg-white border border-[#e5ebe6] rounded-3xl p-6 sm:p-8 shadow-xs text-center space-y-5">
        {/* Live State Indicator Pill */}
        <span
          className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-bold border ${
            voiceState === 'listening'
              ? 'bg-emerald-50 border-emerald-200 text-[#2D6A4F]'
              : voiceState === 'speaking'
              ? 'bg-[#E8F5E9] border-[#cde0d3] text-[#1B4332]'
              : voiceState === 'processing' || voiceState === 'reconnecting'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : voiceState === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-[#f4f7f5] border-[#e5ebe6] text-[#557B69]'
          }`}
        >
          {(voiceState === 'listening' || voiceState === 'speaking') && (
            <span className="w-2 h-2 rounded-full bg-[#2D6A4F] animate-pulse" />
          )}
          {(voiceState === 'processing' || voiceState === 'reconnecting') && (
            <RefreshCw className="w-3 h-3 animate-spin" />
          )}
          <span>{copy.badge}</span>
        </span>

        {/* Center Voice Orb */}
        <div className="flex justify-center py-1">
          <div className="relative flex items-center justify-center">
            {voiceState === 'listening' && (
              <span className="absolute w-28 h-28 rounded-full bg-[#2D6A4F]/15 animate-ping" />
            )}
            {voiceState === 'speaking' && (
              <span className="absolute w-28 h-28 rounded-full bg-[#1B4332]/15 animate-pulse" />
            )}

            <button
              type="button"
              disabled={!isSpeechRecognitionSupported}
              onClick={() => {
                if (isConversationActive) {
                  onEndConversation();
                } else {
                  onStartConversation();
                }
              }}
              aria-label={isConversationActive ? 'End voice conversation' : 'Start voice conversation'}
              className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                voiceState === 'listening'
                  ? 'bg-[#2D6A4F] hover:bg-[#1B4332] text-white shadow-emerald-950/20 scale-105'
                  : voiceState === 'processing' || voiceState === 'reconnecting'
                  ? 'bg-[#557B69] text-white'
                  : voiceState === 'speaking'
                  ? 'bg-[#1B4332] text-emerald-100 scale-105'
                  : 'bg-[#2D6A4F] hover:bg-[#1B4332] text-white shadow-emerald-950/20 hover:scale-105 active:scale-95'
              }`}
            >
              {voiceState === 'processing' || voiceState === 'reconnecting' ? (
                <Loader2 className="w-9 h-9 animate-spin" />
              ) : voiceState === 'speaking' ? (
                <Volume2 className="w-9 h-9" />
              ) : (
                <Mic className="w-9 h-9" />
              )}
            </button>
          </div>
        </div>

        <VoiceWaveform state={voiceState} />

        <div className="space-y-1 max-w-lg mx-auto">
          <h3 className="text-base sm:text-lg font-bold text-[#1B4332] font-serif">
            {copy.headline}
          </h3>
          <p className="text-xs text-[#557B69]">{copy.helper}</p>
        </div>

        {/* Live Recognized Speech Readout */}
        {(liveTranscript || lastUserTranscript) && (
          <div className="max-w-lg mx-auto rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] px-4 py-3 text-left">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#557B69] mb-1">
              {liveTranscript ? 'Listening Now' : 'Your Last Message'}
            </p>
            <p className="text-xs sm:text-sm text-slate-800">
              {liveTranscript ? (
                <span className="italic text-[#1B4332]">&ldquo;{liveTranscript}&rdquo;</span>
              ) : (
                <span>&ldquo;{lastUserTranscript}&rdquo;</span>
              )}
            </p>
          </div>
        )}

        {/* Primary Conversation Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {!isConversationActive ? (
            <button
              type="button"
              disabled={!isSpeechRecognitionSupported}
              onClick={onStartConversation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Mic className="w-4 h-4" />
              <span>Start Voice Conversation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onEndConversation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Voice Conversation</span>
            </button>
          )}

          {isSpeechSynthesisSupported && (
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                isMuted
                  ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-[#e5ebe6] text-slate-700 hover:bg-[#f4f7f5]'
              }`}
            >
              {isMuted ? (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span>Unmute Spoken Replies</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-[#2D6A4F]" />
                  <span>Mute Spoken Replies</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onSwitchToText}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#f4f7f5] hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#2D6A4F] text-xs font-bold transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Switch to Text Chat</span>
          </button>
        </div>
      </div>

      {/* Latest Gemini Spoken Response Card */}
      {latestAssistantReply && (
        <div className="bg-white border border-[#d8e8dc] rounded-3xl p-4 sm:p-5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-[#1B4332] text-emerald-100 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-[#1B4332]">MindMitra Latest Response</span>
            </div>

            {isSpeechSynthesisSupported && !isMuted && (
              <button
                type="button"
                onClick={onReplayLastReply}
                disabled={isSpeaking || voiceState === 'processing'}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E8F5E9] hover:bg-[#d8e8dc] border border-[#cde0d3] text-[#2D6A4F] text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isSpeaking ? 'Speaking...' : 'Replay'}</span>
              </button>
            )}
          </div>

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {latestAssistantReply.text}
          </p>
        </div>
      )}
    </div>
  );
};

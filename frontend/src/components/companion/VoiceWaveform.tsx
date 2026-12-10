import React from 'react';
import type { VoiceConversationState } from '../../hooks/useVoiceConversation';

export type VoiceInteractionState = VoiceConversationState;

interface VoiceWaveformProps {
  state: VoiceInteractionState;
}

const BAR_HEIGHTS = [16, 26, 38, 22, 46, 34, 52, 36, 52, 34, 46, 22, 38, 26, 16];

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({ state }) => {
  const isAnimated = state === 'listening' || state === 'speaking';
  const isTransitioning = state === 'processing' || state === 'reconnecting';

  return (
    <div
      aria-hidden="true"
      className={`relative flex items-center justify-center gap-1.5 h-14 px-5 rounded-full transition-all duration-300 ${
        isAnimated
          ? 'bg-emerald-50/80 border border-emerald-200/70 shadow-sm'
          : isTransitioning
            ? 'bg-amber-50/50 border border-amber-200/60'
            : ''
      }`}
    >
      {BAR_HEIGHTS.map((heightPx, idx) => {
        const barColor =
          state === 'error'
            ? 'bg-rose-300'
            : state === 'speaking'
              ? 'bg-gradient-to-t from-[#1B4332] to-teal-500'
              : state === 'listening'
                ? 'bg-gradient-to-t from-[#2D6A4F] to-emerald-400'
                : isTransitioning
                  ? 'bg-amber-400/80'
                  : 'bg-[#cde0d3]';

        return (
          <span
            key={idx}
            className={`w-1.5 rounded-full transition-all duration-300 ${barColor} ${
              isAnimated
                ? 'animate-voice-bar'
                : isTransitioning
                  ? 'animate-pulse'
                  : ''
            }`}
            style={{
              height: `${isAnimated ? heightPx : isTransitioning ? Math.round(heightPx * 0.6) : 12}px`,
              animationDelay: isAnimated ? `${(idx % 6) * 110}ms` : undefined,
            }}
          />
        );
      })}
    </div>
  );
};

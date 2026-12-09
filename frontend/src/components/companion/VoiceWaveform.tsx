import React from 'react';
import type { VoiceConversationState } from '../../hooks/useVoiceConversation';

export type VoiceInteractionState = VoiceConversationState;

interface VoiceWaveformProps {
  state: VoiceInteractionState;
}

const BAR_HEIGHTS = [16, 28, 38, 24, 44, 32, 48, 30, 42, 22, 34, 20];

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({ state }) => {
  const isAnimated = state === 'listening' || state === 'speaking';
  const isTransitioning = state === 'processing' || state === 'reconnecting';

  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-1.5 h-12 px-4">
      {BAR_HEIGHTS.map((heightPx, idx) => {
        const barColor =
          state === 'error'
            ? 'bg-rose-300'
            : state === 'speaking'
            ? 'bg-[#1B4332]'
            : state === 'listening'
            ? 'bg-[#2D6A4F]'
            : isTransitioning
            ? 'bg-emerald-500/70'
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
              height: `${isAnimated ? heightPx : isTransitioning ? Math.round(heightPx * 0.65) : 12}px`,
              animationDelay: isAnimated ? `${(idx % 5) * 130}ms` : undefined,
            }}
          />
        );
      })}
    </div>
  );
};

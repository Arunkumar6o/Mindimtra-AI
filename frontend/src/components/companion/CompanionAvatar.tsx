import React from 'react';
import { Sprout, Mic, Volume2 } from 'lucide-react';

export type CompanionVisualState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface CompanionAvatarProps {
  state: CompanionVisualState;
  size?: 'sm' | 'md';
}

/**
 * Calm, botanical AI avatar communicating companion state through layered halo rings.
 */
export const CompanionAvatar: React.FC<CompanionAvatarProps> = ({
  state,
  size = 'sm'
}) => {
  const dims = size === 'md' ? 'w-12 h-12 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const iconDims = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';

  const coreStyle =
    state === 'listening'
      ? 'bg-gradient-to-br from-[#2D6A4F] to-[#40916C] ring-2 ring-emerald-400/75 shadow-md shadow-emerald-600/25'
      : state === 'thinking'
        ? 'bg-gradient-to-br from-[#1B4332] to-[#2D6A4F] ring-2 ring-amber-300/80 shadow-md shadow-amber-500/15'
        : state === 'speaking'
          ? 'bg-gradient-to-br from-[#1B4332] to-[#00695C] ring-2 ring-teal-300/90 shadow-lg shadow-emerald-600/30'
          : 'bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] shadow-xs';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {(state === 'listening' || state === 'speaking') && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-2xl animate-ping opacity-30 ${
            state === 'speaking' ? 'bg-teal-400' : 'bg-emerald-400'
          }`}
        />
      )}

      <div
        className={`relative flex items-center justify-center text-white transition-all duration-300 ${dims} ${coreStyle}`}
        aria-label={`AI Companion is ${state}`}
      >
        {state === 'speaking' ? (
          <Volume2 className={`${iconDims} text-emerald-100 animate-pulse`} />
        ) : state === 'listening' ? (
          <Mic className={`${iconDims} text-emerald-100 animate-pulse`} />
        ) : state === 'thinking' ? (
          <div className="flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-200 animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-200 animate-bounce" style={{ animationDelay: '140ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-200 animate-bounce" style={{ animationDelay: '280ms' }} />
          </div>
        ) : (
          <Sprout className={`${iconDims} text-emerald-100 transition-transform duration-500 group-hover:scale-110`} />
        )}

        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white transition-colors ${
            state === 'listening'
              ? 'bg-emerald-400'
              : state === 'thinking'
                ? 'bg-amber-400'
                : state === 'speaking'
                  ? 'bg-teal-400'
                  : 'bg-emerald-500/80'
          }`}
        />
      </div>
    </div>
  );
};

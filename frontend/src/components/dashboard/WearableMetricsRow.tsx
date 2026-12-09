import React, { useEffect, useState } from 'react';
import {
  Activity,
  Footprints,
  HeartPulse,
  Sparkles,
  Watch,
  X
} from 'lucide-react';

type WatchTriggerMetric = 'heart-rate' | 'steps';

export const WearableMetricsRow: React.FC = () => {
  const [watchModalMetric, setWatchModalMetric] = useState<WatchTriggerMetric | null>(null);

  useEffect(() => {
    if (!watchModalMetric) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWatchModalMetric(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [watchModalMetric]);

  return (
    <>
      <section aria-label="Wearable Wellness Metrics" className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Heart Rate Card (7/12 width ratio, sleek shorter profile, soft warm-rose pastel) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setWatchModalMetric('heart-rate')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setWatchModalMetric('heart-rate');
            }
          }}
          className="md:col-span-7 relative overflow-hidden bg-gradient-to-r from-[#FFF5F2] via-[#FFF9F7] to-[#FFE8E5]/70 rounded-3xl px-5 py-4 min-h-[126px] border border-[#f2d4cc] shadow-xs card-interactive flex flex-col justify-between gap-3 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-[#9F1239]/30"
        >
          {/* Subtle decorative pulse line */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 48"
            className="pointer-events-none absolute right-4 top-2 w-32 h-10 text-[#9F1239]/12"
            fill="none"
          >
            <path
              d="M2 28 H40 L52 10 L66 40 L80 18 L92 32 L106 28 H178"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#9F1239]/10 text-[#9F1239] flex items-center justify-center shrink-0">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#6D1B2D]">Heart Rate</h3>
                <p className="text-[11px] text-[#8A4A57]">Resting &amp; daily pulse</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/85 border border-[#f0c7bd] text-[10px] font-bold text-[#881337] shrink-0">
              <Watch className="w-3 h-3" />
              <span>Not Connected</span>
            </span>
          </div>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#4C0519] tracking-tight">--</span>
              <span className="text-[11px] font-bold text-[#9F1239] uppercase">BPM</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWatchModalMetric('heart-rate');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-[#9F1239] text-[#9F1239] hover:text-white border border-[#f0c7bd] text-xs font-bold btn-press cursor-pointer shrink-0 transition-colors"
            >
              <Watch className="w-3.5 h-3.5" />
              <span>Connect to Watch</span>
            </button>
          </div>
        </div>

        {/* Steps Walked Card (5/12 complementary width ratio, soft sage-sky pastel) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setWatchModalMetric('steps')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setWatchModalMetric('steps');
            }
          }}
          className="md:col-span-5 relative overflow-hidden bg-gradient-to-r from-[#EEF7F2] via-[#F4FAF7] to-[#E3F2FD]/75 rounded-3xl px-5 py-4 min-h-[126px] border border-[#cfe3d8] shadow-xs card-interactive flex flex-col justify-between gap-3 cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/35"
        >
          {/* Subtle decorative stride dots */}
          <svg
            aria-hidden="true"
            viewBox="0 0 120 40"
            className="pointer-events-none absolute right-3 top-2 w-24 h-8 text-[#2D6A4F]/12"
            fill="currentColor"
          >
            <circle cx="16" cy="24" r="4" />
            <circle cx="38" cy="14" r="4.5" />
            <circle cx="62" cy="24" r="4" />
            <circle cx="86" cy="14" r="5" />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F]/12 text-[#2D6A4F] flex items-center justify-center shrink-0">
                <Footprints className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#1B4332] truncate">Steps Walked</h3>
                <p className="text-[11px] text-[#4D7261] truncate">Daily mindful movement</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/85 border border-[#cde0d3] text-[10px] font-bold text-[#2D6A4F] shrink-0">
              <Watch className="w-3 h-3" />
              <span>Not Connected</span>
            </span>
          </div>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#1B4332] tracking-tight">--</span>
              <span className="text-[11px] font-bold text-[#2D6A4F] uppercase">steps</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWatchModalMetric('steps');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-[#2D6A4F] text-[#1B4332] hover:text-white border border-[#cde0d3] text-xs font-bold btn-press cursor-pointer shrink-0 transition-colors"
            >
              <Watch className="w-3.5 h-3.5" />
              <span>Connect to Watch</span>
            </button>
          </div>
        </div>
      </section>

      {/* Popping "Connect to Watch" Modal */}
      {watchModalMetric && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-watch-title"
          onClick={() => setWatchModalMetric(null)}
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full border border-[#d8e8dc] shadow-2xl space-y-5 animate-scaleIn text-center"
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWatchModalMetric(null)}
                aria-label="Close Connect to Watch popup"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 btn-press cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-16 h-16 rounded-2xl bg-[#E8F5E9] border border-[#cde0d3] text-[#2D6A4F] flex items-center justify-center mx-auto shadow-xs -mt-2">
              <Watch className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f4f7f5] border border-[#e5ebe6] text-[11px] font-bold text-[#2D6A4F]">
                <Activity className="w-3.5 h-3.5" />
                <span>
                  {watchModalMetric === 'heart-rate' ? 'Heart Rate Sync' : 'Steps Walked Sync'}
                </span>
              </span>

              <h3 id="connect-watch-title" className="text-xl font-bold text-[#1B4332] font-serif">
                Connect to Watch
              </h3>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Pair your smartwatch to view live{' '}
                <strong>
                  {watchModalMetric === 'heart-rate' ? 'Heart Rate (BPM)' : 'Steps Walked'}
                </strong>{' '}
                alongside your daily wellness check-ins. Direct wearable integration is coming soon for Apple Watch, Wear OS, Fitbit, and Garmin.
              </p>
            </div>

            <div className="bg-[#f8faf8] border border-[#e5ebe6] rounded-2xl p-3.5 text-[11px] text-[#557B69] flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2D6A4F] shrink-0" />
              <span>Your health metrics will remain private and user-controlled.</span>
            </div>

            <button
              type="button"
              onClick={() => setWatchModalMetric(null)}
              className="w-full py-3 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs sm:text-sm font-bold shadow-xs btn-press cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

import React from 'react';
import { ArrowRight, Leaf } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface HeroBannerProps {
  userName?: string;
  onOpenMoodCheckIn?: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  userName = 'Friend',
  onOpenMoodCheckIn
}) => {
  const { t } = useLanguage();

  const currentHour = new Date().getHours();
  const greetingText =
    currentHour < 12
      ? t('good_morning', 'Good Morning')
      : currentHour < 17
        ? t('good_afternoon', 'Good Afternoon')
        : t('good_evening', 'Good Evening');

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#e3efe4] via-[#edf5ee] to-[#faedd9] border border-[#d8e8dc] p-7 sm:p-9 shadow-xs transition-all">
      {/* Decorative Scenic Hills SVG Illustration Background */}
      <div className="absolute right-0 bottom-0 top-0 w-full md:w-1/2 pointer-events-none opacity-35 md:opacity-85 overflow-hidden flex items-end justify-end animate-float-slow">
        <svg viewBox="0 0 500 250" className="w-full h-full object-cover">
          <circle cx="360" cy="110" r="45" fill="#FDE68A" opacity="0.85" />
          <path d="M150,250 Q280,110 500,250 Z" fill="#A7F3D0" opacity="0.4" />
          <path d="M0,250 Q180,130 420,250 Z" fill="#6EE7B7" opacity="0.5" />
          <path d="M220,250 Q350,140 500,220 L500,250 Z" fill="#2D6A4F" opacity="0.75" />
          <path d="M80,250 Q220,160 450,250 Z" fill="#1B4332" opacity="0.9" />
          <polygon points="410,250 425,190 440,250" fill="#081C15" />
          <polygon points="430,250 442,175 454,250" fill="#1B4332" />
          <polygon points="450,250 465,185 480,250" fill="#2D6A4F" />
        </svg>
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 max-w-xl space-y-4">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#1B4332] tracking-tight flex items-center gap-2.5 flex-wrap">
            <span>
              {greetingText}, {userName}
            </span>
            <Leaf className="w-6 h-6 text-[#40916C] shrink-0" />
          </h1>

          <p className="text-sm text-slate-700 font-medium leading-relaxed max-w-lg">
            {t(
              'wellbeing_matters',
              "Your mental wellbeing matters. Take a deep breath — you're doing better than you think."
            )}
          </p>
        </div>

        {/* Interactive Feeling Check-in CTA Button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={onOpenMoodCheckIn}
            className="inline-flex items-center gap-3 px-6 py-3 rounded-full bg-[#1B4332] hover:bg-[#2D6A4F] text-white font-semibold text-xs sm:text-sm shadow-md shadow-emerald-950/20 hover:shadow-lg transition-all transform hover:-translate-y-0.5 cursor-pointer"
          >
            <span>{t('feeling_today', 'How are you feeling today?')}</span>
            <ArrowRight className="w-4 h-4 text-emerald-200" />
          </button>
        </div>
      </div>
    </div>
  );
};

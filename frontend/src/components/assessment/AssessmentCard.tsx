import React from 'react';
import { Check } from 'lucide-react';

interface QuestionHeaderProps {
  number: string;
  title: string;
  subtitle?: string;
}

export const QuestionHeader: React.FC<QuestionHeaderProps> = ({
  number,
  title,
  subtitle
}) => (
  <div className="flex items-start justify-between gap-3">
    <div className="space-y-0.5">
      <h3 className="text-base sm:text-lg font-bold text-[#1B4332] leading-snug">
        {title}
      </h3>
      {subtitle && (
        <p className="text-xs text-[#557B69] leading-relaxed">{subtitle}</p>
      )}
    </div>
    <span className="w-7 h-7 rounded-full bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold flex items-center justify-center shrink-0">
      {number}
    </span>
  </div>
);

interface SelectableOptionCardProps {
  label: string;
  description?: string;
  icon?: React.ReactNode;
  selected: boolean;
  onSelect: () => void;
  compact?: boolean;
}

export const SelectableOptionCard: React.FC<SelectableOptionCardProps> = ({
  label,
  description,
  icon,
  selected,
  onSelect,
  compact = false
}) => (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    className={`group relative w-full text-left rounded-2xl border transition-all duration-200 cursor-pointer flex ${
      compact ? 'p-3.5 items-center gap-3' : 'p-4 flex-col items-center justify-center text-center gap-2 min-h-[96px]'
    } ${
      selected
        ? 'bg-[#f2f9f4] border-[#2D6A4F] ring-2 ring-[#2D6A4F]/15 shadow-xs'
        : 'bg-white border-[#e5ebe6] hover:border-[#2D6A4F]/50 hover:bg-[#f8faf8]'
    }`}
  >
    {/* Top-right selection checkmark badge */}
    {selected && (
      <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-md bg-[#2D6A4F] text-white flex items-center justify-center shadow-xs">
        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
      </span>
    )}

    {icon && (
      <span
        className={`inline-flex items-center justify-center rounded-xl transition-colors shrink-0 ${
          compact ? 'w-9 h-9' : 'w-10 h-10'
        } ${
          selected
            ? 'bg-[#D8F3DC] text-[#1B4332]'
            : 'bg-[#f4f7f5] text-[#2D6A4F] group-hover:bg-[#E8F5E9]'
        }`}
      >
        {icon}
      </span>
    )}

    <div className={compact ? 'pr-6 min-w-0' : 'space-y-0.5'}>
      <p
        className={`text-xs sm:text-sm font-semibold leading-snug ${
          selected ? 'text-[#1B4332]' : 'text-slate-700'
        }`}
      >
        {label}
      </p>
      {description && (
        <p className="text-[11px] text-[#557B69] leading-tight mt-0.5">
          {description}
        </p>
      )}
    </div>
  </button>
);

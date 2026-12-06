import React from 'react';

interface WellnessActivitiesSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  onNavigateHome?: () => void;
}

export const WellnessActivitiesSection: React.FC<WellnessActivitiesSectionProps> = () => {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 animate-fadeIn">
      <div className="bg-white border border-[#e5ebe6] rounded-3xl p-8 sm:p-12 max-w-xl w-full text-center shadow-xs">
        <p className="text-sm sm:text-base font-medium text-[#1B4332] leading-relaxed">
          we are working on this section making it personalised and freindly tasks according to the mental health
        </p>
      </div>
    </div>
  );
};

export default WellnessActivitiesSection;

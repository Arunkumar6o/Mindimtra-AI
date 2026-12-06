import React from 'react';
import {
  UserCheck,
  Briefcase,
  GraduationCap,
  Laptop,
  Clock,
  Calendar,
  Globe,
  Sun
} from 'lucide-react';
import { QuestionHeader, SelectableOptionCard } from './AssessmentCard';
import { LANGUAGES, useLanguage } from '../../context/LanguageContext';
import type { AuthUser, GeneralDetailsData } from '../../types/assessment';

interface GeneralDetailsStepProps {
  user: AuthUser;
  data: GeneralDetailsData;
  onChange: (updated: GeneralDetailsData) => void;
}

const AGE_RANGES = [
  { label: 'Under 18', description: 'Teen / Youth' },
  { label: '18–24', description: 'Young Adult' },
  { label: '25–34', description: 'Early Career' },
  { label: '35–44', description: 'Mid-Life' },
  { label: '45–54', description: 'Established' },
  { label: '55+', description: 'Senior' }
];

const OCCUPATION_ROLES = [
  { label: 'Student', description: 'School, college, or research', icon: <GraduationCap className="w-5 h-5" /> },
  { label: 'Working Professional', description: 'Full-time or part-time role', icon: <Briefcase className="w-5 h-5" /> },
  { label: 'Self-Employed / Freelancer', description: 'Independent or business', icon: <Laptop className="w-5 h-5" /> },
  { label: 'Caregiver / Homemaker', description: 'Supporting family or home', icon: <Sun className="w-5 h-5" /> },
  { label: 'Between Roles / Seeking', description: 'Transitioning or exploring', icon: <Clock className="w-5 h-5" /> },
  { label: 'Other', description: 'Retired or another path', icon: <UserCheck className="w-5 h-5" /> }
];

const DAILY_ROUTINES = [
  { label: 'Structured 9–5 Schedule', description: 'Consistent daytime hours', icon: <Calendar className="w-5 h-5" /> },
  { label: 'Academic / Class Timetable', description: 'Lectures & study blocks', icon: <GraduationCap className="w-5 h-5" /> },
  { label: 'Flexible / Remote Flow', description: 'Variable daily structure', icon: <Laptop className="w-5 h-5" /> },
  { label: 'Shift / Irregular Hours', description: 'Rotating or late schedule', icon: <Clock className="w-5 h-5" /> }
];

export const GeneralDetailsStep: React.FC<GeneralDetailsStepProps> = ({
  user,
  data,
  onChange
}) => {
  const { setLanguage } = useLanguage();

  const handleLanguageSelect = (code: string) => {
    setLanguage(code);
    onChange({ ...data, preferredLanguage: code });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Reused Profile Context Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#E8F5E9]/70 border border-[#d8e8dc]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#2D6A4F] text-white flex items-center justify-center text-xs font-bold shrink-0">
            {user.name ? user.name.charAt(0).toUpperCase() : 'M'}
          </div>
          <div>
            <p className="text-xs font-bold text-[#1B4332]">
              Welcome, {user.name}
            </p>
            <p className="text-[11px] text-[#557B69]">
              Your profile ({user.email}) is already linked — no need to re-enter basic details.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-[#2D6A4F] bg-white px-2.5 py-1 rounded-full border border-[#d8e8dc]">
          Step 1 of 5
        </span>
      </div>

      {/* 01: Age Range */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="01"
          title="Which age range best describes you?"
          subtitle="Helps us tailor tone and relatable wellness practices."
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {AGE_RANGES.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              selected={data.ageRange === item.label}
              onSelect={() => onChange({ ...data, ageRange: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 02: Occupation / Current Role */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="02"
          title="What is your primary occupation or current role?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OCCUPATION_ROLES.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              compact
              selected={data.occupationRole === item.label}
              onSelect={() => onChange({ ...data, occupationRole: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 03: Daily Routine */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="03"
          title="How is your typical daily routine structured?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {DAILY_ROUTINES.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              compact
              selected={data.dailyRoutine === item.label}
              onSelect={() => onChange({ ...data, dailyRoutine: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 04: Preferred Language (reuses LanguageContext & user_preferences languages) */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="04"
          title="Which language do you prefer for MindMitra?"
          subtitle="Pre-filled from your current selection and synced to your preferences."
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {LANGUAGES.map((lang) => (
            <SelectableOptionCard
              key={lang.code}
              label={lang.nativeName}
              description={lang.name}
              icon={<Globe className="w-4 h-4" />}
              compact
              selected={data.preferredLanguage === lang.code}
              onSelect={() => handleLanguageSelect(lang.code)}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

import React from 'react';
import {
  Smile,
  Meh,
  Frown,
  Moon,
  Activity,
  Dumbbell,
  Footprints,
  Sun,
  Coffee,
  Monitor,
  Apple,
  Clock
} from 'lucide-react';
import { QuestionHeader, SelectableOptionCard } from './AssessmentCard';
import type { PhysicalWellbeingData } from '../../types/assessment';

interface PhysicalWellbeingStepProps {
  data: PhysicalWellbeingData;
  onChange: (updated: PhysicalWellbeingData) => void;
}

const SLEEP_QUALITY_OPTIONS = [
  { label: 'Ideal', description: 'Restorative & deep', icon: <Smile className="w-5 h-5 text-[#2D6A4F]" /> },
  { label: 'Good', description: 'Mostly restful', icon: <Smile className="w-5 h-5 text-emerald-500" /> },
  { label: 'Acceptable', description: 'Fair, occasional wake-ups', icon: <Meh className="w-5 h-5 text-amber-500" /> },
  { label: 'Not enough', description: 'Light or fragmented', icon: <Frown className="w-5 h-5 text-orange-500" /> },
  { label: 'Critically low', description: 'Exhausted upon waking', icon: <Frown className="w-5 h-5 text-rose-500" /> },
  { label: 'Irregular sleep', description: 'Sleep hours fluctuate daily', icon: <Moon className="w-5 h-5 text-slate-600" /> }
];

const SLEEP_DURATION_OPTIONS = [
  { label: '7–9 hours', description: 'Recommended rest' },
  { label: '6–7 hours', description: 'Moderate rest' },
  { label: '5–6 hours', description: 'Short rest' },
  { label: 'Less than 5 hours', description: 'Very limited rest' },
  { label: 'More than 9 hours', description: 'Extended sleep' },
  { label: 'Varies daily', description: 'Unpredictable pattern' }
];

const PHYSICAL_ACTIVITY_OPTIONS = [
  { label: 'Daily (30+ mins)', description: 'Active every day', icon: <Dumbbell className="w-5 h-5" /> },
  { label: '3–4 times a week', description: 'Regular movement', icon: <Activity className="w-5 h-5" /> },
  { label: '1–2 times a week', description: 'Light exercise', icon: <Footprints className="w-5 h-5" /> },
  { label: 'Rarely / Sedentary', description: 'Mostly seated days', icon: <Clock className="w-5 h-5" /> }
];

const ROUTINE_CONSISTENCY_OPTIONS = [
  { label: 'Consistent sleep & meal times', description: 'Steady daily rhythm' },
  { label: 'Moderately structured', description: 'Mostly predictable' },
  { label: 'Often rushed or irregular', description: 'Skipped meals or late nights' },
  { label: 'Varies day by day', description: 'Low predictability' }
];

const LIFESTYLE_HABITS = [
  { label: 'Balanced meals & hydration', icon: <Apple className="w-4 h-4" /> },
  { label: 'Morning sunlight / outdoors', icon: <Sun className="w-4 h-4" /> },
  { label: 'Regular breaks during work', icon: <Clock className="w-4 h-4" /> },
  { label: 'High screen time before bed', icon: <Monitor className="w-4 h-4" /> },
  { label: 'Frequent caffeine / late energy drinks', icon: <Coffee className="w-4 h-4" /> },
  { label: 'Still building healthy habits', icon: <Activity className="w-4 h-4" /> }
];

export const PhysicalWellbeingStep: React.FC<PhysicalWellbeingStepProps> = ({
  data,
  onChange
}) => {
  const toggleHabit = (habit: string) => {
    const exists = data.lifestyleHabits.includes(habit);
    const updated = exists
      ? data.lifestyleHabits.filter((h) => h !== habit)
      : [...data.lifestyleHabits, habit];
    onChange({ ...data, lifestyleHabits: updated });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 01: Sleep Quality */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="01"
          title="How would you describe your sleep quality?"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {SLEEP_QUALITY_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              selected={data.sleepQuality === item.label}
              onSelect={() => onChange({ ...data, sleepQuality: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 02: Average Sleep Duration */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="02"
          title="What is your average sleep duration per night?"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {SLEEP_DURATION_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              selected={data.sleepDuration === item.label}
              onSelect={() => onChange({ ...data, sleepDuration: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 03: Physical Activity */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="03"
          title="How often do you engage in physical activity or movement?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PHYSICAL_ACTIVITY_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              compact
              selected={data.physicalActivity === item.label}
              onSelect={() => onChange({ ...data, physicalActivity: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 04: Daily Routine Consistency */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="04"
          title="How consistent is your day-to-day lifestyle routine?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ROUTINE_CONSISTENCY_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              compact
              selected={data.routineConsistency === item.label}
              onSelect={() => onChange({ ...data, routineConsistency: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 05: General Lifestyle Habits (Multi-select) */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="05"
          title="Which general lifestyle habits apply to you right now?"
          subtitle="Select all that apply."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {LIFESTYLE_HABITS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              icon={item.icon}
              compact
              selected={data.lifestyleHabits.includes(item.label)}
              onSelect={() => toggleHabit(item.label)}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

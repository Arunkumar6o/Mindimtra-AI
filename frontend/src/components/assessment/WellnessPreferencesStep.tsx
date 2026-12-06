import React from 'react';
import {
  Wind,
  Brain,
  BookOpen,
  Heart,
  Sparkles,
  Activity,
  Moon,
  Clock,
  Calendar,
  Target,
  MessageSquareHeart
} from 'lucide-react';
import { QuestionHeader, SelectableOptionCard } from './AssessmentCard';
import type { WellnessPreferencesData } from '../../types/assessment';

interface WellnessPreferencesStepProps {
  data: WellnessPreferencesData;
  onChange: (updated: WellnessPreferencesData) => void;
}

const WELLNESS_GOALS = [
  'Reduce daily stress & anxiety',
  'Improve sleep quality',
  'Build emotional resilience',
  'Develop a consistent self-care routine',
  'Increase mindfulness & inner calm',
  'Understand my mood patterns'
];

const PREFERRED_ACTIVITIES = [
  { id: 'meditation', label: 'Meditation', description: 'Guided calm & focus', icon: <Brain className="w-4 h-4" /> },
  { id: 'breathing', label: 'Breathing exercises', description: 'Quick nervous-system resets', icon: <Wind className="w-4 h-4" /> },
  { id: 'journaling', label: 'Journaling', description: 'Reflective writing prompts', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'gratitude', label: 'Gratitude exercises', description: 'Daily positive reframing', icon: <Heart className="w-4 h-4" /> },
  { id: 'mindfulness', label: 'Mindfulness', description: 'Present-moment grounding', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'physical_wellness', label: 'Physical wellness activities', description: 'Stretching & body relaxation', icon: <Activity className="w-4 h-4" /> },
  { id: 'sleep', label: 'Sleep improvement routines', description: 'Evening wind-down practices', icon: <Moon className="w-4 h-4" /> }
];

const DAILY_TIME_OPTIONS = [
  { label: '5 minutes', description: 'Micro check-ins' },
  { label: '10–15 minutes', description: 'Short daily sessions' },
  { label: '20–30 minutes', description: 'Balanced routine' },
  { label: '30+ minutes', description: 'Deep wellness practice' }
];

const FREQUENCY_OPTIONS = [
  { label: 'Daily', description: 'Every day habit' },
  { label: '3–4 times a week', description: 'Steady rhythm' },
  { label: 'Weekends / Flexible', description: 'When schedule allows' },
  { label: 'Whenever I feel stressed', description: 'As-needed support' }
];

const SUPPORT_METHODS = [
  { label: 'Guided self-help exercises', icon: <Sparkles className="w-4 h-4" /> },
  { label: 'Reflective AI companion chats', icon: <MessageSquareHeart className="w-4 h-4" /> },
  { label: 'Mood & habit tracking', icon: <Target className="w-4 h-4" /> },
  { label: 'Short breathing resets', icon: <Wind className="w-4 h-4" /> },
  { label: 'Calm educational resources', icon: <BookOpen className="w-4 h-4" /> }
];

export const WellnessPreferencesStep: React.FC<WellnessPreferencesStepProps> = ({
  data,
  onChange
}) => {
  const toggleArrayField = (
    field: 'wellnessGoals' | 'preferredActivities' | 'supportMethods',
    value: string
  ) => {
    const current = data[field];
    const updated = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    onChange({ ...data, [field]: updated });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 01: Personal Wellness Goals */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="01"
          title="What are your personal wellness goals?"
          subtitle="Select all that resonate with you."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {WELLNESS_GOALS.map((goal) => (
            <SelectableOptionCard
              key={goal}
              label={goal}
              icon={<Target className="w-4 h-4" />}
              compact
              selected={data.wellnessGoals.includes(goal)}
              onSelect={() => toggleArrayField('wellnessGoals', goal)}
            />
          ))}
        </div>
      </section>

      {/* 02: Preferred Activities */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="02"
          title="Which wellness activities interest you most?"
          subtitle="Choose as many as you like."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PREFERRED_ACTIVITIES.map((act) => (
            <SelectableOptionCard
              key={act.id}
              label={act.label}
              description={act.description}
              icon={act.icon}
              compact
              selected={data.preferredActivities.includes(act.id)}
              onSelect={() => toggleArrayField('preferredActivities', act.id)}
            />
          ))}
        </div>
      </section>

      {/* 03: Available Time per Day */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="03"
          title="How much time can you set aside each day?"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {DAILY_TIME_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={<Clock className="w-4 h-4" />}
              selected={data.dailyAvailableTime === item.label}
              onSelect={() => onChange({ ...data, dailyAvailableTime: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 04: Preferred Activity Frequency */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="04"
          title="How frequently would you like to practice?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FREQUENCY_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={<Calendar className="w-4 h-4" />}
              compact
              selected={data.preferredFrequency === item.label}
              onSelect={() => onChange({ ...data, preferredFrequency: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 05: Preferred Support Methods */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="05"
          title="How would you like MindMitra to support you?"
          subtitle="Select all that you find helpful."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SUPPORT_METHODS.map((method) => (
            <SelectableOptionCard
              key={method.label}
              label={method.label}
              icon={method.icon}
              compact
              selected={data.supportMethods.includes(method.label)}
              onSelect={() => toggleArrayField('supportMethods', method.label)}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

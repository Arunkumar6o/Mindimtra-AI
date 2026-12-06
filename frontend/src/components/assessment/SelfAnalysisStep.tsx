import React from 'react';
import {
  Activity,
  Brain,
  Users,
  HeartHandshake,
  Sparkles
} from 'lucide-react';
import { QuestionHeader, SelectableOptionCard } from './AssessmentCard';
import type { SelfAnalysisData } from '../../types/assessment';

interface SelfAnalysisStepProps {
  data: SelfAnalysisData;
  onChange: (updated: SelfAnalysisData) => void;
}

const STRESS_FREQUENCY_OPTIONS = [
  { label: 'Rarely', description: 'Feel calm most days' },
  { label: 'Occasionally', description: 'Stress comes and goes' },
  { label: 'Often', description: 'Most weeks feel demanding' },
  { label: 'Almost every day', description: 'Persistent daily pressure' }
];

const CONCENTRATION_OPTIONS = [
  { label: 'Not at all', description: 'I stay focused easily' },
  { label: 'Sometimes when tired', description: 'Occasional mental drift' },
  { label: 'Frequently distracted', description: 'Hard to stay on one task' },
  { label: 'Very hard to focus lately', description: 'Mind feels scattered' }
];

const SOCIAL_CONNECTION_OPTIONS = [
  { label: 'Well-connected & supported', description: 'People I trust around me', icon: <Users className="w-4 h-4" /> },
  { label: 'Connected with a few close people', description: 'Small, steady circle', icon: <HeartHandshake className="w-4 h-4" /> },
  { label: 'Somewhat isolated lately', description: 'Wish I talked to people more', icon: <Users className="w-4 h-4" /> },
  { label: 'Feeling disconnected or lonely', description: 'Often feel on my own', icon: <Users className="w-4 h-4" /> }
];

const EMOTIONAL_CHALLENGES = [
  'Overthinking & racing thoughts',
  'Work or academic pressure',
  'Low energy or motivation',
  'Difficulty relaxing or unwinding',
  'Mood swings or irritability',
  'Feeling overwhelmed',
  'None right now'
];

const IMPROVEMENT_AREAS = [
  'Managing daily stress',
  'Better sleep & rest',
  'Emotional balance',
  'Focus & clarity',
  'Self-confidence',
  'Healthy boundaries',
  'Social connections'
];

export const SelfAnalysisStep: React.FC<SelfAnalysisStepProps> = ({
  data,
  onChange
}) => {
  const toggleMultiItem = (
    field: 'emotionalChallenges' | 'improvementAreas',
    value: string
  ) => {
    const current = data[field];
    let updated: string[];

    if (value === 'None right now') {
      updated = current.includes(value) ? [] : ['None right now'];
    } else {
      const withoutNone = current.filter((v) => v !== 'None right now');
      updated = withoutNone.includes(value)
        ? withoutNone.filter((v) => v !== value)
        : [...withoutNone, value];
    }

    onChange({ ...data, [field]: updated });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 01: Stress Frequency */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="01"
          title="How often have you been feeling stressed lately?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STRESS_FREQUENCY_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={<Activity className="w-4 h-4" />}
              compact
              selected={data.stressFrequency === item.label}
              onSelect={() => onChange({ ...data, stressFrequency: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 02: Concentration Difficulties */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="02"
          title="Do you experience difficulties concentrating on daily tasks?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CONCENTRATION_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={<Brain className="w-4 h-4" />}
              compact
              selected={data.concentrationDifficulty === item.label}
              onSelect={() => onChange({ ...data, concentrationDifficulty: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 03: Social Connection */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="03"
          title="How connected do you feel with friends, family, or community?"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SOCIAL_CONNECTION_OPTIONS.map((item) => (
            <SelectableOptionCard
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              compact
              selected={data.socialConnection === item.label}
              onSelect={() => onChange({ ...data, socialConnection: item.label })}
            />
          ))}
        </div>
      </section>

      {/* 04: Common Emotional Challenges */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="04"
          title="Which emotional challenges feel most familiar to you?"
          subtitle="Select all that apply."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {EMOTIONAL_CHALLENGES.map((item) => (
            <SelectableOptionCard
              key={item}
              label={item}
              compact
              selected={data.emotionalChallenges.includes(item)}
              onSelect={() => toggleMultiItem('emotionalChallenges', item)}
            />
          ))}
        </div>
      </section>

      {/* 05: Areas to Improve */}
      <section className="space-y-3.5">
        <QuestionHeader
          number="05"
          title="Which areas of life would you most like to improve?"
          subtitle="Select one or more focus areas."
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {IMPROVEMENT_AREAS.map((item) => (
            <SelectableOptionCard
              key={item}
              label={item}
              icon={<Sparkles className="w-4 h-4" />}
              compact
              selected={data.improvementAreas.includes(item)}
              onSelect={() => toggleMultiItem('improvementAreas', item)}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

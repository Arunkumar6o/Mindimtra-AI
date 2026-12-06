export type AssessmentStepNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type AssessmentCompletionState = 'idle' | 'checking' | 'incomplete' | 'completed' | 'error';

export type OnboardingPhase =
  | 'idle'
  | 'checking'
  | 'assessment'
  | 'chatbot_onboarding'
  | 'ranking_summary'
  | 'completed'
  | 'error';

export interface OnboardingStatusResult {
  assessmentCompleted: boolean;
  chatbotOnboardingCompleted: boolean;
  rankingOnboardingCompleted: boolean;
  assessmentRecord: StoredInitialAssessmentRecord | null;
  error?: string;
}

export interface AuthUser {
  id?: string;
  email: string;
  name: string;
  token?: string;
}

export interface GeneralDetailsData {
  ageRange: string;
  occupationRole: string;
  dailyRoutine: string;
  preferredLanguage: string;
}

export interface PhysicalWellbeingData {
  sleepQuality: string;
  sleepDuration: string;
  physicalActivity: string;
  routineConsistency: string;
  lifestyleHabits: string[];
}

export type WHO5QuestionId = 'who5_q1' | 'who5_q2' | 'who5_q3' | 'who5_q4' | 'who5_q5';

export type WHO5ResponsesMap = Partial<Record<WHO5QuestionId, number>>;

export interface WHO5QuestionItem {
  id: WHO5QuestionId;
  order: number;
  text: string;
  helper: string;
}

export interface WHO5Option {
  label: string;
  score: number;
}

export interface WHO5CalculatedScore {
  rawScore: number;      // 0 - 25
  percentage: number;    // 0 - 100 (rawScore * 4)
  category: string;
  disclaimer: string;
}

export interface SelfAnalysisData {
  stressFrequency: string;
  concentrationDifficulty: string;
  socialConnection: string;
  emotionalChallenges: string[];
  improvementAreas: string[];
}

export interface WellnessPreferencesData {
  wellnessGoals: string[];
  preferredActivities: string[];
  dailyAvailableTime: string;
  preferredFrequency: string;
  supportMethods: string[];
}

export interface FreeTextReflectionsData {
  q1_emotional_wellbeing: string;
  q2_stressors_worries: string;
  q3_desired_improvements: string;
}

export interface InitialAssessmentFormData {
  generalDetails: GeneralDetailsData;
  physicalWellbeing: PhysicalWellbeingData;
  who5Responses: WHO5ResponsesMap;
  selfAnalysis: SelfAnalysisData;
  wellnessPreferences: WellnessPreferencesData;
  freeTextReflections: FreeTextReflectionsData;
}

export interface StoredInitialAssessmentRecord {
  id: string;
  userId: string;
  assessmentVersion: string;
  who5RawScore: number;
  who5Percentage: number;
  scoreCategory: string;
  completedAt: string;
  customResponses: {
    generalDetails: GeneralDetailsData;
    physicalWellbeing: PhysicalWellbeingData;
    selfAnalysis: SelfAnalysisData;
    wellnessPreferences: WellnessPreferencesData;
  };
}

export interface AssessmentStepMeta {
  step: AssessmentStepNumber;
  title: string;
  description: string;
}

export const INITIAL_ASSESSMENT_VERSION = '1.0';

export const ASSESSMENT_STEPS: AssessmentStepMeta[] = [
  {
    step: 1,
    title: 'General details',
    description: 'Some basic context to personalize your experience'
  },
  {
    step: 2,
    title: 'Physical well-being',
    description: 'Sleep, activity, and daily lifestyle habits'
  },
  {
    step: 3,
    title: 'Mental well-being',
    description: 'WHO-5 Well-Being Index over the past two weeks'
  },
  {
    step: 4,
    title: 'Self-analysis',
    description: 'Stress, focus, connection, and growth areas'
  },
  {
    step: 5,
    title: 'Wellness preferences',
    description: 'Your goals, activities, and preferred support'
  },
  {
    step: 6,
    title: 'Open reflections (Optional)',
    description: 'Optional feelings & goals in your own words'
  }
];

export const OPTIONAL_ASSESSMENT_FREETEXT_QUESTIONS: Array<{
  key: keyof FreeTextReflectionsData;
  number: string;
  question: string;
  placeholder: string;
}> = [
  {
    key: 'q1_emotional_wellbeing',
    number: '01',
    question: 'Is there anything currently affecting your emotional well-being?',
    placeholder: 'Optional — share any recent feelings, events, or thoughts on your mind...'
  },
  {
    key: 'q2_stressors_worries',
    number: '02',
    question: 'What situations or experiences make you feel stressed, uncomfortable, or worried?',
    placeholder: 'Optional — describe work, study, sleep, or daily situations that add pressure...'
  },
  {
    key: 'q3_desired_improvements',
    number: '03',
    question: 'What would you most like to improve about your emotional well-being?',
    placeholder: 'Optional — e.g. calmer evenings, better focus, handling stress gently...'
  }
];

/**
 * Official WHO-5 Well-Being Index Questions
 * Validated wording preserved verbatim.
 */
export const WHO5_QUESTIONS: WHO5QuestionItem[] = [
  {
    id: 'who5_q1',
    order: 1,
    text: 'I have felt cheerful and in good spirits.',
    helper: 'Over the past two weeks'
  },
  {
    id: 'who5_q2',
    order: 2,
    text: 'I have felt calm and relaxed.',
    helper: 'Over the past two weeks'
  },
  {
    id: 'who5_q3',
    order: 3,
    text: 'I have felt active and vigorous.',
    helper: 'Over the past two weeks'
  },
  {
    id: 'who5_q4',
    order: 4,
    text: 'I woke up feeling fresh and rested.',
    helper: 'Over the past two weeks'
  },
  {
    id: 'who5_q5',
    order: 5,
    text: 'My daily life has been filled with things that interest me.',
    helper: 'Over the past two weeks'
  }
];

/**
 * Official WHO-5 Six Standard Response Options (Scored 5 down to 0)
 */
export const WHO5_OPTIONS: WHO5Option[] = [
  { label: 'All of the time', score: 5 },
  { label: 'Most of the time', score: 4 },
  { label: 'More than half of the time', score: 3 },
  { label: 'Less than half of the time', score: 2 },
  { label: 'Some of the time', score: 1 },
  { label: 'At no time', score: 0 }
];

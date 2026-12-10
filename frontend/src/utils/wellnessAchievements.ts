import type {
  ActivityLogRecord,
  JournalEntryRecord,
  MoodEntryRecord,
  WellnessGoalRecord
} from '../services/sanctuaryDbService';
import type { AiMemoryItem, FinalRankingRecord } from '../services/emotionalAnalysisApi';

export interface GentleStreakStats {
  activeStreakDays: number;
  weeklyActiveDays: number;
  weeklyCompletedActivities: number;
  weeklyTotalCheckIns: number;
  todayCheckIns: number;
  supportiveNote: string;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  progressLabel: string;
  progressPct: number;
  accent: 'emerald' | 'amber' | 'indigo' | 'rose' | 'teal';
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  suggestedSlug: string;
  durationMinutes: number;
  completedToday: boolean;
}

export interface PersonalizedSuggestion {
  id: string;
  title: string;
  reason: string;
  actionTab: 'activities' | 'meditation' | 'my-mirror' | 'companion' | 'mood' | 'goals';
  ctaLabel: string;
}

function toLocalDayKey(isoOrDate: string | Date): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeGentleStreaks(
  moods: MoodEntryRecord[],
  activities: ActivityLogRecord[],
  journals: JournalEntryRecord[],
  loginDates: string[] = []
): GentleStreakStats {
  const activeDays = new Set<string>();
  loginDates.forEach((d) => {
    if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) activeDays.add(d);
  });
  moods.forEach((m) => {
    const k = toLocalDayKey(m.recorded_at);
    if (k) activeDays.add(k);
  });
  activities.forEach((a) => {
    const k = toLocalDayKey(a.completed_at);
    if (k) activeDays.add(k);
  });
  journals.forEach((j) => {
    const k = toLocalDayKey(j.created_at);
    if (k) activeDays.add(k);
  });

  const today = new Date();
  const todayKey = toLocalDayKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = toLocalDayKey(yesterday);

  // Supportive consecutive day count: start from today if active today, else from yesterday if returning gently today
  let streak = 0;
  const cursor = new Date(today);
  if (!activeDays.has(todayKey) && activeDays.has(yesterdayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  if (activeDays.has(toLocalDayKey(cursor))) {
    while (activeDays.has(toLocalDayKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  // Last 7 days unique active days + check-ins count
  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let weeklyActiveDays = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    if (activeDays.has(toLocalDayKey(d))) weeklyActiveDays += 1;
  }

  const weeklyMoodsCount = moods.filter((m) => new Date(m.recorded_at).getTime() >= weekCutoff).length;
  const weeklyCompletedActivities = activities.filter(
    (a) => new Date(a.completed_at).getTime() >= weekCutoff
  ).length;
  const weeklyJournalsCount = journals.filter((j) => new Date(j.created_at).getTime() >= weekCutoff).length;
  const weeklyTotalCheckIns = weeklyMoodsCount + weeklyCompletedActivities + weeklyJournalsCount;

  const todayCheckIns =
    moods.filter((m) => toLocalDayKey(m.recorded_at) === todayKey).length +
    activities.filter((a) => toLocalDayKey(a.completed_at) === todayKey).length +
    journals.filter((j) => toLocalDayKey(j.created_at) === todayKey).length;

  let supportiveNote = 'Start anytime with a quiet 1-minute pause — zero pressure.';
  if (streak >= 7) {
    supportiveNote = `A full ${streak}-day rhythm of showing up for your wellbeing. Be proud of your steady pace.`;
  } else if (streak >= 3) {
    supportiveNote = `${streak} days in a row of checking in — consistency feels lighter than perfection.`;
  } else if (todayCheckIns > 0 || activeDays.has(todayKey)) {
    supportiveNote = 'You checked in today. Even one mindful pause builds lasting calm.';
  } else if (activeDays.size > 0) {
    supportiveNote = 'Welcome back. Every return is a fresh step — take today gently at your own pace.';
  }

  return {
    activeStreakDays: streak,
    weeklyActiveDays,
    weeklyCompletedActivities,
    weeklyTotalCheckIns,
    todayCheckIns,
    supportiveNote
  };
}

export function computeAchievementBadges(
  moods: MoodEntryRecord[],
  activities: ActivityLogRecord[],
  journals: JournalEntryRecord[],
  goals: WellnessGoalRecord[]
): AchievementBadge[] {
  const streaks = computeGentleStreaks(moods, activities, journals);
  const totalCheckIns = moods.length + activities.length + journals.length;
  const calmingCount = activities.filter((a) =>
    /breath|meditat|body-scan|sleep|pmr|ground/i.test(a.activity_slug)
  ).length;
  const distinctSlugs = new Set(activities.map((a) => a.activity_slug)).size;
  const completedGoalCount = goals.filter((g) => g.completed_days.length > 0).length;

  return [
    {
      id: 'first-step',
      title: 'First Quiet Step',
      description: 'Complete your first mood, journal, or calming activity check-in.',
      earned: totalCheckIns >= 1,
      progressLabel: `${Math.min(1, totalCheckIns)}/1 check-in`,
      progressPct: totalCheckIns >= 1 ? 100 : 0,
      accent: 'emerald'
    },
    {
      id: 'steady-breather',
      title: 'Steady Breather',
      description: 'Finish 3 calming breath or guided meditation sessions.',
      earned: calmingCount >= 3,
      progressLabel: `${Math.min(3, calmingCount)}/3 sessions`,
      progressPct: Math.min(100, Math.round((calmingCount / 3) * 100)),
      accent: 'teal'
    },
    {
      id: 'gentle-rhythm',
      title: '3-Day Gentle Rhythm',
      description: 'Check in with your emotional wellness across 3 consecutive days.',
      earned: streaks.activeStreakDays >= 3,
      progressLabel: `${Math.min(3, streaks.activeStreakDays)}/3 days`,
      progressPct: Math.min(100, Math.round((streaks.activeStreakDays / 3) * 100)),
      accent: 'amber'
    },
    {
      id: 'curious-explorer',
      title: 'Mindful Explorer',
      description: 'Try 3 different types of wellness exercises or self-care practices.',
      earned: distinctSlugs >= 3,
      progressLabel: `${Math.min(3, distinctSlugs)}/3 practices`,
      progressPct: Math.min(100, Math.round((distinctSlugs / 3) * 100)),
      accent: 'indigo'
    },
    {
      id: 'weekly-keeper',
      title: 'Weekly Anchor',
      description: 'Keep 2 or more daily habits active and check in 5 times in a week.',
      earned: completedGoalCount >= 2 && streaks.weeklyActiveDays >= 3,
      progressLabel: `${Math.min(2, completedGoalCount)}/2 goals`,
      progressPct: Math.min(100, Math.round((completedGoalCount / 2) * 100)),
      accent: 'rose'
    }
  ];
}

export function getDailyWellnessChallenge(
  ranking: FinalRankingRecord | null,
  memories: AiMemoryItem[],
  activities: ActivityLogRecord[]
): DailyChallenge {
  const todayKey = toLocalDayKey(new Date());
  const todayLogs = activities.filter((a) => toLocalDayKey(a.completed_at) === todayKey);

  const memoryActivity = memories.find((m) => m.category === 'activity' || m.category === 'goal');
  const tier = ranking?.support_category;

  const challengePool: Omit<DailyChallenge, 'completedToday'>[] =
    tier === 'Higher Support Needs'
      ? [
          {
            id: 'daily-calm',
            title: '3-Minute Box Breath Reset',
            description: 'Ease nervous system load gently with four slow breath cycles.',
            suggestedSlug: 'box-breathing',
            durationMinutes: 3
          },
          {
            id: 'daily-sleep',
            title: 'Evening Wind-Down Pause',
            description: 'Step away from busy thoughts before rest with gentle sigh breathing.',
            suggestedSlug: 'sleep-wind-down',
            durationMinutes: 6
          }
        ]
      : [
          {
            id: 'daily-gratitude',
            title: 'Three Quiet Gratitudes',
            description: 'Notice three small everyday comforts that grounded you today.',
            suggestedSlug: 'gratitude-pause',
            durationMinutes: 4
          },
          {
            id: 'daily-mindfulness',
            title: 'Present-Moment Sensory Anchor',
            description: 'Reset focus calmly by noticing sounds, warmth, and slow breath.',
            suggestedSlug: 'mindful-tea-anchor',
            durationMinutes: 3
          }
        ];

  const dayIdx = new Date().getDay() % challengePool.length;
  const chosen = challengePool[dayIdx];

  return {
    ...chosen,
    title: memoryActivity
      ? `${chosen.title} • Focus`
      : chosen.title,
    description: memoryActivity
      ? `${chosen.description} Tailored around your saved goal: "${memoryActivity.content}".`
      : chosen.description,
    completedToday: todayLogs.some((l) => l.activity_slug === chosen.suggestedSlug) || todayLogs.length >= 2
  };
}

export function getPersonalizedDailySuggestions(
  ranking: FinalRankingRecord | null,
  memories: AiMemoryItem[],
  activities: ActivityLogRecord[],
  goals: WellnessGoalRecord[]
): PersonalizedSuggestion[] {
  const suggestions: PersonalizedSuggestion[] = [];
  const todayKey = toLocalDayKey(new Date());

  const favActivity = [...activities]
    .filter((a) => (a.user_rating || 0) >= 4)
    .sort((a, b) => (b.user_rating || 0) - (a.user_rating || 0))[0];

  const goalMem = memories.find((m) => m.category === 'goal');
  const unfinishedGoal = goals.find((g) => !g.completed_days.includes(todayKey));

  if (goalMem) {
    suggestions.push({
      id: 'mem-goal',
      title: `Revisit goal: ${goalMem.content}`,
      reason: 'Based on your saved Companion memory',
      actionTab: 'companion',
      ctaLabel: 'Reflect Together'
    });
  }

  if (favActivity) {
    suggestions.push({
      id: 'fav-activity',
      title: `Repeat "${favActivity.activity_title}"`,
      reason: `You rated this ${favActivity.user_rating}/5 in past feedback`,
      actionTab: 'activities',
      ctaLabel: 'Begin Again'
    });
  }

  if (ranking?.support_category === 'Higher Support Needs') {
    suggestions.push({
      id: 'support-breath',
      title: 'Take a 3-min gentle breathing pause',
      reason: 'Recommended for Higher Support Needs care',
      actionTab: 'meditation',
      ctaLabel: 'Breathe Now'
    });
  } else if (unfinishedGoal) {
    suggestions.push({
      id: 'daily-goal',
      title: unfinishedGoal.title,
      reason: 'Small daily step in your Goals checklist',
      actionTab: 'goals',
      ctaLabel: 'View Goals'
    });
  }

  if (suggestions.length < 3) {
    suggestions.push({
      id: 'mirror-note',
      title: 'Write a 2-sentence evening note',
      reason: 'Gentle reflection in your private MY MIRROR space',
      actionTab: 'my-mirror',
      ctaLabel: 'Open MY MIRROR'
    });
  }

  return suggestions.slice(0, 3);
}

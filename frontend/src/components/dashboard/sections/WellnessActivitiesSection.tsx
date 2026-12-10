import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Wind,
  Moon,
  Heart,
  BookOpen,
  Sun,
  Compass,
  Shield,
  CheckCircle2,
  Clock,
  Play,
  ArrowLeft,
  X,
  Trophy,
  Award,
  Zap
} from 'lucide-react';
import {
  getActivityLogsFromDb,
  getMoodEntriesFromDb,
  getJournalEntriesFromDb,
  getWellnessGoals,
  saveActivityLogToDb,
  type ActivityLogRecord,
  type MoodEntryRecord,
  type JournalEntryRecord,
  type WellnessGoalRecord
} from '../../../services/sanctuaryDbService';
import {
  getLatestFinalRankingViaBackend,
  getAiMemoryViaBackend,
  type AiMemoryItem,
  type FinalRankingRecord
} from '../../../services/emotionalAnalysisApi';
import {
  computeAchievementBadges,
  getDailyWellnessChallenge
} from '../../../utils/wellnessAchievements';
import { useCountUp } from '../../../hooks/useCountUp';

interface WellnessActivitiesSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  onNavigateHome?: () => void;
}

interface WellnessActivityDef {
  id: string;
  slug: string;
  title: string;
  category:
    | 'Breathing'
    | 'Guided Meditation'
    | 'Gratitude'
    | 'Daily Reflection'
    | 'Sleep Routine'
    | 'Mindfulness'
    | 'Stress Relief'
    | 'Positive Habits';
  durationMinutes: number;
  description: string;
  steps: string[];
  recommendedFor: ('Higher Support Needs' | 'Moderate Support Needs' | 'General Wellness Support')[];
  accentBg: string;
  accentText: string;
  icon: React.FC<{ className?: string }>;
}

const WELLNESS_CATALOG: WellnessActivityDef[] = [
  {
    id: 'breathing',
    slug: 'box-breathing',
    title: '4-4-4-4 Calming Breath',
    category: 'Breathing',
    durationMinutes: 3,
    description: 'Slow, rhythmic box breathing to quiet acute tension and steady your pulse.',
    steps: [
      'Sit comfortably with your shoulders relaxed and gaze softened.',
      'Inhale gently through your nose for 4 seconds.',
      'Hold comfortably for 4 seconds without straining.',
      'Exhale slowly for 4 seconds, then rest for 4 seconds. Repeat cleanly.'
    ],
    recommendedFor: ['Higher Support Needs', 'Moderate Support Needs', 'General Wellness Support'],
    accentBg: 'bg-[#E8F5E9]',
    accentText: 'text-[#2D6A4F]',
    icon: Wind
  },
  {
    id: 'meditation',
    slug: 'body-scan-meditation',
    title: 'Gentle Guided Body Scan',
    category: 'Guided Meditation',
    durationMinutes: 5,
    description: 'Release carried physical tension from forehead down to your hands and feet.',
    steps: [
      'Close or soften your eyes and notice the weight of your body against the chair.',
      'Unclench your jaw and let your shoulders drop away from your ears.',
      'Move calm attention from your chest down to your arms, hands, and legs.',
      'Take three soft settling breaths before opening your eyes.'
    ],
    recommendedFor: ['Higher Support Needs', 'Moderate Support Needs'],
    accentBg: 'bg-[#E0F2F1]',
    accentText: 'text-[#00695C]',
    icon: Sparkles
  },
  {
    id: 'gratitude',
    slug: 'gratitude-pause',
    title: 'Three Quiet Gratitudes',
    category: 'Gratitude',
    durationMinutes: 4,
    description: 'Anchor attention on three small, sincere moments that helped today feel lighter.',
    steps: [
      'Pause racing thoughts and name one small comfort around you right now.',
      'Recall one kind interaction, message, or quiet moment from this week.',
      'Acknowledge one effort you made for yourself today, no matter how small.'
    ],
    recommendedFor: ['Moderate Support Needs', 'General Wellness Support'],
    accentBg: 'bg-[#FFF3E0]',
    accentText: 'text-[#E65100]',
    icon: Sun
  },
  {
    id: 'reflection',
    slug: 'evening-reflection',
    title: 'Compassionate Daily Reflection',
    category: 'Daily Reflection',
    durationMinutes: 5,
    description: 'Check in gently on what drained energy and what nourished you today.',
    steps: [
      'Name today’s heaviest feeling in one simple phrase without judging it.',
      'Notice what eased your mind even for a few minutes today.',
      'Choose one gentle intention you will carry into tomorrow morning.'
    ],
    recommendedFor: ['Higher Support Needs', 'Moderate Support Needs', 'General Wellness Support'],
    accentBg: 'bg-[#F3E5F5]',
    accentText: 'text-[#7B1FA2]',
    icon: BookOpen
  },
  {
    id: 'sleep',
    slug: 'sleep-wind-down',
    title: 'Pre-Sleep Wind-Down Routine',
    category: 'Sleep Routine',
    durationMinutes: 6,
    description: 'Dim mental noise before bed with slow exhale breathing and tomorrow-parking.',
    steps: [
      'Set your phone face-down and dim bright nearby screens.',
      'Mentally park tomorrow’s to-do list: remind yourself it can wait until morning.',
      'Take 6 slow sighs with a longer exhale than inhale.'
    ],
    recommendedFor: ['Higher Support Needs', 'Moderate Support Needs'],
    accentBg: 'bg-[#EEF2FF]',
    accentText: 'text-[#3730A3]',
    icon: Moon
  },
  {
    id: 'mindfulness',
    slug: 'mindful-tea-anchor',
    title: 'Present-Moment Sensory Anchor',
    category: 'Mindfulness',
    durationMinutes: 3,
    description: 'Step out of overthinking by grounding in warmth, sound, and quiet stillness.',
    steps: [
      'Notice 3 subtle sounds in the room around you without labeling them good or bad.',
      'Feel the temperature of the air on your hands or a warm cup.',
      'Return gently to your next breath whenever a thought wanders.'
    ],
    recommendedFor: ['Moderate Support Needs', 'General Wellness Support'],
    accentBg: 'bg-[#E3F2FD]',
    accentText: 'text-[#1565C0]',
    icon: Compass
  },
  {
    id: 'stress',
    slug: 'stress-reset',
    title: 'Shoulder & Cognitive Unload',
    category: 'Stress Relief',
    durationMinutes: 4,
    description: 'Decompress acute overwhelm by separating controllable next steps from noise.',
    steps: [
      'Shrug both shoulders high toward your ears for 5 seconds, then drop them completely.',
      'Pick only ONE small action inside your control right now.',
      'Give yourself permission to handle only that one step first.'
    ],
    recommendedFor: ['Higher Support Needs', 'Moderate Support Needs'],
    accentBg: 'bg-[#FCE4EC]',
    accentText: 'text-[#AD1457]',
    icon: Shield
  },
  {
    id: 'habits',
    slug: 'positive-habit-reset',
    title: 'Micro-Habit Check & Hydration',
    category: 'Positive Habits',
    durationMinutes: 2,
    description: 'Reinforce steady daily wellness through water, stretch, and sunlight pauses.',
    steps: [
      'Drink a full glass of water slowly.',
      'Stand up, stretch both arms overhead, and take two full breaths.',
      'Note one small healthy habit you kept today.'
    ],
    recommendedFor: ['General Wellness Support', 'Moderate Support Needs'],
    accentBg: 'bg-[#E8F5E9]',
    accentText: 'text-[#2D6A4F]',
    icon: Heart
  }
];

const POST_FEELINGS = [
  { label: 'Calmer', rating: 5 },
  { label: 'Refreshed', rating: 5 },
  { label: 'Slightly Lighter', rating: 4 },
  { label: 'Still Reflective', rating: 3 },
  { label: 'Need More Support', rating: 2 }
];

export const WellnessActivitiesSection: React.FC<WellnessActivitiesSectionProps> = ({
  user,
  onNavigateHome
}) => {
  const userId = user?.id || '';
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [moods, setMoods] = useState<MoodEntryRecord[]>([]);
  const [journals, setJournals] = useState<JournalEntryRecord[]>([]);
  const [goals, setGoals] = useState<WellnessGoalRecord[]>([]);
  const [memories, setMemories] = useState<AiMemoryItem[]>([]);
  const [ranking, setRanking] = useState<FinalRankingRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Interactive session runner state
  const [activeActivity, setActiveActivity] = useState<WellnessActivityDef | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [selectedFeeling, setSelectedFeeling] = useState<{ label: string; rating: number } | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const playCompletionChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.9);
    } catch {
      // Ignore browser autoplay restrictions cleanly
    }
  };

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getActivityLogsFromDb(userId).catch(() => []),
      getMoodEntriesFromDb(userId).catch(() => []),
      getJournalEntriesFromDb(userId).catch(() => []),
      getWellnessGoals(userId).catch(() => []),
      getAiMemoryViaBackend().catch(() => ({ enabled: false, items: [] as AiMemoryItem[] })),
      getLatestFinalRankingViaBackend(false).catch(() => ({ latest: null }))
    ]).then(([actLogs, moodList, journalList, goalList, memRes, rankRes]) => {
      if (cancelled) return;
      setLogs(actLogs);
      setMoods(moodList);
      setJournals(journalList);
      setGoals(goalList);
      if (memRes?.enabled) setMemories(memRes.items || []);
      setRanking(rankRes?.latest || null);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!isTimerRunning || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          setSessionCompleted(true);
          playCompletionChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerRunning, secondsLeft]);

  const startActivity = (act: WellnessActivityDef) => {
    setActiveActivity(act);
    setSecondsLeft(act.durationMinutes * 60);
    setIsTimerRunning(true);
    setSessionCompleted(false);
    setSelectedFeeling(null);
    setCustomNote('');
  };

  const handleSaveFeedback = async () => {
    if (!activeActivity || !selectedFeeling || isSavingFeedback) return;
    setIsSavingFeedback(true);
    try {
      const elapsed = Math.max(30, activeActivity.durationMinutes * 60 - secondsLeft);
      const saved = await saveActivityLogToDb(userId, {
        activitySlug: activeActivity.slug,
        activityTitle: activeActivity.title,
        durationSeconds: elapsed,
        userRating: selectedFeeling.rating,
        userReflection: `Post-activity feeling: ${selectedFeeling.label}${customNote.trim() ? ` — ${customNote.trim()}` : ''}`
      });
      setLogs((prev) => [saved, ...prev]);
      setSavedBanner(
        `Saved "${activeActivity.title}" feedback (${selectedFeeling.label}) to personalize future recommendations.`
      );
      setTimeout(() => setSavedBanner(null), 5000);
      setActiveActivity(null);
    } finally {
      setIsSavingFeedback(false);
    }
  };

  // Determine highest-affinity suggestions using live ranking + past user ratings
  const ratedBySlug = useMemo(() => {
    const map: Record<string, number> = {};
    logs.forEach((l) => {
      if (l.user_rating && (!map[l.activity_slug] || l.user_rating > map[l.activity_slug])) {
        map[l.activity_slug] = l.user_rating;
      }
    });
    return map;
  }, [logs]);

  const recommendedIds = useMemo(() => {
    const tier = ranking?.support_category;
    return WELLNESS_CATALOG.filter((act) => {
      const matchesTier =
        tier && tier !== 'Insufficient Data'
          ? act.recommendedFor.includes(tier)
          : act.recommendedFor.includes('Moderate Support Needs');
      const highPastRating = (ratedBySlug[act.slug] || 0) >= 4;
      return matchesTier || highPastRating;
    })
      .slice(0, 3)
      .map((a) => a.id);
  }, [ranking, ratedBySlug]);

  const categories = ['All', ...Array.from(new Set(WELLNESS_CATALOG.map((a) => a.category)))];
  const filteredCatalog =
    selectedCategory === 'All'
      ? WELLNESS_CATALOG
      : WELLNESS_CATALOG.filter((a) => a.category === selectedCategory);

  const todayCount = logs.filter(
    (l) => l.completed_at?.split('T')[0] === new Date().toISOString().split('T')[0]
  ).length;
  const animatedTotal = useCountUp(logs.length, 600);
  const dailyGoalPct = Math.min(100, Math.round((todayCount / 2) * 100));

  const badges = useMemo(
    () => computeAchievementBadges(moods, logs, journals, goals),
    [moods, logs, journals, goals]
  );
  const dailyChallenge = useMemo(
    () => getDailyWellnessChallenge(ranking, memories, logs),
    [ranking, memories, logs]
  );
  const earnedBadgeCount = badges.filter((b) => b.earned).length;

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#2D6A4F] flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#1B4332]">My Activity</h2>
            <p className="text-xs text-slate-500">
              Personalized daily exercises tailored to your current wellness profile and feedback
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] text-xs flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#2D6A4F]" />
            <span>
              Total Completed: <strong className="text-[#1B4332]">{animatedTotal}</strong>
            </span>
          </div>
          {onNavigateHome && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold btn-press cursor-pointer inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {savedBanner && (
        <div className="p-4 rounded-2xl bg-[#E8F5E9] border border-[#2D6A4F]/30 text-[#1B4332] text-xs font-semibold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* Daily Progress & Recommendation Strip */}
      <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-5 space-y-2">
          <div className="flex justify-between text-xs font-bold text-[#1B4332]">
            <span>Today&apos;s Mindful Progress ({todayCount}/2 daily tasks)</span>
            <span>{dailyGoalPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-2.5 bg-[#2D6A4F] rounded-full transition-all duration-700"
              style={{ width: `${dailyGoalPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            {ranking?.support_category && ranking.support_category !== 'Insufficient Data'
              ? `Highlighted for your ${ranking.support_category} profile.`
              : 'Pick a quick calming session below to support your day.'}
          </p>
        </div>

        <div className="lg:col-span-7 flex flex-wrap gap-2">
          {WELLNESS_CATALOG.filter((a) => recommendedIds.includes(a.id)).map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => startActivity(rec)}
              className="flex-1 min-w-[170px] p-3 rounded-2xl bg-[#f8faf8] hover:bg-[#E8F5E9] border border-[#d8e8dc] text-left transition-all cursor-pointer btn-press space-y-1"
            >
              <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                Suggested • {rec.durationMinutes} min
              </span>
              <p className="text-xs font-bold text-[#1B4332]">{rec.title}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Daily Challenge + Gentle Streaks & Achievement Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-gradient-to-br from-[#eaf4eb] to-[#f4f7f5] rounded-3xl p-6 border border-[#d8e8dc] shadow-xs card-interactive flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#2D6A4F]/20 text-[#2D6A4F] text-[10px] font-extrabold uppercase tracking-wider">
                <Zap className="w-3 h-3 text-amber-500" />
                <span>Today&apos;s Gentle Challenge</span>
              </span>
              {dailyChallenge.completedToday && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2D6A4F] text-white text-[10px] font-bold animate-badge-pop">
                  <CheckCircle2 className="w-3 h-3" />
                  Completed
                </span>
              )}
            </div>
            <h3 className="text-base font-bold text-[#1B4332]">{dailyChallenge.title}</h3>
            <p className="text-xs text-[#557B69] leading-relaxed">{dailyChallenge.description}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              const target =
                WELLNESS_CATALOG.find((a) => a.slug === dailyChallenge.suggestedSlug) || WELLNESS_CATALOG[0];
              startActivity(target);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold btn-press cursor-pointer inline-flex items-center justify-center gap-2 shadow-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{dailyChallenge.completedToday ? 'Practice Challenge Again' : `Start (${dailyChallenge.durationMinutes} min)`}</span>
          </button>
        </div>

        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1B4332]">
                  Wellness Achievement Badges ({earnedBadgeCount}/{badges.length} Unlocked)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Earned naturally through your calming habits — view your daily login streak in the top Calendar.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className={`p-3 rounded-2xl border transition-all ${
                  badge.earned
                    ? 'bg-[#E8F5E9]/70 border-[#2D6A4F]/30 animate-badge-pop'
                    : 'bg-[#f8faf8] border-[#e5ebe6] opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1B4332] truncate">
                    <Award className={`w-3.5 h-3.5 shrink-0 ${badge.earned ? 'text-[#2D6A4F]' : 'text-slate-400'}`} />
                    <span className="truncate">{badge.title}</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#2D6A4F] shrink-0">
                    {badge.earned ? 'Earned' : badge.progressLabel}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 line-clamp-2">{badge.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer btn-press ${
              selectedCategory === cat
                ? 'bg-[#2D6A4F] text-white shadow-xs'
                : 'bg-white border border-[#e5ebe6] text-slate-600 hover:text-[#1B4332]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Interactive Activity Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 rounded-3xl skeleton-shimmer" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredCatalog.map((act) => {
            const Icon = act.icon;
            const completedCount = logs.filter((l) => l.activity_slug === act.slug).length;
            const isSuggested = recommendedIds.includes(act.id);

            return (
              <div
                key={act.id}
                className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs card-interactive flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-10 h-10 rounded-2xl ${act.accentBg} ${act.accentText} flex items-center justify-center shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f8faf8] border border-[#e5ebe6] text-[10px] font-bold text-slate-600">
                      <Clock className="w-3 h-3 text-[#2D6A4F]" />
                      {act.durationMinutes} min
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {act.category}
                      </span>
                      {isSuggested && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-[9px] font-extrabold">
                          For You
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#1B4332] mt-1">{act.title}</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{act.description}</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-slate-400">
                    {completedCount > 0 ? `Done ${completedCount}x` : 'Ready'}
                  </span>
                  <button
                    type="button"
                    onClick={() => startActivity(act)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold btn-press cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Begin</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Activity Runner & Completion Feedback Modal */}
      {activeActivity && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl border border-[#e5ebe6] shadow-2xl max-w-lg w-full p-6 space-y-5 animate-scaleIn">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                  {activeActivity.category} • {activeActivity.durationMinutes} min
                </span>
                <h3 className="text-lg font-bold text-[#1B4332]">{activeActivity.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsTimerRunning(false);
                  setActiveActivity(null);
                }}
                aria-label="Close activity session"
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!sessionCompleted ? (() => {
              const totalSec = activeActivity.durationMinutes * 60;
              const elapsedSec = totalSec - secondsLeft;
              const pctDone = totalSec > 0 ? Math.min(100, Math.round((elapsedSec / totalSec) * 100)) : 0;
              const isBreathGuide =
                activeActivity.category === 'Breathing' ||
                activeActivity.category === 'Guided Meditation' ||
                activeActivity.category === 'Sleep Routine';
              const cycleSec = elapsedSec % 12;
              const breathPhase =
                cycleSec < 4 ? 'Inhale Slowly' : cycleSec < 8 ? 'Hold Gently' : 'Exhale Softly';
              const circleScale =
                !isTimerRunning
                  ? 'scale-95'
                  : cycleSec < 4
                    ? 'scale-110'
                    : cycleSec < 8
                      ? 'scale-110'
                      : 'scale-85';

              const rRing = 48;
              const circRing = 2 * Math.PI * rRing;
              const offsetRing = circRing - (pctDone / 100) * circRing;

              return (
              <>
                <div className="p-5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] text-center space-y-3">
                  {isBreathGuide ? (
                    <div className="relative mx-auto w-36 h-36 flex items-center justify-center">
                      <div
                        className={`absolute inset-2 rounded-full bg-emerald-200/55 transition-transform duration-[3800ms] ease-in-out ${circleScale}`}
                      />
                      <div
                        className={`relative w-24 h-24 rounded-full bg-[#2D6A4F] text-white flex flex-col items-center justify-center shadow-lg transition-transform duration-[3800ms] ease-in-out ${circleScale}`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                          {isTimerRunning ? breathPhase : 'Paused'}
                        </span>
                        <span className="text-xl font-black tabular-nums mt-0.5">
                          {formatClock(secondsLeft)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
                      <svg className="w-28 h-28 -rotate-90">
                        <circle cx="56" cy="56" r={rRing} stroke="#e2e8e4" strokeWidth="7" fill="transparent" />
                        <circle
                          cx="56"
                          cy="56"
                          r={rRing}
                          stroke="#2D6A4F"
                          strokeWidth="7"
                          fill="transparent"
                          strokeDasharray={circRing}
                          strokeDashoffset={offsetRing}
                          strokeLinecap="round"
                          className="transition-all duration-700"
                        />
                      </svg>
                      <div className="absolute text-2xl font-black text-[#1B4332] tabular-nums">
                        {formatClock(secondsLeft)}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsTimerRunning((prev) => !prev)}
                      className="px-4 py-1.5 rounded-xl bg-white border border-[#d8e8dc] text-xs font-bold text-[#2D6A4F] hover:bg-[#E8F5E9] cursor-pointer btn-press"
                    >
                      {isTimerRunning ? 'Pause Timer' : 'Resume Timer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsTimerRunning(false);
                        setSessionCompleted(true);
                        playCompletionChime();
                      }}
                      className="px-4 py-1.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold cursor-pointer btn-press"
                    >
                      Mark Completed
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#1B4332]">Guided Steps</p>
                  {activeActivity.steps.map((step, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs text-slate-700 bg-[#fafcfb] p-3 rounded-xl border border-[#e5ebe6]">
                      <span className="w-5 h-5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] font-bold text-[11px] flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </>
              );
            })() : (
              <div className="space-y-4 animate-scaleIn">
                <div className="p-5 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-center space-y-2 animate-badge-pop">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-[#d8e8dc] flex items-center justify-center mx-auto shadow-xs">
                    <CheckCircle2 className="w-7 h-7 text-[#2D6A4F]" />
                  </div>
                  <h4 className="text-base font-bold text-[#1B4332]">
                    Great job! You&apos;ve completed today&apos;s {activeActivity.category.toLowerCase()} exercise.
                  </h4>
                  <p className="text-xs text-[#2D6A4F]">
                    How do you feel after this activity?
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 justify-center">
                  {POST_FEELINGS.map((pf) => (
                    <button
                      key={pf.label}
                      type="button"
                      onClick={() => setSelectedFeeling(pf)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer btn-press ${
                        selectedFeeling?.label === pf.label
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-[#f8faf8] text-slate-700 border-[#e5ebe6] hover:border-[#2D6A4F]/40'
                      }`}
                    >
                      {pf.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Optional note on what helped..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] text-xs focus:outline-none focus:border-[#2D6A4F]"
                />

                <button
                  type="button"
                  disabled={!selectedFeeling || isSavingFeedback}
                  onClick={() => void handleSaveFeedback()}
                  className="w-full py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold btn-press cursor-pointer disabled:opacity-45"
                >
                  {isSavingFeedback ? 'Saving...' : 'Save Reflection & Complete'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

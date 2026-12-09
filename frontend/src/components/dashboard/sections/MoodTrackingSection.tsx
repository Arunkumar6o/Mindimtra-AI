import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  FileText,
  HeartHandshake,
  Loader2,
  PhoneCall,
  Quote,
  ShieldCheck,
  Smile,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
  Users,
  Wind,
  X
} from 'lucide-react';
import {
  getMoodEntriesFromDb,
  saveMoodEntryToDb,
  type MoodEntryRecord
} from '../../../services/sanctuaryDbService';
import {
  getLatestFinalRankingViaBackend,
  type FinalRankingRecord
} from '../../../services/emotionalAnalysisApi';
import type { MirrorTab } from './MyMirrorSection';

interface MoodTrackingSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  onOpenFinalRanking?: () => void;
  onOpenMeditation?: () => void;
  onOpenMyMirror?: (focus?: MirrorTab) => void;
  onOpenTherapyContact?: (focus?: 'all' | 'crisis' | 'therapists' | 'appointments' | 'guides') => void;
  onOpenGoals?: () => void;
  onOpenCommunity?: () => void;
}

interface RankingActionOption {
  id: string;
  title: string;
  description: string;
  badge: string;
  accentBg: string;
  accentText: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const PRIMARY_EMOTIONS = [
  'Calmness / Equilibrium',
  'Joy / Serenity',
  'Anxiety / Stress',
  'Sadness / Grief',
  'Anger / Frustration',
  'Fear / Vulnerability',
  'Hopeful / Optimistic'
];

const TRIGGER_OPTIONS = [
  'Work & Deadlines',
  'Relationships',
  'Sleep Quality',
  'Physical Health',
  'Family',
  'Finances',
  'Social & Friends',
  'Environment'
];

const SECONDARY_TAGS = [
  'Grateful',
  'Overwhelmed',
  'Peaceful',
  'Restless',
  'Tired',
  'Inspired',
  'Content',
  'Lonely'
];

export const MoodTrackingSection: React.FC<MoodTrackingSectionProps> = ({
  user,
  onOpenFinalRanking,
  onOpenMeditation,
  onOpenMyMirror,
  onOpenTherapyContact,
  onOpenGoals,
  onOpenCommunity
}) => {
  const userId = user?.id || '';

  const [moodScore, setMoodScore] = useState<number>(7);
  const [selectedPrimary, setSelectedPrimary] = useState<string>('Calmness / Equilibrium');
  const [selectedSecondary, setSelectedSecondary] = useState<string[]>(['Grateful']);
  const [selectedTriggers, setSelectedTriggers] = useState<string[]>(['Sleep Quality']);
  const [personalNotes, setPersonalNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>('');
  const [history, setHistory] = useState<MoodEntryRecord[]>([]);

  // Connected real Final Ranking state (from assessment + chatbot combined profile)
  const [ranking, setRanking] = useState<FinalRankingRecord | null>(null);
  const [isLoadingRanking, setIsLoadingRanking] = useState<boolean>(true);
  const [rankingError, setRankingError] = useState<string | null>(null);
  const [showOptionsPopup, setShowOptionsPopup] = useState<boolean>(false);
  const [popupTriggerReason, setPopupTriggerReason] = useState<'check-in' | 'manual'>('manual');

  useEffect(() => {
    void getMoodEntriesFromDb(userId).then((entries) => setHistory(entries));
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingRanking(true);
    setRankingError(null);

    void getLatestFinalRankingViaBackend(false)
      .then((res) => {
        if (!cancelled) {
          setRanking(res.latest || null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRankingError(
            err instanceof Error && err.message
              ? err.message
              : 'Unable to load your wellness ranking right now.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRanking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!showOptionsPopup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowOptionsPopup(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showOptionsPopup]);

  const toggleSecondaryTag = (tag: string) => {
    setSelectedSecondary((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleTriggerTag = (trigger: string) => {
    setSelectedTriggers((prev) =>
      prev.includes(trigger) ? prev.filter((t) => t !== trigger) : [...prev, trigger]
    );
  };

  const getMoodLabel = (score: number) => {
    if (score >= 9) return 'Joyful & Thriving';
    if (score >= 7) return 'Calm & Good';
    if (score >= 5) return 'Balanced / Neutral';
    if (score >= 3) return 'Low / Stressed';
    return 'Distressed / Overwhelmed';
  };

  const handleSaveMood = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveSuccessMsg('');

    try {
      const saved = await saveMoodEntryToDb(userId, {
        moodScore,
        moodLabel: getMoodLabel(moodScore),
        primaryEmotion: selectedPrimary,
        secondaryEmotions: selectedSecondary,
        triggers: selectedTriggers,
        notes: personalNotes
      });

      setHistory((prev) => [saved, ...prev]);
      setSaveSuccessMsg('Your mood check-in has been saved!');
      setPersonalNotes('');
      setTimeout(() => setSaveSuccessMsg(''), 4000);

      // Automatically pop tailored support options matched to the user's real ranking
      if (ranking?.is_sufficient_data) {
        setPopupTriggerReason('check-in');
        setShowOptionsPopup(true);
      }
    } catch (err) {
      console.warn('Error saving mood:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const avgMood =
    history.length > 0
      ? (history.reduce((acc, h) => acc + h.mood_score, 0) / history.length).toFixed(1)
      : '--';

  const tierTheme = useMemo(() => {
    const category = ranking?.support_category;
    if (category === 'Higher Support Needs') {
      return {
        badgeClass: 'bg-rose-600 text-white',
        cardBorder: 'border-rose-200',
        softBg: 'bg-rose-50/70',
        headline: 'Extra Care & Grounding Options Recommended for You',
        subtext:
          'Your latest combined wellness profile suggests leaning on gentle immediate calm tools and trusted human support.'
      };
    }
    if (category === 'Moderate Support Needs') {
      return {
        badgeClass: 'bg-amber-600 text-white',
        cardBorder: 'border-amber-200',
        softBg: 'bg-amber-50/70',
        headline: 'Balanced Reset & Reflection Options Matched to You',
        subtext:
          'Your latest wellness profile highlights steady benefits from soothing breathing pauses and expressive journaling.'
      };
    }
    if (category === 'General Wellness Support') {
      return {
        badgeClass: 'bg-[#2D6A4F] text-white',
        cardBorder: 'border-[#cde0d3]',
        softBg: 'bg-[#E8F5E9]/70',
        headline: 'Positive Momentum & Maintenance Options for You',
        subtext:
          'Your latest wellness profile reflects balanced resilience — keep nurturing your daily habits and community connection.'
      };
    }
    return {
      badgeClass: 'bg-slate-600 text-white',
      cardBorder: 'border-[#e5ebe6]',
      softBg: 'bg-[#f8faf8]',
      headline: 'Complete Your Check-Ins to Unlock Ranking-Tailored Options',
      subtext:
        'Finish both your initial wellness assessment and an AI Companion reflection so these options adapt directly to your ranking.'
    };
  }, [ranking?.support_category]);

  const tailoredOptions = useMemo<RankingActionOption[]>(() => {
    const category = ranking?.support_category;

    if (category === 'Higher Support Needs') {
      return [
        {
          id: 'therapist-connect',
          title: 'Speak With a Therapist',
          description: 'Browse licensed counselors or schedule a supportive care session right away.',
          badge: 'Priority Care',
          accentBg: 'bg-rose-50',
          accentText: 'text-rose-700',
          icon: HeartHandshake,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenTherapyContact?.('therapists');
          }
        },
        {
          id: 'crisis-helpline',
          title: '24/7 Support Helplines',
          description: 'Immediate confidential phone and text lines whenever distress feels heavy.',
          badge: 'Immediate Help',
          accentBg: 'bg-amber-50',
          accentText: 'text-amber-700',
          icon: PhoneCall,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenTherapyContact?.('crisis');
          }
        },
        {
          id: 'grounding-54321',
          title: '5-4-3-2-1 Grounding Reset',
          description: 'Step gently out of racing thoughts with a sensory calm exercise in MY MIRROR.',
          badge: 'Calm Reset',
          accentBg: 'bg-[#E8F5E9]',
          accentText: 'text-[#2D6A4F]',
          icon: Compass,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenMyMirror?.('grounding');
          }
        },
        {
          id: 'guided-breathing',
          title: '4-7-8 Soothing Breath',
          description: 'Slow your nervous system with a gentle guided breathing timer.',
          badge: 'Breathwork',
          accentBg: 'bg-[#E3F2FD]',
          accentText: 'text-[#1976D2]',
          icon: Wind,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenMeditation?.();
          }
        }
      ];
    }

    if (category === 'Moderate Support Needs') {
      return [
        {
          id: 'guided-breath',
          title: 'Mindful Breathing Break',
          description: 'Take a 2-minute rhythmic breath pause to soften daily tension.',
          badge: 'Stress Relief',
          accentBg: 'bg-[#E8F5E9]',
          accentText: 'text-[#2D6A4F]',
          icon: Wind,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenMeditation?.();
          }
        },
        {
          id: 'mirror-journal',
          title: 'Reflect in MY MIRROR',
          description: 'Unload recurring thoughts privately with guided reflection prompts.',
          badge: 'Journaling',
          accentBg: 'bg-[#F3E5F5]',
          accentText: 'text-[#7B1FA2]',
          icon: BookOpen,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenMyMirror?.('journal');
          }
        },
        {
          id: 'daily-goals',
          title: 'Adjust Gentle Daily Habits',
          description: 'Pick one small, realistic routine step to keep steadiness today.',
          badge: 'Balance',
          accentBg: 'bg-[#FFF3E0]',
          accentText: 'text-[#E65100]',
          icon: Target,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenGoals?.();
          }
        },
        {
          id: 'care-guides',
          title: 'Care & Coping Guides',
          description: 'Explore self-help guides or book an optional check-in conversation.',
          badge: 'Resources',
          accentBg: 'bg-[#E3F2FD]',
          accentText: 'text-[#1976D2]',
          icon: HeartHandshake,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenTherapyContact?.('guides');
          }
        }
      ];
    }

    if (category === 'General Wellness Support') {
      return [
        {
          id: 'goals-streak',
          title: 'Build Daily Habit Streaks',
          description: 'Reinforce positive sleep, movement, and mindfulness consistency.',
          badge: 'Thriving',
          accentBg: 'bg-[#E8F5E9]',
          accentText: 'text-[#2D6A4F]',
          icon: Target,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenGoals?.();
          }
        },
        {
          id: 'gratitude-mirror',
          title: 'Gratitude & Growth Entry',
          description: 'Capture bright moments and what kept you feeling steady in MY MIRROR.',
          badge: 'Gratitude',
          accentBg: 'bg-[#F3E5F5]',
          accentText: 'text-[#7B1FA2]',
          icon: BookOpen,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenMyMirror?.('journal');
          }
        },
        {
          id: 'community-share',
          title: 'Support Peers in Community',
          description: 'Share encouragement and stay connected in a calm, supportive space.',
          badge: 'Connection',
          accentBg: 'bg-[#E3F2FD]',
          accentText: 'text-[#1976D2]',
          icon: Users,
          onSelect: () => {
            setShowOptionsPopup(false);
            onOpenCommunity?.();
          }
        }
      ];
    }

    return [
      {
        id: 'open-ranking',
        title: 'View Wellness Ranking Status',
        description: 'See which check-ins remain so MindMitra can unlock tailored mood options.',
        badge: 'Next Step',
        accentBg: 'bg-[#E8F5E9]',
        accentText: 'text-[#2D6A4F]',
        icon: Award,
        onSelect: () => {
          setShowOptionsPopup(false);
          onOpenFinalRanking?.();
        }
      }
    ];
  }, [
    ranking?.support_category,
    onOpenCommunity,
    onOpenFinalRanking,
    onOpenGoals,
    onOpenMeditation,
    onOpenMyMirror,
    onOpenTherapyContact
  ]);

  const matchedQuote = ranking?.combined_profile?.matched_quotes?.[0];
  const nextStepHint = ranking?.combined_profile?.recommended_next_steps?.[0];
  const dominantMoodTone =
    (ranking?.chatbot_profile?.dominant_emotions?.[0] as string | undefined) ||
    (ranking?.assessment_profile?.roberta_freetext?.dominant_emotions?.[0] as string | undefined);

  return (
    <div className="space-y-8 animate-fadeIn max-w-5xl mx-auto">
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#eaf4eb] via-[#f4f8f4] to-[#faeee7] p-6 rounded-3xl border border-[#d8e8dc] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#2D6A4F]/20 text-[#2D6A4F] text-xs font-bold">
            <Smile className="w-3.5 h-3.5" />
            <span>Daily Emotional Check-in</span>
          </div>
          <h2 className="text-2xl font-black text-[#1B4332] tracking-tight">
            How Are You Feeling Right Now?
          </h2>
          <p className="text-xs text-slate-600 max-w-xl">
            Record your daily mood, note life triggers, and unlock care options matched to your real wellness ranking.
          </p>
        </div>

        {/* Connected Live Stats Strip */}
        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <div className="p-4 bg-white rounded-2xl border border-slate-200 text-center shadow-xs">
            <div className="text-2xl font-black text-[#2D6A4F] tracking-tight">
              {avgMood} <span className="text-xs text-slate-400 font-bold">/ 10</span>
            </div>
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wide">
              Average Mood
            </span>
          </div>

          {ranking?.is_sufficient_data && (
            <button
              type="button"
              onClick={() => {
                setPopupTriggerReason('manual');
                setShowOptionsPopup(true);
              }}
              className={`p-3.5 rounded-2xl border ${tierTheme.cardBorder} bg-white text-left shadow-xs card-interactive cursor-pointer max-w-[200px]`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">
                Your Ranking
              </span>
              <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${tierTheme.badgeClass}`}>
                {ranking.support_category}
              </span>
              <span className="mt-1.5 text-[11px] font-bold text-[#2D6A4F] flex items-center gap-1">
                <span>Pop Care Options</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Check-in & History Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Interactive Check-in Form (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#e5ebe6] shadow-sm space-y-6">
          <form onSubmit={handleSaveMood} className="space-y-6">
            {/* 1–10 Mood Score Slider */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  1. Overall Emotional Tone (1–10 Scale)
                </label>
                <span className="px-3 py-1 rounded-full bg-[#E8F5E9] text-[#2D6A4F] font-black text-xs border border-[#d8e8dc]">
                  {moodScore} / 10 • {getMoodLabel(moodScore)}
                </span>
              </div>

              <input
                type="range"
                min="1"
                max="10"
                step="1"
                value={moodScore}
                onChange={(e) => setMoodScore(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#2D6A4F]"
              />

              <div className="flex justify-between text-[11px] text-slate-400 font-semibold px-1">
                <span>1 (Heavy / Distressed)</span>
                <span>5 (Balanced)</span>
                <span>10 (Joyful / Serene)</span>
              </div>
            </div>

            {/* Primary Emotion Selector */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>2. Primary Dominant Emotion</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRIMARY_EMOTIONS.map((emotion) => {
                  const isSelected = selectedPrimary === emotion;
                  return (
                    <button
                      type="button"
                      key={emotion}
                      onClick={() => setSelectedPrimary(emotion)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold btn-press cursor-pointer border ${
                        isSelected
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F] shadow-xs'
                          : 'bg-[#fafcfb] hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {emotion}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Feelings Tags */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#2D6A4F]" />
                <span>3. Nuanced Feelings (Select All That Apply)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SECONDARY_TAGS.map((tag) => {
                  const isSelected = selectedSecondary.includes(tag);
                  return (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => toggleSecondaryTag(tag)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold btn-press cursor-pointer border ${
                        isSelected
                          ? 'bg-[#E8F5E9] border-[#2D6A4F] text-[#2D6A4F] font-bold'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {isSelected ? `✓ ${tag}` : `+ ${tag}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Triggers Tags */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                <span>4. Factors & Triggers Influencing You Today</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TRIGGER_OPTIONS.map((trigger) => {
                  const isSelected = selectedTriggers.includes(trigger);
                  return (
                    <button
                      type="button"
                      key={trigger}
                      onClick={() => toggleTriggerTag(trigger)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold btn-press cursor-pointer border ${
                        isSelected
                          ? 'bg-[#E3F2FD] border-[#1976D2] text-[#1976D2] font-bold'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {isSelected ? `✓ ${trigger}` : `+ ${trigger}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Personal Note */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>5. Confidential Personal Note (Optional)</span>
              </label>
              <textarea
                rows={3}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder="What happened today? Write anything on your mind..."
                className="w-full p-3 rounded-xl bg-[#fafcfb] border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] transition-all resize-none"
              />
            </div>

            {saveSuccessMsg && (
              <div className="p-3 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-xs font-bold flex items-center gap-2 animate-fadeIn">
                <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2D6A4F]" />
                <span>Stored Privately & Securely</span>
              </span>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs shadow-md btn-press flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span>{isSaving ? 'Recording...' : 'Log Mood Check-in'}</span>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Mood History Feed (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-[#1B4332] uppercase tracking-wider flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#2D6A4F]" />
                <span>Recorded Mood History</span>
              </h3>
              <span className="text-[11px] text-slate-400 font-medium">
                {history.length} entries
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No entries recorded yet. Submit your first check-in!
              </p>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-[#fafcfb] border border-slate-200 text-xs space-y-2 card-interactive"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">
                          {item.mood_score >= 8 ? '😊' : item.mood_score >= 5 ? '😌' : '😔'}
                        </span>
                        <div>
                          <strong className="text-slate-900 block">{item.mood_label}</strong>
                          <span className="text-[10px] text-slate-400">
                            {new Date(item.recorded_at).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-full text-white font-extrabold text-[11px] bg-[#2D6A4F]">
                        {item.mood_score} / 10
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 font-medium">
                      Emotion: <strong className="text-[#1B4332]">{item.primary_emotion}</strong>
                    </div>

                    {item.triggers && item.triggers.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.triggers.map((trig, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                          >
                            #{trig}
                          </span>
                        ))}
                      </div>
                    )}

                    {item.notes && (
                      <p className="text-[11px] text-slate-600 italic bg-white p-2.5 rounded-xl border border-slate-100 leading-relaxed">
                        &ldquo;{item.notes}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BELOW SECTION: Dynamic Support Options Populated Directly From Real Ranking */}
      <section
        aria-label="Ranking-matched support options"
        className={`rounded-3xl p-6 sm:p-7 border ${tierTheme.cardBorder} ${tierTheme.softBg} space-y-5`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${tierTheme.badgeClass}`}>
                {ranking?.is_sufficient_data
                  ? ranking.support_category
                  : 'Profile Sync Pending'}
              </span>
              {dominantMoodTone && ranking?.is_sufficient_data && (
                <span className="px-2.5 py-1 rounded-full bg-white border border-[#e5ebe6] text-[11px] font-semibold text-[#1B4332]">
                  Detected Tone: <strong>{dominantMoodTone}</strong>
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-[#1B4332] pt-1">{tierTheme.headline}</h3>
            <p className="text-xs text-slate-600 max-w-2xl">{tierTheme.subtext}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {ranking?.is_sufficient_data && (
              <button
                type="button"
                onClick={() => {
                  setPopupTriggerReason('manual');
                  setShowOptionsPopup(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-xs btn-press cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pop Recommended Options</span>
              </button>
            )}
            {onOpenFinalRanking && (
              <button
                type="button"
                onClick={onOpenFinalRanking}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#1B4332] text-xs font-bold btn-press cursor-pointer"
              >
                <Award className="w-3.5 h-3.5 text-[#2D6A4F]" />
                <span>View Final Ranking</span>
              </button>
            )}
          </div>
        </div>

        {isLoadingRanking ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs font-semibold text-[#2D6A4F]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Syncing options with your latest wellness ranking...</span>
          </div>
        ) : rankingError ? (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{rankingError}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {tailoredOptions.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={opt.onSelect}
                  className="bg-white rounded-2xl p-4 border border-[#e5ebe6] shadow-xs card-interactive text-left flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`w-9 h-9 rounded-xl ${opt.accentBg} ${opt.accentText} flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${opt.accentBg} ${opt.accentText}`}>
                        {opt.badge}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#1B4332]">{opt.title}</h4>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{opt.description}</p>
                  </div>

                  <span className="text-[11px] font-bold text-[#2D6A4F] inline-flex items-center gap-1 pt-1">
                    <span>Open Option</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* POPPING RANKING-TAILORED OPTIONS MODAL */}
      {showOptionsPopup && ranking?.is_sufficient_data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ranking-options-modal-title"
          onClick={() => setShowOptionsPopup(false)}
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full border border-[#d8e8dc] shadow-2xl space-y-5 animate-scaleIn"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <span className={`inline-block px-3 py-0.5 rounded-full text-[10px] font-extrabold ${tierTheme.badgeClass}`}>
                  {ranking.support_category}
                </span>
                <h3 id="ranking-options-modal-title" className="text-lg font-bold text-[#1B4332]">
                  {popupTriggerReason === 'check-in'
                    ? `Mood Saved (${moodScore}/10) — Recommended Next Options`
                    : 'Your Ranking-Matched Wellness Options'}
                </h3>
                <p className="text-xs text-slate-500">
                  Selected directly from your assessment and companion emotional profile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOptionsPopup(false)}
                aria-label="Close options popup"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 btn-press cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {nextStepHint && (
              <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] text-xs text-[#1B4332]">
                <strong className="block text-[10px] uppercase tracking-wider text-[#2D6A4F] mb-1">
                  Suggested Focus
                </strong>
                <span>{nextStepHint}</span>
              </div>
            )}

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {tailoredOptions.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={opt.onSelect}
                    className="w-full p-3.5 rounded-2xl bg-white hover:bg-[#f4f7f5] border border-[#e5ebe6] card-interactive flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-10 h-10 rounded-xl ${opt.accentBg} ${opt.accentText} flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#1B4332] truncate">{opt.title}</p>
                        <p className="text-[11px] text-slate-500 line-clamp-2">{opt.description}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#2D6A4F] shrink-0" />
                  </button>
                );
              })}
            </div>

            {matchedQuote && (
              <div className="p-3.5 rounded-2xl bg-[#E8F5E9]/60 border border-[#d8e8dc] text-[11px] text-[#1B4332] flex items-start gap-2">
                <Quote className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
                <div>
                  <p className="italic font-serif">&ldquo;{matchedQuote.quote}&rdquo;</p>
                  <p className="text-[10px] text-[#557B69] font-semibold mt-0.5">— {matchedQuote.author}</p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {onOpenFinalRanking && (
                <button
                  type="button"
                  onClick={() => {
                    setShowOptionsPopup(false);
                    onOpenFinalRanking();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#f4f7f5] hover:bg-[#E8F5E9] border border-[#e5ebe6] text-xs font-bold text-[#1B4332] btn-press cursor-pointer"
                >
                  Open Final Ranking
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowOptionsPopup(false)}
                className="px-5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold btn-press cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MoodTrackingSection;

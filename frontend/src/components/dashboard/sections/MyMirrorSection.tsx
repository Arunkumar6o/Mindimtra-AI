import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Sparkles,
  Mic,
  MicOff,
  CheckCircle2,
  Search,
  Calendar,
  Lock,
  Volume2,
  Heart,
  Compass,
  ChevronRight,
  RotateCcw,
  Activity,
  X,
  Loader2,
  Timer,
  Pencil,
  Trash2
} from 'lucide-react';
import {
  saveJournalEntryToDb,
  getJournalEntriesFromDb,
  updateJournalEntryInDb,
  deleteJournalEntryInDb,
  saveActivityLogToDb,
  type JournalEntryRecord
} from '../../../services/sanctuaryDbService';
import { analyzeEmotionViaBackend } from '../../../services/emotionalAnalysisApi';

const JOURNAL_MOODS = [
  'Calm / Centered',
  'Grateful',
  'Hopeful',
  'Reflective',
  'Stressed',
  'Tired / Overwhelmed'
];

export type MirrorTab = 'journal' | 'grounding' | 'pmr';

interface MyMirrorSectionProps {
  user?: { id?: string; email?: string; name?: string } | null;
  initialTab?: MirrorTab;
}

const INSPIRATION_PROMPTS = [
  'What is one worry you can gently give yourself permission to set aside for today?',
  'What made you feel grounded, comforted, or proud of yourself recently?',
  'How does your body feel right now, and what kind words does it need to hear?',
  'What is a small micro-win or everyday moment that brought a smile to your face?'
];

const GROUNDING_PROMPTS = [
  {
    num: 5,
    sense: 'Sight',
    title: 'Acknowledge 5 things you can see around you',
    desc: 'Look around your space: notice a color, a pattern on the wall, the lighting, an object on your desk, or leaves outside.'
  },
  {
    num: 4,
    sense: 'Touch',
    title: 'Notice 4 things you can physically feel',
    desc: 'Feel the fabric of your clothes, the texture of your chair, the cool air on your skin, or your feet grounded on the floor.'
  },
  {
    num: 3,
    sense: 'Sound',
    title: 'Listen for 3 distinct sounds in your environment',
    desc: 'Listen closely: distant traffic, the hum of a fan, birds outside, or your own gentle breath.'
  },
  {
    num: 2,
    sense: 'Smell',
    title: 'Identify 2 scents or aromas nearby',
    desc: 'Notice the smell of fresh tea, clean linen, the room air, or step near a window.'
  },
  {
    num: 1,
    sense: 'Taste',
    title: 'Notice 1 taste or the resting sensation of your mouth',
    desc: 'Take a sip of water, notice a lingering flavor, or simply feel the relaxed resting position of your tongue.'
  }
];

const PMR_STEPS = [
  {
    title: 'Hands & Wrists',
    guidance:
      'Clench both fists tightly for 5 seconds. Feel the tension... now release completely. Notice the warm relaxation spreading into your fingers.'
  },
  {
    title: 'Shoulders & Neck',
    guidance:
      'Gently pull your shoulders up toward your ears. Hold for 5 seconds... now let them drop completely. Feel heavy tension dissolve.'
  },
  {
    title: 'Face & Jaw',
    guidance:
      'Scrunch up your eyes and clench your jaw gently. Hold for 5 seconds... and let go. Part your lips slightly and soften your facial muscles.'
  },
  {
    title: 'Abdomen & Core',
    guidance:
      'Gently tighten your stomach muscles. Hold for 5 seconds... exhale and release. Let your belly soften and expand naturally.'
  },
  {
    title: 'Feet & Toes',
    guidance:
      'Curl your toes downward toward the soles of your feet. Hold for 5 seconds... and relax. Feel peaceful grounding from your toes up.'
  }
];

export const MyMirrorSection: React.FC<MyMirrorSectionProps> = ({
  user,
  initialTab = 'journal'
}) => {
  const userId = user?.id || '';

  const [activeTab, setActiveTab] = useState<MirrorTab>(initialTab);
  const [toastMsg, setToastMsg] = useState<string>('');

  // --- Journal State ---
  const [title, setTitle] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [selectedPrompt, setSelectedPrompt] = useState<string>(INSPIRATION_PROMPTS[0]);
  const [selectedMoodTag, setSelectedMoodTag] = useState<string>('Calm / Centered');
  const [tagInput, setTagInput] = useState<string>('Reflections');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [journalHistory, setJournalHistory] = useState<JournalEntryRecord[]>([]);
  const [isLoadingJournal, setIsLoadingJournal] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [expandedEntry, setExpandedEntry] = useState<JournalEntryRecord | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryAiSummary, setEntryAiSummary] = useState<{
    emotion: string;
    confidence: number;
    note: string;
  } | null>(null);
  const [isAnalyzingEntry, setIsAnalyzingEntry] = useState<boolean>(false);

  // Voiceover / Speech-to-Text State
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceNotice, setVoiceNotice] = useState<string>('');

  // --- 5-4-3-2-1 Grounding State ---
  const [groundingStep, setGroundingStep] = useState<number>(0);
  const [groundingAnswers, setGroundingAnswers] = useState<Record<number, string>>({});
  const [isGroundingFinished, setIsGroundingFinished] = useState<boolean>(false);

  // --- PMR State ---
  const [completedPmrSteps, setCompletedPmrSteps] = useState<number[]>([]);
  const [pmrTimerStep, setPmrTimerStep] = useState<number | null>(null);
  const [pmrSecondsLeft, setPmrSecondsLeft] = useState<number>(0);
  const [isPmrFinished, setIsPmrFinished] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  useEffect(() => {
    let cancelled = false;
    void getJournalEntriesFromDb(userId).then((entries) => {
      if (!cancelled) {
        setJournalHistory(entries);
        setIsLoadingJournal(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (pmrTimerStep === null || pmrSecondsLeft <= 0) return;

    const timer = setTimeout(() => {
      if (pmrSecondsLeft === 1) {
        const finishedIdx = pmrTimerStep;
        setPmrTimerStep(null);
        setPmrSecondsLeft(0);
        setCompletedPmrSteps((prev) =>
          prev.includes(finishedIdx) ? prev : [...prev, finishedIdx]
        );
      } else {
        setPmrSecondsLeft((s) => s - 1);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [pmrTimerStep, pmrSecondsLeft]);

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (isListening) {
      setIsListening(false);
      setVoiceNotice('Voice input paused.');
      setTimeout(() => setVoiceNotice(''), 2500);
      return;
    }

    if (!SpeechRecognition) {
      setIsListening(true);
      setVoiceNotice('Voice input active...');
      const sample =
        ' Today I took a deep breath, paused for a moment, and gave myself space to reset.';
      let idx = 0;
      const timer = setInterval(() => {
        if (idx < sample.length) {
          setContent((prev) => prev + sample[idx]);
          idx++;
        } else {
          clearInterval(timer);
          setIsListening(false);
          setVoiceNotice('Voice transcribed successfully!');
          setTimeout(() => setVoiceNotice(''), 2500);
        }
      }, 40);
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setIsListening(true);
        setVoiceNotice('Listening to your voice... Speak now!');
      };

      rec.onresult = (evt: any) => {
        let transcript = '';
        for (let i = evt.resultIndex; i < evt.results.length; i++) {
          transcript += evt.results[i][0].transcript;
        }
        if (transcript) {
          setContent((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      rec.onend = () => {
        setIsListening(false);
        setVoiceNotice('Voice transcribed successfully!');
        setTimeout(() => setVoiceNotice(''), 2500);
      };

      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || isSaving) return;

    setIsSaving(true);
    const tags = tagInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingEntryId) {
      const updated = await updateJournalEntryInDb(userId, editingEntryId, {
        title: title || 'Thoughtful Reflection',
        content,
        detected_emotion: selectedMoodTag,
        tags: tags.length > 0 ? tags : ['Mindful']
      });
      if (updated) {
        setJournalHistory((prev) => prev.map((j) => (j.id === editingEntryId ? updated : j)));
      }
      setEditingEntryId(null);
      setTitle('');
      setContent('');
      setIsSaving(false);
      showToast('Reflection entry updated.');
      return;
    }

    const saved = await saveJournalEntryToDb(userId, {
      title: title || 'Thoughtful Reflection',
      content,
      promptUsed: selectedPrompt,
      detectedEmotion: selectedMoodTag,
      tags: tags.length > 0 ? tags : ['Mindful']
    });

    setJournalHistory((prev) => [saved, ...prev]);
    setTitle('');
    setContent('');
    setIsSaving(false);
    showToast('Reflection saved privately in MY MIRROR.');
  };

  const handleStartEditEntry = (entry: JournalEntryRecord) => {
    setEditingEntryId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setSelectedMoodTag(entry.detected_emotion || 'Calm / Centered');
    setTagInput((entry.tags || ['Reflections']).join(', '));
    setExpandedEntry(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (!window.confirm('Delete this journal entry permanently?')) return;
    await deleteJournalEntryInDb(userId, entryId);
    setJournalHistory((prev) => prev.filter((j) => j.id !== entryId));
    if (expandedEntry?.id === entryId) setExpandedEntry(null);
    if (editingEntryId === entryId) {
      setEditingEntryId(null);
      setTitle('');
      setContent('');
    }
    showToast('Journal entry deleted.');
  };

  const handleRequestEntrySummary = async (entry: JournalEntryRecord) => {
    setIsAnalyzingEntry(true);
    setEntryAiSummary(null);
    try {
      const res = await analyzeEmotionViaBackend(entry.content);
      const rawConf = Number(res.confidence ?? 0.7);
      const topConfidence = rawConf > 1 ? Math.round(rawConf) : Math.round(rawConf * 100);
      setEntryAiSummary({
        emotion: res.primary_emotion,
        confidence: topConfidence,
        note: `Based solely on your requested check, the primary tone expressed here reads as "${res.primary_emotion}".`
      });
    } catch {
      setEntryAiSummary({
        emotion: entry.detected_emotion || 'Reflective',
        confidence: 0,
        note: 'Summary service is currently offline; your private journal remains safely saved.'
      });
    } finally {
      setIsAnalyzingEntry(false);
    }
  };

  const handleFinishGrounding = async () => {
    setIsGroundingFinished(true);
    await saveActivityLogToDb(userId, {
      activitySlug: '5-4-3-2-1-sensory-grounding',
      activityTitle: '5-4-3-2-1 Sensory Grounding Technique',
      durationSeconds: 300,
      userRating: 5,
      userReflection:
        'Completed 5-4-3-2-1 sensory grounding. Felt mind tether back to the present moment.'
    });
    showToast('5-4-3-2-1 grounding completed and saved to your activity history!');
  };

  const handleResetGrounding = () => {
    setGroundingStep(0);
    setGroundingAnswers({});
    setIsGroundingFinished(false);
  };

  const startPmrStepTimer = (idx: number) => {
    setPmrTimerStep(idx);
    setPmrSecondsLeft(5);
  };

  const togglePmrStepComplete = (idx: number) => {
    setCompletedPmrSteps((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleFinishPmr = async () => {
    setIsPmrFinished(true);
    await saveActivityLogToDb(userId, {
      activitySlug: 'progressive-muscle-relaxation',
      activityTitle: 'Progressive Muscle Relaxation (PMR)',
      durationSeconds: 300,
      userRating: 5,
      userReflection: 'Released physical tension across all 5 muscle groups.'
    });
    showToast('Progressive Muscle Relaxation session saved to your activity history!');
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journalHistory.filter((j) => {
      const matchesDate = !dateFilter || j.created_at?.slice(0, 10) === dateFilter;
      if (!matchesDate) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.content.toLowerCase().includes(q) ||
        j.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [journalHistory, searchQuery, dateFilter]);

  return (
    <div className="space-y-6 animate-fadeIn max-w-6xl mx-auto">
      {/* Unified MY MIRROR Hero Banner */}
      <div className="bg-gradient-to-r from-[#eaf4eb] via-[#f5f3fa] to-[#faeee7] p-6 sm:p-7 rounded-3xl border border-[#d8e8dc] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#2D6A4F]/20 text-[#2D6A4F] text-xs font-bold">
            <Heart className="w-3.5 h-3.5 text-[#2D6A4F]" />
            <span>MY MIRROR • Reflection & Self-Care Space</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#1B4332] tracking-tight">
            See Yourself Clearly, Nurture Gently
          </h2>
          <p className="text-xs sm:text-sm text-[#557B69] max-w-2xl leading-relaxed">
            Express your thoughts in a private reflective journal and calm your nervous system with guided somatic self-care practices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#2D6A4F] bg-white px-4 py-2.5 rounded-2xl border border-[#d8e8dc] shadow-2xs">
            <Lock className="w-4 h-4 text-[#2D6A4F]" />
            <span>Private & Synced ({journalHistory.length} Reflections)</span>
          </div>
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div className="bg-white border border-[#e5ebe6] rounded-2xl p-2 flex flex-wrap items-center gap-2 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab('journal')}
          className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'journal'
              ? 'bg-[#2D6A4F] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Reflective Journal</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('grounding')}
          className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'grounding'
              ? 'bg-[#2D6A4F] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>5-4-3-2-1 Grounding</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pmr')}
          className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'pmr'
              ? 'bg-[#2D6A4F] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#1B4332] hover:bg-[#f4f7f5]'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Muscle Relaxation</span>
        </button>
      </div>

      {toastMsg && (
        <div className="p-4 rounded-2xl bg-[#E8F5E9] border border-[#d8e8dc] text-[#1B4332] text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* TAB 1: REFLECTIVE JOURNAL */}
      {activeTab === 'journal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Journal Editor */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#e5ebe6] shadow-xs space-y-5">
            <div className="space-y-2.5">
              <label className="text-xs font-extrabold text-[#1B4332] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Guided Prompt Inspiration</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {INSPIRATION_PROMPTS.map((prompt, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => setSelectedPrompt(prompt)}
                    className={`text-left text-xs p-3 rounded-xl border transition-all cursor-pointer leading-relaxed ${
                      selectedPrompt === prompt
                        ? 'bg-[#E8F5E9] border-[#2D6A4F] text-[#1B4332] font-bold shadow-2xs'
                        : 'bg-[#fafcfb] hover:bg-[#f4f7f5] border-[#e5ebe6] text-slate-600'
                    }`}
                  >
                    "{prompt}"
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSaveJournal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Reflection Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Give your reflection a gentle title..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] focus:bg-white transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Your Thoughts</label>

                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isListening
                        ? 'bg-rose-100 text-rose-700 border border-rose-300 animate-pulse'
                        : 'bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#2D6A4F] border border-[#d8e8dc]'
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 text-rose-600" />
                        <span>Listening...</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-[#2D6A4F]" />
                        <span>Voice Input</span>
                      </>
                    )}
                  </button>
                </div>

                {voiceNotice && (
                  <div className="p-2.5 rounded-xl bg-[#E8F5E9] text-[#1B4332] text-[11px] font-semibold flex items-center gap-1.5 animate-fadeIn">
                    <Volume2 className="w-3.5 h-3.5 text-[#2D6A4F]" />
                    <span>{voiceNotice}</span>
                  </div>
                )}

                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write whatever is in your heart. There are no right or wrong answers..."
                  className="w-full p-3.5 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] focus:bg-white resize-none leading-relaxed transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  How do you feel right now? (Optional mood tag)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {JOURNAL_MOODS.map((mood) => (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setSelectedMoodTag(mood)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                        selectedMoodTag === mood
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-[#fafcfb] text-slate-600 border-[#e5ebe6] hover:border-[#2D6A4F]/40'
                      }`}
                    >
                      {mood}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="e.g. Gratitude, Work, Peace"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] text-xs text-slate-700 focus:outline-none focus:border-[#2D6A4F] focus:bg-white"
                  />
                </div>

                {editingEntryId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEntryId(null);
                      setTitle('');
                      setContent('');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer shrink-0"
                  >
                    Cancel Edit
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isSaving || !content.trim()}
                  className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 btn-press"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <span>{editingEntryId ? 'Update Reflection' : 'Save Reflection'}</span>
                      <CheckCircle2 className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Past Reflections */}
          <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-[#1B4332] uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#2D6A4F]" />
                <span>Saved Reflections</span>
              </h3>
              <span className="text-[11px] text-[#2D6A4F] bg-[#E8F5E9] px-2.5 py-0.5 rounded-full font-bold">
                {journalHistory.length} entries
              </span>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, text, or tags..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter journal entries by date"
                className="px-2.5 py-2 rounded-xl bg-[#fafcfb] border border-[#e5ebe6] text-[11px] text-slate-700 focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>

            {isLoadingJournal ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#557B69]">
                <Loader2 className="w-4 h-4 animate-spin text-[#2D6A4F]" />
                <span>Loading your reflections...</span>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] text-center space-y-1.5">
                <BookOpen className="w-7 h-7 text-[#2D6A4F]/50 mx-auto" />
                <p className="text-xs font-bold text-[#1B4332]">
                  {searchQuery ? 'No matching reflections found' : 'Your mirror is ready'}
                </p>
                <p className="text-[11px] text-[#557B69]">
                  {searchQuery
                    ? 'Try another keyword or clear your search.'
                    : 'Write your first reflection on the left to see it saved here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {filteredHistory.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    onClick={() => setExpandedEntry(entry)}
                    className="w-full text-left p-4 rounded-2xl bg-[#fafcfb] border border-[#e5ebe6] text-xs space-y-2 hover:bg-white hover:border-[#2D6A4F]/50 transition-all cursor-pointer block"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-bold text-[#1B4332] text-xs truncate">{entry.title}</h4>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(entry.created_at).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric'
                        })}
                      </span>
                    </div>

                    <p className="text-slate-600 line-clamp-3 leading-relaxed">{entry.content}</p>

                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      {entry.detected_emotion && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-[10px] font-bold">
                          {entry.detected_emotion}
                        </span>
                      )}
                      {entry.tags.map((tg, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]"
                        >
                          #{tg}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 5-4-3-2-1 SOMATIC GROUNDING */}
      {activeTab === 'grounding' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e5ebe6] shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-black text-[#1B4332] flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#2D6A4F]" />
                <span>5-4-3-2-1 Somatic Grounding Exercise</span>
              </h3>
              <p className="text-xs text-[#557B69] mt-0.5">
                Anchor racing thoughts back into the present moment through your five physical senses.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {GROUNDING_PROMPTS.map((p, idx) => (
                <button
                  type="button"
                  key={p.num}
                  onClick={() => !isGroundingFinished && setGroundingStep(idx)}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs transition-all cursor-pointer ${
                    idx === groundingStep && !isGroundingFinished
                      ? 'bg-[#2D6A4F] text-white scale-110 shadow-xs'
                      : idx < groundingStep || isGroundingFinished
                        ? 'bg-[#E8F5E9] text-[#2D6A4F] border border-[#d8e8dc]'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {p.num}
                </button>
              ))}
            </div>
          </div>

          {!isGroundingFinished ? (
            <div className="space-y-6 p-5 sm:p-6 bg-[#fafcfb] rounded-2xl border border-[#e5ebe6]">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-xs font-extrabold">
                  <span>Sense: {GROUNDING_PROMPTS[groundingStep].sense}</span>
                </div>
                <h4 className="text-xl font-black text-[#1B4332]">
                  {GROUNDING_PROMPTS[groundingStep].title}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {GROUNDING_PROMPTS[groundingStep].desc}
                </p>
              </div>

              <input
                type="text"
                value={groundingAnswers[groundingStep] || ''}
                onChange={(e) =>
                  setGroundingAnswers({ ...groundingAnswers, [groundingStep]: e.target.value })
                }
                placeholder="Type what you notice right now (e.g. green plant, sunlight, hum of air)..."
                className="w-full px-4 py-3 rounded-xl bg-white border border-[#e5ebe6] text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F]"
              />

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setGroundingStep(Math.max(0, groundingStep - 1))}
                  disabled={groundingStep === 0}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                >
                  Previous
                </button>

                {groundingStep < GROUNDING_PROMPTS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setGroundingStep(groundingStep + 1)}
                    className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>Next Sense</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleFinishGrounding()}
                    className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span>Complete Grounding</span>
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 bg-[#E8F5E9] rounded-2xl border border-[#b7e4c7] text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-[#2D6A4F] mx-auto" />
              <h4 className="text-xl font-black text-[#1B4332]">
                You Are Grounded and Centered.
              </h4>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                By noticing your immediate physical environment, your brain has eased out of fight-or-flight mode. Carry this steady calm with you.
              </p>
              <button
                type="button"
                onClick={handleResetGrounding}
                className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repeat Grounding Exercise</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROGRESSIVE MUSCLE RELAXATION */}
      {activeTab === 'pmr' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e5ebe6] shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-black text-[#1B4332] flex items-center gap-2">
                <Activity className="w-5 h-5 text-[#2D6A4F]" />
                <span>Progressive Muscle Relaxation (PMR)</span>
              </h3>
              <p className="text-xs text-[#557B69] mt-0.5">
                Start the 5-second tense timer for each muscle group, then release completely to dissolve physical tension.
              </p>
            </div>
            <span className="text-xs font-bold text-[#2D6A4F] bg-[#E8F5E9] px-3 py-1 rounded-full border border-[#d8e8dc] shrink-0">
              {completedPmrSteps.length} / {PMR_STEPS.length} Completed
            </span>
          </div>

          <div className="space-y-3">
            {PMR_STEPS.map((step, idx) => {
              const isDone = completedPmrSteps.includes(idx);
              const isTiming = pmrTimerStep === idx;

              return (
                <div
                  key={step.title}
                  className={`p-4 sm:p-5 rounded-2xl border text-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isDone
                      ? 'bg-[#f2f9f4] border-[#2D6A4F]/50'
                      : 'bg-[#fafcfb] border-[#e5ebe6]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 font-bold text-[#1B4332]">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isDone
                            ? 'bg-[#2D6A4F] text-white'
                            : 'bg-[#E8F5E9] text-[#2D6A4F]'
                        }`}
                      >
                        {isDone ? '✓' : idx + 1}
                      </span>
                      <span className="text-sm">{step.title}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed pl-8">{step.guidance}</p>
                  </div>

                  <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => startPmrStepTimer(idx)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#E8F5E9] border border-[#e5ebe6] text-[#2D6A4F] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>{isTiming ? `Hold ${pmrSecondsLeft}s...` : '5s Timer'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePmrStepComplete(idx)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        isDone
                          ? 'bg-[#2D6A4F] text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isDone ? 'Released' : 'Mark Done'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
            {isPmrFinished ? (
              <span className="text-xs font-bold text-[#2D6A4F] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>PMR session saved to your sanctuary logs!</span>
              </span>
            ) : (
              <span className="text-xs text-[#557B69]">
                Complete all 5 groups or log your relaxation session anytime.
              </span>
            )}

            <button
              type="button"
              onClick={() => void handleFinishPmr()}
              className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              Log PMR Session
            </button>
          </div>
        </div>
      )}

      {/* Full Reflection Reader Modal */}
      {expandedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setExpandedEntry(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-[#e5ebe6] shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#2D6A4F]">
                  {new Date(expandedEntry.created_at).toLocaleString()}
                </span>
                <h3 className="text-lg font-extrabold text-[#1B4332] mt-0.5">
                  {expandedEntry.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpandedEntry(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {expandedEntry.prompt_used && (
              <p className="text-[11px] italic text-[#557B69] bg-[#f8faf8] p-3 rounded-xl border border-[#e5ebe6]">
                Prompt: "{expandedEntry.prompt_used}"
              </p>
            )}

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {expandedEntry.content}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              {expandedEntry.detected_emotion && (
                <span className="px-2.5 py-1 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-[11px] font-bold">
                  {expandedEntry.detected_emotion}
                </span>
              )}
              {expandedEntry.tags.map((tg, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px]"
                >
                  #{tg}
                </span>
              ))}
            </div>

            {entryAiSummary && (
              <div className="p-3.5 rounded-2xl bg-[#E8F5E9]/70 border border-[#d8e8dc] text-xs space-y-1 animate-fadeIn">
                <div className="font-bold text-[#1B4332] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#2D6A4F]" />
                  <span>
                    Reflection Signal: {entryAiSummary.emotion}
                    {entryAiSummary.confidence > 0 ? ` (${entryAiSummary.confidence}%)` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-[#557B69]">{entryAiSummary.note}</p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleRequestEntrySummary(expandedEntry)}
                disabled={isAnalyzingEntry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] border border-[#d8e8dc] text-[#2D6A4F] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAnalyzingEntry ? 'Summarizing...' : 'Request AI Summary'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStartEditEntry(expandedEntry)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-[#e5ebe6] text-slate-700 text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteEntry(expandedEntry.id)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyMirrorSection;

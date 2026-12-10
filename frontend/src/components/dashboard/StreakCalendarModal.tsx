import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Flame,
  CalendarDays,
  Sparkles,
  CheckCircle2,
  Sprout,
  Heart,
  BookOpen,
  Wind
} from 'lucide-react';
import type {
  ActivityLogRecord,
  JournalEntryRecord,
  MoodEntryRecord
} from '../../services/sanctuaryDbService';
import { computeGentleStreaks } from '../../utils/wellnessAchievements';
import { useCountUp } from '../../hooks/useCountUp';

interface StreakCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  loginDates: string[];
  moodEntries: MoodEntryRecord[];
  activityLogs: ActivityLogRecord[];
  journalEntries: JournalEntryRecord[];
  isLoading?: boolean;
}

function toYmd(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const StreakCalendarModal: React.FC<StreakCalendarModalProps> = ({
  isOpen,
  onClose,
  loginDates,
  moodEntries,
  activityLogs,
  journalEntries,
  isLoading = false
}) => {
  const [isClosing, setIsClosing] = useState(false);
  const [viewDate, setViewDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayKey, setSelectedDayKey] = useState(() => toYmd(new Date()));

  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
    }
  }, [isOpen]);

  const handleClose = () => {
    setIsClosing(true);
    window.setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 180);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const streaks = useMemo(
    () => computeGentleStreaks(moodEntries, activityLogs, journalEntries, loginDates),
    [moodEntries, activityLogs, journalEntries, loginDates]
  );

  // Build per-day activity map from real stored records + login dates
  const dayStatsMap = useMemo(() => {
    const map: Record<
      string,
      { loggedIn: boolean; moods: number; activities: number; journals: number }
    > = {};

    const ensure = (k: string) => {
      if (!map[k]) map[k] = { loggedIn: false, moods: 0, activities: 0, journals: 0 };
      return map[k];
    };

    loginDates.forEach((d) => {
      if (d) ensure(d).loggedIn = true;
    });
    moodEntries.forEach((m) => {
      const k = toYmd(new Date(m.recorded_at));
      if (k && !k.includes('NaN')) ensure(k).moods += 1;
    });
    activityLogs.forEach((a) => {
      const k = toYmd(new Date(a.completed_at));
      if (k && !k.includes('NaN')) ensure(k).activities += 1;
    });
    journalEntries.forEach((j) => {
      const k = toYmd(new Date(j.created_at));
      if (k && !k.includes('NaN')) ensure(k).journals += 1;
    });

    return map;
  }, [loginDates, moodEntries, activityLogs, journalEntries]);

  const todayKey = toYmd(new Date());

  // Compute consecutive streak set ending today/yesterday for flame sticker highlighting
  const streakDayKeys = useMemo(() => {
    const keys = new Set<string>();
    const cur = new Date();
    if (!dayStatsMap[toYmd(cur)]) {
      cur.setDate(cur.getDate() - 1);
    }
    while (dayStatsMap[toYmd(cur)]) {
      keys.add(toYmd(cur));
      cur.setDate(cur.getDate() - 1);
    }
    return keys;
  }, [dayStatsMap]);

  // Weekly Mon-Sun current week strip
  const currentWeekDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);
    const shortLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return shortLabels.map((lbl, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = toYmd(d);
      const info = dayStatsMap[key];
      const checkIns = info ? info.moods + info.activities + info.journals : 0;
      return {
        label: lbl,
        dateNum: d.getDate(),
        key,
        active: Boolean(info),
        checkIns,
        isToday: key === todayKey
      };
    });
  }, [dayStatsMap, todayKey]);

  // Month grid cells (Monday-first)
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;

  const activeDaysThisMonth = useMemo(() => {
    let count = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (dayStatsMap[key]) count += 1;
    }
    return count;
  }, [daysInMonth, year, month, dayStatsMap]);

  const monthConsistencyPct = Math.round((activeDaysThisMonth / daysInMonth) * 100);
  const animatedStreak = useCountUp(isOpen ? streaks.activeStreakDays : 0, 550);
  const animatedWeeklyCheckIns = useCountUp(isOpen ? streaks.weeklyTotalCheckIns : 0, 550);
  const animatedMonthlyDays = useCountUp(isOpen ? activeDaysThisMonth : 0, 550);

  const selectedDayInfo = dayStatsMap[selectedDayKey] || {
    loggedIn: false,
    moods: 0,
    activities: 0,
    journals: 0
  };
  const selectedTotalCheckIns =
    selectedDayInfo.moods + selectedDayInfo.activities + selectedDayInfo.journals;

  const stickerTier =
    streaks.activeStreakDays >= 7
      ? { emoji: '🌟', label: '7+ Day Radiant Rhythm', bg: 'bg-amber-50 border-amber-200 text-amber-800' }
      : streaks.activeStreakDays >= 3
        ? { emoji: '🔥', label: 'Steady Glow Sticker', bg: 'bg-emerald-50 border-emerald-200 text-[#1B4332]' }
        : { emoji: '🌱', label: 'Mindful Sprout', bg: 'bg-[#E8F5E9] border-[#d8e8dc] text-[#2D6A4F]' };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wellness Login Streak and Weekly Check-In Calendar"
      onClick={handleClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/40 ${
        isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl bg-white rounded-3xl border border-[#e5ebe6] shadow-2xl overflow-hidden ${
          isClosing ? 'animate-calendar-out' : 'animate-calendar-in'
        }`}
      >
        {/* Top Modal Header with Sticker */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#eaf4eb] via-[#f5f3fa] to-[#faeee7] border-b border-[#d8e8dc] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#2D6A4F] text-white flex items-center justify-center shadow-md shrink-0 transition-transform duration-300 hover:rotate-3">
              <CalendarDays className="w-5 h-5 text-emerald-100" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-[#1B4332] tracking-tight">
                  Wellness Calendar &amp; Streak
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${stickerTier.bg}`}
                >
                  <span>{stickerTier.emoji}</span>
                  <span>{stickerTier.label}</span>
                </span>
              </div>
              <p className="text-[11px] text-[#557B69]">
                Real-time login day streak, weekly check-ins &amp; daily presence history
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close calendar"
            className="p-2 rounded-full bg-white/80 hover:bg-white border border-[#e5ebe6] text-slate-500 hover:text-[#1B4332] transition-colors cursor-pointer shrink-0 btn-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {isLoading ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="h-20 rounded-2xl skeleton-shimmer" />
              <div className="h-20 rounded-2xl skeleton-shimmer" />
              <div className="h-20 rounded-2xl skeleton-shimmer" />
            </div>
          ) : (
            <>
              {/* Real-Time Analytics KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] card-interactive space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Flame className="w-3.5 h-3.5 text-amber-500" />
                    Login Day Streak
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-[#1B4332]">{animatedStreak}</span>
                    <span className="text-xs font-bold text-[#2D6A4F]">
                      {streaks.activeStreakDays === 1 ? 'Day' : 'Days'} 🔥
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">Consecutive active days</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] card-interactive space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Sparkles className="w-3.5 h-3.5 text-[#2D6A4F]" />
                    Weekly Check-Ins
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-[#1B4332]">
                      {animatedWeeklyCheckIns}
                    </span>
                    <span className="text-xs font-bold text-[#2D6A4F]">total</span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {streaks.weeklyActiveDays}/7 active days this week
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#f8faf8] border border-[#e5ebe6] card-interactive space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                    Monthly Presence
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-[#1B4332]">
                      {animatedMonthlyDays}
                    </span>
                    <span className="text-xs font-bold text-[#2D6A4F]">
                      days ({monthConsistencyPct}%)
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {viewDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                  </p>
                </div>
              </div>

              {/* This Week's Day-by-Day Rhythm Pill Row */}
              <div className="p-3.5 rounded-2xl bg-[#E8F5E9]/45 border border-[#d8e8dc] space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#1B4332]">
                  <span>This Week&apos;s Check-In Rhythm</span>
                  <span className="text-[#2D6A4F]">{streaks.weeklyActiveDays}/7 Days Active 🌱</span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {currentWeekDays.map((wd) => (
                    <button
                      key={wd.key}
                      type="button"
                      onClick={() => setSelectedDayKey(wd.key)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer btn-press ${
                        wd.active
                          ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white shadow-xs'
                          : wd.isToday
                            ? 'bg-white border-[#2D6A4F] text-[#1B4332]'
                            : 'bg-white/80 border-[#e5ebe6] text-slate-500'
                      }`}
                    >
                      <span className="block text-[9px] font-bold uppercase opacity-80">
                        {wd.label}
                      </span>
                      <span className="block text-xs font-extrabold mt-0.5">
                        {wd.active ? '✓' : wd.dateNum}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Monthly Calendar Grid */}
              <div className="bg-[#fafcfb] rounded-2xl p-4 border border-[#e5ebe6] space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setViewDate(new Date(year, month - 1, 1))}
                    aria-label="Previous month"
                    className="p-1.5 rounded-xl bg-white border border-[#e5ebe6] text-slate-600 hover:text-[#2D6A4F] cursor-pointer btn-press"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#1B4332]">
                      {viewDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
                        setSelectedDayKey(todayKey);
                      }}
                      className="px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#2D6A4F] text-[10px] font-bold cursor-pointer hover:bg-[#D8F3DC]"
                    >
                      Today
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewDate(new Date(year, month + 1, 1))}
                    aria-label="Next month"
                    className="p-1.5 rounded-xl bg-white border border-[#e5ebe6] text-slate-600 hover:text-[#2D6A4F] cursor-pointer btn-press"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold uppercase text-slate-400">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: leadingBlanks }).map((_, i) => (
                    <div key={`blank-${i}`} className="h-10" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                    const info = dayStatsMap[key];
                    const checkIns = info ? info.moods + info.activities + info.journals : 0;
                    const isActive = Boolean(info);
                    const isStreak = streakDayKeys.has(key);
                    const isToday = key === todayKey;
                    const isSelected = key === selectedDayKey;

                    const sticker = isStreak ? '🔥' : checkIns > 0 ? '💚' : isActive ? '✨' : '';

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedDayKey(key)}
                        className={`relative h-10 rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-all cursor-pointer btn-press ${
                          isSelected
                            ? 'ring-2 ring-[#2D6A4F] ring-offset-1 border-[#2D6A4F] bg-[#E8F5E9] text-[#1B4332]'
                            : isActive
                              ? 'bg-[#E8F5E9]/65 border-[#cde0d3] text-[#1B4332] hover:bg-[#D8F3DC]'
                              : isToday
                                ? 'bg-white border-[#2D6A4F] text-[#2D6A4F]'
                                : 'bg-white border-[#e5ebe6] text-slate-500 hover:border-[#cde0d3]'
                        }`}
                      >
                        <span className="leading-none">{dayNum}</span>
                        {sticker && (
                          <span className="text-[9px] leading-none mt-0.5" aria-hidden="true">
                            {sticker}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Breakdown + Supportive Analyst Summary */}
              <div className="p-4 rounded-2xl bg-white border border-[#e5ebe6] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1B4332]">
                    {new Date(`${selectedDayKey}T12:00:00`).toLocaleDateString([], {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      selectedDayInfo.loggedIn || selectedTotalCheckIns > 0
                        ? 'bg-[#E8F5E9] text-[#2D6A4F]'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {selectedDayInfo.loggedIn || selectedTotalCheckIns > 0
                      ? 'Active Wellness Day'
                      : 'Rest Day (Zero Pressure)'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>
                      <strong>{selectedDayInfo.moods}</strong> Moods
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" />
                    <span>
                      <strong>{selectedDayInfo.activities}</strong> Activities
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-[#f8faf8] border border-[#e5ebe6] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>
                      <strong>{selectedDayInfo.journals}</strong> Notes
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-[#557B69] pt-1">{streaks.supportiveNote}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

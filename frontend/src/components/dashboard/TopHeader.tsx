import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  User,
  LogOut,
  Settings as SettingsIcon,
  Globe,
  Menu,
  ArrowRight,
  Sparkles,
  Heart,
  Smile,
  Sun,
  Moon,
  BarChart3,
  MessageSquareHeart,
  CheckCheck,
  CalendarDays
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  getExtendedPreferences,
  getWellnessGoals,
  getUserPreferences,
  recordAndGetLoginDates,
  getMoodEntriesFromDb,
  getActivityLogsFromDb,
  getJournalEntriesFromDb,
  type MoodEntryRecord,
  type ActivityLogRecord,
  type JournalEntryRecord
} from '../../services/sanctuaryDbService';
import { computeGentleStreaks } from '../../utils/wellnessAchievements';
import { StreakCalendarModal } from './StreakCalendarModal';
import type { SidebarTab } from './Sidebar';

interface NotificationEntry {
  id: string;
  title: string;
  body: string;
  category: 'Mood' | 'Journal' | 'Activity' | 'Report' | 'Companion';
  tab: SidebarTab;
  timeLabel: string;
}

interface TopHeaderProps {
  userName?: string;
  userEmail?: string;
  userId?: string;
  onLogout?: () => void;
  onOpenLanguageDrawer?: () => void;
  onOpenSettings?: () => void;
  onNavigateTab?: (tab: SidebarTab) => void;
  onToggleMobileSidebar?: () => void;
  onThemeChanged?: (theme: 'light' | 'dark') => void;
}

const SEARCH_ITEMS: { label: string; category: string; tab: SidebarTab; keywords: string }[] = [
  { label: 'Dashboard Overview', category: 'Home', tab: 'dashboard', keywords: 'home summary mood wellness' },
  { label: 'AI Companion — Text & Voice Chat', category: 'Companion', tab: 'companion', keywords: 'ai companion chat talk voice conversation memory' },
  { label: 'Mood Tracking', category: 'Check-In', tab: 'mood', keywords: 'mood feeling emotion score trigger check in' },
  { label: 'MY MIRROR — Journal & Grounding', category: 'Reflection', tab: 'my-mirror', keywords: 'mirror journal write diary reflection self care 5-4-3-2-1 grounding muscle relaxation pmr' },
  { label: 'Final Ranking', category: 'Wellness Profile', tab: 'final-ranking', keywords: 'final ranking combined support profile assessment conversation emotions summary' },
  { label: 'Weekly Wellness Report', category: 'Reports', tab: 'weekly-report', keywords: 'weekly monthly report export pdf chart summary trend' },
  { label: 'Meditation & Breathing', category: 'Calm', tab: 'meditation', keywords: 'meditation breathing 4-7-8 box breath timer breather calm' },
  { label: 'My Activity', category: 'Tasks', tab: 'activities', keywords: 'activity personalized mental tasks gratitude sleep mindfulness habits' },
  { label: 'Therapy Contact — Therapists & Helplines', category: 'Support', tab: 'therapy-contact', keywords: 'therapy therapist doctor appointment book helpline crisis emergency hotline guide resource' },
  { label: 'Community', category: 'Peers', tab: 'community', keywords: 'community peer share support post encouragement' },
  { label: 'Goals', category: 'Habits', tab: 'goals', keywords: 'goals habits streak daily progress' },
  { label: 'Settings & Preferences', category: 'Account', tab: 'settings', keywords: 'settings profile language theme export data reminders' }
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  userName = 'Friend',
  userEmail,
  userId = '',
  onLogout,
  onOpenLanguageDrawer,
  onOpenSettings,
  onNavigateTab,
  onToggleMobileSidebar,
  onThemeChanged
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('mindmitra_notif_read_ids');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  // Real-time Login Streak & Calendar State
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarLoadedOnce, setCalendarLoadedOnce] = useState(false);
  const [loginDates, setLoginDates] = useState<string[]>([]);
  const [calMoods, setCalMoods] = useState<MoodEntryRecord[]>([]);
  const [calActivities, setCalActivities] = useState<ActivityLogRecord[]>([]);
  const [calJournals, setCalJournals] = useState<JournalEntryRecord[]>([]);

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const { selectedLanguageObj, openLanguageDrawer, t } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();

  const refreshCalendarMetrics = async (silent = false) => {
    if (!userId) return;
    if (!silent) setCalendarLoading(true);
    try {
      const [dates, mList, aList, jList] = await Promise.all([
        recordAndGetLoginDates(userId),
        getMoodEntriesFromDb(userId).catch(() => []),
        getActivityLogsFromDb(userId).catch(() => []),
        getJournalEntriesFromDb(userId).catch(() => [])
      ]);
      setLoginDates(dates);
      setCalMoods(mList);
      setCalActivities(aList);
      setCalJournals(jList);
      setCalendarLoadedOnce(true);
    } finally {
      if (!silent) setCalendarLoading(false);
    }
  };

  useEffect(() => {
    if (!userId) return;
    void refreshCalendarMetrics(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const liveStreakStats = useMemo(
    () => computeGentleStreaks(calMoods, calActivities, calJournals, loginDates),
    [calMoods, calActivities, calJournals, loginDates]
  );

  useEffect(() => {
    let cancelled = false;
    const todayStr = new Date().toISOString().split('T')[0];

    void Promise.all([
      userId ? getUserPreferences(userId).catch(() => null) : Promise.resolve(null),
      userId ? getExtendedPreferences(userId).catch(() => null) : Promise.resolve(null),
      userId ? getWellnessGoals(userId).catch(() => []) : Promise.resolve([])
    ]).then(([corePrefs, extPrefs, goals]) => {
      if (cancelled) return;
      const list: NotificationEntry[] = [];
      const reminderDaily = corePrefs?.daily_reminder_enabled ?? true;
      const reminderAct = extPrefs?.reminderActivities ?? true;
      const reminderJournal = extPrefs?.reminderJournal ?? true;
      const reminderReport = extPrefs?.reminderWeeklyReport ?? true;
      const unfinishedGoals = (goals || []).filter((g) => !g.completed_days.includes(todayStr));

      if (reminderDaily) {
        list.push({
          id: `mood-${todayStr}`,
          title: "Log today's mood check-in",
          body: 'Takes 20 seconds to capture how your day feels.',
          category: 'Mood',
          tab: 'mood',
          timeLabel: corePrefs?.daily_reminder_time || 'Today'
        });
      }
      if (reminderAct) {
        list.push({
          id: `act-${todayStr}`,
          title:
            unfinishedGoals.length > 0
              ? `${unfinishedGoals.length} daily goal(s) waiting gently`
              : "Explore today's wellness activity",
          body: 'Try a calm 3-minute breathing or gratitude pause.',
          category: 'Activity',
          tab: 'activities',
          timeLabel: 'Suggested'
        });
      }
      if (reminderJournal) {
        list.push({
          id: `journal-${todayStr}`,
          title: 'Private MY MIRROR reflection',
          body: 'Set down a quiet thought or use 5-4-3-2-1 grounding.',
          category: 'Journal',
          tab: 'my-mirror',
          timeLabel: 'Evening'
        });
      }
      if (reminderReport) {
        list.push({
          id: `report-${todayStr}`,
          title: 'Weekly Wellness Report ready',
          body: 'View mood patterns, activity rhythm & trends.',
          category: 'Report',
          tab: 'weekly-report',
          timeLabel: 'Weekly'
        });
      }
      list.push({
        id: 'companion-anytime',
        title: 'Check in with MindMitra',
        body: 'Start a natural text or two-way voice reflection anytime.',
        category: 'Companion',
        tab: 'companion',
        timeLabel: 'Anytime'
      });

      setNotifications(list);
    });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;
  const visibleNotifications =
    notifFilter === 'unread'
      ? notifications.filter((n) => !readIds.includes(n.id))
      : notifications;

  const markNotificationRead = (id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        sessionStorage.setItem('mindmitra_notif_read_ids', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const markAllRead = () => {
    const all = notifications.map((n) => n.id);
    setReadIds(all);
    try {
      sessionStorage.setItem('mindmitra_notif_read_ids', JSON.stringify(all));
    } catch {
      // Ignore storage errors
    }
  };

  const handleToggleTheme = () => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    onThemeChanged?.(nextTheme);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOpenDrawer = () => {
    if (onOpenLanguageDrawer) {
      onOpenLanguageDrawer();
    } else {
      openLanguageDrawer();
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSearchItems = normalizedQuery
    ? SEARCH_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.category.toLowerCase().includes(normalizedQuery) ||
          item.keywords.includes(normalizedQuery)
      )
    : [];

  const handleJumpToTab = (tab: SidebarTab) => {
    onNavigateTab?.(tab);
    setSearchQuery('');
    setSearchFocused(false);
  };

  const avatarInitial = (userName || 'M').trim().charAt(0).toUpperCase();

  return (
    <>
    <header className="w-full flex items-center justify-between gap-3 py-3.5 px-4 sm:px-6 bg-[#f4f7f5]/95 backdrop-blur-xs border-b border-[#e5ebe6] sticky top-0 z-30">
      {/* Left: Mobile Drawer Toggle + Search Input */}
      <div className="flex items-center gap-2.5 flex-1 max-w-xl min-w-0">
        {onToggleMobileSidebar && (
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2.5 rounded-xl bg-white border border-[#e5ebe6] text-[#1B4332] hover:bg-[#E8F5E9] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <div ref={searchBoxRef} className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredSearchItems.length > 0) {
                e.preventDefault();
                handleJumpToTab(filteredSearchItems[0].tab);
              }
            }}
            placeholder={t('search_placeholder', 'Jump to journal, mood check-in, meditation, therapy...')}
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#eaefea] border border-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#2D6A4F] focus:bg-white transition-all shadow-2xs"
          />

          {/* Live Quick-Jump Results Dropdown */}
          {searchFocused && normalizedQuery.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white border border-[#e5ebe6] rounded-2xl shadow-xl py-2 z-50 animate-fadeIn">
              {filteredSearchItems.length === 0 ? (
                <p className="px-4 py-2.5 text-xs text-slate-400">
                  No matching tools found for "{searchQuery}".
                </p>
              ) : (
                filteredSearchItems.map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => handleJumpToTab(item.tab)}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-[#f4f7f5] transition-colors cursor-pointer group"
                  >
                    <div>
                      <span className="text-xs font-bold text-[#1B4332] group-hover:text-[#2D6A4F] block">
                        {item.label}
                      </span>
                      <span className="text-[10px] text-slate-400">{item.category}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#2D6A4F]" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right User Controls */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Real-Time Login Streak & Weekly Check-In Calendar Button (beside Dark Mode) */}
        <button
          type="button"
          onClick={() => {
            setShowNotifications(false);
            setShowProfileMenu(false);
            setShowCalendarModal(true);
            void refreshCalendarMetrics(calendarLoadedOnce);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white hover:bg-[#E8F5E9] border border-[#e5ebe6] hover:border-[#2D6A4F]/40 text-[#1B4332] text-xs font-bold transition-all cursor-pointer shadow-2xs btn-press"
          title="Open Login Streak & Weekly Check-In Calendar"
          aria-label="Open Login Streak and Weekly Check-In Calendar"
        >
          <CalendarDays className="w-4 h-4 text-[#2D6A4F]" />
          <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#2D6A4F]">
            <span>{liveStreakStats.activeStreakDays}d</span>
            <span aria-hidden="true">🔥</span>
          </span>
        </button>

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={handleToggleTheme}
          className="p-2.5 rounded-full bg-white hover:bg-slate-50 border border-[#e5ebe6] text-slate-600 transition-all cursor-pointer shadow-2xs btn-press"
          title={resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle color theme"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {/* Regional Language Switcher Button */}
        <button
          type="button"
          onClick={handleOpenDrawer}
          className="flex items-center gap-2 px-3 py-2 rounded-full bg-emerald-50 hover:bg-[#E2F0D9] border border-[#2D6A4F]/25 text-[#2D6A4F] text-xs font-bold transition-all cursor-pointer shadow-2xs"
          title={t('select_language', 'Select Regional Language')}
        >
          <Globe className="w-4 h-4 text-[#2D6A4F]" />
          <span className="hidden md:inline-block">{selectedLanguageObj.nativeName}</span>
          <span className="text-[10px] bg-[#2D6A4F] text-white px-1.5 py-0.5 rounded-md uppercase font-extrabold">
            {selectedLanguageObj.scriptBadge}
          </span>
        </button>

        {/* Notification Center Bell + Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifications((prev) => !prev);
              setShowProfileMenu(false);
            }}
            className="relative p-2.5 rounded-full bg-white hover:bg-slate-50 border border-[#e5ebe6] text-slate-600 transition-colors cursor-pointer shadow-2xs btn-press"
            title="Notification Center"
            aria-label="Notification Center"
          >
            <Bell className="w-4 h-4 text-slate-600" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#2D6A4F] text-white text-[9px] font-extrabold flex items-center justify-center border-2 border-white">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-88 bg-white border border-[#e5ebe6] rounded-2xl shadow-xl py-2 z-50 animate-scaleIn origin-top-right">
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#1B4332]">Notification Center</span>
                  <span className="block text-[10px] text-slate-400">
                    {unreadCount > 0 ? `${unreadCount} unread reminder(s)` : 'All caught up'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-[#f4f7f5] p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNotifFilter('all')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        notifFilter === 'all' ? 'bg-white text-[#1B4332] shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifFilter('unread')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${
                        notifFilter === 'unread' ? 'bg-white text-[#1B4332] shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      Unread
                    </button>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      title="Mark all as read"
                      className="p-1.5 rounded-lg hover:bg-[#E8F5E9] text-[#2D6A4F] cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {visibleNotifications.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No unread reminders right now.
                  </p>
                ) : (
                  visibleNotifications.map((item) => {
                    const isRead = readIds.includes(item.id);
                    const Icon =
                      item.category === 'Mood'
                        ? Smile
                        : item.category === 'Journal'
                          ? Heart
                          : item.category === 'Activity'
                            ? Sparkles
                            : item.category === 'Report'
                              ? BarChart3
                              : MessageSquareHeart;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(item.id);
                          setShowNotifications(false);
                          handleJumpToTab(item.tab);
                        }}
                        className={`w-full px-4 py-2.5 hover:bg-[#f4f7f5] flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                          isRead ? 'opacity-70' : 'bg-[#E8F5E9]/25'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800 truncate">{item.title}</p>
                            <span className="text-[9px] text-slate-400 shrink-0">{item.timeLabel}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5">{item.body}</p>
                        </div>
                        {!isRead && <span className="w-2 h-2 rounded-full bg-[#2D6A4F] shrink-0 mt-1.5" />}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 pt-2 pb-1 border-t border-slate-100 flex justify-between items-center">
                <span className="text-[10px] text-slate-400">Respects your notification toggles</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    onOpenSettings?.();
                  }}
                  className="text-[11px] font-bold text-[#2D6A4F] hover:underline cursor-pointer"
                >
                  Preferences
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Pill & Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setShowProfileMenu((prev) => !prev);
              setShowNotifications(false);
            }}
            className="flex items-center gap-2.5 p-1.5 pr-3 rounded-full bg-white border border-[#e5ebe6] hover:border-[#2D6A4F]/40 transition-all cursor-pointer shadow-2xs"
          >
            <div className="w-8 h-8 rounded-full bg-[#D8F3DC] border border-[#2D6A4F]/30 flex items-center justify-center overflow-hidden shrink-0">
              <span className="text-xs font-bold text-[#2D6A4F]">{avatarInitial}</span>
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold text-slate-800 leading-none">
                Hi, {userName}
              </p>
              <p className="text-[10px] text-slate-500 leading-tight mt-0.5">
                {t('take_care', 'Take care today')}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Profile Dropdown Popup */}
          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-[#e5ebe6] rounded-2xl shadow-xl py-2 z-50 animate-scaleIn origin-top-right">
              <div className="px-4 py-2.5 border-b border-slate-100">
                <p className="text-xs font-bold text-[#1B4332] truncate">{userName}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {userEmail || 'Signed in account'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  onOpenSettings?.();
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-[#2D6A4F] text-left cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                <span>{t('my_profile', 'My Profile')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  onOpenSettings?.();
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-[#2D6A4F] text-left cursor-pointer"
              >
                <SettingsIcon className="w-3.5 h-3.5" />
                <span>{t('preferences', 'Preferences')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  handleOpenDrawer();
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-[#2D6A4F] hover:bg-[#edf4ee] font-semibold text-left cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t('regional_language', 'Regional Language')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  handleJumpToTab('goals');
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-slate-600 hover:bg-slate-50 hover:text-[#2D6A4F] text-left cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('goals', 'Goals')}</span>
              </button>

              <div className="my-1 border-t border-slate-100" />

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 text-left cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('log_out', 'Log Out')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>

    <StreakCalendarModal
      isOpen={showCalendarModal}
      onClose={() => setShowCalendarModal(false)}
      loginDates={loginDates}
      moodEntries={calMoods}
      activityLogs={calActivities}
      journalEntries={calJournals}
      isLoading={calendarLoading && !calendarLoadedOnce}
    />
    </>
  );
};

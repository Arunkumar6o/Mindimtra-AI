import React, { useState, useEffect } from 'react';
import { Sidebar, type SidebarTab } from './Sidebar';
import { TopHeader } from './TopHeader';
import { HeroBanner } from './HeroBanner';
import { QuickActionsStrip } from './QuickActionsStrip';
import { MoodTrackerChart } from './MoodTrackerChart';
import { TodayWellness } from './TodayWellness';
import { DailyAffirmation } from './DailyAffirmation';
import { QuickActionsGrid } from './QuickActionsGrid';
import { UpcomingSchedule } from './UpcomingSchedule';
import { OneMinuteBreatherCard } from './OneMinuteBreatherCard';
import { RecommendedResources } from './RecommendedResources';
import { RecentActivityTimeline } from './RecentActivityTimeline';
import { AIModulesSection } from '../AIModulesSection';
import { FinalRankingSummaryCard } from './FinalRankingSummaryCard';
import { WearableMetricsRow } from './WearableMetricsRow';
import { AchievementsSummaryCard } from './AchievementsSummaryCard';
import { LatestReportPreviewCard } from './LatestReportPreviewCard';
import { LanguageDrawer } from './LanguageDrawer';
import { CheckCircle2, X, ArrowLeft, LayoutDashboard } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  saveUserPreferencesToDb,
  getMoodEntriesFromDb,
  getActivityLogsFromDb,
  getJournalEntriesFromDb,
  getWellnessGoals,
  type MoodEntryRecord,
  type ActivityLogRecord,
  type JournalEntryRecord,
  type WellnessGoalRecord
} from '../../services/sanctuaryDbService';
import {
  getLatestFinalRankingViaBackend,
  getAiMemoryViaBackend,
  type FinalRankingRecord,
  type AiMemoryItem
} from '../../services/emotionalAnalysisApi';

// Section views
import { MeditationSection } from './sections/MeditationSection';
import { MoodTrackingSection } from './sections/MoodTrackingSection';
import { MyMirrorSection, type MirrorTab } from './sections/MyMirrorSection';
import { GoalsSection } from './sections/GoalsSection';
import { TherapyContactSection } from './sections/TherapyContactSection';
import { CommunitySection } from './sections/CommunitySection';
import { SettingsSection } from './sections/SettingsSection';
import { WellnessActivitiesSection } from './sections/WellnessActivitiesSection';
import { EmotionalAnalysisHub } from './sections/EmotionalAnalysisHub';
import { WeeklyReportSection } from './sections/WeeklyReportSection';
import { AICompanionPage } from '../companion/AICompanionPage';

interface MindmitraDashboardProps {
  user: { id?: string; email: string; name: string } | null;
  onLogout: () => void;
  onNavigateToLogin?: () => void;
}

const TAB_LABELS: Record<SidebarTab, string> = {
  dashboard: 'Dashboard',
  companion: 'AI Companion',
  mood: 'Mood Tracking',
  'my-mirror': 'MY MIRROR',
  'final-ranking': 'Final Ranking',
  'weekly-report': 'Weekly Report',
  meditation: 'Meditation & Breathing',
  activities: 'My Activity',
  'therapy-contact': 'Therapy Contact',
  community: 'Community',
  goals: 'Goals',
  settings: 'Settings',
  help: 'Therapy Contact'
};

export const MindmitraDashboard: React.FC<MindmitraDashboardProps> = ({
  user,
  onLogout
}) => {
  const [activeSidebarTab, setActiveSidebarTab] = useState<SidebarTab>('dashboard');
  const [companionInitialMode, setCompanionInitialMode] = useState<'text' | 'voice'>('text');
  const [therapyFocus, setTherapyFocus] = useState<
    'all' | 'crisis' | 'therapists' | 'appointments' | 'guides'
  >('all');
  const [mirrorFocus, setMirrorFocus] = useState<MirrorTab>('journal');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<string | null>(null);
  const [moodEntries, setMoodEntries] = useState<MoodEntryRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntryRecord[]>([]);
  const [goals, setGoals] = useState<WellnessGoalRecord[]>([]);
  const [latestRanking, setLatestRanking] = useState<FinalRankingRecord | null>(null);
  const [memories, setMemories] = useState<AiMemoryItem[]>([]);
  const [overviewLoading, setOverviewLoading] = useState<boolean>(true);

  const userId = user?.id || '';
  const { t } = useLanguage();
  const userName = user?.name ? user.name.split(' ')[0] : 'Friend';

  useEffect(() => {
    if (activeSidebarTab !== 'dashboard' || !userId) return;
    let cancelled = false;
    setOverviewLoading(true);
    void Promise.all([
      getMoodEntriesFromDb(userId).catch(() => []),
      getActivityLogsFromDb(userId).catch(() => []),
      getJournalEntriesFromDb(userId).catch(() => []),
      getWellnessGoals(userId).catch(() => []),
      getLatestFinalRankingViaBackend(false).catch(() => ({ latest: null })),
      getAiMemoryViaBackend().catch(() => ({ enabled: false, items: [] as AiMemoryItem[] }))
    ]).then(([entries, acts, journals, goalList, rankRes, memRes]) => {
      if (cancelled) return;
      setMoodEntries(entries);
      setActivityLogs(acts);
      setJournalEntries(journals);
      setGoals(goalList);
      setLatestRanking(rankRes?.latest || null);
      if (memRes?.enabled) setMemories(memRes.items || []);
      setOverviewLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSidebarTab, userId]);

  const navigateToTab = (tab: SidebarTab) => {
    if (tab === 'therapy-contact' || tab === 'help') setTherapyFocus('all');
    if (tab === 'my-mirror') setMirrorFocus('journal');
    if (tab === 'companion') setCompanionInitialMode('text');
    setActiveSidebarTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCompanion = (mode: 'text' | 'voice' = 'text') => {
    setCompanionInitialMode(mode);
    setActiveSidebarTab('companion');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTherapyContact = (
    focus: 'all' | 'crisis' | 'therapists' | 'appointments' | 'guides' = 'all'
  ) => {
    setTherapyFocus(focus);
    setActiveSidebarTab('therapy-contact');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMyMirror = (focus: MirrorTab = 'journal') => {
    setMirrorFocus(focus);
    setActiveSidebarTab('my-mirror');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const triggerNotification = (message: string) => {
    setActiveToast(message);
    setTimeout(() => {
      setActiveToast(null);
    }, 3500);
  };

  return (
    <div className="flex min-h-screen bg-[#f4f7f5] text-slate-800 font-sans selection:bg-[#2D6A4F] selection:text-white">
      {/* Slide Language Drawer */}
      <LanguageDrawer
        onLanguageChanged={(lang) => {
          if (user?.id) {
            void saveUserPreferencesToDb(user.id, { preferred_language: lang.code });
          }
          triggerNotification(
            `${t('applied_language', 'Language updated to')} ${lang.nativeName} (${lang.name})`
          );
        }}
      />

      {/* Left Sidebar Navigation (Desktop Sticky + Mobile Drawer) */}
      <Sidebar
        activeTab={activeSidebarTab}
        onSelectTab={navigateToTab}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <TopHeader
          userName={userName}
          userEmail={user?.email}
          userId={userId}
          onLogout={onLogout}
          onOpenSettings={() => navigateToTab('settings')}
          onNavigateTab={navigateToTab}
          onToggleMobileSidebar={() => setMobileSidebarOpen(true)}
          onThemeChanged={(nextTheme) => {
            if (user?.id) {
              void saveUserPreferencesToDb(user.id, { theme: nextTheme });
            }
          }}
        />

        {/* Dynamic Toast Alert Notification */}
        {activeToast && (
          <div className="fixed top-5 right-5 z-50 animate-fadeIn bg-[#1B4332] text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 border border-emerald-500/40 backdrop-blur-md">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{activeToast}</span>
            <button
              type="button"
              onClick={() => setActiveToast(null)}
              aria-label="Dismiss notification"
              className="ml-2 text-emerald-200 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Dashboard Body Grid Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
          {/* Breadcrumb / Back to Dashboard when in sub-views */}
          {activeSidebarTab !== 'dashboard' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
              <button
                type="button"
                onClick={() => navigateToTab('dashboard')}
                className="flex items-center gap-2 text-xs font-bold text-[#2D6A4F] hover:text-[#1B4332] bg-white px-3.5 py-2 rounded-xl border border-[#e5ebe6] shadow-2xs hover:shadow-xs btn-press cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Dashboard</span>
              </button>

              <div className="text-xs text-slate-500 font-medium">
                MindMitra / <strong className="text-[#1B4332]">{TAB_LABELS[activeSidebarTab]}</strong>
              </div>
            </div>
          )}

          {/* VIEW SWITCHER */}
          <div key={activeSidebarTab} className="animate-slideUp space-y-6">
          {activeSidebarTab === 'dashboard' ? (
            <>
              {/* Row 1: Scenic Hero Greeting Banner */}
              <HeroBanner
                userName={userName}
                onOpenMoodCheckIn={() => navigateToTab('mood')}
              />

              {/* Concise Latest Final Ranking Summary (Live Backend & DB Data) */}
              <FinalRankingSummaryCard
                onOpenFinalRanking={() => navigateToTab('final-ranking')}
              />

              {/* Row 2: Quick Actions 6-Card Strip */}
              <QuickActionsStrip
                onStartAIConversation={() => openCompanion('text')}
                onStartVoiceConversation={() => openCompanion('voice')}
                onStartMeditation={() => navigateToTab('meditation')}
                onWriteJournal={() => openMyMirror('journal')}
                onCheckMood={() => navigateToTab('mood')}
                onViewWeeklyReport={() => navigateToTab('weekly-report')}
              />

              {/* Heart Rate & Steps Walked Cards */}
              <WearableMetricsRow />

              {/* Row 3: Main Mid Section */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left 8 Columns */}
                <div className="lg:col-span-8 flex flex-col justify-between space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                    <div className="md:col-span-7">
                      <MoodTrackerChart
                        entries={moodEntries}
                        onLogMood={() => navigateToTab('mood')}
                      />
                    </div>
                    <div className="md:col-span-5">
                      <TodayWellness
                        userId={userId}
                        onOpenGoals={() => navigateToTab('goals')}
                      />
                    </div>
                  </div>

                  <div className="flex-1">
                    <DailyAffirmation />
                  </div>
                </div>

                {/* Right 4 Columns */}
                <div className="lg:col-span-4 space-y-6">
                  <QuickActionsGrid
                    onEmergencyHelp={() => openTherapyContact('crisis')}
                    onFindTherapist={() => openTherapyContact('therapists')}
                    onBookAppointment={() => openTherapyContact('appointments')}
                    onSelfCareTools={() => openMyMirror('grounding')}
                  />

                  <UpcomingSchedule
                    userId={userId}
                    onSeeAll={() => openTherapyContact('appointments')}
                    onSelectItem={() => openTherapyContact('appointments')}
                  />

                  <OneMinuteBreatherCard
                    onOpenFullMeditation={() => navigateToTab('meditation')}
                  />
                </div>
              </div>

              {/* Row 4: Recommended Resources + Recent Activity Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7">
                  <RecommendedResources
                    onSeeAll={() => openTherapyContact('guides')}
                    onStartResource={(target) => {
                      if (target === 'meditation') navigateToTab('meditation');
                      else if (target === 'journal') openMyMirror('journal');
                      else openTherapyContact('guides');
                    }}
                  />
                </div>

                <div className="lg:col-span-5">
                  <RecentActivityTimeline
                    userId={userId}
                    moodEntries={moodEntries}
                    onSeeAll={() => navigateToTab('mood')}
                  />
                </div>
              </div>

              {/* Row 4b: Achievements & Streaks + Weekly Pulse & Personalized Next Steps */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-6">
                  <AchievementsSummaryCard
                    moodEntries={moodEntries}
                    activityLogs={activityLogs}
                    journalEntries={journalEntries}
                    goals={goals}
                    isLoading={overviewLoading}
                    onOpenActivities={() => navigateToTab('activities')}
                  />
                </div>
                <div className="lg:col-span-6">
                  <LatestReportPreviewCard
                    ranking={latestRanking}
                    moodEntries={moodEntries}
                    activityLogs={activityLogs}
                    goals={goals}
                    memories={memories}
                    onNavigateTab={navigateToTab}
                  />
                </div>
              </div>

              {/* Row 5: Quick Reflection & Emotion Check-In */}
              <div className="pt-2">
                <AIModulesSection
                  user={user}
                  onOpenFinalRanking={() => navigateToTab('final-ranking')}
                />
              </div>
            </>
          ) : activeSidebarTab === 'companion' ? (
            <AICompanionPage
              key={`companion-${companionInitialMode}`}
              user={{ id: userId, email: user?.email || '', name: user?.name || 'Friend' }}
              isOnboarding={false}
              embedded={true}
              initialMode={companionInitialMode}
              onCompleteOnboarding={() => navigateToTab('dashboard')}
              onBackToDashboard={() => navigateToTab('dashboard')}
              onLogout={onLogout}
            />
          ) : activeSidebarTab === 'final-ranking' ? (
            <EmotionalAnalysisHub
              user={user}
            />
          ) : activeSidebarTab === 'weekly-report' ? (
            <WeeklyReportSection user={user} />
          ) : activeSidebarTab === 'meditation' ? (
            <MeditationSection user={user} onNavigateHome={() => navigateToTab('dashboard')} />
          ) : activeSidebarTab === 'activities' ? (
            <WellnessActivitiesSection user={user} onNavigateHome={() => navigateToTab('dashboard')} />
          ) : activeSidebarTab === 'mood' ? (
            <MoodTrackingSection
              user={user}
              onOpenFinalRanking={() => navigateToTab('final-ranking')}
              onOpenMeditation={() => navigateToTab('meditation')}
              onOpenMyMirror={(focus) => openMyMirror(focus)}
              onOpenTherapyContact={(focus) => openTherapyContact(focus)}
              onOpenGoals={() => navigateToTab('goals')}
              onOpenCommunity={() => navigateToTab('community')}
            />
          ) : activeSidebarTab === 'my-mirror' ? (
            <MyMirrorSection key={mirrorFocus} user={user} initialTab={mirrorFocus} />
          ) : activeSidebarTab === 'goals' ? (
            <GoalsSection user={user} />
          ) : activeSidebarTab === 'therapy-contact' || activeSidebarTab === 'help' ? (
            <TherapyContactSection key={therapyFocus} user={user} initialFocus={therapyFocus} />
          ) : activeSidebarTab === 'community' ? (
            <CommunitySection />
          ) : activeSidebarTab === 'settings' ? (
            <SettingsSection user={user} />
          ) : (
            <div className="bg-white rounded-3xl p-8 border border-[#e5ebe6] text-center space-y-4">
              <h2 className="text-2xl font-bold text-[#1B4332]">
                {TAB_LABELS[activeSidebarTab]}
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Explore your personal mental wellbeing tools inside MindMitra.
              </p>
              <button
                type="button"
                onClick={() => navigateToTab('dashboard')}
                className="px-6 py-2.5 rounded-2xl bg-[#2D6A4F] text-white font-bold text-xs shadow-md cursor-pointer inline-flex items-center gap-2"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Back to Dashboard</span>
              </button>
            </div>
          )}
          </div>
        </main>
      </div>
    </div>
  );
};

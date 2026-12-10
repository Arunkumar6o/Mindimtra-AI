import React from 'react';
import {
  LayoutDashboard,
  Smile,
  Heart,
  Wind,
  Users,
  Target,
  Settings,
  HelpCircle,
  Sprout,
  Globe,
  Sparkles,
  HeartHandshake,
  X,
  Award,
  MessageSquareHeart,
  BarChart3
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export type SidebarTab =
  | 'dashboard'
  | 'companion'
  | 'mood'
  | 'my-mirror'
  | 'final-ranking'
  | 'weekly-report'
  | 'meditation'
  | 'activities'
  | 'therapy-contact'
  | 'community'
  | 'goals'
  | 'settings'
  | 'help';

interface SidebarProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen = false,
  onCloseMobile
}) => {
  const { t, selectedLanguageObj, openLanguageDrawer } = useLanguage();

  const mainNavItems = [
    { id: 'dashboard', label: t('dashboard', 'Dashboard'), icon: LayoutDashboard },
    { id: 'companion', label: t('ai_companion', 'AI Companion'), icon: MessageSquareHeart },
    { id: 'mood', label: t('mood', 'Mood Tracking'), icon: Smile },
    { id: 'my-mirror', label: t('my_mirror', 'MY MIRROR'), icon: Heart },
    { id: 'final-ranking', label: t('final_ranking', 'Final Ranking'), icon: Award },
    { id: 'weekly-report', label: t('weekly_report', 'Weekly Report'), icon: BarChart3 },
    { id: 'meditation', label: t('meditation', 'Meditation & Breathing'), icon: Wind },
    { id: 'activities', label: t('activities', 'My Activity'), icon: Sparkles },
    { id: 'therapy-contact', label: t('therapy_contact', 'Therapy Contact'), icon: HeartHandshake },
    { id: 'community', label: t('community', 'Community'), icon: Users },
    { id: 'goals', label: t('goals', 'Goals'), icon: Target }
  ];

  const bottomNavItems = [
    { id: 'settings', label: t('settings', 'Settings'), icon: Settings },
    { id: 'help', label: t('help', 'Help & Support'), icon: HelpCircle }
  ];

  const handleSelect = (tab: SidebarTab) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  const navContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col justify-between h-full p-5 text-slate-700">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#2D6A4F] flex items-center justify-center text-white shadow-md shadow-emerald-900/10 shrink-0">
              <Sprout className="w-6 h-6 text-emerald-100" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-[#1B4332] tracking-tight leading-none font-serif truncate">
                {t('app_name', 'MindMitra.AI')}
              </h1>
              <p className="text-[10px] text-[#40916C] font-medium mt-1 leading-tight truncate">
                {t('app_tagline', 'A Calmer You, A Brighter Tomorrow')}
              </p>
            </div>
          </div>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-xl bg-white border border-[#e5ebe6] text-slate-500 hover:text-[#1B4332] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main Navigation List */}
        <nav className="space-y-1">
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id as SidebarTab)}
                className={`group w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl text-xs font-semibold btn-press cursor-pointer ${
                  isActive
                    ? 'bg-[#E2F0D9] text-[#2D6A4F] shadow-2xs translate-x-0.5'
                    : 'text-slate-600 hover:text-[#2D6A4F] hover:bg-[#edf4ee] hover:translate-x-0.5'
                }`}
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                      isActive ? 'text-[#2D6A4F] scale-110' : 'text-slate-500 group-hover:scale-105'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isActive && <span className="w-1.5 h-4 rounded-full bg-[#2D6A4F] shrink-0" />}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-4 pt-4 border-t border-[#e5ebe6]">
        {/* Regional Language Quick Trigger Button */}
        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            openLanguageDrawer();
          }}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 hover:bg-[#E2F0D9] border border-[#2D6A4F]/25 text-[#2D6A4F] transition-all cursor-pointer shadow-2xs group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-[#2D6A4F] shrink-0" />
            <span className="text-xs font-bold truncate">{selectedLanguageObj.nativeName}</span>
          </div>
          <span className="text-[10px] bg-[#2D6A4F] text-white px-2 py-0.5 rounded-full font-bold shrink-0">
            {selectedLanguageObj.scriptBadge}
          </span>
        </button>

        {/* Bottom Nav Items */}
        <nav className="space-y-1">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id as SidebarTab)}
                className={`group w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl text-xs font-semibold btn-press cursor-pointer ${
                  isActive
                    ? 'bg-[#E2F0D9] text-[#2D6A4F] shadow-2xs translate-x-0.5'
                    : 'text-slate-600 hover:text-[#2D6A4F] hover:bg-[#edf4ee] hover:translate-x-0.5'
                }`}
              >
                <span className="flex items-center gap-3.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                      isActive ? 'text-[#2D6A4F] scale-110' : 'text-slate-500 group-hover:scale-105'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isActive && <span className="w-1.5 h-4 rounded-full bg-[#2D6A4F] shrink-0" />}
              </button>
            );
          })}
        </nav>

        {/* Encouragement Card */}
        <div className="p-3.5 rounded-2xl bg-[#eaf4eb] border border-[#d8e8dc] flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#2D6A4F]/10 flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4 text-[#2D6A4F]" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#1B4332] leading-snug">
              {t('doing_great', "You're doing great!")}
            </p>
            <p className="text-[10px] text-slate-600 leading-tight">
              {t('small_steps', 'Small steps make big changes.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#f8faf8] border-r border-[#e5ebe6] sticky top-0 h-screen overflow-y-auto shrink-0 flex-col">
        {navContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex animate-fadeIn">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-[#f8faf8] border-r border-[#e5ebe6] h-full overflow-y-auto shadow-2xl animate-slideInLeft">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};

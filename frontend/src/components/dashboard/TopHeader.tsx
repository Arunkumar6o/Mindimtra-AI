import React, { useState, useRef, useEffect } from 'react';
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
  HeartHandshake
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { SidebarTab } from './Sidebar';

interface TopHeaderProps {
  userName?: string;
  userEmail?: string;
  onLogout?: () => void;
  onOpenLanguageDrawer?: () => void;
  onOpenSettings?: () => void;
  onNavigateTab?: (tab: SidebarTab) => void;
  onToggleMobileSidebar?: () => void;
}

const SEARCH_ITEMS: { label: string; category: string; tab: SidebarTab; keywords: string }[] = [
  { label: 'Dashboard Overview', category: 'Home', tab: 'dashboard', keywords: 'home summary mood wellness' },
  { label: 'Mood Tracking', category: 'Check-In', tab: 'mood', keywords: 'mood feeling emotion score trigger check in' },
  { label: 'MY MIRROR — Journal & Grounding', category: 'Reflection', tab: 'my-mirror', keywords: 'mirror journal write diary reflection self care 5-4-3-2-1 grounding muscle relaxation pmr' },
  { label: 'Chatbot Analysis', category: 'Insights', tab: 'chatbot-analysis', keywords: 'chatbot analysis message conversation emotions summary' },
  { label: 'Final Ranking', category: 'Wellness Profile', tab: 'final-ranking', keywords: 'final ranking combined support profile who5 assessment chatbot' },
  { label: 'Meditation & Breathing', category: 'Calm', tab: 'meditation', keywords: 'meditation breathing 4-7-8 box breath timer breather calm' },
  { label: 'My Activity', category: 'Tasks', tab: 'activities', keywords: 'activity personalized mental tasks' },
  { label: 'Therapy Contact — Therapists & Helplines', category: 'Support', tab: 'therapy-contact', keywords: 'therapy therapist doctor appointment book helpline crisis emergency hotline guide resource' },
  { label: 'Community', category: 'Peers', tab: 'community', keywords: 'community peer share support post encouragement' },
  { label: 'Goals', category: 'Habits', tab: 'goals', keywords: 'goals habits streak daily progress' },
  { label: 'Settings & Preferences', category: 'Account', tab: 'settings', keywords: 'settings profile language theme export data' }
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  userName = 'Friend',
  userEmail,
  onLogout,
  onOpenLanguageDrawer,
  onOpenSettings,
  onNavigateTab,
  onToggleMobileSidebar
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [hasUnreadNotification, setHasUnreadNotification] = useState(true);

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const { selectedLanguageObj, openLanguageDrawer, t } = useLanguage();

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
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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

        {/* Notification Bell + Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setHasUnreadNotification(false);
              setShowNotifications((prev) => !prev);
              setShowProfileMenu(false);
            }}
            className="relative p-2.5 rounded-full bg-white hover:bg-slate-50 border border-[#e5ebe6] text-slate-600 transition-colors cursor-pointer shadow-2xs"
            title="Wellness Reminders"
            aria-label="Wellness Reminders"
          >
            <Bell className="w-4 h-4 text-slate-600" />
            {hasUnreadNotification && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-72 bg-white border border-[#e5ebe6] rounded-2xl shadow-xl py-2 z-50 animate-scaleIn origin-top-right">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#1B4332]">Wellness Reminders</span>
                <span className="text-[10px] font-semibold text-[#2D6A4F] bg-[#E8F5E9] px-2 py-0.5 rounded-full">
                  Daily Care
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowNotifications(false);
                  handleJumpToTab('mood');
                }}
                className="w-full px-4 py-2.5 hover:bg-[#f4f7f5] flex items-start gap-2.5 text-left transition-colors cursor-pointer"
              >
                <Smile className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">Log today's mood check-in</p>
                  <p className="text-[10px] text-slate-500">Keep track of how your week feels.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowNotifications(false);
                  handleJumpToTab('my-mirror');
                }}
                className="w-full px-4 py-2.5 hover:bg-[#f4f7f5] flex items-start gap-2.5 text-left transition-colors cursor-pointer"
              >
                <Heart className="w-4 h-4 text-[#7B1FA2] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">Open MY MIRROR reflection</p>
                  <p className="text-[10px] text-slate-500">Write a short note or try 5-4-3-2-1 grounding.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowNotifications(false);
                  handleJumpToTab('therapy-contact');
                }}
                className="w-full px-4 py-2.5 hover:bg-[#f4f7f5] flex items-start gap-2.5 text-left transition-colors cursor-pointer"
              >
                <HeartHandshake className="w-4 h-4 text-[#1976D2] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">Explore Therapy Contact</p>
                  <p className="text-[10px] text-slate-500">View sessions, specialists & 24/7 helplines.</p>
                </div>
              </button>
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
  );
};

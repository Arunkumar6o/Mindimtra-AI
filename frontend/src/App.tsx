import { useState, useEffect } from 'react';
import { LoginPage } from './components/LoginPage';
import { LandingPage } from './components/LandingPage';
import { MindmitraDashboard } from './components/dashboard/MindmitraDashboard';
import { AssessmentLayout } from './components/assessment/AssessmentLayout';
import { AICompanionPage } from './components/companion/AICompanionPage';
import { PostChatbotRankingPage } from './components/companion/PostChatbotRankingPage';
import { FloatingAICompanion } from './components/companion/FloatingAICompanion';
import { useAssessmentStatus } from './hooks/useAssessmentStatus';
import {
  supabase,
  isSupabaseConfigured
} from './lib/supabase';
import { getUserPreferences } from './services/sanctuaryDbService';
import { CheckCircle2, AlertCircle, Loader2, Sprout, RotateCcw, LogOut } from 'lucide-react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import type { AuthUser, StoredInitialAssessmentRecord } from './types/assessment';

function isDashboardRouteRequested(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path.startsWith('/dashboard') || hash.includes('dashboard');
}

function isAssessmentRouteRequested(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path.startsWith('/assessment') || hash.includes('assessment');
}

function isCompanionRouteRequested(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path.startsWith('/companion') || path.startsWith('/ai-companion') || hash.includes('companion');
}

function isRankingRouteRequested(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path.startsWith('/ranking') || hash.includes('ranking');
}

function AppContent() {
  const { setLanguage } = useLanguage();
  const { setTheme } = useTheme();
  const [activeOption, setActiveOption] = useState<string>(() =>
    isDashboardRouteRequested() ||
    isAssessmentRouteRequested() ||
    isCompanionRouteRequested() ||
    isRankingRouteRequested()
      ? 'login'
      : 'option1'
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [showLoginToast, setShowLoginToast] = useState<boolean>(false);
  const [onboardingToast, setOnboardingToast] = useState<string | null>(null);

  const {
    phase: onboardingPhase,
    assessmentRecord,
    error: assessmentError,
    refreshStatus,
    markCompleted,
    markChatbotOnboardingCompleted,
    markRankingOnboardingCompleted
  } = useAssessmentStatus(user);

  // Restore authoritative Supabase Auth session on mount
  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      let restoredUser: AuthUser | null = null;

      if (isSupabaseConfigured()) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session?.user) {
            const sbUser = data.session.user;
            restoredUser = {
              id: sbUser.id,
              email: sbUser.email || '',
              name:
                sbUser.user_metadata?.full_name ||
                sbUser.email?.split('@')[0] ||
                'MindMitra Friend',
              token: data.session.access_token
            };
          }
        } catch {
          // Unauthenticated
        }
      }

      if (mounted) {
        setUser(restoredUser);
        if (
          !restoredUser &&
          (isDashboardRouteRequested() ||
            isAssessmentRouteRequested() ||
            isCompanionRouteRequested() ||
            isRankingRouteRequested())
        ) {
          setActiveOption('login');
        }
        setAuthInitialized(true);
      }
    };

    void restoreSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setUser(null);
      } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        const sbUser = session.user;
        const signedInUser: AuthUser = {
          id: sbUser.id,
          email: sbUser.email || '',
          name:
            sbUser.user_metadata?.full_name ||
            sbUser.email?.split('@')[0] ||
            'MindMitra Friend',
          token: session.access_token
        };
        setUser(signedInUser);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Sync preferred language from Supabase user_preferences when user logs in
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    void getUserPreferences(user.id).then((prefs) => {
      if (!cancelled) {
        if (prefs.preferred_language) {
          setLanguage(prefs.preferred_language);
        }
        if (prefs.theme === 'light' || prefs.theme === 'dark' || prefs.theme === 'system') {
          setTheme(prefs.theme);
        }
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Listen to browser navigation
  useEffect(() => {
    const handleRouteChange = () => {
      if (
        !user &&
        (isDashboardRouteRequested() ||
          isAssessmentRouteRequested() ||
          isCompanionRouteRequested() ||
          isRankingRouteRequested())
      ) {
        setActiveOption('login');
      }
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, [user]);

  // Enforce strict onboarding route gating without infinite redirects
  useEffect(() => {
    if (!authInitialized) return;

    const currentPath = window.location.pathname;

    if (!user) {
      if (
        isDashboardRouteRequested() ||
        isAssessmentRouteRequested() ||
        isCompanionRouteRequested() ||
        isRankingRouteRequested()
      ) {
        if (currentPath !== '/') {
          window.history.replaceState(null, '', '/');
        }
      }
      return;
    }

    if (onboardingPhase === 'assessment' || onboardingPhase === 'checking' || onboardingPhase === 'error') {
      if (currentPath !== '/assessment') {
        window.history.replaceState(null, '', '/assessment');
      }
      return;
    }

    if (onboardingPhase === 'chatbot_onboarding') {
      if (currentPath !== '/companion') {
        window.history.replaceState(null, '', '/companion');
      }
      return;
    }

    if (onboardingPhase === 'ranking_summary') {
      if (currentPath !== '/ranking') {
        window.history.replaceState(null, '', '/ranking');
      }
      return;
    }

    if (onboardingPhase === 'completed') {
      if (currentPath !== '/dashboard') {
        window.history.replaceState(null, '', '/dashboard');
      }
    }
  }, [authInitialized, user, onboardingPhase]);

  const handleSuccessLogin = (userData: AuthUser) => {
    setUser(userData);
    setActiveOption('option1');
    setShowLoginToast(true);
    setTimeout(() => {
      setShowLoginToast(false);
    }, 2000);
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore signOut network errors
      }
    }
    setUser(null);
    setActiveOption('option1');
    setShowLoginToast(false);
    setOnboardingToast(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  };

  const handleAssessmentCompleted = (record: StoredInitialAssessmentRecord) => {
    markCompleted(record);
    if (window.location.pathname !== '/companion') {
      window.history.replaceState(null, '', '/companion');
    }
    setOnboardingToast('Assessment complete! Please share a brief hello with your companion.');
    setTimeout(() => {
      setOnboardingToast(null);
    }, 4500);
  };

  const handleChatbotOnboardingCompleted = () => {
    markChatbotOnboardingCompleted();
    if (window.location.pathname !== '/ranking') {
      window.history.pushState(null, '', '/ranking');
    }
    setOnboardingToast('Check-in complete! Review your personalized Final Ranking below.');
    setTimeout(() => {
      setOnboardingToast(null);
    }, 4000);
  };

  const handleRankingOnboardingCompleted = () => {
    markRankingOnboardingCompleted();
    if (window.location.pathname !== '/dashboard') {
      window.history.pushState(null, '', '/dashboard');
    }
    setOnboardingToast('Onboarding complete! Welcome to your MindMitra dashboard.');
    setTimeout(() => {
      setOnboardingToast(null);
    }, 4000);
  };

  const renderMainContent = () => {
    if (!authInitialized) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-[#f4f7f5]">
          <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-sm p-8 max-w-sm w-full text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2D6A4F] text-white flex items-center justify-center mx-auto shadow-md">
              <Sprout className="w-6 h-6 text-emerald-100" />
            </div>
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#1B4332]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2D6A4F]" />
              <span>Restoring your session...</span>
            </div>
          </div>
        </div>
      );
    }

    if (!user) {
      if (activeOption === 'login') {
        return (
          <LoginPage
            user={user}
            onSuccessLogin={handleSuccessLogin}
            onLogout={handleLogout}
            onNavigateHome={() => setActiveOption('option1')}
          />
        );
      }
      return <LandingPage onOpenLogin={() => setActiveOption('login')} />;
    }

    if (onboardingPhase === 'idle' || onboardingPhase === 'checking') {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-[#f4f7f5]">
          <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-sm p-8 max-w-md w-full text-center space-y-4 animate-fadeIn">
            <div className="w-12 h-12 rounded-2xl bg-[#2D6A4F] text-white flex items-center justify-center mx-auto shadow-md">
              <Sprout className="w-6 h-6 text-emerald-100" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#1B4332]">
                <Loader2 className="w-4 h-4 animate-spin text-[#2D6A4F]" />
                <span>Preparing your wellness space...</span>
              </div>
              <p className="text-xs text-[#557B69]">
                Loading your profile and onboarding progress.
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (onboardingPhase === 'error') {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-[#f4f7f5]">
          <div className="bg-white border border-[#e5ebe6] rounded-3xl shadow-lg p-8 max-w-md w-full text-center space-y-5 animate-fadeIn">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-extrabold text-[#1B4332]">
                Could Not Verify Onboarding Status
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {assessmentError || 'We could not load your profile right now. Please try again.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => void refreshStatus()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 border border-slate-200 text-slate-700 hover:text-rose-700 text-xs font-semibold transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (onboardingPhase === 'assessment') {
      return (
        <AssessmentLayout
          user={user}
          onCompleted={handleAssessmentCompleted}
          onLogout={handleLogout}
        />
      );
    }

    if (onboardingPhase === 'chatbot_onboarding') {
      return (
        <AICompanionPage
          user={user}
          isOnboarding={true}
          assessmentRecord={assessmentRecord}
          onCompleteOnboarding={handleChatbotOnboardingCompleted}
          onLogout={handleLogout}
        />
      );
    }

    if (onboardingPhase === 'ranking_summary') {
      return (
        <PostChatbotRankingPage
          user={user}
          assessmentRecord={assessmentRecord}
          onContinueToDashboard={handleRankingOnboardingCompleted}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <MindmitraDashboard
        user={user}
        onLogout={handleLogout}
        onNavigateToLogin={() => setActiveOption('login')}
      />
    );
  };

  return (
    <div className="min-h-screen selection:bg-[#2D6A4F] selection:text-white">
      {showLoginToast && user && (
        <div className="fixed top-5 right-5 z-50 animate-fadeIn bg-[#1B4332] text-white border border-emerald-500/50 shadow-2xl rounded-2xl px-5 py-3 flex items-center gap-3 backdrop-blur-md">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div className="text-xs text-slate-100">
            Welcome back, <strong className="text-emerald-300">{user.name}</strong>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-300 font-medium bg-emerald-950/80 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Authenticated</span>
          </div>
        </div>
      )}

      {onboardingToast && (
        <div className="fixed top-5 right-5 z-50 animate-fadeIn bg-[#1B4332] text-white border border-emerald-500/50 shadow-2xl rounded-2xl px-5 py-3 flex items-center gap-2.5 backdrop-blur-md text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{onboardingToast}</span>
        </div>
      )}

      {renderMainContent()}

      {/* Floating AI Companion Circle Button across the entire website once onboarding is complete */}
      {user && onboardingPhase === 'completed' && (
        <FloatingAICompanion user={user} />
      )}
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppContent />
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;

import { useState, useEffect } from 'react';
import { LoginPage } from './components/LoginPage';
import { LandingPage } from './components/LandingPage';
import { MindmitraDashboard } from './components/dashboard/MindmitraDashboard';
import { AssessmentLayout } from './components/assessment/AssessmentLayout';
import { AICompanionPage } from './components/companion/AICompanionPage';
import { useAssessmentStatus } from './hooks/useAssessmentStatus';
import {
  supabase,
  isSupabaseConfigured,
  handleSupabaseAuthCallback,
  DEMO_USER
} from './lib/supabase';
import { CheckCircle2, AlertCircle, Loader2, Sprout, RotateCcw, LogOut } from 'lucide-react';
import { LanguageProvider } from './context/LanguageContext';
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

export function App() {
  const [activeOption, setActiveOption] = useState<string>(() =>
    isDashboardRouteRequested() || isAssessmentRouteRequested() || isCompanionRouteRequested()
      ? 'login'
      : 'option1'
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [showLoginToast, setShowLoginToast] = useState<boolean>(false);
  const [onboardingToast, setOnboardingToast] = useState<string | null>(null);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);
  const [completedView, setCompletedView] = useState<'dashboard' | 'companion'>(() =>
    isCompanionRouteRequested() ? 'companion' : 'dashboard'
  );

  const {
    phase: onboardingPhase,
    assessmentRecord,
    error: assessmentError,
    refreshStatus,
    markCompleted,
    markChatbotOnboardingCompleted
  } = useAssessmentStatus(user);

  // Restore authoritative auth session on mount
  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      let restoredUser: AuthUser | null = null;
      let callbackHadError = false;

      if (isSupabaseConfigured()) {
        // 1. Handle Supabase email verification / auth callback URL parameters first
        const callbackRes = await handleSupabaseAuthCallback();
        if (mounted && callbackRes.error) {
          callbackHadError = true;
          setAuthCallbackError(callbackRes.error);
          setActiveOption('login');
        } else if (callbackRes.verifiedUser) {
          restoredUser = callbackRes.verifiedUser;
          localStorage.setItem('mindmitra_user', JSON.stringify(restoredUser));
          if (restoredUser.token) {
            localStorage.setItem('mindmitra_token', restoredUser.token);
          }
          if (mounted && callbackRes.verifiedNotice) {
            setOnboardingToast(callbackRes.verifiedNotice);
            setTimeout(() => {
              setOnboardingToast(null);
            }, 4000);
          }
        }

        // 2. Otherwise check existing active Supabase session
        if (!restoredUser) {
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
                token: data.session.access_token,
                isDemo: false
              };
              localStorage.setItem('mindmitra_user', JSON.stringify(restoredUser));
            }
          } catch {
            // Fall back to localStorage check below
          }
        }
      }

      if (!restoredUser) {
        const savedUser = localStorage.getItem('mindmitra_user');
        if (savedUser) {
          try {
            const parsed = JSON.parse(savedUser) as AuthUser;
            const isDemo =
              Boolean(parsed.isDemo) ||
              parsed.email?.toLowerCase() === DEMO_USER.email.toLowerCase() ||
              parsed.id === 'demo_user_id_123';

            if (!isSupabaseConfigured() || isDemo) {
              restoredUser = {
                ...parsed,
                id: parsed.id || (isDemo ? 'demo_user_id_123' : '11111111-1111-1111-1111-111111111111'),
                isDemo
              };
            } else {
              localStorage.removeItem('mindmitra_user');
              localStorage.removeItem('mindmitra_token');
            }
          } catch {
            localStorage.removeItem('mindmitra_user');
          }
        }
      }

      if (mounted) {
        setUser(restoredUser);
        if (
          !restoredUser &&
          (callbackHadError ||
            isDashboardRouteRequested() ||
            isAssessmentRouteRequested() ||
            isCompanionRouteRequested())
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
        localStorage.removeItem('mindmitra_token');
        localStorage.removeItem('mindmitra_user');
        setUser(null);
      } else if (event === 'SIGNED_IN' && session?.user) {
        const sbUser = session.user;
        const signedInUser: AuthUser = {
          id: sbUser.id,
          email: sbUser.email || '',
          name:
            sbUser.user_metadata?.full_name ||
            sbUser.email?.split('@')[0] ||
            'MindMitra Friend',
          token: session.access_token,
          isDemo: false
        };
        localStorage.setItem('mindmitra_user', JSON.stringify(signedInUser));
        setUser(signedInUser);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Listen to browser navigation (back/forward or manual URL changes)
  useEffect(() => {
    const handleRouteChange = () => {
      if (
        !user &&
        (isDashboardRouteRequested() || isAssessmentRouteRequested() || isCompanionRouteRequested())
      ) {
        setActiveOption('login');
      } else if (user && onboardingPhase === 'completed') {
        setCompletedView(isCompanionRouteRequested() ? 'companion' : 'dashboard');
      }
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, [user, onboardingPhase]);

  // Enforce strict onboarding route gating without infinite redirects
  useEffect(() => {
    if (!authInitialized) return;

    const currentPath = window.location.pathname;

    if (!user) {
      if (isDashboardRouteRequested() || isAssessmentRouteRequested() || isCompanionRouteRequested()) {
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

    if (onboardingPhase === 'completed') {
      const targetPath = completedView === 'companion' ? '/companion' : '/dashboard';
      if (currentPath !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    }
  }, [authInitialized, user, onboardingPhase, completedView]);

  const handleSuccessLogin = (userData: AuthUser) => {
    const isDemo =
      Boolean(userData.isDemo) ||
      userData.email.toLowerCase() === DEMO_USER.email.toLowerCase() ||
      userData.id === 'demo_user_id_123';

    const enriched: AuthUser = {
      ...userData,
      isDemo,
      id:
        userData.id ||
        (isDemo ? 'demo_user_id_123' : '11111111-1111-1111-1111-111111111111')
    };

    setCompletedView('dashboard');
    setUser(enriched);
    setActiveOption('option1');
    setShowLoginToast(true);
    setTimeout(() => {
      setShowLoginToast(false);
    }, 2000);
  };

  const handleLogout = async () => {
    localStorage.removeItem('mindmitra_token');
    localStorage.removeItem('mindmitra_user');
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore signOut network errors
      }
    }
    setUser(null);
    setActiveOption('option1');
    setCompletedView('dashboard');
    setShowLoginToast(false);
    setOnboardingToast(null);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  };

  // Step 1 complete -> transition to AI Companion Chatbot onboarding
  const handleAssessmentCompleted = (record: StoredInitialAssessmentRecord) => {
    markCompleted(record);
    if (window.location.pathname !== '/companion') {
      window.history.replaceState(null, '', '/companion');
    }
    setOnboardingToast('Assessment saved! Please complete a quick AI Companion check-in to unlock your dashboard.');
    setTimeout(() => {
      setOnboardingToast(null);
    }, 4500);
  };

  // Step 2 complete -> transition to Main Dashboard
  const handleChatbotOnboardingCompleted = () => {
    markChatbotOnboardingCompleted();
    setCompletedView('dashboard');
    if (window.location.pathname !== '/dashboard') {
      window.history.pushState(null, '', '/dashboard');
    }
    setOnboardingToast('Onboarding complete! Welcome to your MindMitra dashboard.');
    setTimeout(() => {
      setOnboardingToast(null);
    }, 4000);
  };

  const handleOpenCompanionPage = () => {
    setCompletedView('companion');
    if (window.location.pathname !== '/companion') {
      window.history.pushState(null, '', '/companion');
    }
  };

  const handleBackToDashboard = () => {
    setCompletedView('dashboard');
    if (window.location.pathname !== '/dashboard') {
      window.history.pushState(null, '', '/dashboard');
    }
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
              <span>Restoring your sanctuary session...</span>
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
            initialError={authCallbackError}
            onClearInitialError={() => setAuthCallbackError(null)}
          />
        );
      }
      return <LandingPage onOpenLogin={() => setActiveOption('login')} />;
    }

    // Authenticated user: verify both assessment & chatbot onboarding status before dashboard access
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
                <span>Checking your wellness onboarding status...</span>
              </div>
              <p className="text-xs text-[#557B69]">
                Verifying your account profile securely before opening your sanctuary.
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
                {assessmentError || 'We could not reach Supabase to verify your onboarding status.'}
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

    // Both onboarding stages completed -> route between dedicated AI Companion and Main Dashboard
    if (completedView === 'companion') {
      return (
        <AICompanionPage
          user={user}
          isOnboarding={false}
          assessmentRecord={assessmentRecord}
          onCompleteOnboarding={handleChatbotOnboardingCompleted}
          onBackToDashboard={handleBackToDashboard}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <MindmitraDashboard
        user={user}
        onLogout={handleLogout}
        onNavigateToLogin={() => setActiveOption('login')}
        onOpenCompanion={handleOpenCompanionPage}
      />
    );
  };

  return (
    <LanguageProvider>
      <div className="min-h-screen selection:bg-[#2D6A4F] selection:text-white">
        {/* 2-Second Pop-up Session Message Toast after Login */}
        {showLoginToast && user && (
          <div className="fixed top-5 right-5 z-50 animate-fadeIn bg-[#1B4332] text-white border border-emerald-500/50 shadow-2xl rounded-2xl px-5 py-3 flex items-center gap-3 backdrop-blur-md">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <div className="text-xs text-slate-100">
              Active Sanctuary Session: <strong className="text-emerald-300">{user.name}</strong> ({user.email})
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-300 font-medium bg-emerald-950/80 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Authenticated</span>
            </div>
          </div>
        )}

        {/* Onboarding Transition Toast */}
        {onboardingToast && (
          <div className="fixed top-5 right-5 z-50 animate-fadeIn bg-[#1B4332] text-white border border-emerald-500/50 shadow-2xl rounded-2xl px-5 py-3 flex items-center gap-2.5 backdrop-blur-md text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{onboardingToast}</span>
          </div>
        )}

        {renderMainContent()}
      </div>
    </LanguageProvider>
  );
}

export default App;

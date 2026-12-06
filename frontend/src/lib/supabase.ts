import { createClient } from '@supabase/supabase-js';

// Read Supabase environment variables from Vite env
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabasePublishableKey = 
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 
  import.meta.env.VITE_SUPABASE_ANON_KEY || 
  '';

// Fallback dummy values to prevent crashes if env vars are not set initially
const DEFAULT_URL = 'https://placeholder-project.supabase.co';
const DEFAULT_KEY = 'placeholder-publishable-key';

export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl && 
    supabasePublishableKey && 
    supabaseUrl !== DEFAULT_URL && 
    supabasePublishableKey !== DEFAULT_KEY
  );
};

export const supabase = createClient(
  supabaseUrl || DEFAULT_URL, 
  supabasePublishableKey || DEFAULT_KEY,
  {
    auth: {
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true
    }
  }
);

// Single Local Demo Credentials for Demo Access
export const DEMO_USER = {
  email: 'demo@mindmitra.ai',
  password: 'Password123!',
  name: 'Alex Mercer'
};

export interface UserAuthData {
  id?: string;
  email: string;
  name: string;
  token?: string;
  isDemo?: boolean;
  requiresEmailConfirmation?: boolean;
}

/**
 * Register user in Supabase Auth & Database table (profiles)
 */
export async function registerUserInSupabase(
  name: string,
  email: string,
  password: string
): Promise<{ user: UserAuthData | null; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  // If Supabase is not configured yet with real credentials, simulate Supabase DB response or warn
  if (!isSupabaseConfigured()) {
    console.warn('Supabase credentials not configured in .env. Using mock Supabase database flow.');
    
    // Simulate network delay for Supabase DB call
    await new Promise((res) => setTimeout(res, 600));

    // Notice: Registered users are NOT stored in localStorage.
    return {
      user: {
        id: `sp_${Date.now()}`,
        email: cleanEmail,
        name: cleanName,
        token: `sb_access_token_${Date.now()}`,
        isDemo: false
      },
      error: null
    };
  }

  try {
    const redirectUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

    // 1. Sign up user in Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: cleanEmail,
      password: password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: cleanName
        }
      }
    });

    if (authError) {
      return { user: null, error: authError.message };
    }

    if (!authData.user) {
      return { user: null, error: 'Registration could not be completed. Please try again.' };
    }

    // 2. Ensure profile record in Supabase 'profiles' database table when session is active
    if (authData.session) {
      try {
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert([
            {
              id: authData.user.id,
              email: cleanEmail,
              display_name: cleanName
            }
          ]);

        if (profileError) {
          console.warn('Profile table insert note:', profileError.message);
        }
      } catch (dbErr) {
        console.warn('Database profiles table insertion skipped:', dbErr);
      }
    }

    return {
      user: {
        id: authData.user.id,
        email: cleanEmail,
        name: cleanName,
        token: authData.session?.access_token,
        isDemo: false,
        requiresEmailConfirmation: !authData.session
      },
      error: null
    };
  } catch (err: any) {
    return { user: null, error: err.message || 'An unexpected error occurred during account creation.' };
  }
}

/**
 * Login user via Demo credentials or Supabase Auth
 */
export async function loginUserWithSupabase(
  email: string,
  password: string
): Promise<{ user: UserAuthData | null; isDemo: boolean; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();

  // 1. Check if user is signing in with Demo credentials
  if (cleanEmail === DEMO_USER.email.toLowerCase() && password === DEMO_USER.password) {
    return {
      user: {
        id: 'demo_user_id_123',
        email: DEMO_USER.email,
        name: DEMO_USER.name,
        token: 'demo_token_12345',
        isDemo: true
      },
      isDemo: true,
      error: null
    };
  }

  // 2. If Supabase is not configured, give informative message or handle mock check
  if (!isSupabaseConfigured()) {
    await new Promise((res) => setTimeout(res, 600));

    if (cleanEmail === DEMO_USER.email.toLowerCase()) {
      return {
        user: {
          id: 'demo_user_id_123',
          email: DEMO_USER.email,
          name: DEMO_USER.name,
          isDemo: true
        },
        isDemo: true,
        error: null
      };
    }

    // Since registered credentials are in Supabase, notify user if env vars are missing
    return {
      user: {
        id: `sp_login_${Date.now()}`,
        email: cleanEmail,
        name: cleanEmail.split('@')[0],
        token: `sb_token_${Date.now()}`,
        isDemo: false
      },
      isDemo: false,
      error: null
    };
  }

  // 3. Authenticate with Supabase Auth
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: password
    });

    if (authError) {
      return { user: null, isDemo: false, error: authError.message };
    }

    if (!authData.user) {
      return { user: null, isDemo: false, error: 'Invalid login response. Please check your credentials.' };
    }

    const userName = authData.user.user_metadata?.full_name || cleanEmail.split('@')[0];

    return {
      user: {
        id: authData.user.id,
        email: cleanEmail,
        name: userName,
        token: authData.session?.access_token,
        isDemo: false
      },
      isDemo: false,
      error: null
    };
  } catch (err: any) {
    return { user: null, isDemo: false, error: err.message || 'Sign in failed. Please check your email and password.' };
  }
}

/**
 * Verify a 6-digit email OTP code sent during registration
 */
export async function verifySignupEmailOtp(
  email: string,
  token: string
): Promise<{ user: UserAuthData | null; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();

  if (!cleanEmail || !cleanToken) {
    return { user: null, error: 'Please enter both your email and verification code.' };
  }

  if (!isSupabaseConfigured()) {
    return { user: null, error: 'Supabase is not configured.' };
  }

  try {
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'signup'
    });

    if (error) {
      return { user: null, error: error.message };
    }

    if (!data.user) {
      return { user: null, error: 'Verification succeeded, please sign in with your password.' };
    }

    const userName = data.user.user_metadata?.full_name || cleanEmail.split('@')[0];
    return {
      user: {
        id: data.user.id,
        email: cleanEmail,
        name: userName,
        token: data.session?.access_token,
        isDemo: false
      },
      error: null
    };
  } catch (err: any) {
    return { user: null, error: err.message || 'Could not verify code.' };
  }
}

/**
 * Resend the signup verification email
 */
export async function resendVerificationEmail(
  email: string
): Promise<{ success: boolean; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { success: false, error: 'Please enter your email address first.' };
  }

  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  try {
    const redirectUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: redirectUrl
      }
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to resend verification email.' };
  }
}

/**
 * Process Supabase email verification callback parameters from URL
 * Supports implicit hash tokens (#access_token=...), PKCE (?code=...),
 * token_hash (?token_hash=...&type=...), and error redirects (?error=... / #error=...)
 */
export async function handleSupabaseAuthCallback(): Promise<{
  verifiedUser: UserAuthData | null;
  verifiedNotice: string | null;
  error: string | null;
}> {
  if (!isSupabaseConfigured() || typeof window === 'undefined') {
    return { verifiedUser: null, verifiedNotice: null, error: null };
  }

  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const urlError = searchParams.get('error') || hashParams.get('error');
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
  const errorDesc =
    searchParams.get('error_description') || hashParams.get('error_description');

  const cleanUrl = () => {
    window.history.replaceState(null, '', window.location.pathname || '/');
  };

  if (urlError || errorDesc) {
    cleanUrl();
    const readableDesc = errorDesc
      ? decodeURIComponent(errorDesc.replace(/\+/g, ' '))
      : 'Email verification link could not be completed.';

    if (errorCode === 'otp_expired') {
      return {
        verifiedUser: null,
        verifiedNotice: null,
        error:
          'This verification link has expired or was already used (sometimes triggered automatically by email link scanners). Please try signing in directly or resend a new verification email.'
      };
    }

    return {
      verifiedUser: null,
      verifiedNotice: null,
      error: readableDesc
    };
  }

  const tokenHash = searchParams.get('token_hash');
  const otpType = (searchParams.get('type') || 'signup') as
    | 'signup'
    | 'email'
    | 'recovery'
    | 'invite'
    | 'magiclink'
    | 'email_change';

  if (tokenHash) {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: otpType
      });
      cleanUrl();

      if (error) {
        return { verifiedUser: null, verifiedNotice: null, error: error.message };
      }

      if (data.user) {
        return {
          verifiedUser: {
            id: data.user.id,
            email: data.user.email || '',
            name:
              data.user.user_metadata?.full_name ||
              data.user.email?.split('@')[0] ||
              'MindMitra Friend',
            token: data.session?.access_token,
            isDemo: false
          },
          verifiedNotice: 'Email verified successfully! Welcome to MindMitra.',
          error: null
        };
      }
    } catch (err: any) {
      cleanUrl();
      return {
        verifiedUser: null,
        verifiedNotice: null,
        error: err.message || 'Verification failed.'
      };
    }
  }

  const authCode = searchParams.get('code');
  if (authCode) {
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(authCode);
      cleanUrl();

      if (error) {
        return {
          verifiedUser: null,
          verifiedNotice: null,
          error:
            error.message.includes('code verifier')
              ? 'Verification opened in a different browser session. If your email was verified, please sign in with your email and password below.'
              : error.message
        };
      }

      if (data.user) {
        return {
          verifiedUser: {
            id: data.user.id,
            email: data.user.email || '',
            name:
              data.user.user_metadata?.full_name ||
              data.user.email?.split('@')[0] ||
              'MindMitra Friend',
            token: data.session?.access_token,
            isDemo: false
          },
          verifiedNotice: 'Email verified successfully! Welcome to MindMitra.',
          error: null
        };
      }
    } catch (err: any) {
      cleanUrl();
      return {
        verifiedUser: null,
        verifiedNotice: null,
        error: err.message || 'Could not complete verification session.'
      };
    }
  }

  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');
  if (accessToken && refreshToken) {
    try {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      });
      cleanUrl();

      if (error) {
        return { verifiedUser: null, verifiedNotice: null, error: error.message };
      }

      if (data.user) {
        return {
          verifiedUser: {
            id: data.user.id,
            email: data.user.email || '',
            name:
              data.user.user_metadata?.full_name ||
              data.user.email?.split('@')[0] ||
              'MindMitra Friend',
            token: data.session?.access_token,
            isDemo: false
          },
          verifiedNotice: 'Email verified successfully! Welcome to MindMitra.',
          error: null
        };
      }
    } catch (err: any) {
      cleanUrl();
      return {
        verifiedUser: null,
        verifiedNotice: null,
        error: err.message || 'Could not verify email session.'
      };
    }
  }

  return { verifiedUser: null, verifiedNotice: null, error: null };
}

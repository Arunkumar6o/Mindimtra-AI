import { createClient } from '@supabase/supabase-js';

// Read Supabase environment variables from Vite env
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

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
      persistSession: true,
      autoRefreshToken: true
    }
  }
);

/**
 * Convenience demo credential metadata for 1-click form autofill.
 * Authentication and authorization always run through Supabase Auth.
 */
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
}

/**
 * Register user directly in Supabase Auth & Database table (profiles) without email confirmation
 */
export async function registerUserInSupabase(
  name: string,
  email: string,
  password: string
): Promise<{ user: UserAuthData | null; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  if (!isSupabaseConfigured()) {
    return {
      user: null,
      error: 'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    };
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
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

    let activeSession = authData.session;

    // If no session returned directly from signUp, attempt immediate password sign-in
    if (!activeSession) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (signInErr) {
        if (signInErr.message.toLowerCase().includes('email not confirmed')) {
          return {
            user: null,
            error:
              'Email confirmation is still turned ON in your Supabase Dashboard. Turn OFF "Confirm email" under Authentication → Providers → Email in Supabase so new accounts sign in immediately.'
          };
        }
        return { user: null, error: signInErr.message };
      }

      activeSession = signInData.session;
    }

    if (activeSession) {
      try {
        const { error: profileError } = await supabase.from('profiles').upsert([
          {
            id: authData.user.id,
            email: cleanEmail,
            display_name: cleanName
          }
        ]);

        if (profileError) {
          console.warn('Profile table upsert note:', profileError.message);
        }
      } catch (dbErr) {
        console.warn('Database profiles table upsert skipped:', dbErr);
      }
    }

    return {
      user: {
        id: authData.user.id,
        email: cleanEmail,
        name: cleanName,
        token: activeSession?.access_token
      },
      error: null
    };
  } catch (err: any) {
    return { user: null, error: err.message || 'An unexpected error occurred during account creation.' };
  }
}

/**
 * Authenticate user exclusively via Supabase Auth (including demo credentials)
 */
export async function loginUserWithSupabase(
  email: string,
  password: string
): Promise<{ user: UserAuthData | null; error: string | null }> {
  const cleanEmail = email.trim().toLowerCase();

  if (!isSupabaseConfigured()) {
    return {
      user: null,
      error: 'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    };
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password
    });

    if (!authError && authData.user) {
      const userName = authData.user.user_metadata?.full_name || cleanEmail.split('@')[0];
      return {
        user: {
          id: authData.user.id,
          email: cleanEmail,
          name: userName,
          token: authData.session?.access_token
        },
        error: null
      };
    }

    const isQuickDemoCreds =
      cleanEmail === DEMO_USER.email.toLowerCase() && password === DEMO_USER.password;

    if (isQuickDemoCreds && authError?.message?.toLowerCase().includes('invalid login credentials')) {
      return registerUserInSupabase(DEMO_USER.name, DEMO_USER.email, DEMO_USER.password);
    }

    if (authError?.message?.toLowerCase().includes('email not confirmed')) {
      return {
        user: null,
        error:
          'This account is waiting on email confirmation in Supabase. Disable "Confirm email" in Supabase Dashboard → Authentication → Providers → Email (and delete or confirm older unverified users).'
      };
    }

    return {
      user: null,
      error: authError?.message || 'Invalid login response. Please check your credentials.'
    };
  } catch (err: any) {
    return { user: null, error: err.message || 'Sign in failed. Please check your email and password.' };
  }
}

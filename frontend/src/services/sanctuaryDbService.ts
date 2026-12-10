import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface MoodEntryRecord {
  id: string;
  user_id: string;
  mood_score: number; // 1 to 10
  mood_label: string;
  primary_emotion: string;
  secondary_emotions: string[];
  triggers: string[];
  notes?: string;
  recorded_at: string;
}

export interface ActivityLogRecord {
  id: string;
  user_id: string;
  activity_slug: string;
  activity_title: string;
  duration_seconds: number;
  user_rating?: number;
  user_reflection?: string;
  completed_at: string;
  status: 'completed' | 'in_progress';
}

export interface JournalEntryRecord {
  id: string;
  user_id: string;
  title: string;
  content: string;
  prompt_used?: string;
  detected_emotion?: string;
  tags: string[];
  created_at: string;
}

export interface UserPreferencesRecord {
  preferred_language: string;
  communication_style: 'empathetic' | 'gentle' | 'direct' | 'reflective';
  daily_reminder_enabled: boolean;
  daily_reminder_time: string;
  push_notifications: boolean;
  email_notifications: boolean;
  theme: 'light' | 'dark' | 'system';
}

export interface WellnessGoalRecord {
  id: string;
  title: string;
  category: 'mindfulness' | 'body' | 'reflection' | 'rest';
  target_per_week: number;
  completed_days: string[]; // YYYY-MM-DD
  streak: number;
}

export interface AppointmentRecord {
  id: string;
  title: string;
  provider_name: string;
  provider_role: string;
  appointment_date: string;
  appointment_time: string;
  type: 'therapy' | 'meditation_circle' | 'coaching' | 'checkin';
  status: 'confirmed' | 'rescheduled' | 'completed';
  notes?: string;
  meeting_link?: string;
}

export interface CommunityPostRecord {
  id: string;
  author_alias: string;
  title: string;
  content: string;
  tag: string;
  timestamp: string;
  reactions: {
    warmth: number;
    support: number;
    gratitude: number;
  };
  user_reacted?: string[];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveAuthenticatedUid(userId?: string): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  if (userId && UUID_REGEX.test(userId)) return userId;
  try {
    const { data } = await supabase.auth.getUser();
    if (data?.user?.id) return data.user.id;
  } catch {
    // Ignore
  }
  return null;
}

// =============================================================
// 1. MOOD ENTRIES (public.mood_entries)
// =============================================================

export async function saveMoodEntryToDb(
  userId: string,
  entry: {
    moodScore: number;
    moodLabel: string;
    primaryEmotion: string;
    secondaryEmotions?: string[];
    triggers?: string[];
    notes?: string;
  }
): Promise<MoodEntryRecord> {
  const uid = await resolveAuthenticatedUid(userId);
  const nowIso = new Date().toISOString();
  const moodScore = Math.max(1, Math.min(10, Math.round(entry.moodScore)));

  if (uid) {
    const { data, error } = await supabase
      .from('mood_entries')
      .insert([
        {
          user_id: uid,
          mood_score: moodScore,
          mood_label: entry.moodLabel,
          primary_emotion: entry.primaryEmotion,
          secondary_emotions: entry.secondaryEmotions || [],
          triggers: entry.triggers || [],
          notes: entry.notes || '',
          recorded_at: nowIso
        }
      ])
      .select('*')
      .single();

    if (!error && data) {
      return data as MoodEntryRecord;
    }
    if (error) {
      console.warn('Supabase mood_entries insert error:', error.message);
    }
  }

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `mood_${Date.now()}`,
    user_id: uid || userId,
    mood_score: moodScore,
    mood_label: entry.moodLabel,
    primary_emotion: entry.primaryEmotion,
    secondary_emotions: entry.secondaryEmotions || [],
    triggers: entry.triggers || [],
    notes: entry.notes || '',
    recorded_at: nowIso
  };
}

export async function getMoodEntriesFromDb(userId: string): Promise<MoodEntryRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  try {
    const { data, error } = await supabase
      .from('mood_entries')
      .select('*')
      .eq('user_id', uid)
      .order('recorded_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      return data as MoodEntryRecord[];
    }
  } catch (e) {
    console.warn('Supabase mood_entries query notice:', e);
  }

  return [];
}

// =============================================================
// 2. ACTIVITY LOGS (public.activity_logs)
// =============================================================

export async function saveActivityLogToDb(
  userId: string,
  log: {
    activitySlug: string;
    activityTitle: string;
    durationSeconds: number;
    userRating?: number;
    userReflection?: string;
  }
): Promise<ActivityLogRecord> {
  const uid = await resolveAuthenticatedUid(userId);
  const nowIso = new Date().toISOString();

  if (uid) {
    try {
      // Resolve UUID activity_id from public.activities
      let activityUuid: string | null = null;
      const { data: exactAct } = await supabase
        .from('activities')
        .select('id')
        .eq('slug', log.activitySlug)
        .maybeSingle();

      if (exactAct?.id) {
        activityUuid = exactAct.id;
      } else {
        const { data: fallbackAct } = await supabase
          .from('activities')
          .select('id')
          .eq('is_active', true)
          .limit(1)
          .maybeSingle();
        activityUuid = fallbackAct?.id || null;
      }

      if (activityUuid) {
        const { data, error } = await supabase
          .from('activity_logs')
          .insert([
            {
              user_id: uid,
              activity_id: activityUuid,
              duration_seconds: log.durationSeconds,
              user_rating: log.userRating || 5,
              user_reflection: log.userReflection || log.activityTitle,
              status: 'completed',
              started_at: nowIso,
              completed_at: nowIso
            }
          ])
          .select('*')
          .single();

        if (!error && data) {
          return {
            id: data.id,
            user_id: data.user_id,
            activity_slug: log.activitySlug,
            activity_title: log.activityTitle,
            duration_seconds: data.duration_seconds ?? log.durationSeconds,
            user_rating: data.user_rating ?? log.userRating,
            user_reflection: data.user_reflection ?? log.userReflection,
            completed_at: data.completed_at || nowIso,
            status: 'completed'
          };
        }
      }
    } catch (e) {
      console.warn('Supabase activity_logs insert notice:', e);
    }
  }

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `act_${Date.now()}`,
    user_id: uid || userId,
    activity_slug: log.activitySlug,
    activity_title: log.activityTitle,
    duration_seconds: log.durationSeconds,
    user_rating: log.userRating || 5,
    user_reflection: log.userReflection || '',
    completed_at: nowIso,
    status: 'completed'
  };
}

export async function getActivityLogsFromDb(userId: string): Promise<ActivityLogRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  try {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*, activities(slug, title)')
      .eq('user_id', uid)
      .order('completed_at', { ascending: false })
      .limit(30);

    if (!error && data) {
      return data.map((d: any) => ({
        id: d.id,
        user_id: d.user_id,
        activity_slug: d.activities?.slug || d.activity_id || 'meditation',
        activity_title: d.activities?.title || 'Mindful Session',
        duration_seconds: d.duration_seconds || 300,
        user_rating: d.user_rating || 5,
        user_reflection: d.user_reflection || '',
        completed_at: d.completed_at || d.created_at || new Date().toISOString(),
        status: d.status || 'completed'
      }));
    }
  } catch (e) {
    console.warn('Supabase activity_logs query notice:', e);
  }

  return [];
}

// =============================================================
// 3. JOURNAL ENTRIES (public.journal_entries)
// =============================================================

export async function saveJournalEntryToDb(
  userId: string,
  entry: {
    title: string;
    content: string;
    promptUsed?: string;
    detectedEmotion?: string;
    tags?: string[];
  }
): Promise<JournalEntryRecord> {
  const uid = await resolveAuthenticatedUid(userId);
  const nowIso = new Date().toISOString();

  if (uid) {
    const { data, error } = await supabase
      .from('journal_entries')
      .insert([
        {
          user_id: uid,
          title: entry.title.trim() || 'Evening Reflection',
          content: entry.content.trim(),
          prompt_used: entry.promptUsed,
          detected_emotion: entry.detectedEmotion || 'Calmness / Equilibrium',
          tags: entry.tags || ['Reflection'],
          created_at: nowIso
        }
      ])
      .select('*')
      .single();

    if (!error && data) {
      return data as JournalEntryRecord;
    }
  }

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `jnl_${Date.now()}`,
    user_id: uid || userId,
    title: entry.title.trim() || 'Evening Reflection',
    content: entry.content.trim(),
    prompt_used: entry.promptUsed,
    detected_emotion: entry.detectedEmotion || 'Calmness / Equilibrium',
    tags: entry.tags || ['Reflection'],
    created_at: nowIso
  };
}

export async function getJournalEntriesFromDb(userId: string): Promise<JournalEntryRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  try {
    const { data, error } = await supabase
      .from('journal_entries')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      return data as JournalEntryRecord[];
    }
  } catch (e) {
    console.warn('Supabase journal_entries query notice:', e);
  }

  return [];
}

export async function updateJournalEntryInDb(
  userId: string,
  entryId: string,
  updates: {
    title?: string;
    content?: string;
    detected_emotion?: string;
    tags?: string[];
  }
): Promise<JournalEntryRecord | null> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return null;

  const { data, error } = await supabase
    .from('journal_entries')
    .update({
      ...(updates.title !== undefined ? { title: updates.title.trim() || 'Reflection' } : {}),
      ...(updates.content !== undefined ? { content: updates.content.trim() } : {}),
      ...(updates.detected_emotion !== undefined ? { detected_emotion: updates.detected_emotion } : {}),
      ...(updates.tags !== undefined ? { tags: updates.tags } : {}),
      updated_at: new Date().toISOString()
    })
    .eq('id', entryId)
    .eq('user_id', uid)
    .select('*')
    .maybeSingle();

  if (error) {
    console.warn('Journal update notice:', error.message);
    return null;
  }
  return (data as JournalEntryRecord) || null;
}

export async function deleteJournalEntryInDb(userId: string, entryId: string): Promise<boolean> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return false;

  const { error } = await supabase
    .from('journal_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', uid);

  if (error) {
    console.warn('Journal delete notice:', error.message);
    return false;
  }
  return true;
}

// =============================================================
// 4. WELLNESS GOALS & HABITS (public.wellness_goals)
// =============================================================

const DEFAULT_GOALS: Omit<WellnessGoalRecord, 'id'>[] = [
  {
    title: 'Daily Mindful Breathing (5 Mins)',
    category: 'mindfulness',
    target_per_week: 5,
    completed_days: [],
    streak: 0
  },
  {
    title: 'Morning Positive Affirmation',
    category: 'reflection',
    target_per_week: 7,
    completed_days: [],
    streak: 0
  },
  {
    title: 'Hydration & Posture Reset Breaks',
    category: 'body',
    target_per_week: 6,
    completed_days: [],
    streak: 0
  },
  {
    title: 'Screen-Free Wind-down Before Sleep',
    category: 'rest',
    target_per_week: 4,
    completed_days: [],
    streak: 0
  }
];

export async function getWellnessGoals(userId: string): Promise<WellnessGoalRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  try {
    const { data, error } = await supabase
      .from('wellness_goals')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map((g: any) => ({
        id: g.id,
        title: g.title,
        category: g.category,
        target_per_week: g.target_per_week,
        completed_days: g.completed_days || [],
        streak: g.streak || 0
      }));
    }

    if (!error && (!data || data.length === 0)) {
      const seedRows = DEFAULT_GOALS.map((g) => ({
        user_id: uid,
        ...g
      }));
      const { data: inserted, error: seedErr } = await supabase
        .from('wellness_goals')
        .insert(seedRows)
        .select('*');

      if (!seedErr && inserted) {
        return inserted.map((g: any) => ({
          id: g.id,
          title: g.title,
          category: g.category,
          target_per_week: g.target_per_week,
          completed_days: g.completed_days || [],
          streak: g.streak || 0
        }));
      }
    }
  } catch (e) {
    console.warn('Supabase wellness_goals query notice:', e);
  }

  return [];
}

export async function toggleGoalCompletion(
  userId: string,
  goalId: string,
  dateStr?: string
): Promise<WellnessGoalRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  const targetDate = dateStr || new Date().toISOString().split('T')[0];

  const goals = await getWellnessGoals(userId);
  const target = goals.find((g) => g.id === goalId);
  if (!uid || !target) return goals;

  const isDone = target.completed_days.includes(targetDate);
  const newCompleted = isDone
    ? target.completed_days.filter((d) => d !== targetDate)
    : [...target.completed_days, targetDate];
  const newStreak = isDone ? Math.max(0, target.streak - 1) : target.streak + 1;

  await supabase
    .from('wellness_goals')
    .update({
      completed_days: newCompleted,
      streak: newStreak
    })
    .eq('id', goalId)
    .eq('user_id', uid);

  return goals.map((g) =>
    g.id === goalId ? { ...g, completed_days: newCompleted, streak: newStreak } : g
  );
}

export async function addCustomWellnessGoal(
  userId: string,
  title: string,
  category: 'mindfulness' | 'body' | 'reflection' | 'rest',
  targetPerWeek: number
): Promise<WellnessGoalRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  await supabase.from('wellness_goals').insert([
    {
      user_id: uid,
      title: title.trim(),
      category,
      target_per_week: targetPerWeek,
      completed_days: [],
      streak: 0
    }
  ]);

  return getWellnessGoals(uid);
}

// =============================================================
// 5. APPOINTMENTS & SANCTUARY CALENDAR (public.appointments)
// =============================================================

function isMissingAppointmentsTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('appointments') && msg.includes('schema cache')
  );
}

async function getFallbackAppointments(uid: string): Promise<AppointmentRecord[]> {
  const { data: latestAssess } = await supabase
    .from('user_assessments')
    .select('id, custom_responses')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const stored = (latestAssess?.custom_responses as Record<string, any> | undefined)?.bookedAppointments;
  return Array.isArray(stored) ? (stored as AppointmentRecord[]) : [];
}

async function saveFallbackAppointment(
  uid: string,
  newRecord: AppointmentRecord
): Promise<AppointmentRecord[]> {
  const { data: latestAssess, error: selErr } = await supabase
    .from('user_assessments')
    .select('id, custom_responses')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (selErr || !latestAssess?.id) {
    throw new Error('Could not find an active user assessment record or appointments table.');
  }

  const currentCustom = (latestAssess.custom_responses as Record<string, any>) || {};
  const existingList = Array.isArray(currentCustom.bookedAppointments)
    ? (currentCustom.bookedAppointments as AppointmentRecord[])
    : [];
  const nextList = [newRecord, ...existingList];

  const { error: updErr } = await supabase
    .from('user_assessments')
    .update({
      custom_responses: {
        ...currentCustom,
        bookedAppointments: nextList
      }
    })
    .eq('id', latestAssess.id)
    .eq('user_id', uid);

  if (updErr) {
    throw new Error(updErr.message || 'Could not persist booking record.');
  }
  return nextList;
}

async function deleteFallbackAppointment(
  uid: string,
  appointmentId: string
): Promise<AppointmentRecord[]> {
  const { data: latestAssess, error: selErr } = await supabase
    .from('user_assessments')
    .select('id, custom_responses')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (selErr || !latestAssess?.id) return [];

  const currentCustom = (latestAssess.custom_responses as Record<string, any>) || {};
  const existingList = Array.isArray(currentCustom.bookedAppointments)
    ? (currentCustom.bookedAppointments as AppointmentRecord[])
    : [];
  const nextList = existingList.filter((a) => a.id !== appointmentId);

  const { error: updErr } = await supabase
    .from('user_assessments')
    .update({
      custom_responses: {
        ...currentCustom,
        bookedAppointments: nextList
      }
    })
    .eq('id', latestAssess.id)
    .eq('user_id', uid);

  if (updErr) {
    throw new Error(updErr.message || 'Could not cancel booking record.');
  }
  return nextList;
}

export async function getAppointments(userId: string): Promise<AppointmentRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  try {
    const { data, error } = await supabase
      .from('appointments')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data as AppointmentRecord[];
    }
    if (isMissingAppointmentsTableError(error)) {
      return await getFallbackAppointments(uid);
    }
  } catch (e) {
    console.warn('Supabase appointments query notice:', e);
  }

  return [];
}

export async function bookNewAppointment(
  userId: string,
  appointment: {
    title: string;
    providerName: string;
    providerRole: string;
    date: string;
    time: string;
    type: 'therapy' | 'meditation_circle' | 'coaching' | 'checkin';
    notes?: string;
  }
): Promise<AppointmentRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  const payload = {
    user_id: uid,
    title: appointment.title.trim(),
    provider_name: appointment.providerName.trim(),
    provider_role: appointment.providerRole.trim(),
    appointment_date: appointment.date,
    appointment_time: appointment.time,
    type: appointment.type,
    status: 'confirmed' as const,
    notes: appointment.notes || '',
    meeting_link: 'https://meet.mindmitra.ai/session-join'
  };

  const { error } = await supabase.from('appointments').insert([payload]);

  if (error) {
    if (isMissingAppointmentsTableError(error)) {
      const localRecord: AppointmentRecord = {
        id: crypto.randomUUID ? crypto.randomUUID() : `apt_${Date.now()}`,
        title: payload.title,
        provider_name: payload.provider_name,
        provider_role: payload.provider_role,
        appointment_date: payload.appointment_date,
        appointment_time: payload.appointment_time,
        type: payload.type,
        status: 'confirmed',
        notes: payload.notes,
        meeting_link: payload.meeting_link
      };
      return await saveFallbackAppointment(uid, localRecord);
    }
    throw new Error(error.message || 'Could not save appointment.');
  }

  return getAppointments(uid);
}

export async function cancelAppointment(
  userId: string,
  appointmentId: string
): Promise<AppointmentRecord[]> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return [];

  const { error } = await supabase
    .from('appointments')
    .delete()
    .eq('id', appointmentId)
    .eq('user_id', uid);

  if (error) {
    if (isMissingAppointmentsTableError(error)) {
      return await deleteFallbackAppointment(uid, appointmentId);
    }
    throw new Error(error.message || 'Could not cancel appointment.');
  }

  return getAppointments(uid);
}

// =============================================================
// 6. COMMUNITY SANCTUARY POSTS (public.community_posts)
// =============================================================

export async function getCommunityPosts(): Promise<CommunityPostRecord[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const { data, error } = await supabase
      .from('community_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      return data.map((p: any) => ({
        id: p.id,
        author_alias: p.author_alias || 'MindfulCompanion',
        title: p.title,
        content: p.content,
        tag: p.tag || 'Reflections',
        timestamp: new Date(p.created_at).toLocaleString(),
        reactions: p.reactions || { warmth: 0, support: 0, gratitude: 0 }
      }));
    }
  } catch (e) {
    console.warn('Supabase community_posts query notice:', e);
  }

  return [];
}

export async function addCommunityPost(post: {
  authorAlias?: string;
  title: string;
  content: string;
  tag: string;
}): Promise<CommunityPostRecord[]> {
  const uid = await resolveAuthenticatedUid();
  if (!uid) return [];

  await supabase.from('community_posts').insert([
    {
      user_id: uid,
      author_alias: post.authorAlias?.trim() || 'MindfulCompanion',
      title: post.title.trim(),
      content: post.content.trim(),
      tag: post.tag || 'Reflections',
      reactions: { warmth: 0, support: 0, gratitude: 0 }
    }
  ]);

  return getCommunityPosts();
}

export async function reactToCommunityPost(
  postId: string,
  reaction: 'warmth' | 'support' | 'gratitude'
): Promise<CommunityPostRecord[]> {
  if (!isSupabaseConfigured()) return [];

  const { data: post } = await supabase
    .from('community_posts')
    .select('reactions')
    .eq('id', postId)
    .maybeSingle();

  if (post) {
    const currentReactions = (post as any).reactions || { warmth: 0, support: 0, gratitude: 0 };
    const updatedReactions = {
      ...currentReactions,
      [reaction]: (currentReactions[reaction] || 0) + 1
    };

    await supabase
      .from('community_posts')
      .update({ reactions: updatedReactions })
      .eq('id', postId);
  }

  return getCommunityPosts();
}

// =============================================================
// 7. USER PREFERENCES (public.user_preferences)
// =============================================================

export async function getUserPreferences(userId: string): Promise<UserPreferencesRecord> {
  const uid = await resolveAuthenticatedUid(userId);

  const defaultPrefs: UserPreferencesRecord = {
    preferred_language: 'en',
    communication_style: 'empathetic',
    daily_reminder_enabled: true,
    daily_reminder_time: '09:00',
    push_notifications: true,
    email_notifications: false,
    theme: 'light'
  };

  if (!uid) return defaultPrefs;

  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', uid)
      .maybeSingle();

    if (!error && data) {
      return {
        preferred_language: data.preferred_language || 'en',
        communication_style: data.communication_style || 'empathetic',
        daily_reminder_enabled: data.daily_reminder_enabled ?? true,
        daily_reminder_time: data.daily_reminder_time || '09:00',
        push_notifications: data.push_notifications ?? true,
        email_notifications: data.email_notifications ?? false,
        theme: data.theme || 'light'
      };
    }
  } catch (e) {
    console.warn('Supabase user_preferences query notice:', e);
  }

  return defaultPrefs;
}

export async function saveUserPreferencesToDb(
  userId: string,
  prefs: Partial<UserPreferencesRecord>
): Promise<UserPreferencesRecord> {
  const uid = await resolveAuthenticatedUid(userId);
  const current = await getUserPreferences(userId);
  const updated = { ...current, ...prefs };

  if (uid) {
    try {
      await supabase.from('user_preferences').upsert(
        [
          {
            user_id: uid,
            preferred_language: updated.preferred_language,
            communication_style: updated.communication_style,
            daily_reminder_enabled: updated.daily_reminder_enabled,
            daily_reminder_time: updated.daily_reminder_time,
            push_notifications: updated.push_notifications,
            email_notifications: updated.email_notifications,
            theme: updated.theme
          }
        ],
        { onConflict: 'user_id' }
      );
    } catch (e) {
      console.warn('Supabase user_preferences upsert note:', e);
    }
  }

  return updated;
}

export interface ExtendedPreferences {
  voiceRate: number;
  autoSpeakVoiceMode: boolean;
  reminderActivities: boolean;
  reminderJournal: boolean;
  reminderWeeklyReport: boolean;
  reminderGoals: boolean;
}

const DEFAULT_EXTENDED_PREFS: ExtendedPreferences = {
  voiceRate: 1.0,
  autoSpeakVoiceMode: true,
  reminderActivities: true,
  reminderJournal: true,
  reminderWeeklyReport: true,
  reminderGoals: true
};

export async function getExtendedPreferences(userId: string): Promise<ExtendedPreferences> {
  const uid = await resolveAuthenticatedUid(userId);
  if (!uid) return DEFAULT_EXTENDED_PREFS;
  try {
    const { data } = await supabase
      .from('user_assessments')
      .select('custom_responses')
      .eq('user_id', uid)
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const ext = (data?.custom_responses as Record<string, any> | null)?.extendedPrefs;
    if (ext && typeof ext === 'object') {
      return { ...DEFAULT_EXTENDED_PREFS, ...ext };
    }
  } catch {
    // Fallback cleanly
  }
  return DEFAULT_EXTENDED_PREFS;
}

export async function saveExtendedPreferences(
  userId: string,
  partial: Partial<ExtendedPreferences>
): Promise<ExtendedPreferences> {
  const uid = await resolveAuthenticatedUid(userId);
  const current = await getExtendedPreferences(userId);
  const updated = { ...current, ...partial };
  if (!uid) return updated;

  try {
    const { data: existing } = await supabase
      .from('user_assessments')
      .select('id, custom_responses')
      .eq('user_id', uid)
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      const mergedCustom = {
        ...((existing.custom_responses as Record<string, any>) || {}),
        extendedPrefs: updated
      };
      await supabase
        .from('user_assessments')
        .update({ custom_responses: mergedCustom })
        .eq('id', existing.id)
        .eq('user_id', uid);
    }
  } catch {
    // Non-fatal
  }
  return updated;
}

export async function updateProfileNameInDb(userId: string, fullName: string): Promise<boolean> {
  const uid = await resolveAuthenticatedUid(userId);
  const cleanName = fullName.trim();
  if (!uid || !cleanName) return false;
  try {
    await Promise.all([
      supabase.from('profiles').update({ full_name: cleanName }).eq('id', uid),
      supabase.auth.updateUser({ data: { full_name: cleanName } })
    ]);
    return true;
  } catch {
    return false;
  }
}

function formatLocalYmd(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Record today's real authenticated visit date cleanly inside user_assessments.custom_responses.loginDates
 * and merge with auth last_sign_in_at so real-time daily login streaks stay accurate across devices.
 */
export async function recordAndGetLoginDates(userId: string): Promise<string[]> {
  const uid = await resolveAuthenticatedUid(userId);
  const todayStr = formatLocalYmd(new Date());
  const dateSet = new Set<string>([todayStr]);

  if (!uid) return Array.from(dateSet);

  try {
    const [{ data: userAuth }, { data: existing }] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from('user_assessments')
        .select('id, custom_responses')
        .eq('user_id', uid)
        .order('completed_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    ]);

    if (userAuth?.user?.last_sign_in_at) {
      const signInDate = new Date(userAuth.user.last_sign_in_at);
      if (!Number.isNaN(signInDate.getTime())) {
        dateSet.add(formatLocalYmd(signInDate));
      }
    }

    const storedDates = (existing?.custom_responses as Record<string, any> | null)?.loginDates;
    if (Array.isArray(storedDates)) {
      storedDates.forEach((d) => {
        if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
          dateSet.add(d);
        }
      });
    }

    const mergedDates = Array.from(dateSet).sort().slice(-120);
    if (existing?.id && (!Array.isArray(storedDates) || !storedDates.includes(todayStr))) {
      const mergedCustom = {
        ...((existing.custom_responses as Record<string, any>) || {}),
        loginDates: mergedDates
      };
      await supabase
        .from('user_assessments')
        .update({ custom_responses: mergedCustom })
        .eq('id', existing.id)
        .eq('user_id', uid);
    }

    return mergedDates;
  } catch {
    return Array.from(dateSet);
  }
}

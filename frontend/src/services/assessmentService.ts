import { supabase, isSupabaseConfigured, DEMO_USER } from '../lib/supabase';
import {
  INITIAL_ASSESSMENT_VERSION,
  WHO5_OPTIONS,
  WHO5_QUESTIONS,
  type AssessmentStepNumber,
  type AuthUser,
  type InitialAssessmentFormData,
  type OnboardingStatusResult,
  type StoredInitialAssessmentRecord,
  type WHO5CalculatedScore,
  type WHO5ResponsesMap
} from '../types/assessment';

const DRAFT_STORAGE_PREFIX = 'mindmitra_initial_assessment_draft_';
const DEMO_COMPLETION_PREFIX = 'mindmitra_demo_assessment_completed_';
const DEMO_CHATBOT_ONBOARDING_PREFIX = 'mindmitra_demo_chatbot_onboarding_completed_';

export interface AssessmentDraftState {
  currentStep: AssessmentStepNumber;
  data: InitialAssessmentFormData;
  updatedAt: string;
}

export function createInitialAssessmentFormData(preferredLanguage = 'en'): InitialAssessmentFormData {
  return {
    generalDetails: {
      ageRange: '',
      occupationRole: '',
      dailyRoutine: '',
      preferredLanguage: preferredLanguage || 'en'
    },
    physicalWellbeing: {
      sleepQuality: '',
      sleepDuration: '',
      physicalActivity: '',
      routineConsistency: '',
      lifestyleHabits: []
    },
    who5Responses: {},
    selfAnalysis: {
      stressFrequency: '',
      concentrationDifficulty: '',
      socialConnection: '',
      emotionalChallenges: [],
      improvementAreas: []
    },
    wellnessPreferences: {
      wellnessGoals: [],
      preferredActivities: [],
      dailyAvailableTime: '',
      preferredFrequency: '',
      supportMethods: []
    }
  };
}

/**
 * Official WHO-5 Well-Being Index Scoring
 * Raw Score = Sum of all five responses (0–25)
 * Percentage = Raw Score * 4 (0–100)
 */
export function calculateWHO5Score(responses: WHO5ResponsesMap): WHO5CalculatedScore {
  const scores = WHO5_QUESTIONS.map((q) => responses[q.id]);

  for (let i = 0; i < scores.length; i++) {
    const val = scores[i];
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 5) {
      throw new Error(`Please answer all 5 WHO-5 well-being questions (missing or invalid response #${i + 1}).`);
    }
  }

  const rawScore = (scores as number[]).reduce((sum, s) => sum + s, 0);
  const percentage = rawScore * 4;

  let category = 'Moderate Well-being';
  if (rawScore >= 19) {
    category = 'High Well-being';
  } else if (rawScore <= 12) {
    category = 'Low Well-being';
  }

  return {
    rawScore,
    percentage,
    category,
    disclaimer: 'WHO-5 is a general emotional well-being measure, not a clinical diagnosis.'
  };
}

/**
 * Step-level validation ensuring required fields are completed
 */
export function validateAssessmentStep(
  step: AssessmentStepNumber,
  data: InitialAssessmentFormData
): string | null {
  switch (step) {
    case 1: {
      const { ageRange, occupationRole, dailyRoutine, preferredLanguage } = data.generalDetails;
      if (!ageRange) return 'Please select your age range.';
      if (!occupationRole) return 'Please select your occupation or current role.';
      if (!dailyRoutine) return 'Please select your typical daily routine.';
      if (!preferredLanguage) return 'Please select your preferred language.';
      return null;
    }
    case 2: {
      const { sleepQuality, sleepDuration, physicalActivity, routineConsistency, lifestyleHabits } =
        data.physicalWellbeing;
      if (!sleepQuality) return 'Please describe your sleep quality.';
      if (!sleepDuration) return 'Please select your average sleep duration.';
      if (!physicalActivity) return 'Please select your physical activity level.';
      if (!routineConsistency) return 'Please select your daily routine consistency.';
      if (lifestyleHabits.length === 0) return 'Please select at least one lifestyle habit option.';
      return null;
    }
    case 3: {
      for (let i = 0; i < WHO5_QUESTIONS.length; i++) {
        const q = WHO5_QUESTIONS[i];
        const val = data.who5Responses[q.id];
        if (typeof val !== 'number' || val < 0 || val > 5) {
          return `Please answer question 0${i + 1} of the WHO-5 Well-Being Index.`;
        }
      }
      return null;
    }
    case 4: {
      const {
        stressFrequency,
        concentrationDifficulty,
        socialConnection,
        emotionalChallenges,
        improvementAreas
      } = data.selfAnalysis;
      if (!stressFrequency) return 'Please select how often you feel stressed.';
      if (!concentrationDifficulty) return 'Please select your experience with concentration.';
      if (!socialConnection) return 'Please select how connected you feel socially.';
      if (emotionalChallenges.length === 0) {
        return 'Please select at least one option for common emotional challenges.';
      }
      if (improvementAreas.length === 0) {
        return 'Please select at least one area of life you want to improve.';
      }
      return null;
    }
    case 5: {
      const {
        wellnessGoals,
        preferredActivities,
        dailyAvailableTime,
        preferredFrequency,
        supportMethods
      } = data.wellnessPreferences;
      if (wellnessGoals.length === 0) return 'Please select at least one personal wellness goal.';
      if (preferredActivities.length === 0) return 'Please select at least one preferred wellness activity.';
      if (!dailyAvailableTime) return 'Please select how much time you have available per day.';
      if (!preferredFrequency) return 'Please select your preferred activity frequency.';
      if (supportMethods.length === 0) return 'Please select at least one preferred support method.';
      return null;
    }
    default:
      return null;
  }
}

export function validateAllAssessmentSteps(data: InitialAssessmentFormData): {
  step: AssessmentStepNumber;
  error: string;
} | null {
  const steps: AssessmentStepNumber[] = [1, 2, 3, 4, 5];
  for (const step of steps) {
    const err = validateAssessmentStep(step, data);
    if (err) return { step, error: err };
  }
  return null;
}

// ============================================================================
// Draft Persistence (In-Progress Only — Never Treated as Completed)
// ============================================================================

export function saveAssessmentDraft(
  userId: string,
  currentStep: AssessmentStepNumber,
  data: InitialAssessmentFormData
): void {
  if (!userId) return;
  try {
    const payload: AssessmentDraftState = {
      currentStep,
      data,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAssessmentDraft(
  userId: string,
  fallbackLanguage = 'en'
): AssessmentDraftState | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AssessmentDraftState>;
    const defaults = createInitialAssessmentFormData(fallbackLanguage);
    const step =
      parsed.currentStep && [1, 2, 3, 4, 5].includes(parsed.currentStep)
        ? (parsed.currentStep as AssessmentStepNumber)
        : 1;

    return {
      currentStep: step,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      data: {
        generalDetails: { ...defaults.generalDetails, ...parsed.data?.generalDetails },
        physicalWellbeing: { ...defaults.physicalWellbeing, ...parsed.data?.physicalWellbeing },
        who5Responses: { ...defaults.who5Responses, ...parsed.data?.who5Responses },
        selfAnalysis: { ...defaults.selfAnalysis, ...parsed.data?.selfAnalysis },
        wellnessPreferences: { ...defaults.wellnessPreferences, ...parsed.data?.wellnessPreferences }
      }
    };
  } catch {
    return null;
  }
}

export function clearAssessmentDraft(userId: string): void {
  if (!userId) return;
  try {
    localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${userId}`);
  } catch {
    // Ignore
  }
}

// ============================================================================
// Helpers for Auth Session & Demo Mode Detection
// ============================================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDemoAccount(user: AuthUser | null): boolean {
  if (!user) return false;
  return Boolean(
    user.isDemo ||
      user.email.toLowerCase() === DEMO_USER.email.toLowerCase() ||
      user.id === 'demo_user_id_123'
  );
}

async function resolveSupabaseAuthUserId(user: AuthUser): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user?.id) {
      return data.user.id;
    }
  } catch {
    // Fall through
  }
  if (user.id && UUID_REGEX.test(user.id)) {
    return user.id;
  }
  return null;
}

// ============================================================================
// Authoritative Assessment Status Check (Supabase First)
// ============================================================================

export async function checkInitialAssessmentStatus(user: AuthUser): Promise<{
  completed: boolean;
  record: StoredInitialAssessmentRecord | null;
  error?: string;
}> {
  if (!user) {
    return { completed: false, record: null };
  }

  // Local Demo User / Unconfigured Supabase mode
  if (!isSupabaseConfigured() || isDemoAccount(user)) {
    const key = `${DEMO_COMPLETION_PREFIX}${user.id || user.email}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        return { completed: true, record: JSON.parse(raw) as StoredInitialAssessmentRecord };
      }
    } catch {
      // Ignore parse errors
    }
    return { completed: false, record: null };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      completed: false,
      record: null,
      error: 'Unable to verify your authenticated session. Please sign in again.'
    };
  }

  // Primary query against Migration 021 extended columns
  const { data, error } = await supabase
    .from('user_assessments')
    .select(
      'id, user_id, assessment_version, who5_raw_score, who5_percentage, total_score, score_category, completed_at, custom_responses, status, assessment_type'
    )
    .eq('user_id', authUid)
    .eq('assessment_type', 'initial_onboarding')
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .limit(1);

  if (!error) {
    if (data && data.length > 0) {
      const row = data[0] as any;
      const rawScore = row.who5_raw_score ?? row.total_score ?? 0;
      return {
        completed: true,
        record: {
          id: row.id,
          userId: row.user_id,
          assessmentVersion: row.assessment_version || INITIAL_ASSESSMENT_VERSION,
          who5RawScore: rawScore,
          who5Percentage: row.who5_percentage ?? rawScore * 4,
          scoreCategory: row.score_category || 'Moderate Well-being',
          completedAt: row.completed_at,
          customResponses: row.custom_responses || {}
        }
      };
    }
    return { completed: false, record: null };
  }

  // Fallback query if Migration 021 columns have not yet been applied to remote Supabase (only 009 schema exists)
  if (error.code === '42703' || error.message?.includes('column')) {
    const { data: legacyData, error: legacyError } = await supabase
      .from('user_assessments')
      .select('id, user_id, total_score, score_category, summary, completed_at')
      .eq('user_id', authUid)
      .order('completed_at', { ascending: false })
      .limit(1);

    if (legacyError) {
      return {
        completed: false,
        record: null,
        error: `Could not verify assessment status: ${legacyError.message}`
      };
    }

    if (legacyData && legacyData.length > 0) {
      const row = legacyData[0] as any;
      let parsedCustom: any = {};
      try {
        if (row.summary && row.summary.startsWith('{')) {
          parsedCustom = JSON.parse(row.summary);
        }
      } catch {
        // Ignore non-JSON summary
      }
      return {
        completed: true,
        record: {
          id: row.id,
          userId: row.user_id,
          assessmentVersion: INITIAL_ASSESSMENT_VERSION,
          who5RawScore: row.total_score ?? 0,
          who5Percentage: (row.total_score ?? 0) * 4,
          scoreCategory: row.score_category || 'Moderate Well-being',
          completedAt: row.completed_at,
          customResponses: parsedCustom.customResponses || {}
        }
      };
    }
    return { completed: false, record: null };
  }

  return {
    completed: false,
    record: null,
    error: `Failed to verify assessment status: ${error.message}`
  };
}

// ============================================================================
// Submit Initial Assessment to Supabase (Authoritative Persistence)
// ============================================================================

export async function submitInitialAssessment(
  user: AuthUser,
  formData: InitialAssessmentFormData
): Promise<{
  success: boolean;
  record?: StoredInitialAssessmentRecord;
  error?: string;
}> {
  // 1. Validate all 5 steps
  const validationError = validateAllAssessmentSteps(formData);
  if (validationError) {
    return {
      success: false,
      error: validationError.error
    };
  }

  // 2. Calculate WHO-5 raw score (0–25) & percentage (0–100) separately from custom questions
  let who5Score: WHO5CalculatedScore;
  try {
    who5Score = calculateWHO5Score(formData.who5Responses);
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Invalid WHO-5 responses.'
    };
  }

  const who5StructuredResponses = WHO5_QUESTIONS.map((q) => {
    const score = formData.who5Responses[q.id] ?? 0;
    const option = WHO5_OPTIONS.find((o) => o.score === score);
    return {
      question_order: q.order,
      question_text: q.text,
      selected_score: score,
      selected_label: option?.label || ''
    };
  });

  const customResponsesPayload = {
    generalDetails: formData.generalDetails,
    physicalWellbeing: formData.physicalWellbeing,
    selfAnalysis: formData.selfAnalysis,
    wellnessPreferences: formData.wellnessPreferences
  };

  const completedAt = new Date().toISOString();

  // Demo account / unconfigured Supabase fallback
  if (!isSupabaseConfigured() || isDemoAccount(user)) {
    const demoUid = user.id || user.email;
    const demoRecord: StoredInitialAssessmentRecord = {
      id: `demo_assess_${Date.now()}`,
      userId: demoUid,
      assessmentVersion: INITIAL_ASSESSMENT_VERSION,
      who5RawScore: who5Score.rawScore,
      who5Percentage: who5Score.percentage,
      scoreCategory: who5Score.category,
      completedAt,
      customResponses: customResponsesPayload
    };

    try {
      localStorage.setItem(`${DEMO_COMPLETION_PREFIX}${demoUid}`, JSON.stringify(demoRecord));
      clearAssessmentDraft(demoUid);
    } catch {
      return {
        success: false,
        error: 'Could not save assessment locally. Please check browser storage permissions.'
      };
    }

    return { success: true, record: demoRecord };
  }

  // 3. Authenticated Supabase User — Supabase is strictly authoritative
  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      success: false,
      error: 'Your Supabase session is inactive or expired. Please sign in again before submitting.'
    };
  }

  try {
    // 3a. Prevent duplicate initial submissions
    const existingStatus = await checkInitialAssessmentStatus(user);
    if (existingStatus.error) {
      return { success: false, error: existingStatus.error };
    }
    if (existingStatus.completed && existingStatus.record) {
      clearAssessmentDraft(user.id || authUid);
      return { success: true, record: existingStatus.record };
    }

    // 3b. Ensure public.profiles row exists (FK requirement on user_assessments.user_id)
    const { data: profileRow, error: profileReadError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', authUid)
      .maybeSingle();

    if (!profileReadError && !profileRow) {
      const { error: profileInsertErr } = await supabase.from('profiles').insert([
        {
          id: authUid,
          email: user.email,
          display_name: user.name || user.email.split('@')[0] || 'MindMitra Friend'
        }
      ]);
      if (profileInsertErr && profileInsertErr.code !== '23505') {
        return {
          success: false,
          error: `Profile initialization failed: ${profileInsertErr.message}`
        };
      }
    }

    // 3c. Resolve Assessment Template (prefer initial-wellness-assessment, fallback to who-5-wellbeing)
    const { data: templates, error: templateErr } = await supabase
      .from('assessment_templates')
      .select('id, slug')
      .in('slug', ['initial-wellness-assessment', 'who-5-wellbeing']);

    if (templateErr) {
      return {
        success: false,
        error: `Unable to load assessment template from Supabase: ${templateErr.message}`
      };
    }

    const initialTemplate = templates?.find((t: any) => t.slug === 'initial-wellness-assessment');
    const who5Template = templates?.find((t: any) => t.slug === 'who-5-wellbeing');
    const targetTemplateId = initialTemplate?.id || who5Template?.id;

    if (!targetTemplateId) {
      return {
        success: false,
        error:
          'Assessment templates are not initialized in Supabase. Please run migrations 018 and 021.'
      };
    }

    // 3d. Insert into public.user_assessments
    const summaryText = `Initial Wellness Assessment v${INITIAL_ASSESSMENT_VERSION} — WHO-5: ${who5Score.rawScore}/25 (${who5Score.percentage}%, ${who5Score.category})`;

    let insertedAssessmentId = '';
    const { data: insertedRow, error: insertError } = await supabase
      .from('user_assessments')
      .insert([
        {
          user_id: authUid,
          template_id: targetTemplateId,
          total_score: who5Score.rawScore,
          score_category: who5Score.category,
          summary: summaryText,
          completed_at: completedAt,
          assessment_type: 'initial_onboarding',
          assessment_version: INITIAL_ASSESSMENT_VERSION,
          status: 'completed',
          who5_raw_score: who5Score.rawScore,
          who5_percentage: who5Score.percentage,
          who5_responses: who5StructuredResponses,
          custom_responses: customResponsesPayload
        }
      ])
      .select('id, completed_at')
      .single();

    if (insertError) {
      // Handle unique constraint race condition (duplicate initial submission)
      if (insertError.code === '23505') {
        const recheck = await checkInitialAssessmentStatus(user);
        if (recheck.completed && recheck.record) {
          clearAssessmentDraft(user.id || authUid);
          return { success: true, record: recheck.record };
        }
      }

      // Graceful fallback if Migration 021 columns don't exist yet on remote Supabase (only 009 schema)
      if (insertError.code === '42703' || insertError.message?.includes('column')) {
        const legacyPayload = JSON.stringify({
          assessmentType: 'initial_onboarding',
          assessmentVersion: INITIAL_ASSESSMENT_VERSION,
          who5RawScore: who5Score.rawScore,
          who5Percentage: who5Score.percentage,
          who5Responses: who5StructuredResponses,
          customResponses: customResponsesPayload
        });

        const { data: legacyInserted, error: legacyInsertErr } = await supabase
          .from('user_assessments')
          .insert([
            {
              user_id: authUid,
              template_id: targetTemplateId,
              total_score: who5Score.rawScore,
              score_category: who5Score.category,
              summary: legacyPayload,
              completed_at: completedAt
            }
          ])
          .select('id, completed_at')
          .single();

        if (legacyInsertErr || !legacyInserted) {
          return {
            success: false,
            error: `Could not save assessment to Supabase: ${legacyInsertErr?.message || 'Insert failed'}`
          };
        }
        insertedAssessmentId = legacyInserted.id;
      } else {
        return {
          success: false,
          error: `Could not save assessment to Supabase: ${insertError.message}`
        };
      }
    } else if (insertedRow) {
      insertedAssessmentId = insertedRow.id;
    }

    // 3e. Insert granular WHO-5 responses into public.user_assessment_responses
    if (insertedAssessmentId && who5Template?.id) {
      const { data: who5Questions } = await supabase
        .from('assessment_questions')
        .select('id, question_order')
        .eq('template_id', who5Template.id)
        .order('question_order', { ascending: true });

      if (who5Questions && who5Questions.length > 0) {
        const responseRows = who5Questions
          .map((qRow: any) => {
            const matching = who5StructuredResponses.find(
              (r) => r.question_order === qRow.question_order
            );
            if (!matching) return null;
            return {
              user_assessment_id: insertedAssessmentId,
              question_id: String(qRow.id),
              selected_score: matching.selected_score,
              response_text: matching.selected_label
            };
          })
          .filter(
            (
              row
            ): row is {
              user_assessment_id: string;
              question_id: string;
              selected_score: number;
              response_text: string;
            } => row !== null
          );

        if (responseRows.length > 0) {
          const { error: respErr } = await supabase
            .from('user_assessment_responses')
            .insert(responseRows);

          if (respErr) {
            console.warn('Granular WHO-5 response insert notice:', respErr.message);
          }
        }
      }
    }

    // 3f. Mark assessment_completed = true on public.profiles (keeping chatbot_onboarding_completed untouched)
    try {
      await supabase
        .from('profiles')
        .update({
          assessment_completed: true,
          assessment_completed_at: completedAt
        })
        .eq('id', authUid);
    } catch {
      // Non-fatal if migration 022 columns aren't applied yet; user_assessments remains authoritative
    }

    // 3g. Sync preferred language & activity preferences into public.user_preferences
    try {
      await supabase.from('user_preferences').upsert(
        [
          {
            user_id: authUid,
            preferred_language: formData.generalDetails.preferredLanguage || 'en',
            preferred_activity_types: formData.wellnessPreferences.preferredActivities
          }
        ],
        { onConflict: 'user_id' }
      );
    } catch {
      // Non-fatal preference sync
    }

    clearAssessmentDraft(user.id || authUid);

    return {
      success: true,
      record: {
        id: insertedAssessmentId,
        userId: authUid,
        assessmentVersion: INITIAL_ASSESSMENT_VERSION,
        who5RawScore: who5Score.rawScore,
        who5Percentage: who5Score.percentage,
        scoreCategory: who5Score.category,
        completedAt,
        customResponses: customResponsesPayload
      }
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'An unexpected error occurred while saving your assessment.'
    };
  }
}

// ============================================================================
// Combined Onboarding Status (Assessment + Initial AI Companion Chatbot)
// ============================================================================

export async function checkOnboardingStatus(user: AuthUser): Promise<OnboardingStatusResult> {
  if (!user) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      assessmentRecord: null
    };
  }

  // Local Demo / Offline mode
  if (!isSupabaseConfigured() || isDemoAccount(user)) {
    const assessRes = await checkInitialAssessmentStatus(user);
    const demoKey = `${DEMO_CHATBOT_ONBOARDING_PREFIX}${user.id || user.email}`;
    let chatbotDone = false;
    try {
      chatbotDone = localStorage.getItem(demoKey) === 'true';
    } catch {
      chatbotDone = false;
    }
    return {
      assessmentCompleted: assessRes.completed,
      chatbotOnboardingCompleted: assessRes.completed && chatbotDone,
      assessmentRecord: assessRes.record,
      error: assessRes.error
    };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      assessmentRecord: null,
      error: 'Unable to verify your authenticated session. Please sign in again.'
    };
  }

  // 1. Check authoritative assessment status from user_assessments
  const assessRes = await checkInitialAssessmentStatus(user);
  if (assessRes.error) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      assessmentRecord: null,
      error: assessRes.error
    };
  }

  let assessmentCompleted = assessRes.completed;
  let chatbotOnboardingCompleted = false;

  // 2. Check onboarding flags on public.profiles (Migration 022)
  const { data: profileData, error: profileErr } = await supabase
    .from('profiles')
    .select('assessment_completed, chatbot_onboarding_completed')
    .eq('id', authUid)
    .maybeSingle();

  if (!profileErr) {
    if (profileData) {
      assessmentCompleted = assessmentCompleted || Boolean((profileData as any).assessment_completed);
      chatbotOnboardingCompleted = Boolean((profileData as any).chatbot_onboarding_completed);
    }
  } else if (profileErr.code === '42703' || profileErr.message?.includes('column')) {
    // Fallback if Migration 022 hasn't been applied yet: check marker row in public.conversations
    const { data: convMarker, error: convErr } = await supabase
      .from('conversations')
      .select('id')
      .eq('user_id', authUid)
      .eq('summary', 'chatbot_onboarding_completed')
      .limit(1);

    if (convErr) {
      return {
        assessmentCompleted,
        chatbotOnboardingCompleted: false,
        assessmentRecord: assessRes.record,
        error: `Failed to verify chatbot onboarding status: ${convErr.message}`
      };
    }
    chatbotOnboardingCompleted = Boolean(convMarker && convMarker.length > 0);
  } else {
    return {
      assessmentCompleted,
      chatbotOnboardingCompleted: false,
      assessmentRecord: assessRes.record,
      error: `Failed to verify onboarding status: ${profileErr.message}`
    };
  }

  return {
    assessmentCompleted,
    chatbotOnboardingCompleted: assessmentCompleted && chatbotOnboardingCompleted,
    assessmentRecord: assessRes.record
  };
}

export async function completeChatbotOnboarding(user: AuthUser): Promise<{
  success: boolean;
  error?: string;
}> {
  if (!user) {
    return { success: false, error: 'You must be signed in to complete onboarding.' };
  }

  // Local Demo / Offline mode
  if (!isSupabaseConfigured() || isDemoAccount(user)) {
    try {
      const demoKey = `${DEMO_CHATBOT_ONBOARDING_PREFIX}${user.id || user.email}`;
      localStorage.setItem(demoKey, 'true');
      return { success: true };
    } catch {
      return {
        success: false,
        error: 'Unable to save chatbot onboarding status locally.'
      };
    }
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      success: false,
      error: 'Your Supabase session is inactive or expired. Please sign in again.'
    };
  }

  const completedAt = new Date().toISOString();

  // Ensure profile exists first
  const { data: existingProfile, error: readErr } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', authUid)
    .maybeSingle();

  if (!readErr && !existingProfile) {
    await supabase.from('profiles').insert([
      {
        id: authUid,
        email: user.email,
        display_name: user.name || user.email.split('@')[0] || 'MindMitra Friend'
      }
    ]);
  }

  // Persist chatbot_onboarding_completed = true on public.profiles
  const { error: updateErr } = await supabase
    .from('profiles')
    .update({
      assessment_completed: true,
      chatbot_onboarding_completed: true,
      chatbot_onboarding_completed_at: completedAt
    })
    .eq('id', authUid);

  if (!updateErr) {
    return { success: true };
  }

  // Fallback if Migration 022 columns don't exist yet on remote Supabase
  if (updateErr.code === '42703' || updateErr.message?.includes('column')) {
    const { data: existingMarker } = await supabase
      .from('conversations')
      .select('id')
      .eq('user_id', authUid)
      .eq('summary', 'chatbot_onboarding_completed')
      .limit(1);

    if (existingMarker && existingMarker.length > 0) {
      return { success: true };
    }

    const { error: convInsertErr } = await supabase.from('conversations').insert([
      {
        user_id: authUid,
        title: 'Initial AI Companion Onboarding',
        status: 'active',
        summary: 'chatbot_onboarding_completed'
      }
    ]);

    if (convInsertErr) {
      return {
        success: false,
        error: `Could not save chatbot onboarding status: ${convInsertErr.message}`
      };
    }
    return { success: true };
  }

  return {
    success: false,
    error: `Could not save chatbot onboarding status: ${updateErr.message}`
  };
}

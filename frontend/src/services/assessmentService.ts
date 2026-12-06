import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { analyzeAssessmentViaBackend } from './emotionalAnalysisApi';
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
    },
    freeTextReflections: {
      q1_emotional_wellbeing: '',
      q2_stressors_worries: '',
      q3_desired_improvements: ''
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
    case 6:
      // All 3 descriptive questions on Step 6 are optional; users may skip any or all
      return null;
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
// Helpers for Supabase Auth Session
// ============================================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

async function ensureProfileExists(authUid: string, user: AuthUser): Promise<string | null> {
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
      return profileInsertErr.message;
    }
  }
  return null;
}

async function resolveAssessmentTemplates(): Promise<{
  targetTemplateId: string | null;
  who5TemplateId: string | null;
  error?: string;
}> {
  const { data: templates, error: templateErr } = await supabase
    .from('assessment_templates')
    .select('id, slug')
    .in('slug', ['initial-wellness-assessment', 'who-5-wellbeing']);

  if (templateErr) {
    return {
      targetTemplateId: null,
      who5TemplateId: null,
      error: `Unable to load assessment template from Supabase: ${templateErr.message}`
    };
  }

  const initialTemplate = templates?.find((t: any) => t.slug === 'initial-wellness-assessment');
  const who5Template = templates?.find((t: any) => t.slug === 'who-5-wellbeing');
  const targetTemplateId = initialTemplate?.id || who5Template?.id || null;

  if (!targetTemplateId) {
    return {
      targetTemplateId: null,
      who5TemplateId: null,
      error: 'Assessment templates are not initialized in Supabase. Please run migrations 018 and 021.'
    };
  }

  return {
    targetTemplateId,
    who5TemplateId: who5Template?.id || null
  };
}

// ============================================================================
// In-Progress Draft Persistence in Supabase (public.user_assessments)
// ============================================================================

export async function saveAssessmentDraft(
  user: AuthUser,
  currentStep: AssessmentStepNumber,
  data: InitialAssessmentFormData
): Promise<void> {
  if (!isSupabaseConfigured()) return;

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) return;

  try {
    await ensureProfileExists(authUid, user);

    const { data: existingDraft } = await supabase
      .from('user_assessments')
      .select('id')
      .eq('user_id', authUid)
      .eq('assessment_type', 'initial_onboarding')
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const draftCustomPayload = {
      currentStep,
      ...data
    };

    if (existingDraft?.id) {
      await supabase
        .from('user_assessments')
        .update({
          who5_responses: data.who5Responses,
          custom_responses: draftCustomPayload
        })
        .eq('id', existingDraft.id);
      return;
    }

    const { targetTemplateId } = await resolveAssessmentTemplates();
    if (!targetTemplateId) return;

    await supabase.from('user_assessments').insert([
      {
        user_id: authUid,
        template_id: targetTemplateId,
        total_score: 0,
        score_category: 'in_progress',
        summary: `In-progress onboarding draft (Step ${currentStep})`,
        assessment_type: 'initial_onboarding',
        assessment_version: INITIAL_ASSESSMENT_VERSION,
        status: 'in_progress',
        who5_responses: data.who5Responses,
        custom_responses: draftCustomPayload
      }
    ]);
  } catch {
    // Non-blocking draft persistence
  }
}

export async function loadAssessmentDraft(
  user: AuthUser,
  fallbackLanguage = 'en'
): Promise<AssessmentDraftState | null> {
  if (!isSupabaseConfigured()) return null;

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) return null;

  try {
    const { data: row, error } = await supabase
      .from('user_assessments')
      .select('who5_responses, custom_responses, updated_at')
      .eq('user_id', authUid)
      .eq('assessment_type', 'initial_onboarding')
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !row) return null;

    const defaults = createInitialAssessmentFormData(fallbackLanguage);
    const custom = (row as any).custom_responses || {};
    const step =
      custom.currentStep && [1, 2, 3, 4, 5, 6].includes(custom.currentStep)
        ? (custom.currentStep as AssessmentStepNumber)
        : 1;

    return {
      currentStep: step,
      updatedAt: (row as any).updated_at || new Date().toISOString(),
      data: {
        generalDetails: { ...defaults.generalDetails, ...custom.generalDetails },
        physicalWellbeing: { ...defaults.physicalWellbeing, ...custom.physicalWellbeing },
        who5Responses: { ...defaults.who5Responses, ...(row as any).who5_responses },
        selfAnalysis: { ...defaults.selfAnalysis, ...custom.selfAnalysis },
        wellnessPreferences: { ...defaults.wellnessPreferences, ...custom.wellnessPreferences },
        freeTextReflections: { ...defaults.freeTextReflections, ...custom.freeTextReflections }
      }
    };
  } catch {
    return null;
  }
}

// ============================================================================
// Authoritative Assessment Status Check (Supabase Only)
// ============================================================================

export async function checkInitialAssessmentStatus(user: AuthUser): Promise<{
  completed: boolean;
  record: StoredInitialAssessmentRecord | null;
  error?: string;
}> {
  if (!user) {
    return { completed: false, record: null };
  }

  if (!isSupabaseConfigured()) {
    return {
      completed: false,
      record: null,
      error: 'Supabase is not configured. Please check your environment configuration.'
    };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      completed: false,
      record: null,
      error: 'Unable to verify your authenticated session. Please sign in again.'
    };
  }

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
  formData: InitialAssessmentFormData,
  options?: { skipOptionalFreeText?: boolean }
): Promise<{
  success: boolean;
  record?: StoredInitialAssessmentRecord;
  error?: string;
}> {
  const validationError = validateAllAssessmentSteps(formData);
  if (validationError) {
    return {
      success: false,
      error: validationError.error
    };
  }

  let who5Score: WHO5CalculatedScore;
  try {
    who5Score = calculateWHO5Score(formData.who5Responses);
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Invalid WHO-5 responses.'
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      success: false,
      error: 'Supabase is not configured. Cannot save assessment.'
    };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      success: false,
      error: 'Your Supabase session is inactive or expired. Please sign in again before submitting.'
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

  try {
    // 1. Prevent duplicate completed initial submissions
    const existingStatus = await checkInitialAssessmentStatus(user);
    if (existingStatus.error) {
      return { success: false, error: existingStatus.error };
    }
    if (existingStatus.completed && existingStatus.record) {
      return { success: true, record: existingStatus.record };
    }

    // 2. Ensure public.profiles row exists
    const profileErrMsg = await ensureProfileExists(authUid, user);
    if (profileErrMsg) {
      return {
        success: false,
        error: `Profile initialization failed: ${profileErrMsg}`
      };
    }

    // 3. Resolve Assessment Templates
    const { targetTemplateId, who5TemplateId, error: tplErr } = await resolveAssessmentTemplates();
    if (!targetTemplateId) {
      return {
        success: false,
        error: tplErr || 'Assessment template not found in Supabase.'
      };
    }

    // 4. Promote existing in-progress draft row (if present) or insert new completed record
    const summaryText = `Initial Wellness Assessment v${INITIAL_ASSESSMENT_VERSION} — WHO-5: ${who5Score.rawScore}/25 (${who5Score.percentage}%, ${who5Score.category})`;

    const { data: existingDraft } = await supabase
      .from('user_assessments')
      .select('id')
      .eq('user_id', authUid)
      .eq('assessment_type', 'initial_onboarding')
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let insertedAssessmentId = '';

    const completedPayload = {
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
    };

    const { data: savedRow, error: saveError } = existingDraft?.id
      ? await supabase
          .from('user_assessments')
          .update(completedPayload)
          .eq('id', existingDraft.id)
          .select('id, completed_at')
          .single()
      : await supabase
          .from('user_assessments')
          .insert([completedPayload])
          .select('id, completed_at')
          .single();

    if (saveError) {
      if (saveError.code === '23505') {
        const recheck = await checkInitialAssessmentStatus(user);
        if (recheck.completed && recheck.record) {
          return { success: true, record: recheck.record };
        }
      }

      if (saveError.code === '42703' || saveError.message?.includes('column')) {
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
          error: `Could not save assessment to Supabase: ${saveError.message}`
        };
      }
    } else if (savedRow) {
      insertedAssessmentId = savedRow.id;
    }

    // 5. Insert granular WHO-5 responses into public.user_assessment_responses
    if (insertedAssessmentId && who5TemplateId) {
      const { data: who5Questions } = await supabase
        .from('assessment_questions')
        .select('id, question_order')
        .eq('template_id', who5TemplateId)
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

    // 6. Mark assessment_completed = true on public.profiles
    try {
      await supabase
        .from('profiles')
        .update({
          assessment_completed: true,
          assessment_completed_at: completedAt
        })
        .eq('id', authUid);
    } catch {
      // Non-fatal if migration 022 columns aren't applied yet
    }

    // 7. Run shared Python backend RoBERTa assessment analysis + AES-256-GCM encryption of optional answers
    if (insertedAssessmentId) {
      const freeTextPayload = options?.skipOptionalFreeText
        ? { q1_emotional_wellbeing: '', q2_stressors_worries: '', q3_desired_improvements: '' }
        : formData.freeTextReflections;
      try {
        await analyzeAssessmentViaBackend(insertedAssessmentId, freeTextPayload);
      } catch (analysisErr: any) {
        console.warn('Backend assessment emotion analysis notice:', analysisErr?.message || analysisErr);
      }
    }

    // 8. Sync preferred language & activity preferences into public.user_preferences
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
      rankingOnboardingCompleted: false,
      assessmentRecord: null
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      rankingOnboardingCompleted: false,
      assessmentRecord: null,
      error: 'Supabase is not configured. Please check your environment configuration.'
    };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      rankingOnboardingCompleted: false,
      assessmentRecord: null,
      error: 'Unable to verify your authenticated session. Please sign in again.'
    };
  }

  const assessRes = await checkInitialAssessmentStatus(user);
  if (assessRes.error) {
    return {
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      rankingOnboardingCompleted: false,
      assessmentRecord: null,
      error: assessRes.error
    };
  }

  let assessmentCompleted = assessRes.completed;
  let chatbotOnboardingCompleted = false;
  let rankingOnboardingCompleted = false;

  const { data: profileData, error: profileErr } = await supabase
    .from('profiles')
    .select('assessment_completed, chatbot_onboarding_completed, ranking_onboarding_viewed')
    .eq('id', authUid)
    .maybeSingle();

  if (!profileErr) {
    if (profileData) {
      assessmentCompleted = assessmentCompleted || Boolean((profileData as any).assessment_completed);
      chatbotOnboardingCompleted = Boolean((profileData as any).chatbot_onboarding_completed);
      // Only show ranking_summary on login if explicitly marked pending or newly completed without viewing
      rankingOnboardingCompleted = chatbotOnboardingCompleted
        ? Boolean((profileData as any).ranking_onboarding_viewed)
        : false;
    }
  } else if (profileErr.code === '42703' || profileErr.message?.includes('column')) {
    const { data: convMarkers, error: convErr } = await supabase
      .from('conversations')
      .select('id, summary')
      .eq('user_id', authUid)
      .in('summary', [
        'chatbot_onboarding_completed',
        'ranking_onboarding_pending',
        'ranking_onboarding_completed'
      ]);

    if (convErr) {
      return {
        assessmentCompleted,
        chatbotOnboardingCompleted: false,
        rankingOnboardingCompleted: false,
        assessmentRecord: assessRes.record,
        error: `Failed to verify onboarding status: ${convErr.message}`
      };
    }

    const summaries = new Set((convMarkers || []).map((c: any) => c.summary));
    if (summaries.has('chatbot_onboarding_completed')) {
      chatbotOnboardingCompleted = true;
    } else {
      const { data: pBasic } = await supabase
        .from('profiles')
        .select('assessment_completed, chatbot_onboarding_completed')
        .eq('id', authUid)
        .maybeSingle();
      if (pBasic) {
        assessmentCompleted = assessmentCompleted || Boolean((pBasic as any).assessment_completed);
        chatbotOnboardingCompleted = Boolean((pBasic as any).chatbot_onboarding_completed);
      }
    }

    // Returning users who already finished chatbot onboarding go straight to Dashboard
    // unless 'ranking_onboarding_pending' is explicitly set right after finishing the chatbot.
    if (summaries.has('ranking_onboarding_completed')) {
      rankingOnboardingCompleted = true;
    } else if (summaries.has('ranking_onboarding_pending')) {
      rankingOnboardingCompleted = false;
    } else {
      rankingOnboardingCompleted = chatbotOnboardingCompleted;
    }
  } else {
    return {
      assessmentCompleted,
      chatbotOnboardingCompleted: false,
      rankingOnboardingCompleted: false,
      assessmentRecord: assessRes.record,
      error: `Failed to verify onboarding status: ${profileErr.message}`
    };
  }

  return {
    assessmentCompleted,
    chatbotOnboardingCompleted: assessmentCompleted && chatbotOnboardingCompleted,
    rankingOnboardingCompleted:
      assessmentCompleted && chatbotOnboardingCompleted && rankingOnboardingCompleted,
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

  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      success: false,
      error: 'Your Supabase session is inactive or expired. Please sign in again.'
    };
  }

  const completedAt = new Date().toISOString();

  await ensureProfileExists(authUid, user);

  const { error: updateErr } = await supabase
    .from('profiles')
    .update({
      assessment_completed: true,
      chatbot_onboarding_completed: true,
      chatbot_onboarding_completed_at: completedAt,
      ranking_onboarding_viewed: false
    })
    .eq('id', authUid);

  if (!updateErr) {
    return { success: true };
  }

  if (updateErr.code === '42703' || updateErr.message?.includes('column')) {
    // Fallback if migration 022/026 columns aren't applied yet
    await supabase
      .from('profiles')
      .update({
        assessment_completed: true,
        chatbot_onboarding_completed: true,
        chatbot_onboarding_completed_at: completedAt
      })
      .eq('id', authUid);

    const { data: existingMarkers } = await supabase
      .from('conversations')
      .select('id, summary')
      .eq('user_id', authUid)
      .in('summary', ['chatbot_onboarding_completed', 'ranking_onboarding_pending', 'ranking_onboarding_completed']);

    const existingSummaries = new Set((existingMarkers || []).map((m: any) => m.summary));
    const inserts = [];

    if (!existingSummaries.has('chatbot_onboarding_completed')) {
      inserts.push({
        user_id: authUid,
        title: 'Initial AI Companion Onboarding',
        status: 'active',
        summary: 'chatbot_onboarding_completed'
      });
    }
    if (!existingSummaries.has('ranking_onboarding_pending') && !existingSummaries.has('ranking_onboarding_completed')) {
      inserts.push({
        user_id: authUid,
        title: 'Post-Chatbot Ranking Pending',
        status: 'active',
        summary: 'ranking_onboarding_pending'
      });
    }

    if (inserts.length > 0) {
      const { error: convInsertErr } = await supabase.from('conversations').insert(inserts);
      if (convInsertErr) {
        return {
          success: false,
          error: `Could not save chatbot onboarding status: ${convInsertErr.message}`
        };
      }
    }
    return { success: true };
  }

  return {
    success: false,
    error: `Could not save chatbot onboarding status: ${updateErr.message}`
  };
}

export async function completeRankingOnboarding(user: AuthUser): Promise<{
  success: boolean;
  error?: string;
}> {
  if (!user) {
    return { success: false, error: 'You must be signed in to complete onboarding.' };
  }

  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const authUid = await resolveSupabaseAuthUserId(user);
  if (!authUid) {
    return {
      success: false,
      error: 'Your session expired. Please sign in again.'
    };
  }

  const completedAt = new Date().toISOString();
  await ensureProfileExists(authUid, user);

  const { error: updateErr } = await supabase
    .from('profiles')
    .update({
      assessment_completed: true,
      chatbot_onboarding_completed: true,
      ranking_onboarding_viewed: true,
      ranking_onboarding_completed_at: completedAt
    })
    .eq('id', authUid);

  if (!updateErr) {
    return { success: true };
  }

  if (updateErr.code === '42703' || updateErr.message?.includes('column')) {
    await supabase
      .from('conversations')
      .delete()
      .eq('user_id', authUid)
      .eq('summary', 'ranking_onboarding_pending');

    const { data: existingMarker } = await supabase
      .from('conversations')
      .select('id')
      .eq('user_id', authUid)
      .eq('summary', 'ranking_onboarding_completed')
      .limit(1);

    if (existingMarker && existingMarker.length > 0) {
      return { success: true };
    }

    const { error: convInsertErr } = await supabase.from('conversations').insert([
      {
        user_id: authUid,
        title: 'Final Ranking Review Onboarding',
        status: 'active',
        summary: 'ranking_onboarding_completed'
      }
    ]);

    if (convInsertErr) {
      return {
        success: false,
        error: `Could not save ranking review status: ${convInsertErr.message}`
      };
    }
    return { success: true };
  }

  return {
    success: false,
    error: `Could not save ranking review status: ${updateErr.message}`
  };
}

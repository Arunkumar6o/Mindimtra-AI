-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 022_onboarding_chatbot_status.sql
-- Description: Stores separate onboarding completion statuses (assessment_completed
--              and chatbot_onboarding_completed) against the authenticated user ID
--              on public.profiles while preserving existing RLS policies.
-- ==============================================================================

-- 1. Add onboarding completion columns to public.profiles (1:1 with auth.users)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS assessment_completed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS assessment_completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS chatbot_onboarding_completed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS chatbot_onboarding_completed_at TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.assessment_completed IS 'Authoritative flag indicating whether the user completed the initial 5-step wellness assessment.';
COMMENT ON COLUMN public.profiles.assessment_completed_at IS 'Timestamp when initial wellness assessment was completed.';
COMMENT ON COLUMN public.profiles.chatbot_onboarding_completed IS 'Authoritative flag indicating whether the user completed initial AI Companion chatbot onboarding.';
COMMENT ON COLUMN public.profiles.chatbot_onboarding_completed_at IS 'Timestamp when initial AI Companion chatbot onboarding was completed.';

-- 2. Performance index for login onboarding status checks
CREATE INDEX IF NOT EXISTS idx_profiles_onboarding_status
    ON public.profiles(id, assessment_completed, chatbot_onboarding_completed)
    WHERE deleted_at IS NULL;

-- 3. Backfill assessment_completed for existing users who already submitted initial assessment
UPDATE public.profiles p
SET
    assessment_completed = true,
    assessment_completed_at = COALESCE(p.assessment_completed_at, ua.completed_at)
FROM (
    SELECT DISTINCT ON (user_id)
        user_id,
        completed_at
    FROM public.user_assessments
    WHERE assessment_type = 'initial_onboarding'
      AND status = 'completed'
    ORDER BY user_id, completed_at DESC
) ua
WHERE p.id = ua.user_id
  AND p.assessment_completed = false;

-- 4. Backfill chatbot_onboarding_completed ONLY for existing users who already completed
--    initial assessment AND already interacted with the AI Companion
UPDATE public.profiles p
SET
    chatbot_onboarding_completed = true,
    chatbot_onboarding_completed_at = COALESCE(p.chatbot_onboarding_completed_at, m.first_companion_at)
FROM (
    SELECT
        user_id,
        MIN(created_at) AS first_companion_at
    FROM public.messages
    WHERE source = 'gemini_companion'
      AND role = 'user'
    GROUP BY user_id
) m
WHERE p.id = m.user_id
  AND p.assessment_completed = true
  AND p.chatbot_onboarding_completed = false;

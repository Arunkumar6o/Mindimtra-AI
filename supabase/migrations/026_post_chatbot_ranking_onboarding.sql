-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 026_post_chatbot_ranking_onboarding.sql
-- Description: Tracks completion of the post-chatbot Final Ranking companion screen
--              on public.profiles and stores matched ranking quotes safely.
-- ==============================================================================

-- 1. Track whether the user has reviewed the post-chatbot Final Ranking step
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS ranking_onboarding_viewed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS ranking_onboarding_completed_at TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.ranking_onboarding_viewed IS 'Indicates whether the user reviewed the post-chatbot Final Ranking screen and clicked Next to enter the dashboard.';
COMMENT ON COLUMN public.profiles.ranking_onboarding_completed_at IS 'Timestamp when the user completed the post-chatbot Final Ranking onboarding view.';

-- 2. Backfill existing users who already completed onboarding prior to migration 026
UPDATE public.profiles
SET
    ranking_onboarding_viewed = true,
    ranking_onboarding_completed_at = COALESCE(ranking_onboarding_completed_at, chatbot_onboarding_completed_at, now())
WHERE assessment_completed = true
  AND chatbot_onboarding_completed = true
  AND ranking_onboarding_viewed = false;

-- 3. Add optional matched_quotes JSONB column on final_wellness_rankings if present
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'final_wellness_rankings'
    ) THEN
        ALTER TABLE public.final_wellness_rankings
            ADD COLUMN IF NOT EXISTS matched_quotes JSONB NOT NULL DEFAULT '[]'::JSONB;
    END IF;
END $$;

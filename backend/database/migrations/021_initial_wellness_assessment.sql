-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 021_initial_wellness_assessment.sql
-- Description: Extends existing wellness assessment tables (009) to support the
--              5-step initial onboarding wellness assessment with separate WHO-5
--              scoring, custom domain responses, version tracking, and one-time
--              completion enforcement per authenticated user.
-- ==============================================================================

-- 1. Extend public.user_assessments with onboarding & structured WHO-5 metadata
ALTER TABLE public.user_assessments
    ADD COLUMN IF NOT EXISTS assessment_type VARCHAR(40) NOT NULL DEFAULT 'initial_onboarding',
    ADD COLUMN IF NOT EXISTS assessment_version VARCHAR(20) NOT NULL DEFAULT '1.0',
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'completed',
    ADD COLUMN IF NOT EXISTS who5_raw_score INT,
    ADD COLUMN IF NOT EXISTS who5_percentage INT,
    ADD COLUMN IF NOT EXISTS who5_responses JSONB NOT NULL DEFAULT '[]'::JSONB,
    ADD COLUMN IF NOT EXISTS custom_responses JSONB NOT NULL DEFAULT '{}'::JSONB,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Add integrity constraints if not already present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_assessments_type'
    ) THEN
        ALTER TABLE public.user_assessments
            ADD CONSTRAINT chk_user_assessments_type
            CHECK (assessment_type IN ('initial_onboarding', 'who5_reassessment', 'daily_pulse', 'other'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_assessments_status'
    ) THEN
        ALTER TABLE public.user_assessments
            ADD CONSTRAINT chk_user_assessments_status
            CHECK (status IN ('in_progress', 'completed'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_assessments_who5_raw'
    ) THEN
        ALTER TABLE public.user_assessments
            ADD CONSTRAINT chk_user_assessments_who5_raw
            CHECK (who5_raw_score IS NULL OR (who5_raw_score >= 0 AND who5_raw_score <= 25));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_assessments_who5_pct'
    ) THEN
        ALTER TABLE public.user_assessments
            ADD CONSTRAINT chk_user_assessments_who5_pct
            CHECK (who5_percentage IS NULL OR (who5_percentage >= 0 AND who5_percentage <= 100));
    END IF;
END $$;

COMMENT ON COLUMN public.user_assessments.assessment_type IS 'Distinguishes initial_onboarding from future reassessments or daily pulses.';
COMMENT ON COLUMN public.user_assessments.assessment_version IS 'Version of the initial assessment schema/questions (e.g. 1.0).';
COMMENT ON COLUMN public.user_assessments.who5_raw_score IS 'Official WHO-5 Well-Being Index raw sum (0-25), stored independently from custom questions.';
COMMENT ON COLUMN public.user_assessments.who5_percentage IS 'Official WHO-5 percentage score (who5_raw_score * 4, range 0-100).';
COMMENT ON COLUMN public.user_assessments.who5_responses IS 'Validated WHO-5 individual item scores (0-5) separated from custom onboarding answers.';
COMMENT ON COLUMN public.user_assessments.custom_responses IS 'Structured JSONB responses for General Details, Physical Well-Being, Self-Analysis, and Wellness Preferences.';

-- 2. Prevent duplicate completed initial onboarding assessments per user
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_initial_assessment_completed
    ON public.user_assessments(user_id)
    WHERE assessment_type = 'initial_onboarding' AND status = 'completed';

-- Fast lookup index for login -> assessment status gate
CREATE INDEX IF NOT EXISTS idx_user_assessments_onboarding_status
    ON public.user_assessments(user_id, assessment_type, status, completed_at DESC);

-- 3. Attach updated_at trigger to user_assessments
DROP TRIGGER IF EXISTS trg_user_assessments_updated_at ON public.user_assessments;
CREATE TRIGGER trg_user_assessments_updated_at
    BEFORE UPDATE ON public.user_assessments
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Ensure initial-wellness-assessment & who-5-wellbeing templates + WHO-5 questions exist
INSERT INTO public.assessment_templates (
    slug,
    title,
    description,
    category,
    total_questions,
    min_score,
    max_score,
    score_interpretation
)
VALUES
    (
        'who-5-wellbeing',
        'WHO-5 Well-Being Index',
        'A globally validated screening instrument designed by the World Health Organization measuring emotional well-being over the past two weeks.',
        'general_wellbeing',
        5,
        0,
        25,
        '[
            {"min": 19, "max": 25, "label": "High Well-being", "description": "You are experiencing positive psychological equilibrium and strong everyday vitality."},
            {"min": 13, "max": 18, "label": "Moderate Well-being", "description": "You are managing well overall, and steady mindfulness or rest routines can further support your energy."},
            {"min": 0, "max": 12, "label": "Low Well-being", "description": "Your responses suggest reduced emotional energy over the past two weeks. Gentle self-care and supportive check-ins are encouraged."}
        ]'::JSONB
    ),
    (
        'initial-wellness-assessment',
        'Initial 5-Step Wellness Assessment',
        'Onboarding assessment covering general details, physical well-being, the official WHO-5 Well-Being Index, self-analysis, and wellness preferences.',
        'onboarding',
        5,
        0,
        25,
        '[
            {"min": 19, "max": 25, "label": "High Well-being", "description": "Strong baseline emotional vitality."},
            {"min": 13, "max": 18, "label": "Moderate Well-being", "description": "Balanced baseline with room for supportive daily routines."},
            {"min": 0, "max": 12, "label": "Low Well-being", "description": "Prioritize restorative habits, gentle pacing, and supportive care."}
        ]'::JSONB
    )
ON CONFLICT (slug) DO UPDATE
SET title = EXCLUDED.title,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    total_questions = EXCLUDED.total_questions,
    min_score = EXCLUDED.min_score,
    max_score = EXCLUDED.max_score,
    score_interpretation = EXCLUDED.score_interpretation;

-- Ensure official WHO-5 questions are seeded for who-5-wellbeing
INSERT INTO public.assessment_questions (template_id, question_order, question_text, helper_text, options)
SELECT
    t.id,
    q.order_no,
    q.q_text,
    q.helper,
    '[
        {"label": "All of the time", "score": 5},
        {"label": "Most of the time", "score": 4},
        {"label": "More than half of the time", "score": 3},
        {"label": "Less than half of the time", "score": 2},
        {"label": "Some of the time", "score": 1},
        {"label": "At no time", "score": 0}
    ]'::JSONB
FROM public.assessment_templates t
CROSS JOIN (
    VALUES
        (1, 'I have felt cheerful and in good spirits.', 'Over the past two weeks'),
        (2, 'I have felt calm and relaxed.', 'Over the past two weeks'),
        (3, 'I have felt active and vigorous.', 'Over the past two weeks'),
        (4, 'I woke up feeling fresh and rested.', 'Over the past two weeks'),
        (5, 'My daily life has been filled with things that interest me.', 'Over the past two weeks')
) AS q(order_no, q_text, helper)
WHERE t.slug = 'who-5-wellbeing'
ON CONFLICT (template_id, question_order) DO UPDATE
SET question_text = EXCLUDED.question_text,
    helper_text = EXCLUDED.helper_text,
    options = EXCLUDED.options;

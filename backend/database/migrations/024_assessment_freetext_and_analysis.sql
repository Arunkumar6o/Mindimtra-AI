-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 024_assessment_freetext_and_analysis.sql
-- Description: Stores optional encrypted assessment free-text responses and
--              separated assessment emotion analysis (WHO-5, deterministic MCQ
--              signals, and shared RoBERTa emotion probabilities).
-- ==============================================================================

-- 1. Optional Assessment Free-Text Responses (AES-256-GCM Encrypted)
CREATE TABLE IF NOT EXISTS public.assessment_freetext_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assessment_id UUID NOT NULL REFERENCES public.user_assessments(id) ON DELETE CASCADE,
    question_key VARCHAR(64) NOT NULL,
    question_text TEXT NOT NULL,
    encrypted_response TEXT,
    encryption_iv TEXT,
    encryption_tag TEXT,
    encryption_version INT NOT NULL DEFAULT 1,
    is_encrypted BOOLEAN NOT NULL DEFAULT true,
    sanitized_response TEXT,
    was_pii_sanitized BOOLEAN NOT NULL DEFAULT false,
    pii_entities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_assessment_freetext_question
        UNIQUE (assessment_id, question_key),
    CONSTRAINT chk_assessment_freetext_encryption
        CHECK (
            is_encrypted = false OR (
                encrypted_response IS NOT NULL
                AND encryption_iv IS NOT NULL
                AND encryption_tag IS NOT NULL
            )
        )
);

COMMENT ON TABLE public.assessment_freetext_responses IS 'Optional descriptive assessment answers encrypted with AES-256-GCM alongside PII-scrubbed audit text.';

-- 2. Assessment Emotion Analysis Results (WHO-5 kept strictly separate from RoBERTa probabilities)
CREATE TABLE IF NOT EXISTS public.assessment_emotion_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assessment_id UUID NOT NULL REFERENCES public.user_assessments(id) ON DELETE CASCADE,
    who5_raw_score INT NOT NULL CHECK (who5_raw_score >= 0 AND who5_raw_score <= 25),
    who5_percentage INT NOT NULL CHECK (who5_percentage >= 0 AND who5_percentage <= 100),
    who5_category VARCHAR(50) NOT NULL,
    structured_signals JSONB NOT NULL DEFAULT '{}'::JSONB,
    roberta_emotion_scores JSONB NOT NULL DEFAULT '{}'::JSONB,
    per_question_analyses JSONB NOT NULL DEFAULT '[]'::JSONB,
    dominant_emotions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    has_freetext BOOLEAN NOT NULL DEFAULT false,
    freetext_count INT NOT NULL DEFAULT 0 CHECK (freetext_count >= 0),
    model_identifier VARCHAR(150) NOT NULL,
    model_version VARCHAR(50) NOT NULL DEFAULT '1.0',
    analyzed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_assessment_emotion_analysis_assessment
        UNIQUE (assessment_id)
);

COMMENT ON TABLE public.assessment_emotion_analyses IS 'Separated WHO-5 scores, deterministic structured MCQ signals, and shared RoBERTa probabilities for assessment submissions.';

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_assessment_freetext_user_assessment
    ON public.assessment_freetext_responses(user_id, assessment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assessment_emotion_analyses_user_time
    ON public.assessment_emotion_analyses(user_id, analyzed_at DESC);

-- 4. Row Level Security (RLS)
ALTER TABLE public.assessment_freetext_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assessment_freetext_select_own" ON public.assessment_freetext_responses;
CREATE POLICY "assessment_freetext_select_own"
    ON public.assessment_freetext_responses FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_freetext_insert_own" ON public.assessment_freetext_responses;
CREATE POLICY "assessment_freetext_insert_own"
    ON public.assessment_freetext_responses FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_freetext_update_own" ON public.assessment_freetext_responses;
CREATE POLICY "assessment_freetext_update_own"
    ON public.assessment_freetext_responses FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_freetext_delete_own" ON public.assessment_freetext_responses;
CREATE POLICY "assessment_freetext_delete_own"
    ON public.assessment_freetext_responses FOR DELETE
    USING (auth.uid() = user_id);

ALTER TABLE public.assessment_emotion_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assessment_emotion_analyses_select_own" ON public.assessment_emotion_analyses;
CREATE POLICY "assessment_emotion_analyses_select_own"
    ON public.assessment_emotion_analyses FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_emotion_analyses_insert_own" ON public.assessment_emotion_analyses;
CREATE POLICY "assessment_emotion_analyses_insert_own"
    ON public.assessment_emotion_analyses FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_emotion_analyses_update_own" ON public.assessment_emotion_analyses;
CREATE POLICY "assessment_emotion_analyses_update_own"
    ON public.assessment_emotion_analyses FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "assessment_emotion_analyses_delete_own" ON public.assessment_emotion_analyses;
CREATE POLICY "assessment_emotion_analyses_delete_own"
    ON public.assessment_emotion_analyses FOR DELETE
    USING (auth.uid() = user_id);

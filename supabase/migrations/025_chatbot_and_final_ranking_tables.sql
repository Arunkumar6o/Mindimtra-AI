-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 025_chatbot_and_final_ranking_tables.sql
-- Description: Stores individual chatbot message RoBERTa emotion analyses,
--              context-weighted complete conversation analyses, and historical
--              Final Wellness Ranking snapshots combining all sources.
-- ==============================================================================

-- 1. Ensure message source constraint permits standalone check-ins and companion messages
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS chk_message_source;
ALTER TABLE public.messages
    ADD CONSTRAINT chk_message_source
    CHECK (source IN ('emotion_classifier', 'gemini_companion', 'reflection_checkin'));

-- 2. Individual Chatbot Message Emotion Analyses (Level A)
CREATE TABLE IF NOT EXISTS public.message_emotion_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
    is_sanitized BOOLEAN NOT NULL DEFAULT true,
    was_pii_sanitized BOOLEAN NOT NULL DEFAULT false,
    pii_entities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    primary_emotion VARCHAR(80) NOT NULL,
    raw_top_label VARCHAR(50) NOT NULL,
    confidence_score NUMERIC(5, 2) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 100),
    reliability_score NUMERIC(5, 4) NOT NULL DEFAULT 1.0000 CHECK (reliability_score >= 0 AND reliability_score <= 1),
    emotion_probabilities JSONB NOT NULL DEFAULT '{}'::JSONB,
    grouped_emotions JSONB NOT NULL DEFAULT '{}'::JSONB,
    extracted_themes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    model_identifier VARCHAR(150) NOT NULL,
    model_version VARCHAR(50) NOT NULL DEFAULT '1.0',
    analyzed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_message_emotion_analysis_msg
        UNIQUE (message_id)
);

COMMENT ON TABLE public.message_emotion_analyses IS 'Per-message shared RoBERTa emotion classification probabilities and reliability weights.';

-- 3. Complete Conversation Emotion Analyses (Level B - Historical Snapshots)
CREATE TABLE IF NOT EXISTS public.conversation_emotion_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    message_count_analyzed INT NOT NULL DEFAULT 0 CHECK (message_count_analyzed >= 0),
    effective_weight_total NUMERIC(8, 3) NOT NULL DEFAULT 0,
    dominant_emotions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    frequent_emotions JSONB NOT NULL DEFAULT '[]'::JSONB,
    positive_negative_balance JSONB NOT NULL DEFAULT '{}'::JSONB,
    emotional_shifts JSONB NOT NULL DEFAULT '{}'::JSONB,
    recurring_themes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    grouped_emotions JSONB NOT NULL DEFAULT '{}'::JSONB,
    summary TEXT NOT NULL,
    gemini_summary_used BOOLEAN NOT NULL DEFAULT false,
    confidence_level VARCHAR(30) NOT NULL DEFAULT 'Moderate',
    model_identifier VARCHAR(150) NOT NULL,
    model_version VARCHAR(50) NOT NULL DEFAULT '1.0',
    analyzed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.conversation_emotion_analyses IS 'Context-weighted holistic conversation emotion analyses preserved chronologically.';

-- 4. Final Wellness Ranking Snapshots (Historical Non-Clinical Profiles)
CREATE TABLE IF NOT EXISTS public.final_wellness_rankings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assessment_id UUID REFERENCES public.user_assessments(id) ON DELETE SET NULL,
    assessment_analysis_id UUID REFERENCES public.assessment_emotion_analyses(id) ON DELETE SET NULL,
    conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
    conversation_analysis_id UUID REFERENCES public.conversation_emotion_analyses(id) ON DELETE SET NULL,
    support_category VARCHAR(60) NOT NULL CHECK (
        support_category IN (
            'Higher Support Needs',
            'Moderate Support Needs',
            'General Wellness Support',
            'Insufficient Data'
        )
    ),
    is_sufficient_data BOOLEAN NOT NULL DEFAULT false,
    data_confidence_level VARCHAR(30) NOT NULL,
    who5_raw_score INT CHECK (who5_raw_score IS NULL OR (who5_raw_score >= 0 AND who5_raw_score <= 25)),
    who5_percentage INT CHECK (who5_percentage IS NULL OR (who5_percentage >= 0 AND who5_percentage <= 100)),
    who5_category VARCHAR(50),
    data_availability JSONB NOT NULL DEFAULT '{}'::JSONB,
    assessment_profile JSONB NOT NULL DEFAULT '{}'::JSONB,
    chatbot_profile JSONB NOT NULL DEFAULT '{}'::JSONB,
    combined_profile JSONB NOT NULL DEFAULT '{}'::JSONB,
    model_identifier VARCHAR(150) NOT NULL,
    model_version VARCHAR(50) NOT NULL DEFAULT '1.0',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.final_wellness_rankings IS 'Historical non-clinical Final Ranking profiles combining Assessment, Chatbot, and Cross-Source signals.';

-- 5. Indexes
CREATE INDEX IF NOT EXISTS idx_message_emotion_analyses_conv_time
    ON public.message_emotion_analyses(user_id, conversation_id, analyzed_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversation_emotion_analyses_user_time
    ON public.conversation_emotion_analyses(user_id, conversation_id, analyzed_at DESC);

CREATE INDEX IF NOT EXISTS idx_final_wellness_rankings_user_time
    ON public.final_wellness_rankings(user_id, created_at DESC);

-- 6. Row Level Security (RLS)
ALTER TABLE public.message_emotion_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "message_emotion_analyses_select_own" ON public.message_emotion_analyses;
CREATE POLICY "message_emotion_analyses_select_own"
    ON public.message_emotion_analyses FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_emotion_analyses_insert_own" ON public.message_emotion_analyses;
CREATE POLICY "message_emotion_analyses_insert_own"
    ON public.message_emotion_analyses FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_emotion_analyses_delete_own" ON public.message_emotion_analyses;
CREATE POLICY "message_emotion_analyses_delete_own"
    ON public.message_emotion_analyses FOR DELETE
    USING (auth.uid() = user_id);

ALTER TABLE public.conversation_emotion_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversation_emotion_analyses_select_own" ON public.conversation_emotion_analyses;
CREATE POLICY "conversation_emotion_analyses_select_own"
    ON public.conversation_emotion_analyses FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "conversation_emotion_analyses_insert_own" ON public.conversation_emotion_analyses;
CREATE POLICY "conversation_emotion_analyses_insert_own"
    ON public.conversation_emotion_analyses FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "conversation_emotion_analyses_delete_own" ON public.conversation_emotion_analyses;
CREATE POLICY "conversation_emotion_analyses_delete_own"
    ON public.conversation_emotion_analyses FOR DELETE
    USING (auth.uid() = user_id);

ALTER TABLE public.final_wellness_rankings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "final_wellness_rankings_select_own" ON public.final_wellness_rankings;
CREATE POLICY "final_wellness_rankings_select_own"
    ON public.final_wellness_rankings FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "final_wellness_rankings_insert_own" ON public.final_wellness_rankings;
CREATE POLICY "final_wellness_rankings_insert_own"
    ON public.final_wellness_rankings FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "final_wellness_rankings_delete_own" ON public.final_wellness_rankings;
CREATE POLICY "final_wellness_rankings_delete_own"
    ON public.final_wellness_rankings FOR DELETE
    USING (auth.uid() = user_id);

-- ==============================================================================
-- MindMitra PostgreSQL Database Schema Migration
-- Migration: 023_sanctuary_features_tables.sql
-- Description: Moves remaining client-side features (journal_entries, wellness_goals,
--              appointments, community_posts) into Supabase PostgreSQL with RLS.
-- ==============================================================================

-- 1. Journal Entries
CREATE TABLE IF NOT EXISTS public.journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Evening Reflection',
    content TEXT NOT NULL,
    prompt_used TEXT,
    detected_emotion VARCHAR(80) DEFAULT 'Calmness / Equilibrium',
    tags TEXT[] NOT NULL DEFAULT ARRAY['Reflection']::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_user_created
    ON public.journal_entries(user_id, created_at DESC);

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "journal_entries_select_own" ON public.journal_entries;
CREATE POLICY "journal_entries_select_own"
    ON public.journal_entries FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "journal_entries_insert_own" ON public.journal_entries;
CREATE POLICY "journal_entries_insert_own"
    ON public.journal_entries FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "journal_entries_delete_own" ON public.journal_entries;
CREATE POLICY "journal_entries_delete_own"
    ON public.journal_entries FOR DELETE
    USING (auth.uid() = user_id);

-- 2. Wellness Goals
CREATE TABLE IF NOT EXISTS public.wellness_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(30) NOT NULL DEFAULT 'mindfulness',
    target_per_week INT NOT NULL DEFAULT 5 CHECK (target_per_week >= 1 AND target_per_week <= 7),
    completed_days TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    streak INT NOT NULL DEFAULT 0 CHECK (streak >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_wellness_goal_category
        CHECK (category IN ('mindfulness', 'body', 'reflection', 'rest'))
);

CREATE INDEX IF NOT EXISTS idx_wellness_goals_user_created
    ON public.wellness_goals(user_id, created_at ASC);

DROP TRIGGER IF EXISTS trg_wellness_goals_updated_at ON public.wellness_goals;
CREATE TRIGGER trg_wellness_goals_updated_at
    BEFORE UPDATE ON public.wellness_goals
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.wellness_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wellness_goals_select_own" ON public.wellness_goals;
CREATE POLICY "wellness_goals_select_own"
    ON public.wellness_goals FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "wellness_goals_insert_own" ON public.wellness_goals;
CREATE POLICY "wellness_goals_insert_own"
    ON public.wellness_goals FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "wellness_goals_update_own" ON public.wellness_goals;
CREATE POLICY "wellness_goals_update_own"
    ON public.wellness_goals FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "wellness_goals_delete_own" ON public.wellness_goals;
CREATE POLICY "wellness_goals_delete_own"
    ON public.wellness_goals FOR DELETE
    USING (auth.uid() = user_id);

-- 3. Appointments
CREATE TABLE IF NOT EXISTS public.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    provider_name VARCHAR(150) NOT NULL,
    provider_role VARCHAR(150) NOT NULL,
    appointment_date VARCHAR(50) NOT NULL,
    appointment_time VARCHAR(50) NOT NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'therapy',
    status VARCHAR(30) NOT NULL DEFAULT 'confirmed',
    notes TEXT,
    meeting_link TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_appointment_type
        CHECK (type IN ('therapy', 'meditation_circle', 'coaching', 'checkin')),
    CONSTRAINT chk_appointment_status
        CHECK (status IN ('confirmed', 'rescheduled', 'completed'))
);

CREATE INDEX IF NOT EXISTS idx_appointments_user_created
    ON public.appointments(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
    BEFORE UPDATE ON public.appointments
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "appointments_select_own" ON public.appointments;
CREATE POLICY "appointments_select_own"
    ON public.appointments FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "appointments_insert_own" ON public.appointments;
CREATE POLICY "appointments_insert_own"
    ON public.appointments FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "appointments_update_own" ON public.appointments;
CREATE POLICY "appointments_update_own"
    ON public.appointments FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "appointments_delete_own" ON public.appointments;
CREATE POLICY "appointments_delete_own"
    ON public.appointments FOR DELETE
    USING (auth.uid() = user_id);

-- 4. Community Posts
CREATE TABLE IF NOT EXISTS public.community_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    author_alias VARCHAR(100) NOT NULL DEFAULT 'MindfulCompanion',
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    tag VARCHAR(80) NOT NULL DEFAULT 'Reflections',
    reactions JSONB NOT NULL DEFAULT '{"warmth": 0, "support": 0, "gratitude": 0}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_created
    ON public.community_posts(created_at DESC);

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_posts_select_authenticated" ON public.community_posts;
CREATE POLICY "community_posts_select_authenticated"
    ON public.community_posts FOR SELECT
    USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "community_posts_insert_own" ON public.community_posts;
CREATE POLICY "community_posts_insert_own"
    ON public.community_posts FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "community_posts_update_reactions" ON public.community_posts;
CREATE POLICY "community_posts_update_reactions"
    ON public.community_posts FOR UPDATE
    USING (auth.role() = 'authenticated')
    WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "community_posts_delete_own" ON public.community_posts;
CREATE POLICY "community_posts_delete_own"
    ON public.community_posts FOR DELETE
    USING (auth.uid() = user_id);

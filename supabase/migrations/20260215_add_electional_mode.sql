-- ============================================================
-- Migration: Add 'electional' chart mode to Celestia
-- Date: 2026-02-15
-- Description: Extends chat_sessions chart_mode CHECK constraint
--              to include the new "electional" mode.
-- ============================================================

-- 1. Drop the existing CHECK constraint on chart_mode
ALTER TABLE "public"."chat_sessions"
  DROP CONSTRAINT IF EXISTS "chat_sessions_chart_mode_check";

-- 2. Add updated CHECK constraint with 'electional'
ALTER TABLE "public"."chat_sessions"
  ADD CONSTRAINT "chat_sessions_chart_mode_check"
  CHECK (chart_mode = ANY (ARRAY[
    'daily'::text,
    'natal'::text,
    'transit'::text,
    'synastry'::text,
    'moon'::text,
    'electional'::text
  ]));

-- 3. Update the unique_session_per_day index
--    (already handles the new mode via chart_mode column, no change needed)

-- ============================================================
-- NOTE: No new tables required.
--
-- ARCHITECTURAL DECISION: Runtime calculation (no persistence)
--
-- The Electional feature calculates scores client-side on demand,
-- matching the same pattern used by the Dashboard feature.
--
-- Rationale:
--   - Keeps the architecture lightweight (no new tables)
--   - Avoids stale cached results (transits change daily)
--   - Client-side calculation is fast enough (~50ms for 30 days)
--   - Chat history IS persisted via existing chat_sessions/messages
--   - The calculation is deterministic: same inputs → same outputs
--
-- If persistence becomes needed in the future (e.g., for a history
-- of past electional analyses, or for caching long timelines),
-- the following schema could be added:
--
-- CREATE TABLE IF NOT EXISTS "public"."electional_requests" (
--     "id" uuid DEFAULT extensions.uuid_generate_v4() NOT NULL PRIMARY KEY,
--     "user_id" uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
--     "config" jsonb NOT NULL,          -- {mode, scope, activity, timeline, partnerId}
--     "partner_id" uuid REFERENCES public.partner_profiles(id) ON DELETE SET NULL,
--     "created_at" timestamptz DEFAULT now() NOT NULL
-- );
--
-- CREATE TABLE IF NOT EXISTS "public"."electional_results" (
--     "id" uuid DEFAULT extensions.uuid_generate_v4() NOT NULL PRIMARY KEY,
--     "request_id" uuid NOT NULL REFERENCES public.electional_requests(id) ON DELETE CASCADE,
--     "daily_scores" jsonb NOT NULL,    -- [{date, score, breakdown, ...}, ...]
--     "top_dates" jsonb NOT NULL,       -- [{date, score, ...}, ...]
--     "policy_version" int DEFAULT 1,
--     "calculated_at" timestamptz DEFAULT now() NOT NULL
-- );
--
-- RLS policies (if added):
-- CREATE POLICY "electional_requests_own" ON public.electional_requests
--   FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
-- CREATE POLICY "electional_results_own" ON public.electional_results
--   FOR SELECT TO authenticated
--   USING (EXISTS (SELECT 1 FROM public.electional_requests r WHERE r.id = request_id AND r.user_id = auth.uid()));
--
-- Indexes:
-- CREATE INDEX idx_electional_requests_user ON public.electional_requests(user_id, created_at DESC);
-- CREATE INDEX idx_electional_results_request ON public.electional_results(request_id);
-- ============================================================

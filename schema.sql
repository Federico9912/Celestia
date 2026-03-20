


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."ai_monthly_hit"("p_user_id" "uuid", "p_period_start" "date") RETURNS integer
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  insert into public.ai_usage_monthly(user_id, period_start, requests_count)
  values (p_user_id, p_period_start, 1)
  on conflict (user_id, period_start)
  do update set requests_count = public.ai_usage_monthly.requests_count + 1, updated_at = now()
  returning requests_count;
$$;


ALTER FUNCTION "public"."ai_monthly_hit"("p_user_id" "uuid", "p_period_start" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ai_rl_hit"("p_user_id" "uuid", "p_window_start" timestamp with time zone) RETURNS integer
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  insert into public.ai_rl_window(user_id, window_start, count)
  values (p_user_id, p_window_start, 1)
  on conflict (user_id, window_start)
  do update set count = public.ai_rl_window.count + 1, updated_at = now()
  returning count;
$$;


ALTER FUNCTION "public"."ai_rl_hit"("p_user_id" "uuid", "p_window_start" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."apply_stripe_entitlement"("p_user_id" "uuid", "p_stripe_customer_id" "text", "p_subscription_id" "text", "p_tier" "text", "p_status" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
begin
  if p_user_id is null then
    raise exception 'apply_stripe_entitlement: user_id is required';
  end if;

  if p_tier is null or p_tier not in ('free','monthly','annual') then
    raise exception 'apply_stripe_entitlement: invalid tier %', p_tier;
  end if;

  if p_status is null or p_status not in ('active','trialing','canceled','past_due','incomplete','incomplete_expired','unpaid') then
    raise exception 'apply_stripe_entitlement: invalid status %', p_status;
  end if;

  perform set_config('celestia.entitlement_bypass', '1', true);

  update public.profiles
  set
    stripe_customer_id  = coalesce(p_stripe_customer_id, stripe_customer_id),
    subscription_id     = p_subscription_id,
    subscription_tier   = p_tier,
    subscription_status = p_status,
    updated_at          = now()
  where id = p_user_id;

  if not found then
    raise exception 'apply_stripe_entitlement: profile not found for user_id=%', p_user_id;
  end if;
end;
$$;


ALTER FUNCTION "public"."apply_stripe_entitlement"("p_user_id" "uuid", "p_stripe_customer_id" "text", "p_subscription_id" "text", "p_tier" "text", "p_status" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."consume_message"() RETURNS TABLE("allowed" boolean, "used_count" integer, "limit_count" integer, "remaining" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$declare
  v_user    uuid := auth.uid();
  v_used    int;
  v_limit   int;
  v_reset   timestamptz;
  v_tier    text;
  v_status  text;
  v_premium boolean := false;
begin
  perform set_config('celestia.entitlement_bypass', '1', true);
  if v_user is null then
    return query select false, 0, 0, 0;
    return;
  end if;

  -- lock riga profilo per evitare race condition
  select
    messages_used,
    message_limit,
    reset_date,
    subscription_tier,
    subscription_status
  into
    v_used,
    v_limit,
    v_reset,
    v_tier,
    v_status
  from public.profiles
  where id = v_user
  for update;

  if not found then
    return query select false, 0, 0, 0;
    return;
  end if;

  v_used := coalesce(v_used, 0);
  v_tier := coalesce(v_tier, 'free');
  v_status := coalesce(v_status, 'active');

  -- definizione premium allineata a webhook/UI
  v_premium := (v_tier in ('monthly','annual')) and (v_status in ('active','trialing'));

  -- init reset_date se manca
  if v_reset is null then
    v_reset := now() + interval '1 month';
    update public.profiles
    set reset_date = v_reset,
        updated_at = now()
    where id = v_user;
  end if;

  -- se reset_date è passato, resetta contatore
  if now() >= v_reset then
    v_used := 0;
    v_reset := now() + interval '1 month';

    update public.profiles
    set messages_used = v_used,
        reset_date = v_reset,
        updated_at = now()
    where id = v_user;
  end if;

  -- premium => allowed sempre (e NON consumiamo quota)
  if v_premium then
    return query select true, v_used, coalesce(v_limit, 999999), 999999;
    return;
  end if;

  -- free => limite con fallback sicuro
  v_limit := coalesce(v_limit, 20);

  if v_used >= v_limit then
    return query select false, v_used, v_limit, 0;
    return;
  end if;

  -- consuma 1 messaggio (robusto anche se messages_used fosse NULL)
  update public.profiles
  set messages_used = coalesce(messages_used, 0) + 1,
      updated_at = now()
  where id = v_user
  returning messages_used into v_used;

  return query
    select true, v_used, v_limit, greatest(v_limit - v_used, 0);
end;$$;


ALTER FUNCTION "public"."consume_message"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_journal_stats"("p_user_id" "uuid") RETURNS TABLE("total_entries" bigint, "current_streak" integer, "entries_this_month" bigint, "entries_this_year" bigint)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::BIGINT,
    0::INTEGER, -- Streak calculation can be added later
    COUNT(CASE WHEN entry_date >= DATE_TRUNC('month', CURRENT_DATE) THEN 1 END)::BIGINT,
    COUNT(CASE WHEN entry_date >= DATE_TRUNC('year', CURRENT_DATE) THEN 1 END)::BIGINT
  FROM public.journal_entries
  WHERE user_id = p_user_id;
END;
$$;


ALTER FUNCTION "public"."get_journal_stats"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_stats"("user_id" "uuid") RETURNS TABLE("total_sessions" bigint, "total_messages" bigint, "messages_this_month" integer, "most_used_mode" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(DISTINCT cs.id)::BIGINT as total_sessions,
    COUNT(m.id)::BIGINT as total_messages,
    p.messages_used as messages_this_month,
    (
      SELECT chart_mode
      FROM public.chat_sessions
      WHERE public.chat_sessions.user_id = get_user_stats.user_id
      GROUP BY chart_mode
      ORDER BY COUNT(*) DESC
      LIMIT 1
    ) as most_used_mode
  FROM public.profiles p
  LEFT JOIN public.chat_sessions cs ON cs.user_id = p.id
  LEFT JOIN public.messages m ON m.session_id = cs.id
  WHERE p.id = get_user_stats.user_id
  GROUP BY p.id, p.messages_used;
END;
$$;


ALTER FUNCTION "public"."get_user_stats"("user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, subscription_tier, subscription_status, messages_used, message_limit, reset_date)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    'free',
    'active',
    0,
    20,
    NOW() + INTERVAL '1 month'
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_message_count"("user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.profiles
  SET messages_used = messages_used + 1
  WHERE id = user_id
  AND subscription_tier = 'free'
  AND messages_used < message_limit;
END;
$$;


ALTER FUNCTION "public"."increment_message_count"("user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."protect_profile_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
declare
  bypass text := current_setting('celestia.entitlement_bypass', true);
begin
  -- Bypass controllato (usato solo da RPC server-managed)
  if bypass = '1' then
    return new;
  end if;

  -- Blocca entitlements Stripe/subscription
  if (new.stripe_customer_id is distinct from old.stripe_customer_id)
     or (new.subscription_id is distinct from old.subscription_id)
     or (new.subscription_tier is distinct from old.subscription_tier)
     or (new.subscription_status is distinct from old.subscription_status)

     -- Blocca quota / limit (MVP critical)
     or (new.messages_used is distinct from old.messages_used)
     or (new.message_limit is distinct from old.message_limit)
     or (new.reset_date is distinct from old.reset_date)
  then
    raise exception 'Entitlement fields are server-managed';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."protect_profile_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reset_monthly_message_limits"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.profiles
  SET
    messages_used = 0,
    reset_date = NOW() + INTERVAL '1 month'
  WHERE
    subscription_tier = 'free'
    AND reset_date <= NOW();
END;
$$;


ALTER FUNCTION "public"."reset_monthly_message_limits"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
begin
  perform set_config('celestia.entitlement_bypass', '1', true);

  update public.profiles
  set stripe_customer_id = p_stripe_customer_id,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'set_stripe_customer_id: profile not found for user_id=%', p_user_id;
  end if;
end;
$$;


ALTER FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_profile_public_fields"("p_full_name" "text" DEFAULT NULL::"text", "p_birth_date" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_birth_city" "text" DEFAULT NULL::"text", "p_birth_latitude" numeric DEFAULT NULL::numeric, "p_birth_longitude" numeric DEFAULT NULL::numeric) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set
    full_name       = coalesce(p_full_name, full_name),
    birth_date      = coalesce(p_birth_date, birth_date),
    birth_city      = coalesce(p_birth_city, birth_city),
    birth_latitude  = coalesce(p_birth_latitude, birth_latitude),
    birth_longitude = coalesce(p_birth_longitude, birth_longitude),
    updated_at      = now()
  where id = auth.uid();
end;
$$;


ALTER FUNCTION "public"."update_profile_public_fields"("p_full_name" "text", "p_birth_date" timestamp with time zone, "p_birth_city" "text", "p_birth_latitude" numeric, "p_birth_longitude" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."ai_rl_window" (
    "user_id" "uuid" NOT NULL,
    "window_start" timestamp with time zone NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ai_rl_window" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_usage_monthly" (
    "user_id" "uuid" NOT NULL,
    "period_start" "date" NOT NULL,
    "requests_count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."ai_usage_monthly" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."chat_sessions" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "chart_mode" "text" NOT NULL,
    "session_data" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_message_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "session_date" "date" NOT NULL,
    "partner_id" "uuid",
    CONSTRAINT "chat_sessions_chart_mode_check" CHECK (("chart_mode" = ANY (ARRAY['daily'::"text", 'natal'::"text", 'transit'::"text", 'synastry'::"text", 'moon'::"text"])))
);

ALTER TABLE ONLY "public"."chat_sessions" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_sessions" OWNER TO "postgres";


COMMENT ON COLUMN "public"."chat_sessions"."partner_id" IS 'Partner profile for synastry chats. NULL for other chart modes.';



CREATE TABLE IF NOT EXISTS "public"."journal_entries" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "entry_date" "date" NOT NULL,
    "entry_text" "text" NOT NULL,
    "transit_snapshot" "jsonb",
    "tags" "text"[],
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "journal_entries_entry_text_check" CHECK (("length"("entry_text") > 0))
);

ALTER TABLE ONLY "public"."journal_entries" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."journal_entries" OWNER TO "postgres";


COMMENT ON TABLE "public"."journal_entries" IS 'Stores user daily journal entries with astrological context snapshots';



COMMENT ON COLUMN "public"."journal_entries"."transit_snapshot" IS 'Reduced astrological snapshot (~400 bytes). Example:
{
  "ts": "2026-01-30T15:30:00Z",
  "planets": {
    "Sun": {"sign": "Aquarius", "house": 5},
    "Moon": {"sign": "Libra", "house": 7},
    "Mars": {"sign": "Gemini", "house": 3}
  },
  "key_aspects": ["Mars trine Moon", "Sun sextile Venus"]
}';



CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "content" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "messages_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'model'::"text"])))
);

ALTER TABLE ONLY "public"."messages" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."partner_profiles" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "partner_name" "text" NOT NULL,
    "birth_date" timestamp with time zone NOT NULL,
    "birth_city" "text" NOT NULL,
    "birth_latitude" numeric(10,8) NOT NULL,
    "birth_longitude" numeric(11,8) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE ONLY "public"."partner_profiles" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."partner_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "birth_date" timestamp with time zone,
    "birth_city" "text",
    "birth_latitude" numeric(10,8),
    "birth_longitude" numeric(11,8),
    "subscription_tier" "text" DEFAULT 'free'::"text" NOT NULL,
    "subscription_status" "text" DEFAULT 'active'::"text" NOT NULL,
    "stripe_customer_id" "text",
    "subscription_id" "text",
    "messages_used" integer DEFAULT 0 NOT NULL,
    "message_limit" integer DEFAULT 20 NOT NULL,
    "reset_date" timestamp with time zone DEFAULT ("now"() + '1 mon'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profiles_subscription_status_check" CHECK (("subscription_status" = ANY (ARRAY['active'::"text", 'cancelled'::"text", 'expired'::"text", 'past_due'::"text"]))),
    CONSTRAINT "profiles_subscription_tier_check" CHECK (("subscription_tier" = ANY (ARRAY['free'::"text", 'monthly'::"text", 'annual'::"text"])))
);

ALTER TABLE ONLY "public"."profiles" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."recent_activity" WITH ("security_invoker"='true') AS
 SELECT "p"."email",
    "cs"."chart_mode",
    "cs"."last_message_at",
    "count"("m"."id") AS "message_count"
   FROM (("public"."profiles" "p"
     JOIN "public"."chat_sessions" "cs" ON (("cs"."user_id" = "p"."id")))
     LEFT JOIN "public"."messages" "m" ON (("m"."session_id" = "cs"."id")))
  WHERE ("cs"."last_message_at" > ("now"() - '7 days'::interval))
  GROUP BY "p"."email", "cs"."chart_mode", "cs"."last_message_at"
  ORDER BY "cs"."last_message_at" DESC;


ALTER VIEW "public"."recent_activity" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."stripe_webhook_events" (
    "id" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "type" "text" NOT NULL
);


ALTER TABLE "public"."stripe_webhook_events" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."user_statistics" WITH ("security_invoker"='true') AS
 SELECT "p"."id",
    "p"."email",
    "p"."subscription_tier",
    "p"."subscription_status",
    "p"."messages_used",
    "p"."message_limit",
    "count"(DISTINCT "cs"."id") AS "total_sessions",
    "count"("m"."id") AS "total_messages",
    "max"("cs"."last_message_at") AS "last_activity"
   FROM (("public"."profiles" "p"
     LEFT JOIN "public"."chat_sessions" "cs" ON (("cs"."user_id" = "p"."id")))
     LEFT JOIN "public"."messages" "m" ON (("m"."session_id" = "cs"."id")))
  GROUP BY "p"."id", "p"."email", "p"."subscription_tier", "p"."subscription_status", "p"."messages_used", "p"."message_limit";


ALTER VIEW "public"."user_statistics" OWNER TO "postgres";


ALTER TABLE ONLY "public"."ai_rl_window"
    ADD CONSTRAINT "ai_rl_window_pkey" PRIMARY KEY ("user_id", "window_start");



ALTER TABLE ONLY "public"."ai_usage_monthly"
    ADD CONSTRAINT "ai_usage_monthly_pkey" PRIMARY KEY ("user_id", "period_start");



ALTER TABLE ONLY "public"."chat_sessions"
    ADD CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journal_entries"
    ADD CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."partner_profiles"
    ADD CONSTRAINT "partner_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_stripe_customer_id_key" UNIQUE ("stripe_customer_id");



ALTER TABLE ONLY "public"."stripe_webhook_events"
    ADD CONSTRAINT "stripe_webhook_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journal_entries"
    ADD CONSTRAINT "unique_user_date" UNIQUE ("user_id", "entry_date");



CREATE INDEX "idx_chat_sessions_daily" ON "public"."chat_sessions" USING "btree" ("user_id", "chart_mode", "session_date" DESC);



CREATE INDEX "idx_chat_sessions_mode" ON "public"."chat_sessions" USING "btree" ("chart_mode");



CREATE INDEX "idx_chat_sessions_partner_id" ON "public"."chat_sessions" USING "btree" ("partner_id");



CREATE INDEX "idx_chat_sessions_user" ON "public"."chat_sessions" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_journal_created" ON "public"."journal_entries" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_journal_snapshot" ON "public"."journal_entries" USING "gin" ("transit_snapshot");



CREATE INDEX "idx_journal_user_date" ON "public"."journal_entries" USING "btree" ("user_id", "entry_date" DESC);



CREATE INDEX "idx_messages_session" ON "public"."messages" USING "btree" ("session_id", "created_at");



CREATE INDEX "idx_partner_profiles_user" ON "public"."partner_profiles" USING "btree" ("user_id");



CREATE INDEX "idx_profiles_email" ON "public"."profiles" USING "btree" ("email");



CREATE INDEX "idx_profiles_stripe_customer" ON "public"."profiles" USING "btree" ("stripe_customer_id");



CREATE INDEX "idx_profiles_subscription" ON "public"."profiles" USING "btree" ("subscription_tier", "subscription_status");



CREATE INDEX "idx_profiles_subscription_id" ON "public"."profiles" USING "btree" ("subscription_id");



CREATE INDEX "idx_profiles_subscription_tier" ON "public"."profiles" USING "btree" ("subscription_tier");



CREATE UNIQUE INDEX "profiles_stripe_customer_id_uq" ON "public"."profiles" USING "btree" ("stripe_customer_id") WHERE ("stripe_customer_id" IS NOT NULL);



CREATE UNIQUE INDEX "unique_session_per_day" ON "public"."chat_sessions" USING "btree" ("user_id", "chart_mode", COALESCE("partner_id", '00000000-0000-0000-0000-000000000000'::"uuid"), "session_date");



CREATE OR REPLACE TRIGGER "trg_protect_profile_entitlements" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."protect_profile_entitlements"();



CREATE OR REPLACE TRIGGER "update_journal_updated_at" BEFORE UPDATE ON "public"."journal_entries" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."ai_rl_window"
    ADD CONSTRAINT "ai_rl_window_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_usage_monthly"
    ADD CONSTRAINT "ai_usage_monthly_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_sessions"
    ADD CONSTRAINT "chat_sessions_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_sessions"
    ADD CONSTRAINT "chat_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journal_entries"
    ADD CONSTRAINT "journal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."chat_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."partner_profiles"
    ADD CONSTRAINT "partner_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE "public"."ai_rl_window" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_usage_monthly" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_sessions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "chat_sessions_delete_own" ON "public"."chat_sessions" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "chat_sessions_insert_own" ON "public"."chat_sessions" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "chat_sessions_select_own" ON "public"."chat_sessions" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "chat_sessions_update_own" ON "public"."chat_sessions" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "journal_delete_own" ON "public"."journal_entries" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."journal_entries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "journal_insert_own" ON "public"."journal_entries" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "journal_select_own" ON "public"."journal_entries" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "journal_update_own" ON "public"."journal_entries" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "messages_delete_own_sessions" ON "public"."messages" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."chat_sessions" "cs"
  WHERE (("cs"."id" = "messages"."session_id") AND ("cs"."user_id" = "auth"."uid"())))));



CREATE POLICY "messages_insert_own_sessions" ON "public"."messages" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."chat_sessions" "cs"
  WHERE (("cs"."id" = "messages"."session_id") AND ("cs"."user_id" = "auth"."uid"())))));



CREATE POLICY "messages_select_own_sessions" ON "public"."messages" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."chat_sessions" "cs"
  WHERE (("cs"."id" = "messages"."session_id") AND ("cs"."user_id" = "auth"."uid"())))));



CREATE POLICY "no access" ON "public"."stripe_webhook_events" USING (false) WITH CHECK (false);



ALTER TABLE "public"."partner_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "partners_delete_own" ON "public"."partner_profiles" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "partners_insert_own" ON "public"."partner_profiles" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "partners_select_own" ON "public"."partner_profiles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "partners_update_own" ON "public"."partner_profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_select_own" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "id"));



CREATE POLICY "profiles_update_own" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "id")) WITH CHECK (("auth"."uid"() = "id"));



ALTER TABLE "public"."stripe_webhook_events" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."ai_monthly_hit"("p_user_id" "uuid", "p_period_start" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."ai_rl_hit"("p_user_id" "uuid", "p_window_start" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."apply_stripe_entitlement"("p_user_id" "uuid", "p_stripe_customer_id" "text", "p_subscription_id" "text", "p_tier" "text", "p_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."apply_stripe_entitlement"("p_user_id" "uuid", "p_stripe_customer_id" "text", "p_subscription_id" "text", "p_tier" "text", "p_status" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."consume_message"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."consume_message"() TO "anon";
GRANT ALL ON FUNCTION "public"."consume_message"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."consume_message"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_journal_stats"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_journal_stats"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_journal_stats"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_user_stats"("user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_stats"("user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_stats"("user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_message_count"("user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."increment_message_count"("user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_message_count"("user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."protect_profile_entitlements"() TO "anon";
GRANT ALL ON FUNCTION "public"."protect_profile_entitlements"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."protect_profile_entitlements"() TO "service_role";



GRANT ALL ON FUNCTION "public"."reset_monthly_message_limits"() TO "anon";
GRANT ALL ON FUNCTION "public"."reset_monthly_message_limits"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."reset_monthly_message_limits"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_stripe_customer_id"("p_user_id" "uuid", "p_stripe_customer_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_profile_public_fields"("p_full_name" "text", "p_birth_date" timestamp with time zone, "p_birth_city" "text", "p_birth_latitude" numeric, "p_birth_longitude" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_profile_public_fields"("p_full_name" "text", "p_birth_date" timestamp with time zone, "p_birth_city" "text", "p_birth_latitude" numeric, "p_birth_longitude" numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."update_profile_public_fields"("p_full_name" "text", "p_birth_date" timestamp with time zone, "p_birth_city" "text", "p_birth_latitude" numeric, "p_birth_longitude" numeric) TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_profile_public_fields"("p_full_name" "text", "p_birth_date" timestamp with time zone, "p_birth_city" "text", "p_birth_latitude" numeric, "p_birth_longitude" numeric) TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";


















GRANT ALL ON TABLE "public"."ai_rl_window" TO "service_role";



GRANT ALL ON TABLE "public"."ai_usage_monthly" TO "service_role";



GRANT ALL ON TABLE "public"."chat_sessions" TO "anon";
GRANT ALL ON TABLE "public"."chat_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."journal_entries" TO "anon";
GRANT ALL ON TABLE "public"."journal_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."journal_entries" TO "service_role";



GRANT ALL ON TABLE "public"."messages" TO "anon";
GRANT ALL ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT ALL ON TABLE "public"."partner_profiles" TO "anon";
GRANT ALL ON TABLE "public"."partner_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."partner_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "service_role";
GRANT SELECT,UPDATE ON TABLE "public"."profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."recent_activity" TO "service_role";



GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "anon";
GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "authenticated";
GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "service_role";



GRANT ALL ON TABLE "public"."user_statistics" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































// supabase/functions/ai-chat/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type ChatMessage = { role: "user" | "model"; text: string };

type AstrologyData = {
  timestamp: number;
  location?: { latitude: number; longitude: number };
  planets?: Array<{
    name: string;
    sign: string;
    signDegree: number;
    house?: number;
    isRetrograde?: boolean;
  }>;
  aspects?: Array<{
    planet1: string;
    planet2: string;
    type: string;
    orb: number;
  }>;
};

function getSupabaseUser(SUPABASE_URL: string, ANON_KEY: string, authHeader: string) {
  // Carries user's JWT so auth.uid() works in Postgres and auth.getUser() validates it
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
}

function getSupabaseAdmin(SUPABASE_URL: string, SERVICE_ROLE: string) {
  // Service role client MUST NOT forward user Authorization header
  return createClient(SUPABASE_URL, SERVICE_ROLE);
}

// -----------------------
// CORS
// -----------------------
function getAllowedOrigins(): string[] {
  const raw = Deno.env.get("ALLOWED_ORIGINS") ?? "";
  const fromEnv = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const fallbacks = ["http://localhost:5173", "http://localhost:3000"];
  const siteUrl = Deno.env.get("SITE_URL")?.trim();
  if (siteUrl) fallbacks.push(siteUrl);

  return Array.from(new Set([...fromEnv, ...fallbacks]));
}

function getAllowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  const allowlist = getAllowedOrigins();
  return allowlist.includes(origin) ? origin : null;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = getAllowedOrigin(origin);
  if (!allowed) return { Vary: "Origin" };

  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    Vary: "Origin",
  };
}

function json(status: number, body: unknown, origin: string | null) {
  const headers = corsHeaders(origin);
  if (!("Access-Control-Allow-Origin" in headers) && status < 400) {
    status = 403;
    body = { error: "Origin not allowed" };
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// -----------------------
// Helpers
// -----------------------
function normalizeModelName(m: string) {
  return String(m ?? "").replace(/^models\//, "").trim();
}

function isoDateYYYYMMDD(d: Date) {
  return d.toISOString().slice(0, 10);
}

function safeNum(x: any, fallback = 0) {
  const n = Number(x);
  return Number.isFinite(n) ? n : fallback;
}

function formatPlanet(p: any) {
  const deg = Math.floor(p?.signDegree ?? 0);
  const min = Math.round(((p?.signDegree ?? 0) - deg) * 60);
  const mm = String(min).padStart(2, "0");
  const house = p?.house != null ? ` | H${p.house}` : "";
  const rx = p?.isRetrograde ? " Rx" : "";
  return `${p?.name ?? "?"}: ${p?.sign ?? "?"} ${deg}°${mm}’${rx}${house}`;
}

function formatAspect(a: any) {
  const orb = safeNum(a?.orb, 0);
  const orbDeg = Math.floor(orb);
  const orbMin = Math.round((orb - orbDeg) * 60);
  return `${a?.planet1 ?? "?"} ${a?.type ?? "?"} ${a?.planet2 ?? "?"} (orb ${orbDeg}°${String(orbMin).padStart(
    2,
    "0"
  )}’)`;
}

function summarizeAstrology(data: AstrologyData) {
  const lines: string[] = [];
  lines.push(`Timestamp: ${new Date(data.timestamp).toISOString()}`);

  if (data.location) {
    lines.push(`Location: lat ${data.location.latitude}, lon ${data.location.longitude}`);
  }

  if (data.planets?.length) {
    lines.push("Planets:");
    for (const p of data.planets) lines.push(`- ${formatPlanet(p)}`);

    // Retrograde summary for AI grounding
    const retroPlanets = data.planets.filter((p: any) => p?.isRetrograde);
    if (retroPlanets.length > 0) {
      lines.push(`Retrograde planets (${retroPlanets.length}): ${retroPlanets.map((p: any) => p.name).join(", ")}`);
    }
  }

  if (data.aspects?.length) {
    lines.push("Aspects:");
    for (const a of data.aspects) lines.push(`- ${formatAspect(a)}`);
  }

  return lines.join("\n");
}

function normalizeChartMode(raw: any): string {
  const v = String(raw ?? "").trim().toLowerCase();
  const map: Record<string, string> = {
    daily: "daily",
    day: "daily",
    moon: "moon",
    lunar: "moon",
    natal: "natal",
    birth: "natal",
    transit: "transit",
    transits: "transit",
    synastry: "synastry",
    compatibility: "synastry",
    journal: "journal",
    diary: "journal",
    dashboard: "dashboard",
    summary: "dashboard",
    electional: "electional",
    election: "electional",
    elezioni: "electional",
    guest: "guest",
    "guest view": "guest",
  };
  return map[v] ?? "daily";
}

// Normalize RPC output from consume_message
function normalizeQuotaRow(raw: any) {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!r) return null;

  const allowed =
    typeof r.allowed === "boolean" ? r.allowed : typeof r.is_allowed === "boolean" ? r.is_allowed : true;

  const used = safeNum(r.used_count, NaN) ?? safeNum(r.used, NaN) ?? safeNum(r.messages_used, NaN);
  const limit = safeNum(r.limit_count, NaN) ?? safeNum(r.limit, NaN) ?? safeNum(r.message_limit, NaN);
  const remaining =
    safeNum(r.remaining, NaN) ?? (Number.isFinite(limit) && Number.isFinite(used) ? Math.max(0, limit - used) : null);

  return {
    allowed,
    used: Number.isFinite(used) ? used : null,
    limit: Number.isFinite(limit) ? limit : null,
    remaining: remaining === null ? null : remaining,
  };
}

// Token budgets per mode — transit needs more because of verbose astro context
const TOKEN_BUDGET: Record<string, number> = {
  transit: 3500,
  electional: 3500,
  synastry: 3000,
  default: 2000,
};

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ChatMessage[];
  message: string;
  chartMode?: string;
}) {
  const { apiKey, model, systemPrompt, history, message, chartMode } = params;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const maxTokens = TOKEN_BUDGET[chartMode ?? ""] ?? TOKEN_BUDGET.default;

  const contents = [
    { role: "user", parts: [{ text: systemPrompt }] },
    ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    { role: "user", parts: [{ text: message }] },
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      generationConfig: {
        temperature: 0.55,
        topP: 0.9,
        maxOutputTokens: maxTokens,
      },
    }),
  });

  const raw = await res.text().catch(() => "");
  if (!res.ok) {
    return { ok: false as const, status: res.status, bodySnippet: raw.slice(0, 400) };
  }

  try {
    const j = JSON.parse(raw);
    const text = j?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text).filter(Boolean).join("") ?? "";
    return { ok: true as const, text };
  } catch {
    return { ok: false as const, status: 502, bodySnippet: raw.slice(0, 400) };
  }
}

// -----------------------
// Best-effort in-memory rate limit
// -----------------------
const RL_WINDOW_SECONDS = 30;
const RL_FREE_LIMIT = 6;
const RL_PREMIUM_LIMIT = 60;
const rate = new Map<string, { ts: number; count: number }>();

function checkRateLimit(userId: string, isPremium: boolean) {
  const now = Date.now();
  const limit = isPremium ? RL_PREMIUM_LIMIT : RL_FREE_LIMIT;
  const rec = rate.get(userId);

  if (!rec || now - rec.ts > RL_WINDOW_SECONDS * 1000) {
    rate.set(userId, { ts: now, count: 1 });
    return { ok: true as const, count: 1, limit };
  }
  if (rec.count >= limit) return { ok: false as const, count: rec.count, limit };
  rec.count += 1;
  rate.set(userId, rec);
  return { ok: true as const, count: rec.count, limit };
}

// -----------------------
// Handler
// -----------------------
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const allowedOrigin = getAllowedOrigin(origin);

  if (req.method === "OPTIONS") {
    if (!allowedOrigin) return new Response(null, { status: 403, headers: corsHeaders(origin) });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (!allowedOrigin) return json(403, { error: "Origin not allowed" }, origin);
  if (req.method !== "POST") return json(405, { error: "Method not allowed" }, origin);

  // ENV
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");

  const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
  const GEMINI_MODEL_FREE = Deno.env.get("GEMINI_MODEL_FREE") ?? "gemini-1.5-flash";
  const GEMINI_MODEL_PREMIUM = Deno.env.get("GEMINI_MODEL_PREMIUM") ?? "gemini-1.5-pro";

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_ANON_KEY) {
    return json(500, { error: "Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY" }, origin);
  }
  if (!GEMINI_API_KEY) {
    return json(500, { error: "Missing GEMINI_API_KEY" }, origin);
  }

  // Auth header (manual JWT verify)
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return json(401, { error: "Missing Authorization header" }, origin);

  // User client (anon + JWT): validates JWT & enables auth.uid() in RPC
  const supabaseUser = getSupabaseUser(SUPABASE_URL, SUPABASE_ANON_KEY, authHeader);

  const {
    data: { user },
    error: userErr,
  } = await supabaseUser.auth.getUser();

  if (userErr || !user) {
    return json(401, { error: "Invalid JWT", details: userErr?.message ?? "no-details" }, origin);
  }

  // Admin client (service role): DB reads/writes (no RLS)
  const supabaseAdmin = getSupabaseAdmin(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Parse body
  const body = await req.json().catch(() => null);
  if (!body) return json(400, { error: "Invalid JSON body" }, origin);

  const sessionId: string | null = body.sessionId ?? null;
  const message: string = body.message ?? "";
  const clientMessageId: string | null = body.clientMessageId ?? null;
  const astrologyData: AstrologyData | null = body.astrologyData ?? null;

  // ✅ FIX: accept partner chart
  const secondaryData: AstrologyData | null = body.secondaryData ?? null;

  // ✅ Electional context sent as a separate field (not in message) to avoid 3000 char limit
  const electionalContext: string | null = body.electionalContext ?? null;

  const chartMode = normalizeChartMode(body.chartMode ?? body.tabName);
  const partnerId: string | null = body.partnerId ?? null;

  if (!message || typeof message !== "string") {
    return json(400, { error: "Missing message" }, origin);
  }

  // Input limits
  const MAX_MESSAGE_CHARS = 3000;
  if (message.length > MAX_MESSAGE_CHARS) {
    return json(400, { error: "Message too long", max_chars: MAX_MESSAGE_CHARS }, origin);
  }

  // Session ownership check
  if (sessionId) {
    const { data: sess, error: sessErr } = await supabaseAdmin
      .from("chat_sessions")
      .select("id, user_id")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessErr) return json(500, { error: "Failed to validate session", details: sessErr.message }, origin);
    if (!sess || sess.user_id !== user.id) return json(403, { error: "Forbidden: invalid sessionId" }, origin);
  }

  // Fetch profile for premium routing
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("subscription_tier, subscription_status")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return json(500, { error: "Failed to fetch profile" }, origin);
  }

  const tier = profile.subscription_tier ?? "free";
  const status = profile.subscription_status ?? "active";
  const isPremium = tier !== "free" && (status === "active" || status === "trialing");

  // Rate limit (best-effort)
  const rl = checkRateLimit(user.id, isPremium);
  if (!rl.ok) {
    return json(
      429,
      { error: "Rate limit exceeded", rate: { window_seconds: RL_WINDOW_SECONDS, count: rl.count, limit: rl.limit } },
      origin
    );
  }

  // Freemium enforcement (atomic, RLS-safe via auth.uid())
  const { data: quotaRaw, error: quotaErr } = await supabaseUser.rpc("consume_message");
  if (quotaErr) return json(500, { error: "quota_check_failed", details: quotaErr.message }, origin);

  const quota = normalizeQuotaRow(quotaRaw);
  if (quota && quota.allowed === false) {
    return json(
      402,
      {
        error: "Monthly limit reached",
        premium_required: true,
        usage: { used: quota.used, limit: quota.limit, remaining: 0 },
      },
      origin
    );
  }
  const usage = quota ? { used: quota.used, limit: quota.limit, remaining: quota.remaining } : null;

  // ─── Idempotency: if client already sent this message, return cached reply ───
  if (clientMessageId) {
    const { data: existing } = await supabaseAdmin
      .from("messages")
      .select("id, session_id, content")
      .eq("client_message_id", clientMessageId)
      .eq("role", "user")
      .maybeSingle();

    if (existing) {
      // Find the model reply that was saved right after
      const { data: reply } = await supabaseAdmin
        .from("messages")
        .select("content")
        .eq("session_id", existing.session_id)
        .eq("role", "model")
        .gt("created_at", (await supabaseAdmin
          .from("messages")
          .select("created_at")
          .eq("id", existing.id)
          .single()).data?.created_at ?? "")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (reply) {
        return json(200, {
          sessionId: existing.session_id,
          reply: reply.content,
          premium: isPremium,
          usage,
          idempotent: true,
        }, origin);
      }
    }
  }

  // History from DB
  let history: ChatMessage[] = [];
  if (sessionId) {
    const { data: msgs } = await supabaseAdmin
      .from("messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (msgs?.length) {
      history = msgs.map((m: any) => ({
        role: m.role === "model" ? "model" : "user",
        text: m.content ?? "",
      }));
    }

    const MAX_HISTORY = 20;
    if (history.length > MAX_HISTORY) history = history.slice(history.length - MAX_HISTORY);
  }

  function clampAstrologyData(d: AstrologyData): AstrologyData {
    const planets = (d.planets ?? []).slice(0, 20);
    const aspects = (d.aspects ?? []).slice(0, 50);
    return { ...d, planets, aspects };
  }

  // ─── Build astrology context per mode ───────────────────────────
  const subjectASummary = astrologyData
    ? summarizeAstrology(clampAstrologyData(astrologyData))
    : "No astrology data provided.";

  const subjectBSummary = secondaryData
    ? summarizeAstrology(clampAstrologyData(secondaryData))
    : "";

  let astroSummary: string;
  if (chartMode === "synastry") {
    // Synastry: both charts side by side
    astroSummary = `SUBJECT A (primary):\n${subjectASummary}\n\nSUBJECT B (partner):\n${subjectBSummary || "No partner astrology data provided."}`;
  } else if (chartMode === "transit") {
    // ✅ BUG B FIX: Transit needs BOTH natal chart AND today's transits
    const todayISO = isoDateYYYYMMDD(new Date());
    astroSummary = `NATAL CHART (birth):\n${subjectASummary}`;
    if (subjectBSummary) {
      astroSummary += `\n\nTRANSITS (today: ${todayISO}):\n${subjectBSummary}`;
    }
  } else {
    astroSummary = subjectASummary;
  }

  // ─── Mode-specific rules ──────────────────────────────────────
  const electionalRule = chartMode === "electional" ? `
SPECIAL RULE (electional):
- You are helping the user find favorable dates for specific actions.
- The ELECTIONAL CONTEXT section below contains pre-calculated scores, top dates, and breakdowns.
- You MUST base your answers ONLY on the data provided in the electional context. Do NOT invent aspects, dates, or scores.
- When recommending dates, only cite dates that appear in the provided calculation results.
- When explaining WHY a date is favorable, reference only the transit aspects listed in the breakdown.
- If the user asks to filter results (e.g., "only weekdays", "after March"), apply the filter to the provided dataset.
- Use Italian as default language for electional mode unless the user writes in another language.
- Format: structured but warm, professional astrologer tone. Use ratings and clear explanations.
` : "";

  const transitRule = chartMode === "transit" ? `
SPECIAL RULE (transit):
- The "TRANSITS (today)" section contains the current planetary positions for today.
- The "NATAL CHART (birth)" section contains the user's birth chart.
- You must compare today's transits with the natal chart and describe active influences.
- Do NOT confuse the natal timestamp with "today" — always use the TRANSITS section for today's sky.
- Focus on the most relevant transit-to-natal aspects.
` : "";

  const synastryRule = chartMode === "synastry" ? `
SPECIAL RULE (synastry):
- If chart_mode is "synastry" and SUBJECT B is missing, ask ONLY one clear question to obtain the partner birth data (or ask the user to select a partner profile).
` : "";

  // ─── Electional context injection (separate from message) ─────
  const electionalContextBlock = (chartMode === "electional" && electionalContext)
    ? `\n\nELECTIONAL CONTEXT:\n${electionalContext}`
    : "";

  const systemPrompt = `You are a wise, mystical, and highly accurate astrologer, inside a professional astrology workstation.
Language: user language.
UI section (chart_mode): ${chartMode}.
Timezone: user timezone.

You MUST use the provided astrology context. Do not invent missing placements/aspects.
If context is missing, ask one clear question to obtain what is missing.
${synastryRule}${electionalRule}${transitRule}
OUTPUT RULES:
- Default format: short headline + structured bullets.
- If aspects are provided, after the list add: Top 3 aspects (strongest/closest orb) with 1-line meaning each.
- If the question is simple, answer simply (but not vague). Avoid generic horoscopes.
- Keep it "workstation": concrete, data-linked, no fluff.

CURRENT ASTRO CONTEXT:
${astroSummary}${electionalContextBlock}
`;

  const model = normalizeModelName(isPremium ? GEMINI_MODEL_PREMIUM : GEMINI_MODEL_FREE);

  const gen = await callGemini({
    apiKey: GEMINI_API_KEY,
    model,
    systemPrompt,
    history,
    message,
    chartMode,
  });

  if (!gen.ok) {
    return json(
      502,
      {
        error: "Gemini call failed",
        gemini_status: gen.status,
        gemini_model: model,
        gemini_body_snippet: gen.bodySnippet,
      },
      origin
    );
  }

  const assistantText = gen.text || "…";
  const now = new Date();
  const today = isoDateYYYYMMDD(now);

  // ✅ FIX: Create or reuse session (avoid maybeSingle crash + synastry must include partner_id)
  let finalSessionId = sessionId;

  if (!finalSessionId) {
    let existingQ = supabaseAdmin
      .from("chat_sessions")
      .select("id")
      .eq("user_id", user.id)
      .eq("chart_mode", chartMode)
      .eq("session_date", today)
      .order("last_message_at", { ascending: false })
      .limit(1);

    if (chartMode === "synastry" || chartMode === "electional") {
      // synastry + electional: 1 session per (day, partner)
      if (partnerId) existingQ = existingQ.eq("partner_id", partnerId);
      else existingQ = existingQ.is("partner_id", null);
    } else {
      // non-synastry/electional should not bind to partner
      existingQ = existingQ.is("partner_id", null);
    }

    const { data: existing, error: findErr } = await existingQ.maybeSingle();

    if (findErr) return json(500, { error: "Failed to find existing chat session", details: findErr.message }, origin);

    if (existing?.id) {
      finalSessionId = existing.id;
    } else {
      const sessionPayload = {
        user_id: user.id,
        chart_mode: chartMode,
        session_date: today,
        partner_id: (chartMode === "synastry" || chartMode === "electional") ? partnerId : null,
        session_data: {
          chartMode,
          createdFrom: "ai-chat",
          partnerId: (chartMode === "synastry" || chartMode === "electional") ? partnerId : null,
          astrologyData: astrologyData ?? null,
          secondaryData: secondaryData ?? null,
        },
        last_message_at: now.toISOString(),
      };

      const { data: newSession, error: sessErr } = await supabaseAdmin
        .from("chat_sessions")
        .insert(sessionPayload)
        .select("id")
        .single();

      if (sessErr || !newSession?.id)
        return json(500, { error: "Failed to create chat session", details: sessErr?.message ?? "unknown" }, origin);

      finalSessionId = newSession.id;
    }
  }

  // Strip GREETING_CONTEXT wrapper — save only the raw user message
  let cleanMessage = message;
  const greetingMatch = message.match(/^\[GREETING_CONTEXT\]\n([\s\S]*?)\n\[\/GREETING_CONTEXT\]\n([\s\S]*)$/);
  if (greetingMatch) {
    const greetingText = greetingMatch[1];
    cleanMessage = greetingMatch[2];

    // Save greeting as the first model message (only if session is new / empty)
    const { data: existingMsgs } = await supabaseAdmin
      .from("messages")
      .select("id")
      .eq("session_id", finalSessionId)
      .limit(1);

    if (!existingMsgs?.length) {
      await supabaseAdmin.from("messages").insert({
        session_id: finalSessionId,
        role: "model",
        content: greetingText,
      });
    }
  }

  // Save user message (with idempotency key if provided)
  const userMsgPayload: Record<string, any> = {
    session_id: finalSessionId,
    role: "user",
    content: cleanMessage,
  };
  if (clientMessageId) userMsgPayload.client_message_id = clientMessageId;

  const { error: insUserErr } = await supabaseAdmin.from("messages").insert(userMsgPayload);
  if (insUserErr) return json(500, { error: "Failed to save user message", details: insUserErr.message }, origin);

  const { error: insAsstErr } = await supabaseAdmin.from("messages").insert({
    session_id: finalSessionId,
    role: "model",
    content: assistantText,
  });
  if (insAsstErr) return json(500, { error: "Failed to save assistant message", details: insAsstErr.message }, origin);

  await supabaseAdmin.from("chat_sessions").update({ last_message_at: now.toISOString() }).eq("id", finalSessionId);

  return json(
    200,
    {
      sessionId: finalSessionId,
      reply: assistantText,
      premium: isPremium,
      gemini_model: model,
      usage,
      rate: { window_seconds: RL_WINDOW_SECONDS, count: rl.count, limit: rl.limit },
    },
    origin
  );
});
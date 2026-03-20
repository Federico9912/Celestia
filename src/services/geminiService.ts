// src/services/geminiService.ts
import { supabase } from "../lib/supabase";
import { AstrologyData, ChartMode } from "../types";

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

/** Structured response from the edge function */
export interface AiChatResult {
  reply: string;
  sessionId: string | null;
  usage?: { used: number; limit: number; remaining: number } | null;
}

type AiChatResponse =
  | {
      sessionId?: string;
      reply?: string;
      premium?: boolean;
      usage?: any;
      rate?: any;
      ok?: boolean;
      text?: string;
      error?: string;
      details?: string;
      [k: string]: any;
    }
  | { error: string; details?: string; [k: string]: any };

/**
 * Low-level edge function call. Returns the full structured result
 * so callers can access sessionId for subsequent calls.
 */
async function geminiChatViaEdge(payload: Record<string, any>): Promise<AiChatResult> {
  const { data: sess, error: sessErr } = await supabase.auth.getSession();
  if (sessErr) throw new Error(sessErr.message);

  const accessToken = sess.session?.access_token;
  if (!accessToken) throw new Error("No access token (user not logged in / session missing)");

  const { data, error } = await supabase.functions.invoke("ai-chat", {
    body: payload,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (error) throw new Error(error.message || "ai-chat invoke failed");

  const res = data as AiChatResponse;

  // Extract reply text
  let reply: string | undefined;
  if (typeof (res as any)?.reply === "string" && (res as any).reply.length > 0) {
    reply = (res as any).reply;
  } else if ((res as any)?.ok && typeof (res as any)?.text === "string") {
    reply = (res as any).text;
  }

  if (!reply) {
    const msg = (res as any)?.error || "Unknown ai-chat error";
    const details = (res as any)?.details ? `: ${(res as any).details}` : "";
    throw new Error(msg + details);
  }

  return {
    reply,
    sessionId: (res as any)?.sessionId ?? null,
    usage: (res as any)?.usage ?? null,
  };
}

/**
 * Main chat function.
 * Now accepts an optional `sessionId` so the edge function reuses the existing session
 * instead of creating a new one. Returns the full AiChatResult.
 */
export const chatWithAstrologer = async (
  currentMessage: string,
  history: ChatMessage[],
  data: AstrologyData,
  mode: ChartMode,
  userName?: string,
  secondaryData?: AstrologyData | null,
  partnerName?: string,
  partnerId?: string | null,
  sessionId?: string | null,
  clientMessageId?: string | null,
  /** Electional context string — sent as a SEPARATE field so it doesn't inflate `message` */
  electionalContext?: string | null
): Promise<AiChatResult> => {
  return geminiChatViaEdge({
    message: currentMessage,
    astrologyData: data,
    secondaryData: secondaryData ?? null,
    chartMode: mode,
    tabName: mode,
    // Pass partner ID for synastry AND electional modes
    partnerId: (mode === "synastry" || mode === "electional") ? partnerId ?? null : null,
    history,
    userName: userName ?? null,
    partnerName: partnerName ?? null,
    // ✅ Pass sessionId so edge function reuses the session (single-writer)
    sessionId: sessionId ?? null,
    // ✅ Idempotency key to prevent duplicate message insertion on retry
    clientMessageId: clientMessageId ?? null,
    // ✅ Electional context goes in its own field (not in message)
    electionalContext: electionalContext ?? null,
  });
};

export const getSymbolicReasoning = async (textToExplain: string): Promise<string> => {
  const result = await geminiChatViaEdge({
    op: "explain",
    message:
      "Explain the astrological symbolic reasoning behind the following answer. Be structured and concise.\n\nANSWER:\n" +
      textToExplain,
    history: [],
    astrologyData: {
      timestamp: Date.now(),
      location: { latitude: 0, longitude: 0 },
      planets: [],
      aspects: [],
    },
    chartMode: "daily",
    tabName: "daily",
    partnerId: null,
    secondaryData: null,
  });
  return result.reply;
};

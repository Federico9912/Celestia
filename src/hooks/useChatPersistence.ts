/**
 * useChatPersistence – READ-ONLY frontend hook.
 *
 * The edge function (ai-chat) is the SINGLE WRITER for chat_sessions and messages.
 * This hook only:
 *   1. Loads existing session + messages from DB on mount / mode change
 *   2. Exposes optimistic UI helpers (setMessages) for instant feedback
 *   3. Tracks the current sessionId (set by the edge function response)
 *
 * It does NOT insert into chat_sessions or messages.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { ChatMessage } from '../services/geminiService';

export const useChatPersistence = (
  mode: string,
  externalSessionId?: string | null,
  onSessionCreated?: (id: string) => void,
  partnerId?: string | null
) => {
  const { user, isPremium } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Refs for stable access in callbacks
  const sessionIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  // Track last loaded key to prevent redundant reloads
  const lastLoadKeyRef = useRef<string>('');

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  // Stable identity values to avoid unnecessary effect triggers
  const userId = user?.id;
  const isPremiumStable = !!isPremium;

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    // Build a load key to detect if we actually need to reload
    const loadKey = `${userId}|${mode}|${externalSessionId ?? ''}|${partnerId ?? ''}|${isPremiumStable}`;
    if (loadKey === lastLoadKeyRef.current) {
      // Dependencies triggered but nothing changed — skip reload
      return;
    }
    lastLoadKeyRef.current = loadKey;

    const loadMessages = async () => {
      setLoading(true);
      try {
        // Case 1: External ID provided (History viewing)
        if (externalSessionId) {
          sessionIdRef.current = externalSessionId;
          if (isMountedRef.current) setSessionId(externalSessionId);

          const { data: msgs, error } = await supabase
            .from('messages')
            .select('id, role, content, created_at')
            .eq('session_id', externalSessionId)
            .order('created_at', { ascending: true });

          if (error) throw error;
          if (isMountedRef.current && msgs) {
            setMessages(dedup(msgs));
          }
        }
        // Case 2: Find today's session for this mode
        else {
          if (isMountedRef.current) setMessages([]);

          const today = localDateISO();

          let query = supabase
            .from('chat_sessions')
            .select('id')
            .eq('user_id', userId)
            .eq('chart_mode', mode)
            .eq('session_date', today);

          if (partnerId) {
            query = query.eq('partner_id', partnerId);
          } else {
            query = query.is('partner_id', null);
          }

          const { data: sessions } = await query
            .order('last_message_at', { ascending: false })
            .limit(1);

          if (isMountedRef.current && sessions && sessions.length > 0) {
            const latestId = sessions[0].id;
            sessionIdRef.current = latestId;
            setSessionId(latestId);
            onSessionCreated?.(latestId);

            let messageQuery = supabase
              .from('messages')
              .select('id, role, content, created_at')
              .eq('session_id', latestId);

            // FREE users: only see today's messages
            if (!isPremiumStable) {
              const now = new Date();
              const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
              messageQuery = messageQuery.gte('created_at', startOfToday.toISOString());
            }

            const { data: msgs } = await messageQuery
              .order('created_at', { ascending: true });

            if (isMountedRef.current && msgs) {
              setMessages(dedup(msgs));
            }
          } else if (isMountedRef.current) {
            sessionIdRef.current = null;
            setSessionId(null);
          }
        }
      } catch (err) {
        console.error('Error loading chat:', err);
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    };

    loadMessages();
  }, [userId, mode, externalSessionId, isPremiumStable, partnerId, onSessionCreated]);

  /**
   * Called by the UI after the edge function returns the sessionId.
   * Keeps the hook's ref in sync so subsequent calls include the id.
   */
  const updateSessionId = useCallback((id: string) => {
    sessionIdRef.current = id;
    setSessionId(id);
    onSessionCreated?.(id);
  }, [onSessionCreated]);

  /**
   * Reload messages from DB for the current session.
   * Useful after the edge function has written new messages.
   */
  const reloadMessages = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;

    const { data: msgs } = await supabase
      .from('messages')
      .select('id, role, content, created_at')
      .eq('session_id', sid)
      .order('created_at', { ascending: true });

    if (isMountedRef.current && msgs) {
      setMessages(dedup(msgs));
    }
  }, []);

  return {
    messages,
    setMessages,
    loading,
    sessionId,
    sessionIdRef,
    updateSessionId,
    reloadMessages,
  };
};

// ─── Helpers ──────────────────────────────────────────────────────

/** Deduplicate messages by DB id (if present) or by role+content pair */
function dedup(msgs: Array<{ id?: string; role: string; content: string }>): ChatMessage[] {
  const seen = new Set<string>();
  const result: ChatMessage[] = [];

  for (const m of msgs) {
    // Prefer DB id for dedup; fallback to content hash
    const key = m.id ?? `${m.role}::${m.content}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ role: m.role as 'user' | 'model', text: m.content });
  }
  return result;
}

/** Get today's date as YYYY-MM-DD in local timezone */
function localDateISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

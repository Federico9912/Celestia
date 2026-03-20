
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { ChartMode } from '../types';

export interface ChatSession {
  id: string;
  created_at: string;
  last_message_at: string;
  session_date: string;
  message_count?: number; // Optional derived field if we want to query it
}

export const useSessionHistory = (mode: ChartMode) => {
  const { user, isPremium } = useAuth();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  // Initialize as null (New Chat) instead of undefined (Load Latest)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null); 
  
  // FIX: Reset active session when mode changes to prevent mixing history
  useEffect(() => {
    setActiveSessionId(null);
  }, [mode]);

  const [loading, setLoading] = useState(true);

  const fetchSessions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      // Get today's date in local time YYYY-MM-DD
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const today = `${year}-${month}-${day}`;

      // 1. Try to find today's session (For ALL users)
      const { data: todaySession, error: todayError } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('chart_mode', mode)
        .eq('session_date', today)
        .maybeSingle();

      if (todayError) throw todayError;

      // 2. Fetch full history list (Only for PREMIUM users)
      if (isPremium) {
        const { data: allSessions, error: historyError } = await supabase
          .from('chat_sessions')
          .select('*')
          .eq('user_id', user.id)
          .eq('chart_mode', mode)
          .order('session_date', { ascending: false }); // Sort by date

        if (historyError) throw historyError;
        
        if (allSessions) {
            setSessions(allSessions);
        }
      } else {
        setSessions([]); // Clear history list for free users
      }

      // 3. Set Active Session
      if (todaySession) {
        // If we have a session for today, load it
        setActiveSessionId(todaySession.id);
      } else {
        // No session for today yet, start with null (new chat)
        setActiveSessionId(null);
      }

    } catch (err) {
      console.error('Error fetching sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [user, mode, isPremium]);

  // Initial Fetch - Runs when user or mode changes
  useEffect(() => {
    if (user) {
        fetchSessions();
    }
  }, [user, fetchSessions]);

  const createNewSession = () => {
    setActiveSessionId(null);
  };

  const deleteSession = async (sessionId: string) => {
      try {
          const { error } = await supabase
            .from('chat_sessions')
            .delete()
            .eq('id', sessionId);
          
          if (error) throw error;
          
          // Refresh list
          await fetchSessions();
          
          // If we deleted the active one, switch to new chat
          if (activeSessionId === sessionId) {
              setActiveSessionId(null);
          }
      } catch (err) {
          console.error("Error deleting session:", err);
      }
  };

  return {
    sessions,
    activeSessionId,
    setActiveSessionId,
    createNewSession,
    refreshSessions: fetchSessions,
    deleteSession,
    loading
  };
};

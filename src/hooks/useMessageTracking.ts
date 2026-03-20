import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";

/**
 * Message tracking must be SERVER-ENFORCED.
 * The quota is consumed atomically inside the Edge Function via consume_message().
 *
 * This hook must NOT:
 * - call increment_message_count
 * - update profiles.messages_used
 *
 * It only:
 * - exposes current remaining/limit from the loaded profile
 * - provides a "sync" method to refresh profile from DB after chat calls
 */
export const useMessageTracking = () => {
  const { profile, refreshProfile, isPremium } = useAuth();
  const [updating, setUpdating] = useState(false);

  // conservative defaults if profile isn't loaded yet
  const limit = profile?.message_limit ?? 20;
  const used = profile?.messages_used ?? 0;

  // premium users aren't limited client-side; server will still be source of truth
  const messagesRemaining = isPremium ? Infinity : Math.max(0, limit - used);
  const isLimitReached = !isPremium && used >= limit;

  /**
   * Call this AFTER a successful ai-chat call (or even after failures)
   * to re-sync UI with server state.
   */
  const syncFromServer = async () => {
    setUpdating(true);
    try {
      await refreshProfile();
    } finally {
      setUpdating(false);
    }
  };

  return {
    messagesRemaining,
    isLimitReached,
    syncFromServer,
    isPremium,
    limit,
    used,
    updating,
  };
};
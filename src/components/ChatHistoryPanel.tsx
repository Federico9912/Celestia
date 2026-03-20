
import React, { useEffect, useState } from 'react'
import { Lock, MessageSquare, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export interface ChatSession {
  id: string
  chart_mode: string
  created_at: string
  last_message_at: string
  is_today: boolean
  partner_id?: string | null
  partner_profiles?: {
    partner_name: string
  } | null
}

interface ChatHistoryPanelProps {
  currentSessionId: string | null
  onSelectSession: (session: ChatSession | null) => void
  onUpgradeClick: () => void
  onClose: () => void
}

export const ChatHistoryPanel: React.FC<ChatHistoryPanelProps> = ({
  currentSessionId,
  onSelectSession,
  onUpgradeClick,
  onClose
}) => {
  const { user, isPremium } = useAuth()
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return

    const loadSessions = async () => {
      setLoading(true)

      // Load ALL sessions (we'll show locked ones for free users)
      const { data, error } = await supabase
        .from('chat_sessions')
        .select(`
          id, 
          chart_mode, 
          created_at, 
          last_message_at,
          partner_id,
          partner_profiles (
            partner_name
          )
        `)
        .eq('user_id', user.id)
        .order('last_message_at', { ascending: false })
        .limit(50)

      if (error) {
        console.error('Error loading chat history:', error)
        setLoading(false)
        return
      }

      if (data) {
        // Mark which sessions are from today
        const now = new Date()
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())

        const sessionsWithFlag = data.map((session: any) => ({
          ...session,
          is_today: new Date(session.created_at) >= startOfToday
        }))

        setSessions(sessionsWithFlag)
      }

      setLoading(false)
    }

    loadSessions()
  }, [user])

  const handleSessionClick = (session: ChatSession) => {
    // Free users can only access today's chats
    if (!isPremium && !session.is_today) {
      onUpgradeClick()
      return
    }

    // Premium or today's chat - allow access
    onSelectSession(session)
    onClose() // Auto close on selection on mobile/sidebar
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    if (date >= today) {
      return 'Today'
    } else if (date >= yesterday) {
      return 'Yesterday'
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    }
  }

  return (
    <div className="flex flex-col h-full bg-slate-900">
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-950/50">
        <h3 className="text-sm font-serif font-bold text-indigo-100 uppercase tracking-widest">
          Chat History
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2">
        {loading ? (
            <div className="p-4 text-center text-slate-500 text-xs italic">
            Loading history...
            </div>
        ) : sessions.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs italic border border-dashed border-slate-800 rounded-xl">
            No chat history yet.<br/>Start a conversation!
            </div>
        ) : (
            sessions.map(session => {
                const isLocked = !isPremium && !session.is_today
                const isActive = session.id === currentSessionId
                const isSynastry = session.chart_mode === 'synastry'

                return (
                <div
                    key={session.id}
                    onClick={() => handleSessionClick(session)}
                    className={`
                    relative p-3 rounded-lg border cursor-pointer
                    transition-all duration-200 group
                    ${isActive 
                        ? 'bg-indigo-900/30 border-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.1)]' 
                        : 'bg-slate-800/30 border-slate-700/50 hover:border-indigo-500/30 hover:bg-slate-800/60'
                    }
                    `}
                >
                    <div className="flex justify-between items-start">
                        <div className={`flex items-start gap-3 ${isLocked ? 'opacity-30 blur-[1px]' : ''}`}>
                            <div className={`mt-0.5 p-1.5 rounded-md ${isActive ? 'bg-indigo-500/20 text-indigo-300' : 'bg-slate-700/30 text-slate-400'}`}>
                                {isSynastry ? <Users size={14} /> : <MessageSquare size={14} />}
                            </div>
                            <div>
                                <div className={`text-xs font-bold ${isActive ? 'text-indigo-200' : 'text-slate-300'}`}>
                                    {isSynastry && session.partner_profiles
                                      ? `Synastry: ${session.partner_profiles.partner_name}`
                                      : session.chart_mode.charAt(0).toUpperCase() + session.chart_mode.slice(1) + ' Chat'
                                    }
                                </div>
                                <div className="text-[10px] text-slate-500 mt-1 font-mono">
                                    {formatDate(session.last_message_at)}
                                </div>
                            </div>
                        </div>

                        {/* Lock Icon for Locked Sessions */}
                        {isLocked && (
                            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 rounded-lg backdrop-blur-[1px] group-hover:bg-slate-950/50 transition-colors z-10">
                                <div className="flex flex-col items-center">
                                    <div className="p-2 bg-slate-900 rounded-full border border-slate-700 shadow-xl mb-1">
                                        <Lock size={14} className="text-slate-400" />
                                    </div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Premium</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                )
            })
        )}

        {/* Upgrade Prompt for Free Users */}
        {!isPremium && sessions.some(s => !s.is_today) && (
            <div className="mt-6 p-4 bg-gradient-to-br from-indigo-900/40 to-purple-900/40 border border-indigo-500/30 rounded-xl text-center">
            <div className="text-xs font-bold text-indigo-200 mb-2">
                Unlock Full History
            </div>
            <p className="text-[10px] text-indigo-300/70 mb-3 leading-relaxed">
                Access all your past conversations and insights with Premium.
            </p>
            <button
                onClick={onUpgradeClick}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition-colors shadow-lg"
            >
                Upgrade Now
            </button>
            </div>
        )}
      </div>
    </div>
  )
}

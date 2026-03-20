/**
 * ElectionalPanel.tsx
 *
 * Main component for the Electional Astrology feature.
 * Three-section layout:
 *   A) Left column — Configurator (mode, partner, scope, activity, timeline)
 *   B) Right column — AI Chat grounded on calculated results
 *   C) Bottom section — Favorability timeline chart
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar, ChevronDown, Sparkles, User, Bot, Users, Loader2, Send, Lock, Zap,
  Briefcase, Heart, Home, Activity, GraduationCap, DollarSign, Palette, Plane,
  BarChart3, Trophy, TrendingUp, Info, Star,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, ReferenceDot, Legend, Area, AreaChart, ComposedChart,
} from 'recharts';
import {
  UserProfile,
  ElectionalMode,
  ElectionalScope,
  ElectionalTimeline,
  ElectionalConfig,
  ElectionalResult,
  ElectionalDayScore,
  ELECTIONAL_SCOPES,
  ELECTIONAL_ACTIVITIES,
  ELECTIONAL_TIMELINES,
} from '../types';
import { calculateElectionalResults, formatElectionalContextCompact } from '../services/electionalScoring';
import { chatWithAstrologer, ChatMessage } from '../services/geminiService';
import { useMessageTracking } from '../hooks/useMessageTracking';
import { useChatPersistence } from '../hooks/useChatPersistence';
import { useAuth } from '../contexts/AuthContext';
import { PartnerProfile as DBPartnerProfile } from '../lib/supabase';

// ─── ICON MAP ────────────────────────────────────────────────────────────────

const SCOPE_ICONS: Record<ElectionalScope, any> = {
  work: Briefcase,
  relationships: Heart,
  family: Home,
  health: Activity,
  study: GraduationCap,
  finance: DollarSign,
  creativity: Palette,
  travel: Plane,
};

// ─── PROPS ───────────────────────────────────────────────────────────────────

interface ElectionalPanelProps {
  userProfile: UserProfile | null;
  partners: DBPartnerProfile[];
  onSelectPartner: (partner: DBPartnerProfile) => void;
  onUpgradeClick: () => void;
}

// ─── SECTION A: CONFIGURATOR ─────────────────────────────────────────────────

const ConfiguratorSection: React.FC<{
  config: Partial<ElectionalConfig>;
  setConfig: React.Dispatch<React.SetStateAction<Partial<ElectionalConfig>>>;
  partners: DBPartnerProfile[];
  onAnalyze: () => void;
  isCalculating: boolean;
  hasResults: boolean;
}> = ({ config, setConfig, partners, onAnalyze, isCalculating, hasResults }) => {

  const isReady = config.mode && config.scope && config.activity && config.timeline
    && (config.mode === 'personal' || config.partnerId);

  return (
    <div className="glass-panel rounded-2xl border border-indigo-500/20 bg-cosmos-900/40 backdrop-blur-md overflow-hidden flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-white/5 bg-cosmos-900/50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/30">
            <Calendar size={16} className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-bold text-amber-100">Configuratore</h3>
            <p className="text-[10px] text-amber-300/60 uppercase tracking-widest">Elezione Astrologica</p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar flex-1">
        {/* 1. Mode Selection */}
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Modalità</label>
          <div className="grid grid-cols-2 gap-2">
            {(['personal', 'relational'] as ElectionalMode[]).map(m => (
              <button
                key={m}
                onClick={() => setConfig(prev => ({ ...prev, mode: m, partnerId: m === 'personal' ? null : prev.partnerId }))}
                className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border
                  ${config.mode === m
                    ? 'bg-indigo-600/30 border-indigo-500/50 text-indigo-200 shadow-lg shadow-indigo-500/10'
                    : 'bg-slate-900/30 border-white/5 text-slate-400 hover:border-slate-500 hover:text-slate-300'
                  }`}
              >
                {m === 'personal' ? <User size={14} /> : <Users size={14} />}
                {m === 'personal' ? 'Personale' : 'Relazionale'}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Partner Selection (only if relational) */}
        {config.mode === 'relational' && (
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Partner</label>
            {partners.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-900/30 rounded-lg border border-white/5">
                Nessun partner salvato. Aggiungi un partner dalla sezione Sinastria.
              </p>
            ) : (
              <div className="space-y-1.5">
                {partners.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setConfig(prev => ({ ...prev, partnerId: p.id, partnerName: p.partner_name }))}
                    className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium transition-all flex items-center gap-3 border text-left
                      ${config.partnerId === p.id
                        ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-200'
                        : 'bg-slate-900/20 border-white/5 text-slate-400 hover:border-slate-500'
                      }`}
                  >
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold
                      ${config.partnerId === p.id ? 'bg-indigo-600/30 text-indigo-300' : 'bg-slate-800 text-slate-500'}`}>
                      {p.partner_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <span className="block">{p.partner_name}</span>
                      <span className="text-[10px] text-slate-500">{new Date(p.birth_date).toLocaleDateString('it-IT')}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. Scope Selection */}
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Ambito</label>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.entries(ELECTIONAL_SCOPES) as [ElectionalScope, string][]).map(([key, label]) => {
              const Icon = SCOPE_ICONS[key];
              return (
                <button
                  key={key}
                  onClick={() => setConfig(prev => ({ ...prev, scope: key, activity: undefined }))}
                  className={`px-2.5 py-2 rounded-lg text-[11px] font-medium transition-all flex items-center gap-2 border
                    ${config.scope === key
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                      : 'bg-slate-900/20 border-white/5 text-slate-400 hover:border-slate-500 hover:text-slate-300'
                    }`}
                >
                  <Icon size={13} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Activity (cascading from scope) */}
        {config.scope && (
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Attività</label>
            <div className="relative">
              <select
                value={config.activity || ''}
                onChange={(e) => setConfig(prev => ({ ...prev, activity: e.target.value || undefined }))}
                className="w-full bg-slate-900/50 border border-white/10 rounded-lg px-3 py-2.5 text-xs text-slate-200 appearance-none cursor-pointer focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20"
              >
                <option value="">Seleziona attività...</option>
                {ELECTIONAL_ACTIVITIES[config.scope]?.map(a => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            </div>
          </div>
        )}

        {/* 5. Timeline */}
        <div>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Timeline</label>
          <div className="flex gap-1.5 flex-wrap">
            {ELECTIONAL_TIMELINES.map(t => (
              <button
                key={t.id}
                onClick={() => setConfig(prev => ({ ...prev, timeline: t.id }))}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all border
                  ${config.timeline === t.id
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900/20 border-white/5 text-slate-400 hover:border-slate-500'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Analyze Button */}
      <div className="p-4 border-t border-white/5 bg-cosmos-900/50">
        <button
          disabled={!isReady || isCalculating}
          onClick={onAnalyze}
          className={`w-full py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2
            ${isReady && !isCalculating
              ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30'
              : 'bg-slate-800/50 text-slate-500 cursor-not-allowed border border-white/5'
            }`}
        >
          {isCalculating ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Calcolo in corso...
            </>
          ) : hasResults ? (
            <>
              <Star size={16} />
              Ricalcola
            </>
          ) : (
            <>
              <Sparkles size={16} />
              Analizza
            </>
          )}
        </button>
      </div>
    </div>
  );
};

// ─── SECTION B: AI CHAT ──────────────────────────────────────────────────────

const ElectionalChat: React.FC<{
  result: ElectionalResult | null;
  config: Partial<ElectionalConfig>;
  userProfile: UserProfile | null;
  onUpgradeClick: () => void;
}> = ({ result, config, userProfile, onUpgradeClick }) => {
  const { isAuthenticated, isPremium } = useAuth();
  const [input, setInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { messagesRemaining, isLimitReached, syncFromServer } = useMessageTracking();

  const { messages: persistedMessages, setMessages, loading: historyLoading, sessionIdRef, updateSessionId } = useChatPersistence(
    'electional',
    undefined,
    undefined,
    null
  );

  // Sync persisted messages
  useEffect(() => {
    if (!historyLoading && persistedMessages.length > 0) {
      setChatMessages(persistedMessages);
    }
  }, [persistedMessages, historyLoading]);

  // Generate initial message when results are ready
  useEffect(() => {
    if (!result) return;

    const topDatesMsg = generateTopDatesMessage(result);
    const newMessages: ChatMessage[] = [{ role: 'model', text: topDatesMsg }];
    setChatMessages(newMessages);
    setMessages(newMessages);
  }, [result]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages, isProcessing]);

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 88)}px`;
    }
  }, [input]);

  /**
   * Parse follow-up filters from user message.
   * Detects day-of-week, date-range, and keyword constraints.
   */
  const parseFollowUpFilters = (msg: string): {
    dayOfWeek?: string[];
    afterDate?: string;
    beforeDate?: string;
    maxDays?: number;
    onlyWeekends?: boolean;
    avoidWeekends?: boolean;
  } | null => {
    const lower = msg.toLowerCase();
    const filters: any = {};
    let hasFilter = false;

    // Day-of-week filter
    const dayMap: Record<string, string[]> = {
      'lunedì': ['Mon'], 'martedì': ['Tue'], 'mercoledì': ['Wed'],
      'giovedì': ['Thu'], 'venerdì': ['Fri'], 'sabato': ['Sat'], 'domenica': ['Sun'],
      'monday': ['Mon'], 'tuesday': ['Tue'], 'wednesday': ['Wed'],
      'thursday': ['Thu'], 'friday': ['Fri'], 'saturday': ['Sat'], 'sunday': ['Sun'],
    };
    for (const [word, vals] of Object.entries(dayMap)) {
      if (lower.includes(word)) {
        filters.dayOfWeek = [...(filters.dayOfWeek || []), ...vals];
        hasFilter = true;
      }
    }

    // Weekend handling
    if (lower.includes('weekend') || lower.includes('fine settimana')) {
      if (lower.includes('solo') || lower.includes('only')) {
        filters.onlyWeekends = true; hasFilter = true;
      } else if (lower.includes('evita') || lower.includes('no ') || lower.includes('senza') || lower.includes('avoid')) {
        filters.avoidWeekends = true; hasFilter = true;
      }
    }

    // "entro X giorni" / "within X days"
    const withinMatch = lower.match(/entro\s+(\d+)\s+giorni|within\s+(\d+)\s+days/);
    if (withinMatch) {
      filters.maxDays = parseInt(withinMatch[1] || withinMatch[2]); hasFilter = true;
    }

    // "dopo il DD" / "after the DDth"
    const afterMatch = lower.match(/dopo il\s+(\d+)|after.*?(\d+)/);
    if (afterMatch) {
      const day = parseInt(afterMatch[1] || afterMatch[2]);
      const now = new Date();
      const afterDate = new Date(now.getFullYear(), now.getMonth(), day);
      if (afterDate < now) afterDate.setMonth(afterDate.getMonth() + 1);
      filters.afterDate = afterDate.toISOString().slice(0, 10); hasFilter = true;
    }

    return hasFilter ? filters : null;
  };

  /**
   * Apply parsed filters to the daily scores dataset.
   */
  const applyFiltersToResults = (
    scores: ElectionalResult['dailyScores'],
    filters: NonNullable<ReturnType<typeof parseFollowUpFilters>>
  ): ElectionalResult['dailyScores'] => {
    const now = new Date();
    return scores.filter(ds => {
      const dateObj = new Date(ds.date + 'T12:00:00');
      const dowEn = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
      const isWeekend = dowEn === 'Sat' || dowEn === 'Sun';

      if (filters.dayOfWeek && !filters.dayOfWeek.includes(dowEn)) return false;
      if (filters.onlyWeekends && !isWeekend) return false;
      if (filters.avoidWeekends && isWeekend) return false;
      if (filters.afterDate && ds.date < filters.afterDate) return false;
      if (filters.beforeDate && ds.date > filters.beforeDate) return false;
      if (filters.maxDays) {
        const diffDays = Math.ceil((dateObj.getTime() - now.getTime()) / 86400000);
        if (diffDays > filters.maxDays) return false;
      }
      return true;
    });
  };

  const handleSend = async () => {
    if (!input.trim() || !result) return;
    if (isLimitReached) { onUpgradeClick(); return; }

    const userMsg = input.trim();
    setInput('');
    setIsProcessing(true);

    const clientMessageId = `elec-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const newHistory: ChatMessage[] = [...chatMessages, { role: 'user', text: userMsg }];
    setChatMessages(newHistory);

    try {
      // ── Follow-up filtering: parse filters and apply to dataset ──
      const filters = parseFollowUpFilters(userMsg);
      let filteredScores: typeof result.dailyScores | null = null;
      let filterNote = '';

      if (filters) {
        const filtered = applyFiltersToResults(result.dailyScores, filters);
        if (filtered.length === 0) {
          filterNote = '[NOTA FILTRO: Nessun giorno corrisponde ai filtri richiesti. Suggerisci di allargare i criteri.]';
        } else {
          filteredScores = filtered;
          filterNote = `[NOTA FILTRO: Risultati filtrati da ${result.dailyScores.length} a ${filtered.length} giorni. Le top date sono aggiornate.]`;
        }
      }

      // Build compact electional context (sent as separate field, NOT in message)
      const electionalContext = formatElectionalContextCompact(result, filteredScores, filterNote);

      // Create a minimal astrology data for the edge function
      const minimalAstroData = {
        timestamp: Date.now(),
        location: userProfile?.birthLocation || { latitude: 0, longitude: 0 },
        planets: [],
        aspects: [],
        houses: [],
        ascendant: 0,
        midheaven: 0,
      };

      // Prepend greeting context on first message so edge function saves it
      const greetingPrefix = (chatMessages.length === 1 && chatMessages[0].role === 'model')
        ? `[GREETING_CONTEXT]\n${chatMessages[0].text}\n[/GREETING_CONTEXT]\n`
        : '';

      // message = ONLY the user's text (short). Context goes in electionalContext field.
      const aiResult = await chatWithAstrologer(
        greetingPrefix + userMsg,
        chatMessages.slice(-10),
        minimalAstroData as any,
        'electional',
        userProfile?.name,
        null,
        config.partnerName || undefined,
        null,
        sessionIdRef.current,
        clientMessageId,
        electionalContext
      );

      if (aiResult.sessionId) {
        updateSessionId(aiResult.sessionId);
      }

      setChatMessages(prev => [...prev, { role: 'model', text: aiResult.reply }]);
      await syncFromServer();
    } catch (e) {
      const errorMsg = "Non riesco a consultare le stelle in questo momento. Riprova.";
      setChatMessages(prev => [...prev, { role: 'model', text: errorMsg }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const suggestions = [
    "Perché questa data è la migliore?",
    "Solo martedì e giovedì",
    "Evita weekend",
    "Solo entro 30 giorni",
  ];

  return (
    <div className="glass-panel rounded-2xl flex flex-col h-full overflow-hidden border border-indigo-500/20 shadow-2xl">
      {/* Header */}
      <div className="p-4 border-b border-white/5 bg-cosmos-900/50 backdrop-blur-md flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Sparkles size={16} className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-serif font-bold text-indigo-100">Chat Elezioni</h3>
            <p className="text-[10px] text-indigo-300/60 uppercase tracking-widest">AI Grounded Analysis</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isAuthenticated && !isPremium && (
            <div className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${isLimitReached ? 'bg-red-900/20 text-red-400 border-red-500/30' : 'bg-indigo-900/30 text-indigo-300 border-indigo-500/20'}`}>
              {messagesRemaining} Free Msgs
            </div>
          )}
          {isAuthenticated && isPremium && (
            <div className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-amber-500/10 text-amber-400 border-amber-500/30 flex items-center gap-1">
              <Zap size={10} /> Premium
            </div>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-slate-900/20">
        {!result ? (
          <div className="flex-1 flex items-center justify-center h-full">
            <div className="text-center p-8 max-w-sm">
              <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-500/20">
                <Calendar className="text-amber-400" size={28} />
              </div>
              <h4 className="text-lg font-serif font-bold text-slate-300 mb-2">Configura e Analizza</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Seleziona ambito, attività e timeline nel configuratore, poi premi "Analizza" per ricevere le date consigliate.
              </p>
            </div>
          </div>
        ) : (
          <>
            {chatMessages.map((msg, idx) => (
              <div key={idx} className={`flex flex-col gap-1 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`flex gap-3 max-w-[90%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center shadow-md
                    ${msg.role === 'user' ? 'bg-slate-700 text-slate-300' : 'bg-indigo-900/80 text-indigo-300 border border-indigo-500/30'}`}>
                    {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                  </div>
                  <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-lg
                    ${msg.role === 'user'
                      ? 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-tr-none'
                      : 'bg-slate-800/90 text-slate-200 rounded-tl-none border border-white/5'
                    }`}>
                    {msg.role === 'model' ? (
                      <ReactMarkdown
                        className="prose prose-invert prose-sm max-w-none"
                        components={{
                          strong: ({ children }) => <strong className="font-bold text-amber-300">{children}</strong>,
                          em: ({ children }) => <em className="italic text-slate-300">{children}</em>,
                          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                          ul: ({ children }) => <ul className="list-disc list-outside ml-4 mb-2 space-y-1">{children}</ul>,
                          ol: ({ children }) => <ol className="list-decimal list-outside ml-4 mb-2 space-y-1">{children}</ol>,
                          li: ({ children }) => <li className="pl-1 marker:text-indigo-400">{children}</li>,
                        }}
                      >
                        {msg.text}
                      </ReactMarkdown>
                    ) : (
                      msg.text
                    )}
                  </div>
                </div>
              </div>
            ))}
            {isProcessing && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-900/50 text-indigo-300 flex-shrink-0 flex items-center justify-center">
                  <Bot size={14} />
                </div>
                <div className="bg-slate-800/80 rounded-2xl rounded-tl-none px-4 py-3 border border-white/5">
                  <div className="flex gap-1.5">
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce"></span>
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:0.15s]"></span>
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:0.3s]"></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input */}
      {result && (
        <div className="p-4 bg-cosmos-900/50 backdrop-blur-md border-t border-white/5 flex-shrink-0">
          {isLimitReached ? (
            <div
              className="relative overflow-hidden rounded-xl border border-indigo-500/30 p-4 text-center bg-indigo-950/40 cursor-pointer hover:bg-indigo-900/30 transition-colors"
              onClick={onUpgradeClick}
            >
              <Lock size={20} className="mx-auto text-indigo-300 mb-2" />
              <h4 className="text-sm font-bold text-white mb-1">Limite mensile raggiunto</h4>
              <p className="text-xs text-indigo-200/70 mb-2">Upgrade per chat illimitata.</p>
              <button className="text-xs bg-gradient-to-r from-indigo-500 to-purple-600 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 mx-auto">
                <Zap size={12} /> Sblocca
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="relative bg-slate-950/60 border border-slate-700/50 rounded-xl focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/20 transition-all">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  maxLength={2000}
                  placeholder="Approfondisci i risultati..."
                  disabled={isProcessing || historyLoading}
                  rows={1}
                  className="w-full bg-transparent text-slate-200 text-sm pl-4 pr-12 py-3 focus:outline-none resize-none overflow-y-auto"
                  style={{ minHeight: '44px', maxHeight: '120px' }}
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || isProcessing || historyLoading}
                  className="absolute right-2 bottom-2 p-2 rounded-lg text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send size={18} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="flex items-center gap-1.5 text-[10px] text-indigo-300/50 uppercase tracking-widest font-bold pl-1 w-full">
                  <Sparkles size={10} /> Prova a chiedere:
                </div>
                {suggestions.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => { setInput(q); inputRef.current?.focus(); }}
                    className="bg-slate-800/50 border border-white/10 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── SECTION C: FAVORABILITY CHART ───────────────────────────────────────────

const FavorabilityChart: React.FC<{
  result: ElectionalResult | null;
  config: Partial<ElectionalConfig>;
  onDateClick?: (day: ElectionalDayScore) => void;
}> = ({ result, config, onDateClick }) => {

  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  if (!result) {
    return (
      <div className="glass-panel rounded-2xl border border-indigo-500/10 bg-cosmos-900/40 p-6 flex items-center justify-center min-h-[200px]">
        <div className="text-center">
          <BarChart3 className="text-slate-600 mx-auto mb-3" size={32} />
          <p className="text-xs text-slate-500 italic">Il grafico di favorevolezza apparirà dopo l'analisi.</p>
        </div>
      </div>
    );
  }

  // Data-driven: only treat as relational if scoring actually produced relational fields
  const isRelational = config.mode === 'relational'
    && result.dailyScores.some(d => d.userScore !== undefined && d.partnerScore !== undefined);
  const relationalDataMissing = config.mode === 'relational' && !isRelational;
  const topDateSet = new Set(result.topDates.map(d => d.date));

  // Prepare chart data – always provide fallback values so Recharts never receives undefined
  const chartData = result.dailyScores.map(day => {
    const dateObj = new Date(day.date + 'T12:00:00');
    const label = dateObj.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
    const fullLabel = dateObj.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

    return {
      date: day.date,
      label,
      fullLabel,
      score: day.score,
      userScore: day.userScore ?? day.score,
      partnerScore: day.partnerScore ?? day.score,
      combinedScore: day.combinedScore ?? day.score,
      isTop: topDateSet.has(day.date),
    };
  });

  // Custom tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;

    const data = payload[0]?.payload;
    if (!data) return null;

    const day = result.dailyScores.find(d => d.date === data.date);
    const dateObj = new Date(data.date + 'T12:00:00');
    const formatted = dateObj.toLocaleDateString('it-IT', {
      weekday: 'long', day: 'numeric', month: 'long',
    });

    return (
      <div className="bg-cosmos-950/95 border border-white/10 rounded-xl p-3 shadow-2xl max-w-xs backdrop-blur-md">
        <div className="text-xs font-bold text-amber-300 mb-1 capitalize">{formatted}</div>
        <div className="space-y-1">
          {isRelational ? (
            <>
              <div className="flex justify-between text-xs">
                <span className="text-indigo-300">Tu:</span>
                <span className="font-bold text-indigo-200">{data.userScore}/100</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-rose-300">Partner:</span>
                <span className="font-bold text-rose-200">{data.partnerScore}/100</span>
              </div>
              {day?.crossScore !== undefined && day.crossScore !== 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-purple-300">Cross-Activation:</span>
                  <span className={`font-bold ${day.crossScore > 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                    {day.crossScore > 0 ? '+' : ''}{day.crossScore}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs border-t border-white/10 pt-1">
                <span className="text-amber-300">Combinato:</span>
                <span className="font-bold text-amber-200">{data.combinedScore}/100</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between text-xs">
              <span className="text-amber-300">Score:</span>
              <span className="font-bold text-amber-200">{data.score}/100</span>
            </div>
          )}
          {day && (
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>Raw:</span>
              <span>{day.rawScore}</span>
            </div>
          )}
        </div>
        {day && day.topFactors.length > 0 && (
          <div className="mt-2 pt-2 border-t border-white/10">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">Fattori chiave:</div>
            {day.topFactors.slice(0, 3).map((f, i) => (
              <div key={i} className="text-[10px] text-slate-300 leading-tight">• {f}</div>
            ))}
          </div>
        )}
        {data.isTop && (
          <div className="mt-2 pt-1 border-t border-amber-500/20">
            <span className="text-[10px] font-bold text-amber-400 flex items-center gap-1">
              <Trophy size={10} /> Top date consigliata
            </span>
          </div>
        )}
      </div>
    );
  };

  // Determine tick interval based on data length
  const tickInterval = chartData.length <= 30 ? 0 : chartData.length <= 90 ? 6 : chartData.length <= 180 ? 13 : 29;

  return (
    <div className="glass-panel rounded-2xl border border-indigo-500/10 bg-cosmos-900/40 p-4 overflow-hidden">
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-amber-400" />
          <h3 className="text-sm font-serif font-bold text-amber-100">Favorevolezza nel Tempo</h3>
          <span className="text-[9px] text-slate-500 bg-slate-800/50 px-1.5 py-0.5 rounded" title="Score normalizzato relativo alla finestra temporale. Il raw score (assoluto) è visibile nel tooltip.">
            relativo
          </span>
        </div>
        <div className="flex items-center gap-3 text-[10px]">
          {isRelational && (
            <>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-400 inline-block"></span> Tu</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-400 inline-block"></span> Partner</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span> Combinato</span>
            </>
          )}
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-amber-500/30 border-2 border-amber-400 inline-block"></span> Top 3</span>
        </div>
      </div>

      {relationalDataMissing && (
        <div className="mb-2 px-3 py-1.5 rounded-lg bg-amber-900/20 border border-amber-500/20 text-[10px] text-amber-300/80">
          ⚠ Dati partner non disponibili — il grafico mostra lo score personale. Verifica che il profilo partner sia completo.
        </div>
      )}

      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#d4af37" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#d4af37" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="userGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#818cf8" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#818cf8" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
            <XAxis
              dataKey="label"
              stroke="#64748b"
              fontSize={9}
              tickLine={false}
              axisLine={false}
              interval={tickInterval}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#64748b"
              fontSize={9}
              tickLine={false}
              axisLine={false}
              tickCount={5}
            />
            <RechartsTooltip content={<CustomTooltip />} />

            {/* Recharts ComposedChart requires direct children – React Fragments break child traversal */}
            {isRelational && (
              <Area type="monotone" dataKey="userScore" stroke="#818cf8" strokeWidth={1.5} fill="url(#userGradient)" dot={false} name="Tu" />
            )}
            {isRelational && (
              <Line type="monotone" dataKey="partnerScore" stroke="#fb7185" strokeWidth={1.5} dot={false} name="Partner" />
            )}
            {isRelational && (
              <Area type="monotone" dataKey="combinedScore" stroke="#d4af37" strokeWidth={2} fill="url(#scoreGradient)" dot={false} name="Combinato" />
            )}
            {!isRelational && (
              <Area type="monotone" dataKey="score" stroke="#d4af37" strokeWidth={2} fill="url(#scoreGradient)" dot={false} name="Score" />
            )}

            {/* Top 3 markers */}
            {result.topDates.map((td, idx) => {
              const dataIdx = chartData.findIndex(d => d.date === td.date);
              if (dataIdx === -1) return null;
              const scoreKey = isRelational ? 'combinedScore' : 'score';
              return (
                <ReferenceDot
                  key={td.date}
                  x={chartData[dataIdx].label}
                  y={chartData[dataIdx][scoreKey as keyof typeof chartData[0]] as number}
                  r={7}
                  fill="#d4af37"
                  stroke="#fff"
                  strokeWidth={2}
                  onClick={() => onDateClick?.(td)}
                  style={{ cursor: 'pointer' }}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

// ─── TOP DATES CARDS ─────────────────────────────────────────────────────────

const TopDatesCards: React.FC<{
  result: ElectionalResult | null;
  isRelational: boolean;
}> = ({ result, isRelational }) => {
  if (!result) return null;

  const medals = ['🥇', '🥈', '🥉'];
  const getScoreColor = (score: number) => {
    if (score >= 65) return 'text-emerald-400';
    if (score >= 40) return 'text-amber-400';
    return 'text-red-400';
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {result.topDates.map((td, idx) => {
        const dateObj = new Date(td.date + 'T12:00:00');
        const formatted = dateObj.toLocaleDateString('it-IT', {
          weekday: 'long', day: 'numeric', month: 'long',
        });

        return (
          <div
            key={td.date}
            className={`glass-panel p-4 rounded-xl border transition-all hover:-translate-y-0.5
              ${idx === 0
                ? 'border-amber-500/30 bg-amber-500/5 shadow-lg shadow-amber-500/10'
                : 'border-white/10 bg-cosmos-900/40'
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-lg">{medals[idx]}</span>
              <span className={`text-2xl font-bold font-mono ${getScoreColor(td.score)}`}>
                {td.score}
              </span>
            </div>
            <div className="text-xs font-bold text-slate-200 capitalize mb-1">{formatted}</div>

            {isRelational && (
              <div className="flex flex-wrap gap-2 text-[10px] mb-2">
                <span className="text-indigo-300">Tu: {td.userScore}</span>
                <span className="text-rose-300">Partner: {td.partnerScore}</span>
                {td.crossScore !== undefined && td.crossScore !== 0 && (
                  <span className={`${(td.crossScore ?? 0) > 0 ? 'text-purple-300' : 'text-orange-300'}`}>
                    Cross: {(td.crossScore ?? 0) > 0 ? '+' : ''}{td.crossScore}
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1 mt-2">
              {td.topFactors.slice(0, 2).map((f, i) => (
                <div key={i} className="text-[10px] text-slate-400 leading-tight flex items-start gap-1">
                  <span className="text-amber-500/50 mt-0.5 text-[8px]">●</span>
                  {f}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─── HELPER: Generate initial chat message ───────────────────────────────────

function generateTopDatesMessage(result: ElectionalResult): string {
  const scopeLabel = ELECTIONAL_SCOPES[result.config.scope] || result.config.scope;
  const actDef = ELECTIONAL_ACTIVITIES[result.config.scope]?.find(a => a.id === result.config.activity);
  const actLabel = actDef?.label || result.config.activity;
  const isRelational = result.config.mode === 'relational';

  let msg = `## Analisi Elettiva: ${scopeLabel} — ${actLabel}\n\n`;
  msg += `Ho analizzato **${result.dailyScores.length} giorni** per trovare i momenti più favorevoli.\n\n`;
  msg += `### Top 3 Date Consigliate\n\n`;

  const medals = ['🥇', '🥈', '🥉'];

  result.topDates.forEach((td, idx) => {
    const dateObj = new Date(td.date + 'T12:00:00');
    const formatted = dateObj.toLocaleDateString('it-IT', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });

    msg += `**${medals[idx]} ${formatted}** — Score: **${td.score}/100**\n`;

    if (isRelational) {
      msg += `> Tu: ${td.userScore}/100 | Partner: ${td.partnerScore}/100 | Combinato: ${td.combinedScore}/100\n`;
    }

    if (td.breakdown.length > 0) {
      msg += '\nFattori principali:\n';
      td.breakdown.slice(0, 3).forEach(b => {
        const sign = b.influence > 0 ? '✅' : '⚠️';
        msg += `- ${sign} ${b.description} (${b.influence > 0 ? '+' : ''}${b.influence.toFixed(1)})\n`;
      });
    }
    msg += '\n';
  });

  msg += `---\n\n`;
  msg += `Puoi chiedermi di approfondire qualsiasi data, confrontare le opzioni, o filtrare per criteri specifici.`;

  return msg;
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────

export const ElectionalPanel: React.FC<ElectionalPanelProps> = ({
  userProfile,
  partners,
  onSelectPartner,
  onUpgradeClick,
}) => {
  const [config, setConfig] = useState<Partial<ElectionalConfig>>({
    mode: 'personal',
    timeline: '30d',
  });
  const [result, setResult] = useState<ElectionalResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = () => {
    if (!userProfile) return;
    if (!config.mode || !config.scope || !config.activity || !config.timeline) return;

    setIsCalculating(true);
    setError(null);

    // Use requestAnimationFrame + setTimeout to let the UI update before blocking calc
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          // Find partner profile if relational
          let partnerProfileData: UserProfile | null = null;
          if (config.mode === 'relational' && config.partnerId) {
            const p = partners.find(pp => pp.id === config.partnerId);
            if (p) {
              partnerProfileData = {
                name: p.partner_name,
                birthDate: new Date(p.birth_date),
                birthLocation: { latitude: p.birth_latitude, longitude: p.birth_longitude },
                birthCityName: p.birth_city,
                partnerId: p.id,
              };
            }
          }

          const fullConfig: ElectionalConfig = {
            mode: config.mode!,
            scope: config.scope!,
            activity: config.activity!,
            timeline: config.timeline!,
            partnerId: config.partnerId || null,
            partnerName: config.partnerName || null,
          };

          const results = calculateElectionalResults(fullConfig, userProfile, partnerProfileData);
          setResult(results);
        } catch (e: any) {
          console.error('Electional calculation error:', e);
          setError('Errore nel calcolo. Riprova.');
        } finally {
          setIsCalculating(false);
        }
      }, 50);
    });
  };

  if (!userProfile) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center max-w-md p-8">
          <div className="w-20 h-20 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-500/20">
            <Calendar className="text-amber-400" size={40} />
          </div>
          <h3 className="text-2xl font-serif font-bold text-white mb-3">
            Configura il tuo profilo
          </h3>
          <p className="text-slate-400 mb-4 leading-relaxed text-sm">
            Per utilizzare l'Astrologia Elettiva, inserisci prima i tuoi dati di nascita nel profilo.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex justify-between items-end flex-shrink-0">
        <div>
          <h1 className="text-2xl md:text-3xl font-serif font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200">
            Electional Astrology
          </h1>
          <p className="text-xs text-slate-400 uppercase tracking-widest mt-1">
            Trova i giorni più favorevoli per le tue azioni
          </p>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-xl p-3 text-red-300 text-xs flex items-center gap-2 flex-shrink-0">
          <Info size={14} />
          {error}
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-4 overflow-hidden">
        {/* Left: Configurator */}
        <div className="xl:col-span-4 overflow-y-auto custom-scrollbar pr-1">
          <div className="flex flex-col gap-4">
            <ConfiguratorSection
              config={config}
              setConfig={setConfig}
              partners={partners}
              onAnalyze={handleAnalyze}
              isCalculating={isCalculating}
              hasResults={!!result}
            />

            {/* Top Dates Cards (below configurator on desktop) */}
            {result && (
              <TopDatesCards result={result} isRelational={config.mode === 'relational' && result.dailyScores.some(d => d.userScore !== undefined && d.partnerScore !== undefined)} />
            )}
          </div>
        </div>

        {/* Right: Chat + Chart */}
        <div className="xl:col-span-8 flex flex-col gap-4 overflow-hidden">
          {/* Chat */}
          <div className="flex-1 min-h-[300px] overflow-hidden">
            <ElectionalChat
              result={result}
              config={config}
              userProfile={userProfile}
              onUpgradeClick={onUpgradeClick}
            />
          </div>

          {/* Chart */}
          <div className="flex-shrink-0">
            <FavorabilityChart
              result={result}
              config={config}
              onDateClick={(day) => {
                // Could scroll to or highlight the date in the chat
                console.log('Clicked date:', day.date);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

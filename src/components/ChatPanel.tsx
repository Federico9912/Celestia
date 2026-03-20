import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Send, Sparkles, User, Bot, Lock, Zap, Loader2, MessageSquare, Plus, History, Calendar } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { AstrologyData, ChartMode, UserProfile } from '../types';
import { chatWithAstrologer, ChatMessage, getSymbolicReasoning } from '../services/geminiService';
import { useMessageTracking } from '../hooks/useMessageTracking';
import { useChatPersistence } from '../hooks/useChatPersistence';
import { useAuth } from '../contexts/AuthContext';

interface ChatPanelProps {
  astroData: AstrologyData | null;
  secondaryData?: AstrologyData | null;
  mode: ChartMode;
  userName?: string;
  partnerName?: string;
  partnerId?: string;
  currentPartner?: UserProfile | null;
  onShowAuth?: () => void;
  sessionId?: string | null;
  onUpgradeClick?: () => void;
  onSessionReset?: () => void;
}

const MAX_MESSAGE_LENGTH = 2000;

const SUGGESTED_QUESTIONS: Record<string, string[]> = {
  daily: [
    "What energies are active today?",
    "How can I best use today's transits?",
    "What should I be aware of?",
    "What's the Moon's influence today?"
  ],
  natal: [
    "What are my core strengths?",
    "How does this placement manifest?",
    "What's my life purpose?",
    "What are my natural talents?"
  ],
  transit: [
    "How long will this influence last?",
    "What does this transit mean for me?",
    "How can I work with this energy?",
    "When will this aspect peak?"
  ],
  synastry: [
    "What attracts us to each other?",
    "Where might conflicts arise?",
    "What can we learn together?",
    "How do we complement each other?"
  ],
  moon: [
    "How does this Moon phase affect me?",
    "What should I focus on now?",
    "How can I align with lunar energy?",
    "What's the emotional theme today?"
  ]
};

export const ChatPanel: React.FC<ChatPanelProps> = ({
    astroData,
    secondaryData,
    mode,
    userName,
    partnerName,
    partnerId,
    currentPartner,
    onShowAuth,
    sessionId: externalSessionId,
    onUpgradeClick,
    onSessionReset
}) => {
  const { isAuthenticated, isPremium } = useAuth();
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Symbolic Reasoning State
  const [expandedExplanations, setExpandedExplanations] = useState<Set<number>>(new Set());
  const [explanations, setExplanations] = useState<Record<number, string>>({});
  const [loadingExplanations, setLoadingExplanations] = useState<Set<number>>(new Set());

  // Determine effective partner ID
  const effectivePartnerId = useMemo(() => {
      return partnerId || currentPartner?.partnerId || null;
  }, [partnerId, currentPartner]);

  // Tracking Hook (Limits)
  const {
    messagesRemaining,
    isLimitReached,
    syncFromServer,
  } = useMessageTracking();

  // Persistence Hook (READ-ONLY — no more saveMessage)
  const {
    messages,
    setMessages,
    loading: historyLoading,
    sessionIdRef,
    updateSessionId,
  } = useChatPersistence(
      mode,
      externalSessionId,
      undefined,
      effectivePartnerId
  );

  // Handle Initial Greeting (Only if history is empty)
  useEffect(() => {
    if (historyLoading) return;

    if (messages.length === 0) {
        let msg = '';
        if (mode === 'natal') {
            msg = `I am reading the natal chart of ${userName || 'the soul'}. Ask me about your path.`;
        } else if (mode === 'transit') {
            msg = `I am analyzing the transits for ${userName || 'you'}. Ask me how the current planets are impacting your chart today.`;
        } else if (mode === 'synastry') {
            msg = `I have aligned the charts of ${userName || 'Person A'} and ${partnerName || 'Person B'}. Ask me about the compatibility and dynamics between you.`;
        } else {
            msg = 'Greetings. I am aligned with the current celestial movements. Ask me about the energies of the moment.';
        }

        // UI-only greeting — NOT saved to DB until the user sends a message
        setMessages([{ role: 'model', text: msg }]);
    }
  }, [mode, userName, partnerName, historyLoading, messages.length, setMessages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, historyLoading, expandedExplanations]);

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 88)}px`;
    }
  }, [input]);

  const handleSend = async () => {
    if (!input.trim() || !astroData) return;

    if (isLimitReached) {
        onUpgradeClick?.();
        return;
    }

    const userMsg = input.trim();
    setInput('');
    setIsProcessing(true);

    // Generate a client-side idempotency key
    const clientMessageId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    // 1. Optimistic UI Update
    const newHistory: ChatMessage[] = [...messages, { role: 'user', text: userMsg }];
    setMessages(newHistory);

    // Build the greeting to prepend if this is the first user message
    // so the edge function can save it as part of the conversation context
    const greetingText = (messages.length === 1 && messages[0].role === 'model')
      ? messages[0].text
      : undefined;

    try {
        // 2. Call edge function — it handles ALL DB writes (single writer)
        const result = await chatWithAstrologer(
            greetingText
              ? `[GREETING_CONTEXT]\n${greetingText}\n[/GREETING_CONTEXT]\n${userMsg}`
              : userMsg,
            messages,
            astroData,
            mode,
            userName,
            secondaryData,
            partnerName,
            effectivePartnerId,
            sessionIdRef.current,   // pass current session ID
            clientMessageId         // idempotency key
        );

        // 3. Update session ID from response (edge function may have created a new session)
        if (result.sessionId) {
          updateSessionId(result.sessionId);
        }

        // 4. Update UI with AI response
        setMessages(prev => [...prev, { role: 'model', text: result.reply }]);

        // 5. Sync quota from server
        await syncFromServer();
    } catch (e) {
        const errorMsg = "I cannot read the stars right now.";
        setMessages(prev => [...prev, { role: 'model', text: errorMsg }]);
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

  const suggestions = SUGGESTED_QUESTIONS[mode] || SUGGESTED_QUESTIONS.daily;

  const handleSuggestionClick = (question: string) => {
    setInput(question);
    inputRef.current?.focus();
  };

  // Explanation Logic
  const handleExplain = async (index: number, text: string) => {
    setExpandedExplanations(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });

    if (explanations[index] || loadingExplanations.has(index)) return;

    setLoadingExplanations(prev => new Set(prev).add(index));

    try {
      const reason = await getSymbolicReasoning(text);
      setExplanations(prev => ({ ...prev, [index]: reason }));
    } catch (err) {
      console.error("Failed to load explanation", err);
    } finally {
      setLoadingExplanations(prev => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  };

  return (
    <div className="glass-panel rounded-2xl flex flex-col h-full overflow-hidden relative border border-indigo-500/20 shadow-2xl">
      {/* Header */}
      <div className="p-4 border-b border-white/5 bg-cosmos-900/50 backdrop-blur-md flex items-center justify-between flex-shrink-0 relative z-20">
        <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                <Sparkles size={16} className="text-white" />
            </div>
            <div>
                <h3 className="text-sm font-serif font-bold text-indigo-100">Cosmic Chat</h3>
                <p className="text-[10px] text-indigo-300/60 uppercase tracking-widest">
                    {mode === 'natal' ? 'Natal Interpreter' : mode === 'transit' ? 'Transit Analyzer' : mode === 'synastry' ? 'Synastry Reader' : 'Daily Astrologer'}
                </p>
            </div>
        </div>

        <div className="flex items-center gap-2">
            {/* Today Button */}
            {externalSessionId !== undefined && externalSessionId !== null && (
              <button
                onClick={() => { onSessionReset?.(); }}
                className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30
                           border border-indigo-500/30 text-indigo-300 text-xs font-medium
                           transition-colors flex items-center gap-1.5"
                title="Return to today's chat"
              >
                <Calendar size={14} />
                <span className="hidden sm:inline">Today</span>
              </button>
            )}

            {/* Messages Remaining Counter */}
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

      {!isAuthenticated ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center relative z-10 bg-slate-900/40">
            <div className="max-w-md animate-in zoom-in-95 duration-300">
                <div className="w-20 h-20 bg-cosmos-gold/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-cosmos-gold/20 shadow-[0_0_30px_rgba(212,175,55,0.1)]">
                    <MessageSquare className="text-cosmos-gold" size={40} />
                </div>
                <h3 className="text-2xl font-serif font-bold text-white mb-3">
                    Sign In to Chat with Celestia
                </h3>
                <p className="text-slate-400 mb-8 leading-relaxed text-sm">
                    Get personalized astrological guidance powered by AI. Create your free account to start chatting about your charts, transits, and daily energies.
                </p>
                <button
                    onClick={() => onShowAuth?.()}
                    className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold transition-all shadow-lg hover:shadow-amber-500/25 flex items-center justify-center gap-2 mx-auto"
                >
                    <User size={18} />
                    Create Free Account
                </button>
            </div>
        </div>
      ) : (
        <>
            {/* Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-slate-900/20 relative">
                {historyLoading ? (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <Loader2 className="animate-spin text-indigo-400" size={24} />
                    </div>
                ) : (
                    <>
                        {messages.map((msg, idx) => (
                        <div key={idx} className={`flex flex-col gap-1 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                            <div className={`flex gap-3 max-w-[90%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                                <div className={`
                                w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center shadow-md
                                ${msg.role === 'user' ? 'bg-slate-700 text-slate-300' : 'bg-indigo-900/80 text-indigo-300 border border-indigo-500/30'}
                                `}>
                                {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                                </div>
                                <div className={`
                                rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-lg
                                ${msg.role === 'user'
                                    ? 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white rounded-tr-none'
                                    : 'bg-slate-800/90 text-slate-200 rounded-tl-none border border-white/5'}
                                `}>
                                {msg.role === 'model' ? (
                                    <ReactMarkdown
                                        className="prose prose-invert prose-sm max-w-none"
                                        components={{
                                            strong: ({children}) => <strong className="font-bold text-amber-300">{children}</strong>,
                                            em: ({children}) => <em className="italic text-slate-300">{children}</em>,
                                            p: ({children}) => <p className="mb-2 last:mb-0">{children}</p>,
                                            ul: ({children}) => <ul className="list-disc list-outside ml-4 mb-2 space-y-1">{children}</ul>,
                                            ol: ({children}) => <ol className="list-decimal list-outside ml-4 mb-2 space-y-1">{children}</ol>,
                                            li: ({children}) => <li className="pl-1 marker:text-indigo-400">{children}</li>,
                                            code: ({children, inline}: any) => (
                                                <code className={`${inline ? 'bg-slate-950/50 px-1.5 py-0.5 rounded' : 'block bg-slate-950/50 p-3 rounded-lg my-2 overflow-x-auto'} font-mono text-xs text-indigo-200 border border-white/5`}>
                                                    {children}
                                                </code>
                                            ),
                                            blockquote: ({children}) => (
                                                <blockquote className="border-l-2 border-indigo-500/50 pl-3 my-2 italic text-slate-400 bg-slate-900/30 py-1 rounded-r">
                                                    {children}
                                                </blockquote>
                                            )
                                        }}
                                    >
                                        {msg.text}
                                    </ReactMarkdown>
                                ) : (
                                    msg.text
                                )}
                                </div>
                            </div>

                            {/* Educational "Explain Why" Button (Only for AI messages) */}
                            {msg.role === 'model' && (
                                <div className="ml-11 max-w-[85%]">
                                    <button
                                        onClick={() => handleExplain(idx, msg.text)}
                                        className="text-[10px] text-amber-400/80 hover:text-amber-300 flex items-center gap-1 transition-colors hover:underline decoration-amber-500/30"
                                    >
                                        {expandedExplanations.has(idx) ? (
                                            <>🔍 Hide reasoning</>
                                        ) : (
                                            <>🔍 Show symbolic reasoning</>
                                        )}
                                    </button>

                                    {/* Expanded Explanation Panel */}
                                    {expandedExplanations.has(idx) && (
                                        <div className="mt-2 p-3 bg-amber-950/30 border border-amber-500/20 rounded-lg text-xs animate-in slide-in-from-top-2 duration-200">
                                            <div className="font-bold text-amber-400 mb-2 uppercase tracking-wide flex items-center gap-2">
                                                <Sparkles size={10} /> Astrological logic
                                            </div>
                                            <div className="text-slate-300 leading-relaxed font-serif">
                                                {loadingExplanations.has(idx) ? (
                                                    <div className="flex items-center gap-2 text-slate-500 italic">
                                                        <Loader2 size={12} className="animate-spin" /> Decoding symbols...
                                                    </div>
                                                ) : (
                                                    <ReactMarkdown
                                                        components={{
                                                            strong: ({children}) => <strong className="text-amber-200">{children}</strong>,
                                                            ul: ({children}) => <ul className="list-disc list-outside ml-4 space-y-1">{children}</ul>,
                                                            li: ({children}) => <li>{children}</li>
                                                        }}
                                                    >
                                                        {explanations[idx] || ""}
                                                    </ReactMarkdown>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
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

            {/* Input or Limit Overlay */}
            <div className="p-4 bg-cosmos-900/50 backdrop-blur-md border-t border-white/5 flex-shrink-0 relative z-10">
                {isLimitReached ? (
                <div
                    className="relative overflow-hidden rounded-xl border border-indigo-500/30 p-4 text-center bg-indigo-950/40 cursor-pointer hover:bg-indigo-900/30 transition-colors group"
                    onClick={() => onUpgradeClick?.()}
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-600/10 to-purple-600/10 animate-pulse group-hover:opacity-75"></div>
                    <Lock size={20} className="mx-auto text-indigo-300 mb-2" />
                    <h4 className="text-sm font-bold text-white mb-1">Monthly Limit Reached</h4>
                    <p className="text-xs text-indigo-200/70 mb-3">You've used your 20 free messages for this month.</p>
                    <button
                        className="text-xs bg-gradient-to-r from-indigo-500 to-purple-600 text-white px-4 py-2 rounded-lg font-bold hover:shadow-[0_0_15px_rgba(99,102,241,0.5)] transition-all flex items-center gap-2 mx-auto"
                    >
                        <Zap size={12} /> Unlock Unlimited
                    </button>
                    <span className="text-[10px] text-indigo-300/50 mt-2 block group-hover:text-indigo-300 transition-colors">Click to upgrade</span>
                </div>
                ) : (
                <div className="flex flex-col gap-3">
                    <div className="relative bg-slate-950/60 border border-slate-700/50 rounded-xl focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/20 transition-all shadow-inner">
                        <textarea
                            ref={inputRef}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            maxLength={MAX_MESSAGE_LENGTH}
                            placeholder="Ask about the stars..."
                            disabled={isProcessing || historyLoading}
                            rows={1}
                            className="w-full bg-transparent text-slate-200 text-sm pl-4 pr-12 py-3 focus:outline-none resize-none overflow-y-auto"
                            style={{
                                minHeight: '44px',
                                maxHeight: '120px'
                            }}
                        />
                        <button
                            onClick={handleSend}
                            disabled={!input.trim() || isProcessing || historyLoading || input.length > MAX_MESSAGE_LENGTH}
                            className="absolute right-2 bottom-2 p-2 rounded-lg text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Send size={18} />
                        </button>
                    </div>

                    <div className="flex justify-end px-1 -mt-1">
                        <span className={`text-[10px] font-mono ${input.length >= MAX_MESSAGE_LENGTH ? 'text-red-400 font-bold' : 'text-slate-600'}`}>
                            {input.length}/{MAX_MESSAGE_LENGTH}
                        </span>
                    </div>

                    {/* Suggestions */}
                    <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-1.5 text-[10px] text-indigo-300/50 uppercase tracking-widest font-bold pl-1">
                            <Sparkles size={10} /> Try asking:
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {suggestions.map((q, i) => (
                                <button
                                    key={i}
                                    onClick={() => handleSuggestionClick(q)}
                                    className="bg-slate-800/50 border border-white/10 px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all cursor-pointer text-left"
                                >
                                    {q}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                )}
            </div>
        </>
      )}
    </div>
  );
};

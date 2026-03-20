import React, { useState, useEffect } from 'react';
import { Loader2, ChevronUp, ChevronDown, PenTool, History as HistoryIcon, Save, Calendar, Sparkles, TrendingUp, X, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { UserProfile, Coordinates } from '../types';
import { calculateAstrologyData } from '../services/astronomyMath';

interface JournalPanelProps {
  userProfile: UserProfile | null;
  currentCoords: Coordinates;
  onUpgradeClick?: () => void;
}

interface JournalEntry {
  id: string;
  user_id: string;
  entry_date: string;
  entry_text: string;
  transit_snapshot: any;
  created_at: string;
}

const MAX_JOURNAL_LENGTH = 2000;

const KEYWORD_THEMES: Record<string, string[]> = {
  relationships: ['relationship', 'partner', 'love', 'romance', 'conflict', 'connection', 'spouse', 'dating', 'marriage'],
  energy: ['energy', 'tired', 'exhausted', 'energetic', 'motivated', 'fatigue', 'burnout', 'active', 'sleep'],
  work: ['work', 'job', 'career', 'project', 'deadline', 'professional', 'boss', 'colleague', 'business'],
  emotions: ['emotional', 'feeling', 'sad', 'happy', 'anxious', 'calm', 'stressed', 'angry', 'mood'],
  communication: ['talk', 'conversation', 'communication', 'message', 'discuss', 'email', 'call', 'voice'],
  clarity: ['clear', 'confused', 'understand', 'realize', 'insight', 'decision', 'brain', 'focus'],
  creativity: ['creative', 'art', 'write', 'music', 'inspiration', 'idea', 'make', 'build']
};

export const JournalPanel: React.FC<JournalPanelProps> = ({ userProfile, currentCoords, onUpgradeClick }) => {
  const { user, isPremium } = useAuth();
  
  // Helper for local date YYYY-MM-DD
  const getTodayLocal = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [entryText, setEntryText] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayLocal());
  const [history, setHistory] = useState<JournalEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [showPatternModal, setShowPatternModal] = useState(false);
  const [patternResults, setPatternResults] = useState<Record<string, [string, number][]> | null>(null);

  // Load history
  useEffect(() => {
    if (!user) return;
    
    const loadHistory = async () => {
      setLoadingHistory(true);
      const { data, error } = await supabase
        .from('journal_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('entry_date', { ascending: false });
        
      if (data) setHistory(data);
      if (error) console.error('Error loading journal:', error);
      setLoadingHistory(false);
    };
    
    loadHistory();
  }, [user]);

  // Check if entry exists for selected date when date changes, or load draft
  useEffect(() => {
    const existing = history.find(h => h.entry_date === selectedDate);
    
    if (selectedDate !== getTodayLocal()) {
      // For past dates: always show saved entry (no drafts for past)
      setEntryText(existing?.entry_text || '');
    } else {
      // For today: prioritize draft over saved entry
      const draft = localStorage.getItem('journal-draft');
      
      if (draft) {
        // Draft exists - user is actively editing, use draft
        setEntryText(draft);
      } else if (existing) {
        // No draft but entry exists - show saved entry
        setEntryText(existing.entry_text);
      } else {
        // Nothing saved, nothing drafted - empty
        setEntryText('');
      }
    }
  }, [selectedDate, history]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    setEntryText(text);
    
    // Auto-save draft to localStorage if working on today's entry
    if (selectedDate === getTodayLocal()) {
        if (text.trim()) {
            localStorage.setItem('journal-draft', text);
        } else {
            localStorage.removeItem('journal-draft');
        }
    }
  };

  const handleSave = async () => {
    if (!user || !entryText.trim()) return;
    if (entryText.length > MAX_JOURNAL_LENGTH) return;
    
    setSaving(true);

    try {
      // Calculate astrology snapshot for the selected date
      // We use noon time for the snapshot to be generally representative
      const dateObj = new Date(selectedDate + 'T12:00:00');
      const astroData = calculateAstrologyData(
        dateObj, 
        currentCoords.latitude, 
        currentCoords.longitude
      );

      // Create a simplified snapshot to store
      const snapshot = {
        planets: astroData.planets.reduce((acc, p) => ({
            ...acc,
            [p.name]: { sign: p.sign, house: p.house, degree: p.signDegree }
        }), {}),
        key_aspects: astroData.aspects.slice(0, 5).map(a => `${a.planet1} ${a.type} ${a.planet2}`)
      };

      const entryData = {
        user_id: user.id,
        entry_date: selectedDate,
        entry_text: entryText,
        transit_snapshot: snapshot
      };

      // Check if updating or inserting
      const existing = history.find(h => h.entry_date === selectedDate);
      
      let result;
      if (existing) {
        result = await supabase
          .from('journal_entries')
          .update({ entry_text: entryText, transit_snapshot: snapshot })
          .eq('id', existing.id)
          .select()
          .single();
      } else {
        result = await supabase
          .from('journal_entries')
          .insert(entryData)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      // Update local state
      if (existing) {
        setHistory(prev => prev.map(h => h.id === existing.id ? result.data : h));
      } else {
        setHistory(prev => [result.data, ...prev].sort((a, b) => new Date(b.entry_date).getTime() - new Date(a.entry_date).getTime()));
      }

      // Clear draft after successful save
      if (selectedDate === getTodayLocal()) {
          localStorage.removeItem('journal-draft');
      }
      
    } catch (error) {
      console.error('Error saving entry:', error);
      alert('Failed to save entry');
    } finally {
      setSaving(false);
    }
  };

  const analyzePatterns = () => {
    if (history.length < 10) return;

    const correlations: Record<string, Record<string, number>> = {};

    history.forEach(entry => {
        if (!entry.entry_text || !entry.transit_snapshot) return;

        const text = entry.entry_text.toLowerCase();
        const snapshot = entry.transit_snapshot;

        // Check each theme
        Object.entries(KEYWORD_THEMES).forEach(([theme, keywords]) => {
            const hasTheme = keywords.some(kw => text.includes(kw));
            
            if (hasTheme) {
                if (!correlations[theme]) correlations[theme] = {};
                
                // Record Moon House
                const moonHouse = snapshot.planets?.Moon?.house;
                if (moonHouse) {
                    const key = `Moon in ${moonHouse}th House`;
                    correlations[theme][key] = (correlations[theme][key] || 0) + 1;
                }

                // Record Moon Sign
                const moonSign = snapshot.planets?.Moon?.sign;
                if (moonSign) {
                    const key = `Moon in ${moonSign}`;
                    correlations[theme][key] = (correlations[theme][key] || 0) + 1;
                }

                // Record Aspects
                const aspects = snapshot.key_aspects || [];
                aspects.forEach((aspect: string) => {
                    correlations[theme][aspect] = (correlations[theme][aspect] || 0) + 1;
                });
            }
        });
    });

    // Filter: only patterns with 2+ occurrences
    const filtered: Record<string, [string, number][]> = {};
    
    Object.entries(correlations).forEach(([theme, transits]) => {
        const significant = Object.entries(transits)
            .filter(([_, count]) => count >= 2)
            .sort((a, b) => b[1] - a[1]); // Sort by count descending
        
        if (significant.length > 0) {
            filtered[theme] = significant;
        }
    });

    setPatternResults(filtered);
    setShowPatternModal(true);
};

const handlePatternClick = () => {
    if (!isPremium && onUpgradeClick) {
        onUpgradeClick();
    } else if (isPremium) {
        analyzePatterns();
    }
};

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto custom-scrollbar pr-2">
       {/* Editor Section */}
       <div className="glass-panel p-6 rounded-xl border border-white/10 bg-cosmos-900/40 flex-shrink-0">
           <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-4">
               <div>
                   <h2 className="text-xl font-serif font-bold text-white flex items-center gap-2">
                       <Sparkles className="text-amber-400" size={20} />
                       Cosmic Journal
                   </h2>
                   <p className="text-xs text-slate-400">Record your reflections aligned with the stars.</p>
               </div>
               
               <div className="flex items-center gap-2 bg-slate-900/50 p-1 rounded-lg border border-white/10">
                   <Calendar size={16} className="text-slate-400 ml-2" />
                   <input 
                       type="date" 
                       value={selectedDate}
                       onChange={(e) => setSelectedDate(e.target.value)}
                       className="bg-transparent border-none text-slate-200 text-sm focus:ring-0 cursor-pointer [color-scheme:dark]"
                   />
               </div>
           </div>

           <textarea
               value={entryText}
               onChange={handleTextChange}
               maxLength={MAX_JOURNAL_LENGTH}
               placeholder="How are the current transits manifesting for you today?..."
               className="w-full h-40 bg-slate-950/30 border border-slate-700/50 rounded-lg p-4 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 transition-all resize-none font-serif leading-relaxed"
           />

           <div className="flex justify-between items-center mt-3">
               <span className={`text-xs font-mono transition-colors ${
                    entryText.length >= MAX_JOURNAL_LENGTH ? 'text-red-400 font-bold' : 'text-slate-500'
                }`}>
                    {entryText.length} / {MAX_JOURNAL_LENGTH} chars
               </span>

               <button
                   onClick={handleSave}
                   disabled={saving || !entryText.trim() || entryText.length > MAX_JOURNAL_LENGTH}
                   className={`flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold rounded-lg hover:shadow-lg hover:shadow-amber-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        !entryText.trim() || entryText.length > MAX_JOURNAL_LENGTH
                        ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                        : ''
                   }`}
               >
                   {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                   Save Entry
               </button>
           </div>
       </div>

       {/* Progress Tracker Section */}
       <div className="glass-panel p-4 rounded-xl border border-white/5 flex flex-col md:flex-row items-center gap-6 relative overflow-hidden">
           <div className="absolute inset-0 bg-gradient-to-r from-amber-500/5 to-transparent pointer-events-none"></div>
           
           <div className="flex-1 w-full space-y-2">
               <div className="flex justify-between items-center">
                   <div className="flex items-center gap-2 text-cosmos-gold font-serif font-bold">
                       <TrendingUp size={16} /> Pattern Discovery
                   </div>
                   <div className="text-xs text-slate-400 font-mono">
                       {history.length}/10 Entries
                   </div>
               </div>
               
               <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                   <div 
                     className="h-full bg-gradient-to-r from-amber-600 to-orange-500 transition-all duration-1000 ease-out"
                     style={{ width: `${Math.min((history.length / 10) * 100, 100)}%` }}
                   ></div>
               </div>
           </div>
           
           <button
               onClick={handlePatternClick}
               disabled={history.length < 10}
               className={`
                   flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap
                   ${history.length >= 10 
                       ? 'bg-indigo-600 text-white hover:bg-indigo-500 hover:shadow-[0_0_15px_rgba(99,102,241,0.5)] transform hover:scale-105' 
                       : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'}
               `}
           >
               <Sparkles size={16} />
               {history.length >= 10 ? 'Discover Patterns' : `Write ${10 - history.length} more to unlock`}
           </button>
       </div>

       {/* History Section */}
       <div className="glass-panel rounded-2xl overflow-hidden border border-white/5 flex flex-col flex-1 min-h-[300px]">
          <div className="p-4 border-b border-white/5 bg-white/5 flex items-center gap-2 sticky top-0 backdrop-blur-md z-10">
              <HistoryIcon size={16} className="text-slate-400" />
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">Recent Entries</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
              {loadingHistory ? (
                  <div className="text-center p-8 text-slate-500 italic flex items-center justify-center gap-2">
                      <Loader2 className="animate-spin" size={16} /> Loading history...
                  </div>
              ) : history.length === 0 ? (
                  <div className="text-center p-8 text-slate-500 italic">No journal entries yet. Start writing above!</div>
              ) : (
                  history.map((entry) => {
                      const isExpanded = expandedEntryId === entry.id;
                      // Safe access to snapshots
                      const snapshot = entry.transit_snapshot || {};
                      const planets = snapshot.planets || {};
                      const aspects = Array.isArray(snapshot.aspects) ? snapshot.aspects : (snapshot.key_aspects || []);
                      
                      return (
                          <div 
                             key={entry.id} 
                             className={`rounded-xl border transition-all duration-300 overflow-hidden ${isExpanded ? 'bg-slate-800/40 border-amber-500/30' : 'bg-slate-900/30 border-white/5 hover:border-white/10'}`}
                          >
                              <div 
                                onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                                className="p-4 cursor-pointer flex justify-between items-start"
                              >
                                  <div>
                                      <div className="flex items-center gap-3 mb-1">
                                          <span className="text-cosmos-gold font-bold font-mono text-sm">
                                              {new Date(entry.entry_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                          </span>
                                          {aspects.length > 0 && (
                                              <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700">
                                                  {aspects.length} Aspects
                                              </span>
                                          )}
                                      </div>
                                      <p className={`text-sm text-slate-300 line-clamp-2 font-serif ${isExpanded ? 'hidden' : 'block'}`}>
                                          {entry.entry_text}
                                      </p>
                                  </div>
                                  <button className="text-slate-500 hover:text-white transition-colors">
                                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                  </button>
                              </div>

                              {isExpanded && (
                                  <div className="px-4 pb-4 animate-in slide-in-from-top-2 duration-200">
                                      {Object.keys(planets).length > 0 && (
                                        <div className="p-3 bg-black/20 rounded-lg mb-3 text-xs text-slate-400 font-mono border border-white/5">
                                            <div className="font-bold text-amber-500/80 mb-1 uppercase tracking-wider">Astrological Context</div>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                {Object.entries(planets).slice(0, 6).map(([planet, data]: [string, any]) => (
                                                    <div key={planet}>
                                                      {planet}: {data.sign} {data.house && `(${data.house}H)`}
                                                      {data.isRetrograde && <span className="text-red-400 ml-0.5" title="Retrogrado">℞</span>}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                      )}
                                      <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed font-serif">
                                          {entry.entry_text}
                                      </p>
                                      <div className="mt-4 pt-3 border-t border-white/5 flex justify-end">
                                          <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedDate(entry.entry_date);
                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                            }}
                                            className="text-xs flex items-center gap-1 text-amber-400 hover:text-amber-300"
                                          >
                                              <PenTool size={12} /> Edit this entry
                                          </button>
                                      </div>
                                  </div>
                              )}
                          </div>
                      );
                  })
              )}
          </div>
       </div>

       {/* Pattern Analysis Modal */}
       {showPatternModal && (
           <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
               <div className="w-full max-w-2xl bg-slate-900 border border-amber-500/20 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] relative animate-in zoom-in-95 duration-200">
                   <div className="p-6 border-b border-white/10 flex justify-between items-center bg-slate-950/50 rounded-t-2xl">
                       <div>
                           <h2 className="text-2xl font-serif text-cosmos-gold flex items-center gap-2">
                               <Search size={24} /> Your Personal Patterns
                           </h2>
                           <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">
                               Based on analysis of your last {history.length} entries
                           </p>
                       </div>
                       <button 
                         onClick={() => setShowPatternModal(false)}
                         className="p-2 text-slate-400 hover:text-white transition-colors"
                       >
                           <X size={24} />
                       </button>
                   </div>

                   <div className="overflow-y-auto custom-scrollbar p-6 space-y-6">
                       {!patternResults || Object.keys(patternResults).length === 0 ? (
                           <div className="text-center py-12 text-slate-500">
                               <Sparkles className="mx-auto mb-4 text-slate-700" size={48} />
                               <p className="text-lg font-serif mb-2">No strong patterns found yet.</p>
                               <p className="text-sm max-w-xs mx-auto">
                                   Keep writing about different themes (relationships, work, energy) to help us find astrological correlations!
                               </p>
                           </div>
                       ) : (
                           Object.entries(patternResults).map(([theme, correlations]) => (
                               <div key={theme} className="bg-slate-800/30 rounded-xl border border-white/5 overflow-hidden">
                                   <div className="p-3 bg-white/5 border-b border-white/5 flex items-center gap-2">
                                       <div className="w-2 h-2 rounded-full bg-amber-500"></div>
                                       <h3 className="text-sm font-bold uppercase tracking-wider text-amber-100">{theme}</h3>
                                   </div>
                                   <div className="p-4">
                                       <p className="text-sm text-slate-300 mb-3 font-serif">
                                           You wrote about <span className="text-white font-bold">{theme}</span> frequently when:
                                       </p>
                                       <div className="space-y-2">
                                           {correlations.map(([transit, count], idx) => (
                                               <div key={idx} className="flex items-center justify-between text-sm bg-slate-900/50 p-2 rounded-lg border border-white/5">
                                                   <span className="text-indigo-300 font-mono">{transit}</span>
                                                   <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700">
                                                       {count} times
                                                   </span>
                                               </div>
                                           ))}
                                       </div>
                                   </div>
                               </div>
                           ))
                       )}
                   </div>
                   
                   <div className="p-4 border-t border-white/10 bg-slate-950/50 rounded-b-2xl text-center">
                       <p className="text-[10px] text-slate-500 italic">
                           Patterns require at least 2 occurrences to be listed. 
                           The more you journal, the more accurate this becomes.
                       </p>
                   </div>
               </div>
           </div>
       )}
    </div>
  );
};
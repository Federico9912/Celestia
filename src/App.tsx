import React, { useEffect, useState, useMemo, useRef } from 'react';
import { calculateAstrologyData, calculateTransitAspects } from './services/astronomyMath';
import { AstrologyData, Coordinates, AspectType, UserProfile, ChartMode, PlanetName, PlanetAspect } from './types';
import { ZodiacWheel } from './components/ZodiacWheel';
import { InfoPanel } from './components/InfoPanel';
import { AspectsPanel } from './components/AspectsPanel';
import { MoonPanel } from './components/MoonPanel';
import { LunarCalendarPanel } from './components/LunarCalendarPanel';
import { ChatPanel } from './components/ChatPanel';
import { ProfileSetup } from './components/ProfileSetup';
import { SavedPartnersPanel } from './components/SavedPartnersPanel';
import { JournalPanel } from './components/JournalPanel';
import { DashboardPanel } from './components/DashboardPanel';
import { ElectionalPanel } from './components/ElectionalPanel';
import { AuthModal } from './components/auth/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { UpgradeModal } from './components/UpgradeModal';
import { ChatHistoryPanel, ChatSession } from './components/ChatHistoryPanel';
import { Star, Settings2, UserCircle, Layers, Users, Moon, Book, LayoutDashboard, LogIn, LogOut, History, X, Sun, Calendar } from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { usePartnerProfiles } from './hooks/usePartnerProfiles';
import { supabase, PartnerProfile as DBPartnerProfile } from './lib/supabase';

// Default to Greenwich if no geo
const DEFAULT_COORDS: Coordinates = { latitude: 51.48, longitude: 0.0 };

const WHEEL_DESCRIPTIONS: Record<string, string> = {
  daily: "Real-time sky positions. The Ascendant (left horizon) updates throughout the day as Earth rotates.",
  natal: "Your birth chart. Ascendant position is fixed from your exact birth time and location.",
  transit: "Inner wheel: Your natal chart (birth). Outer wheel: Current planetary positions (transits).",
  synastry: "Inner wheel: Your chart. Outer wheel: Partner's chart. Aspects between show relationship dynamics.",
  moon: "Current lunar positions and phase. Moon moves through zodiac in ~28 days.",
};

const StarField = () => {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
      {[...Array(50)].map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-white animate-twinkle"
          style={{
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            width: `${Math.random() * 2 + 1}px`,
            height: `${Math.random() * 2 + 1}px`,
            opacity: Math.random() * 0.7,
            animationDelay: `${Math.random() * 5}s`,
            animationDuration: `${Math.random() * 3 + 2}s`
          }}
        />
      ))}
    </div>
  );
};

export default function App() {
  const { user, profile, signOut, isAuthenticated, isPremium, loading: authLoading, updateProfile, refreshProfile } = useAuth();
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [currentCoords, setCurrentCoords] = useState<Coordinates>(DEFAULT_COORDS);
  
  // Data State
  const [primaryData, setPrimaryData] = useState<AstrologyData | null>(null);
  const [secondaryData, setSecondaryData] = useState<AstrologyData | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  // User Profile & Modes
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<UserProfile | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>('daily'); 
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [showPartnerSetup, setShowPartnerSetup] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [upgradeTrigger, setUpgradeTrigger] = useState<'manual' | 'message_limit' | 'premium_feature' | 'history_unlock'>('manual');

  // Chat Session State
  const [currentChatSessionId, setCurrentChatSessionId] = useState<string | null>(null);
  const ignoreNextSessionReset = useRef(false);

  // Aspect Control State
  const [orb, setOrb] = useState<number>(6.0);
  const [selectedAspects, setSelectedAspects] = useState<AspectType[]>([
    AspectType.Conjunction, AspectType.Opposition, AspectType.Square, AspectType.Trine, AspectType.Sextile
  ]);

  // Partners Hook
  const { partners, loading: partnersLoading, savePartner, deletePartner: deletePartnerDb } = usePartnerProfiles();

  // Initialize Clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Initialize Geolocation
  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCurrentCoords({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
        },
        (error) => {
          setGeoError("Location access denied. Using Greenwich.");
        }
      );
    } else {
      setGeoError("Geolocation not supported.");
    }
  }, []);

  // Clean OAuth hash from URL after successful auth
  useEffect(() => {
    if (isAuthenticated && window.location.hash.includes('access_token')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [isAuthenticated]);

  // Reset chat session when mode changes (optional, but good for context)
  useEffect(() => {
      // If we are restoring a session from history, we set this flag to prevent immediate reset
      if (ignoreNextSessionReset.current) {
          ignoreNextSessionReset.current = false;
          return;
      }
      
      // We don't force reset sessionId here because user might want to keep history context
      // but usually different modes imply different conversation contexts.
      // Let's reset to allow 'latest' logic to take over for the new mode unless specifically locked.
      setCurrentChatSessionId(null); // null means "New Chat" logic or "Latest" depending on implementation
      // Actually, ChatPanel/useChatPersistence treats 'undefined' as 'Latest' and 'null' as 'New Empty'.
      // When switching mode, we probably want 'Latest' for that mode if it exists.
      setCurrentChatSessionId(undefined as any); // Reset to default behavior
  }, [chartMode]);

  // Sync profile from AuthContext (single source of truth)
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setUserProfile(null);
      setShowProfileSetup(false);
      return;
    }

    if (!profile) {
      setUserProfile(null);
      setShowProfileSetup(true);
      return;
    }

    if (profile.birth_date && profile.birth_latitude && profile.birth_longitude) {
      setUserProfile({
        name: profile.full_name || 'User',
        birthDate: new Date(profile.birth_date),
        birthLocation: {
          latitude: profile.birth_latitude,
          longitude: profile.birth_longitude
        },
        birthCityName: profile.birth_city || ''
      });
      setShowProfileSetup(false);
    } else {
      setUserProfile(null);
      setShowProfileSetup(true);
    }
  }, [user, profile, authLoading]);

  // Main Calculation Effect
  useEffect(() => {
    const aspectSettings = { orb, activeAspects: selectedAspects };
    
    // 1. Calculate Daily Data (Current Sky)
    const dailyData = calculateAstrologyData(currentTime, currentCoords.latitude, currentCoords.longitude, aspectSettings);

    if (['daily', 'moon', 'dashboard', 'journal', 'electional'].includes(chartMode)) {
        setPrimaryData(dailyData);
        setSecondaryData(null);
        return;
    }

    // 2. Calculate Natal Data (if profile exists)
    if (userProfile) {
        const natalData = calculateAstrologyData(userProfile.birthDate, userProfile.birthLocation.latitude, userProfile.birthLocation.longitude, aspectSettings);

        if (chartMode === 'natal') {
            setPrimaryData(natalData);
            setSecondaryData(null);
        } 
        else if (chartMode === 'transit') {
            // Bi-Wheel Mode: Primary is Natal, Secondary is Daily
            const crossAspects = calculateTransitAspects(natalData.planets, dailyData.planets, orb, selectedAspects);
            
            const secondaryWithAspects = {
                ...dailyData,
                aspects: crossAspects 
            };

            setPrimaryData(natalData);
            setSecondaryData(secondaryWithAspects);
        }
        else if (chartMode === 'synastry') {
            if (partnerProfile) {
                // Synastry Mode: Primary is User, Secondary is Partner
                const partnerData = calculateAstrologyData(partnerProfile.birthDate, partnerProfile.birthLocation.latitude, partnerProfile.birthLocation.longitude, aspectSettings);
                
                const crossAspects = calculateTransitAspects(natalData.planets, partnerData.planets, orb, selectedAspects);
                
                const secondaryWithAspects = {
                    ...partnerData,
                    aspects: crossAspects
                };

                setPrimaryData(natalData);
                setSecondaryData(secondaryWithAspects);
            } else {
                setPrimaryData(natalData);
                setSecondaryData(null);
            }
        }
    } else {
        setPrimaryData(dailyData);
        setSecondaryData(null);
    }

  }, [currentTime, currentCoords, orb, selectedAspects, chartMode, userProfile, partnerProfile]);

  const toggleAspect = (type: AspectType) => {
    if (selectedAspects.includes(type)) {
      setSelectedAspects(prev => prev.filter(t => t !== type));
    } else {
      setSelectedAspects(prev => [...prev, type]);
    }
  };

  const handleProfileSave = async (profile: UserProfile) => {
    const updates = {
      birth_date: profile.birthDate.toISOString(),
      birth_city: profile.birthCityName,
      birth_latitude: profile.birthLocation.latitude,
      birth_longitude: profile.birthLocation.longitude,
      full_name: profile.name
    }
    
    const { error } = await updateProfile(updates)
    
    if (error) {
      alert('Failed to save profile. Please try again.')
      return
    }
    
    await refreshProfile()
    setUserProfile(profile)
    setChartMode('natal')
    setShowProfileSetup(false)
  };

  const handlePartnerSave = async (profile: UserProfile, saveToDb?: boolean) => {
    let finalProfile = { ...profile };
    
    if (saveToDb && isAuthenticated) {
        const partnerId = await savePartner(profile);
        if (partnerId) {
            // Add partnerId to profile so it can be used for chat session
            finalProfile = { ...profile, partnerId };
            console.log('💬 New partner saved with ID:', partnerId);
        }
    }
    
    setPartnerProfile(finalProfile);
    setChartMode('synastry');
    setShowPartnerSetup(false);
    
    // Reset session ID to start fresh chat with new partner
    setCurrentChatSessionId(undefined as any);
    
    console.log('💬 Partner profile set, starting new chat session');
  };

  const handleSelectPartner = (partner: DBPartnerProfile) => {
      const profile: UserProfile = {
          name: partner.partner_name,
          birthDate: new Date(partner.birth_date),
          birthLocation: { latitude: partner.birth_latitude, longitude: partner.birth_longitude },
          birthCityName: partner.birth_city,
          partnerId: partner.id // Store DB partner ID
      };
      setPartnerProfile(profile);
      
      // Reset session ID to allow useChatPersistence to find/create correct session for this partner
      setCurrentChatSessionId(undefined as any);
      
      console.log('💬 Partner selected:', partner.partner_name, 'Partner ID:', partner.id);
      console.log('💬 Reset session ID to allow loading partner chat');
  };

  const handleAddPartner = () => {
      setShowPartnerSetup(true);
  };

  const deletePartner = async (id: string) => {
      await deletePartnerDb(id);
      if (partnerProfile?.name === partners.find(p => p.id === id)?.partner_name) {
          setPartnerProfile(null);
      }
  };

  const getLabels = () => {
      if (['daily', 'moon', 'dashboard', 'journal', 'electional'].includes(chartMode)) {
          return { primary: '', secondary: '' };
      }
      if (chartMode === 'synastry') {
          return {
              primary: userProfile?.name || 'Person A',
              secondary: partnerProfile?.name || 'Person B'
          };
      }
      return {
          primary: 'Natal (Inner)',
          secondary: 'Transit (Outer)'
      };
  };

  const labels = getLabels();

  const getMoonModeData = (data: AstrologyData): AstrologyData => {
      const allowedPlanets = [PlanetName.Sun, PlanetName.Moon, PlanetName.TrueNode, PlanetName.MeanNode];
      const filteredPlanets = data.planets.filter(p => allowedPlanets.includes(p.name));
      const filteredAspects = data.aspects.filter(a => allowedPlanets.includes(a.planet1) && allowedPlanets.includes(a.planet2));
      return { ...data, planets: filteredPlanets, aspects: filteredAspects };
  };

  const activeData = (chartMode === 'moon' && primaryData) ? getMoonModeData(primaryData) : primaryData;

  const handleUpgradeClick = (trigger: 'manual' | 'message_limit' | 'premium_feature' | 'history_unlock' = 'manual') => {
      setUpgradeTrigger(trigger);
      setShowUpgrade(true);
  };

  const handleSelectSession = async (session: ChatSession | null) => {
      if (!session) {
          // New chat logic
          setCurrentChatSessionId(null);
          return;
      }

      // Indicate to the useEffect that we are manually managing the mode transition for this restoration
      ignoreNextSessionReset.current = true;

      // 1. Switch Mode
      setChartMode(session.chart_mode as ChartMode);

      // 2. Handle Synastry Partner Logic
      if (session.chart_mode === 'synastry' && session.partner_id) {
          try {
              const { data: partnerData } = await supabase
                  .from('partner_profiles')
                  .select('*')
                  .eq('id', session.partner_id)
                  .single();
              
              if (partnerData) {
                  const profile: UserProfile = {
                      name: partnerData.partner_name,
                      birthDate: new Date(partnerData.birth_date),
                      birthLocation: {
                          latitude: partnerData.birth_latitude,
                          longitude: partnerData.birth_longitude
                      },
                      birthCityName: partnerData.birth_city,
                      partnerId: partnerData.id
                  };
                  setPartnerProfile(profile);
              } else {
                  console.warn("Partner profile not found for this session.");
                  // Fallback: don't set a partner (user will see blank chart) or handle error UI
              }
          } catch (e) {
              console.error("Error fetching partner for session:", e);
          }
      } else if (session.chart_mode !== 'synastry') {
          // If switching away from synastry (e.g. to natal), clear the partner profile
          setPartnerProfile(null);
      }

      // 3. Set Session ID to load messages
      setCurrentChatSessionId(session.id);
  };

  if (!activeData || authLoading) return (
    <div className="min-h-screen bg-cosmos-950 flex flex-col items-center justify-center text-cosmos-gold">
      <div className="animate-spin-slow text-4xl mb-4">✵</div>
      <p className="font-serif tracking-widest animate-pulse">Consulting the Ephemeris...</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-cosmos-950 text-slate-200 relative selection:bg-cosmos-gold selection:text-cosmos-950 font-sans">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_120%,#1e1b4b,transparent_70%)] opacity-60 z-0"></div>
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_-20%,#0f172a,transparent_60%)] opacity-80 z-0"></div>
      <StarField />
      
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 px-6 py-4 flex flex-col md:flex-row justify-between items-center bg-cosmos-950/10 backdrop-blur-sm border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cosmos-gold to-amber-600 flex items-center justify-center shadow-[0_0_15px_rgba(251,191,36,0.3)]">
            <Star className="text-cosmos-950 fill-cosmos-950" size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-serif font-bold tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-100 to-amber-400">CELESTIA</h1>
          </div>
        </div>
        
        <div className="flex gap-4 mt-4 md:mt-0 items-center">
          {isAuthenticated ? (
              <div className="flex bg-cosmos-900/50 rounded-full p-1 border border-white/10 overflow-x-auto max-w-[calc(100vw-120px)] sm:max-w-none no-scrollbar">
                  {[
                      { id: 'daily', icon: Star, label: 'DAILY', premium: false },
                      { id: 'moon', icon: Moon, label: 'MOON', premium: false },
                      { id: 'natal', icon: UserCircle, label: 'NATAL', premium: false },
                      { id: 'transit', icon: Layers, label: 'TRANSIT', premium: false },
                      { id: 'synastry', icon: Users, label: 'SYNASTRY', premium: false },
                      { id: 'journal', icon: Book, label: 'JOURNAL', premium: false },
                      { id: 'dashboard', icon: LayoutDashboard, label: 'DASH', premium: false },
                      { id: 'electional', icon: Calendar, label: 'ELECTIONAL', premium: true },
                  ].map(m => (
                      <button
                        key={m.id}
                        onClick={() => {
                          if (m.premium && !isPremium) {
                            handleUpgradeClick('premium_feature');
                            return;
                          }
                          setChartMode(m.id as ChartMode);
                        }}
                        className={`px-3 py-1.5 rounded-full text-[10px] font-bold transition-all flex items-center gap-1 whitespace-nowrap ${chartMode === m.id ? 'bg-indigo-600 text-white shadow-lg' : m.premium && !isPremium ? 'text-amber-500/60 hover:text-amber-400' : 'text-slate-400 hover:text-white'}`}
                      >
                        <m.icon size={10} />
                        {m.label}
                        {m.premium && !isPremium && <span className="text-[8px] ml-0.5">✦</span>}
                      </button>
                  ))}
                  <button onClick={() => setShowChatHistory(true)} className="px-3 text-slate-500 hover:text-white border-l border-white/10 ml-1 flex items-center gap-1 text-[10px] font-bold" title="History">
                     <History size={12} />
                     <span className="hidden lg:inline">HISTORY</span>
                  </button>
                  <button onClick={() => setShowSettings(true)} className="px-3 text-slate-500 hover:text-white border-l border-white/10" title="Settings">
                     <Settings2 size={14} />
                  </button>
              </div>
          ) : (
              <div className="flex gap-2 items-center">
                 <button 
                    onClick={() => setChartMode(chartMode === 'moon' ? 'daily' : 'moon')}
                    className={`glass-panel px-4 py-2 rounded-full flex items-center gap-2 text-xs font-bold transition-colors ${chartMode === 'moon' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
                 >
                    {chartMode === 'moon' ? <Sun size={16} /> : <Moon size={16} />}
                    {chartMode === 'moon' ? 'DAILY' : 'MOON'}
                 </button>
                 
                 <div className="h-6 w-px bg-white/10" />
                 
                 <button 
                    onClick={() => setShowAuthModal(true)}
                    className="glass-panel px-4 py-2 rounded-full flex items-center gap-2 text-xs font-bold text-cosmos-gold border border-cosmos-gold/30 hover:bg-cosmos-gold/10 transition-all animate-pulse-subtle"
                 >
                    <UserCircle size={16} />
                    <span>NATAL CHART</span>
                 </button>
              </div>
          )}

          {isAuthenticated ? (
              <button onClick={async () => {
                  await signOut();
                  window.location.reload();
              }} className="glass-panel p-2 rounded-full text-slate-400 hover:text-red-400 transition-colors" title="Sign Out">
                  <LogOut size={16} />
              </button>
          ) : (
              <button onClick={() => setShowAuthModal(true)} className="glass-panel px-4 py-2 rounded-full text-xs font-bold text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/10 transition-colors flex items-center gap-2">
                  <LogIn size={14} /> Login
              </button>
          )}
        </div>
      </header>

      {/* Sidebars & Modals */}
      
      {/* Chat History Sidebar */}
      {showChatHistory && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-80 h-full bg-slate-900 border-l border-white/10 shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col relative">
                <button 
                    onClick={() => setShowChatHistory(false)} 
                    className="absolute top-2 right-2 p-2 text-slate-400 hover:text-white z-10"
                >
                    <X size={20} />
                </button>
                <div className="flex-1 h-full pt-8">
                    <ChatHistoryPanel 
                        currentSessionId={currentChatSessionId}
                        onSelectSession={handleSelectSession}
                        onUpgradeClick={() => {
                            setShowChatHistory(false);
                            handleUpgradeClick('history_unlock');
                        }}
                        onClose={() => setShowChatHistory(false)}
                    />
                </div>
            </div>
        </div>
      )}

      {showProfileSetup && (
          <ProfileSetup 
            onSave={handleProfileSave} 
            onCancel={() => setShowProfileSetup(false)}
            initialName={userProfile?.name}
          />
      )}

      {showPartnerSetup && (
          <ProfileSetup 
            onSave={handlePartnerSave} 
            onCancel={() => setShowPartnerSetup(false)}
            title="Synastry Partner"
            subtitle="Enter Partner Birth Details"
            buttonText="GENERATE SYNASTRY"
            initialName={partnerProfile?.name}
            enableSave={true}
          />
      )}

      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
      
      <SettingsModal 
        isOpen={showSettings} 
        onClose={() => setShowSettings(false)} 
        onEditProfile={() => {
            setShowSettings(false);
            setShowProfileSetup(true);
        }}
        onUpgrade={() => {
            setShowSettings(false);
            handleUpgradeClick('manual');
        }}
      />

      <UpgradeModal 
        isOpen={showUpgrade} 
        onClose={() => setShowUpgrade(false)}
        trigger={upgradeTrigger}
      />

      <main className="relative z-10 container mx-auto pt-24 pb-8 px-4 md:px-6 h-auto lg:h-[calc(100vh-20px)] lg:overflow-hidden">
        {chartMode === 'journal' ? (
            <div className="h-full overflow-hidden">
                <JournalPanel
                    userProfile={userProfile}
                    currentCoords={currentCoords}
                    onUpgradeClick={() => handleUpgradeClick('premium_feature')}
                />
            </div>
        ) : chartMode === 'dashboard' ? (
            <div className="h-full overflow-hidden max-w-6xl mx-auto">
                <DashboardPanel astroData={primaryData} userProfile={userProfile} />
            </div>
        ) : chartMode === 'electional' ? (
            <div className="h-full overflow-hidden max-w-7xl mx-auto">
                <ElectionalPanel
                    userProfile={userProfile}
                    partners={partners}
                    onSelectPartner={handleSelectPartner}
                    onUpgradeClick={() => handleUpgradeClick('premium_feature')}
                />
            </div>
        ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 h-full">
                
                <div className="xl:col-span-5 flex flex-col gap-4 overflow-y-auto custom-scrollbar pr-1">
                    <div className="glass-panel p-4 rounded-xl border border-indigo-500/10 bg-cosmos-900/40 backdrop-blur-md">
                        <div className="flex justify-between items-center mb-4">
                            <div className="flex items-center gap-2 text-cosmos-gold">
                                <Settings2 size={16} />
                                <h3 className="text-xs font-serif font-bold uppercase tracking-widest">Aspect Config</h3>
                            </div>
                            <span className="text-[10px] font-mono text-indigo-200 bg-indigo-900/50 px-2 py-0.5 rounded border border-indigo-500/20">
                                Orb: {orb}°
                            </span>
                        </div>
                        
                        <div className="mb-4 px-1">
                            <input 
                                type="range" 
                                min="0" 
                                max="12" 
                                step="0.5" 
                                value={orb} 
                                onChange={(e) => setOrb(parseFloat(e.target.value))}
                                className="w-full h-1.5 bg-slate-700/50 rounded-lg appearance-none cursor-pointer accent-[#d4af37] hover:accent-amber-400 transition-all"
                            />
                        </div>

                        <div className="flex flex-wrap gap-2 justify-between">
                            {Object.values(AspectType).map(type => (
                                <button
                                    key={type}
                                    onClick={() => toggleAspect(type)}
                                    className={`
                                        flex-1 text-[9px] px-2 py-1.5 rounded-full border transition-all duration-300 font-bold uppercase tracking-wide text-center
                                        ${selectedAspects.includes(type) 
                                            ? 'bg-cosmos-gold/10 border-cosmos-gold/50 text-cosmos-gold shadow-[0_0_10px_rgba(212,175,55,0.1)]' 
                                            : 'bg-slate-900/30 border-slate-700/50 text-slate-500 hover:border-slate-500 hover:text-slate-400'}
                                    `}
                                >
                                    {type}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 min-h-[400px] flex flex-col items-center justify-center relative">
                        <div className="absolute inset-0 bg-indigo-500/5 rounded-full blur-[80px] animate-pulse-slow pointer-events-none"></div>
                         {chartMode !== 'daily' && (
                             <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 bg-cosmos-gold/20 text-cosmos-gold border border-cosmos-gold/30 px-3 py-1 rounded-full text-xs font-bold font-serif tracking-widest uppercase shadow-lg backdrop-blur-md whitespace-nowrap">
                                 {chartMode === 'transit' ? `Transits: ${userProfile?.name}` : chartMode === 'synastry' ? 'Synastry' : chartMode === 'moon' ? 'Moon Station' : `Natal: ${userProfile?.name}`}
                             </div>
                         )}
                        
                        {!isAuthenticated && !['daily', 'moon'].includes(chartMode) && (
                          <div className="absolute inset-0 flex items-center justify-center bg-cosmos-900/80 backdrop-blur-sm z-20 rounded-2xl border border-white/5">
                            <div className="text-center max-w-md p-8 animate-in zoom-in-95 duration-300">
                              <div className="w-20 h-20 bg-cosmos-gold/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-cosmos-gold/20 shadow-[0_0_30px_rgba(212,175,55,0.1)]">
                                <UserCircle className="text-cosmos-gold" size={40} />
                              </div>
                              <h3 className="text-2xl font-serif font-bold text-white mb-3">
                                Create Your Natal Chart
                              </h3>
                              <p className="text-slate-400 mb-8 leading-relaxed">
                                Sign in to calculate your personal astrological chart based on your exact birth date, time, and location.
                              </p>
                              <button
                                onClick={() => setShowAuthModal(true)}
                                className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cosmos-gold to-amber-600 hover:from-amber-400 hover:to-orange-500 text-cosmos-950 font-bold transition-all shadow-lg hover:shadow-amber-500/25 flex items-center justify-center gap-2 mx-auto"
                              >
                                <LogIn size={18} />
                                Sign In to Continue
                              </button>
                            </div>
                          </div>
                        )}

                        <ZodiacWheel 
                            data={activeData} 
                            secondaryData={secondaryData}
                            width={500} 
                            height={500} 
                            labels={labels}
                        />
                        {WHEEL_DESCRIPTIONS[chartMode] && (
                            <div className="text-center mt-3 z-10">
                                <p className="text-xs text-slate-400 italic max-w-md mx-auto px-4">
                                {WHEEL_DESCRIPTIONS[chartMode]}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="xl:col-span-3 flex flex-col gap-4 h-full overflow-hidden">
                    {chartMode === 'synastry' ? (
                        <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-4 pr-1">
                            <div className="flex-shrink-0 h-[320px]">
                                <InfoPanel 
                                    planets={primaryData?.planets || activeData.planets} 
                                    secondaryPlanets={secondaryData?.planets}
                                    labels={labels}
                                />
                            </div>
                            <div className="flex-shrink-0 h-[320px]">
                                <AspectsPanel 
                                    aspects={secondaryData ? secondaryData.aspects : activeData.aspects} 
                                    isBiWheel={!!secondaryData}
                                    labels={labels}
                                />
                            </div>
                            <div className="flex-shrink-0 h-[320px]">
                                <SavedPartnersPanel 
                                    partners={partners}
                                    onSelect={handleSelectPartner}
                                    onDelete={deletePartner}
                                    onAdd={handleAddPartner}
                                    currentPartnerId={partnerProfile?.partnerId}
                                    loading={partnersLoading}
                                />
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="flex-1 min-h-0 overflow-hidden">
                                {chartMode === 'moon' ? (
                                    <MoonPanel planets={activeData.planets} />
                                ) : (
                                    <InfoPanel 
                                        planets={primaryData?.planets || activeData.planets} 
                                        secondaryPlanets={secondaryData?.planets}
                                        labels={labels}
                                    />
                                )}
                            </div>
                            <div className="flex-1 min-h-0 overflow-hidden">
                                {chartMode === 'moon' ? (
                                    <LunarCalendarPanel currentDate={currentTime} />
                                ) : (
                                    <AspectsPanel 
                                        aspects={secondaryData ? secondaryData.aspects : activeData.aspects} 
                                        isBiWheel={!!secondaryData}
                                        labels={labels}
                                    />
                                )}
                            </div>
                        </>
                    )}
                </div>

                <div className="xl:col-span-4 h-[600px] xl:h-full flex flex-col overflow-hidden">
                    <ChatPanel 
                        astroData={activeData} 
                        secondaryData={secondaryData}
                        mode={chartMode} 
                        userName={userProfile?.name}
                        partnerName={partnerProfile?.name}
                        currentPartner={partnerProfile}
                        onShowAuth={() => setShowAuthModal(true)}
                        sessionId={currentChatSessionId}
                        onUpgradeClick={() => handleUpgradeClick('message_limit')}
                        onSessionReset={() => setCurrentChatSessionId(undefined as any)}
                    />
                </div>

            </div>
        )}
      </main>
      
      <footer className="fixed bottom-1 w-full text-center text-[9px] text-slate-700 pointer-events-none z-0 font-mono">
        System: Placidus • Ephemeris: Approx (JPL) • Geocoding: OSM
      </footer>
    </div>
  );
}
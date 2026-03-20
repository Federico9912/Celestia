
import React, { useState, useMemo } from 'react';
import { Zap, MessageSquare, Heart, Cloud, Briefcase, Palette, Lock } from 'lucide-react';
import { 
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer,
  PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip
} from 'recharts';
import { calculateDashboardScores, AreaScore, DashboardScores } from '../services/transitScoring';
import { AstrologyData, UserProfile } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { UpgradeModal } from './UpgradeModal';

interface DashboardPanelProps {
  astroData: AstrologyData | null;
  userProfile: UserProfile | null;
}

// --- Helper Functions ---

const calculateOverallScore = (scores: DashboardScores): number => {
  const weights = {
    energy: 1.0,
    communication: 1.0,
    relationships: 1.2,
    emotions: 1.0,
    work: 1.1,
    creativity: 0.9
  };

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  const weightedSum = 
    scores.energy.score * weights.energy +
    scores.communication.score * weights.communication +
    scores.relationships.score * weights.relationships +
    scores.emotions.score * weights.emotions +
    scores.work.score * weights.work +
    scores.creativity.score * weights.creativity;

  return Math.round(weightedSum / totalWeight);
};

const getColor = (score: number) => {
    if (score < 40) return '#ef4444'; // red-500
    if (score > 65) return '#10b981'; // emerald-500
    return '#f59e0b'; // amber-500
};

const getScoreColorClass = (score: number) => {
    if (score < 40) return 'text-red-400';
    if (score > 65) return 'text-emerald-400';
    return 'text-amber-400';
};

const getNarrative = (area: string, score: number): string => {
  const level = score > 65 ? 'high' : score < 40 ? 'low' : 'mid';
  
  const narratives: Record<string, Record<string, string>> = {
    Energy: {
      high: "Your vitality is strong today. The Sun's favorable aspects energize your physical body and motivation. Great day for active pursuits.",
      mid: "Energy levels are moderate. Balance activity with rest. Pay attention to what drains you and conserve resources strategically.",
      low: "Take it easy today. Challenging planetary aspects suggest rest and recuperation are more beneficial than pushing forward."
    },
    Communication: {
      high: "Your mind is sharp and articulate. Mercury aligns to help you express complex ideas with ease. Perfect for negotiations or writing.",
      mid: "Communication flow is standard. Ensure you listen as much as you speak to avoid minor misunderstandings.",
      low: "Mercury is under pressure. Double-check emails and think twice before speaking to avoid unnecessary friction."
    },
    Relationships: {
      high: "Venus smiles on your connections. Harmony flows easily in partnerships, making this a beautiful time for romance or collaboration.",
      mid: "Relationships require balance. You may need to compromise to maintain harmony, but the ground is stable.",
      low: "Tension may arise in close bonds. Use this time to reflect on boundaries rather than forcing resolutions."
    },
    Emotions: {
      high: "You feel emotionally resilient and supported. The Moon's position brings inner peace and intuitive clarity.",
      mid: "Feelings are ebbing and flowing. Allow yourself space to process emotions without judgment.",
      low: "Emotional sensitivity is high. You might feel vulnerable; prioritize self-care and safe spaces."
    },
    Work: {
      high: "Productivity is peaked. Saturn and Mars provide the discipline and drive to conquer your to-do list.",
      mid: "Steady progress is possible. Focus on routine tasks and maintaining momentum rather than starting big new projects.",
      low: "Obstacles may appear in your path. Patience is key; don't force progress if the energy isn't there."
    },
    Creativity: {
      high: "Inspiration strikes! Neptune and Venus open the channel to your muse. Capture your ideas immediately.",
      mid: "Creative juices are present but may need structure. Work on refining existing concepts.",
      low: "Imagination might feel blocked. Step away from the problem; allow your subconscious to work in the background."
    }
  };

  return narratives[area]?.[level] || "The stars are in motion.";
};

// --- Sub-Components ---

const OverallScoreCard = ({ overallScore }: { overallScore: number }) => {
  const data = [
    { name: 'Score', value: overallScore },
    { name: 'Remaining', value: 100 - overallScore }
  ];

  return (
    <div className="glass-panel p-6 rounded-2xl h-full flex flex-col justify-center items-center relative overflow-hidden bg-cosmos-900/40 border border-white/5">
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>
      <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2 z-10">Overall Daily Score</h2>
      <div className="relative w-48 h-48 z-10">
        <ResponsiveContainer width="100%" height="100%">
            <PieChart>
                <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                startAngle={90}
                endAngle={-270}
                dataKey="value"
                stroke="none"
                >
                <Cell fill={getColor(overallScore)} />
                <Cell fill="rgba(255,255,255,0.05)" />
                </Pie>
            </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-5xl font-serif font-bold" style={{ color: getColor(overallScore) }}>
            {overallScore}
          </span>
          <span className="text-[10px] text-slate-500 uppercase tracking-wider mt-1">Daily Index</span>
        </div>
      </div>
      <p className="text-xs text-slate-500 text-center mt-2 italic z-10 max-w-[200px]">
        Aggregate cosmic influence based on your current transits.
      </p>
    </div>
  );
};

const CombinedBarChart = ({ scores }: { scores: DashboardScores }) => {
  const data = [
    { name: 'Energy', score: scores.energy.score },
    { name: 'Comm', score: scores.communication.score },
    { name: 'Love', score: scores.relationships.score },
    { name: 'Mood', score: scores.emotions.score },
    { name: 'Work', score: scores.work.score },
    { name: 'Creative', score: scores.creativity.score }
  ];

  return (
    <div className="glass-panel p-6 rounded-2xl bg-cosmos-900/40 border border-white/5 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-r from-transparent via-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
        <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Quick Comparison</h2>
        </div>
        <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} layout="vertical" margin={{ left: 0, right: 20, top: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} width={60} tickLine={false} axisLine={false} fontWeight={600} />
                <RechartsTooltip 
                    cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '12px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                />
                <Bar dataKey="score" radius={[0, 4, 4, 0]} barSize={16}>
                    {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getColor(entry.score)} />
                    ))}
                </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    </div>
  );
};

// Individual Card Component
const AreaCard = ({ data, icon: Icon, delay, isPremium, isLocked, onUnlock }: { data: AreaScore, icon: any, delay: number, isPremium: boolean, isLocked: boolean, onUnlock?: () => void }) => {
  const [showFactors, setShowFactors] = useState(false);
  
  const getBarColor = (score: number) => {
    if (score < 40) return 'bg-gradient-to-r from-red-600 to-orange-600';
    if (score > 65) return 'bg-gradient-to-r from-emerald-500 to-teal-500';
    return 'bg-gradient-to-r from-amber-500 to-yellow-500';
  };

  const interpretationText = {
      challenging: 'Challenging',
      neutral: 'Neutral',
      favorable: 'Favorable'
  };

  const getCardGlow = (interpretation: string) => {
    if (interpretation === 'favorable') return 'shadow-emerald-500/5 hover:shadow-emerald-500/10 border-emerald-500/20';
    if (interpretation === 'challenging') return 'shadow-red-500/5 hover:shadow-red-500/10 border-red-500/20';
    return 'shadow-amber-500/5 hover:shadow-amber-500/10 border-amber-500/20';
  };

  return (
    <div 
        className={`glass-panel p-5 rounded-2xl border bg-cosmos-900/40 transition-all duration-300 group hover:-translate-y-1 shadow-lg ${getCardGlow(data.interpretation)}`}
        style={{ animationDelay: `${delay}ms` }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg bg-slate-950/50 border border-white/5 ${getScoreColorClass(data.score)}`}>
              <Icon size={18} />
          </div>
          <span className="font-serif font-bold text-slate-200 tracking-wide">{data.area}</span>
        </div>
        <div className="text-right">
            <span className={`text-2xl font-bold font-mono ${getScoreColorClass(data.score)}`}>
            {data.score}
            </span>
            <span className="text-[10px] text-slate-500 block -mt-1 uppercase tracking-wider">/100</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full bg-slate-950/50 rounded-full h-1.5 mb-4 overflow-hidden border border-white/5">
        <div
          className={`h-full rounded-full ${getBarColor(data.score)} transition-all duration-1000 ease-out`}
          style={{ width: `${data.score}%` }}
        />
      </div>

      {/* Interpretation Label */}
      <div className="flex justify-between items-center mb-2">
          <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/5 ${getScoreColorClass(data.score)}`}>
            {interpretationText[data.interpretation]}
          </span>
          
          {!isLocked && (
            <button
                onClick={() => setShowFactors(!showFactors)}
                className="text-[10px] text-slate-400 hover:text-white transition-colors flex items-center gap-1 group/btn"
            >
                {showFactors ? 'Hide' : 'Analyze'}
                <span className={`block w-1 h-1 rounded-full ${getScoreColorClass(data.score)} opacity-50 group-hover/btn:opacity-100`}></span>
            </button>
          )}
      </div>

      {/* Factors / Locked State */}
      {isLocked ? (
          <div 
            onClick={onUnlock}
            className="mt-3 p-3 bg-slate-950/30 rounded-lg border border-white/5 flex items-center justify-center gap-2 text-xs text-slate-500 italic cursor-pointer hover:bg-slate-900/50 hover:text-cosmos-gold transition-colors"
          >
              <Lock size={12} /> Premium Insight
          </div>
      ) : (
          <div className={`overflow-hidden transition-all duration-300 ${showFactors ? 'max-h-32 opacity-100 mt-2' : 'max-h-0 opacity-0'}`}>
            <div className="p-3 bg-slate-950/30 rounded-lg border border-white/5 space-y-2">
                <p className="text-xs text-slate-300 leading-relaxed font-serif italic">
                    "{getNarrative(data.area, data.score)}"
                </p>
                <div className="h-px bg-white/5 w-full"></div>
                <ul className="space-y-1">
                    {data.primaryFactors.length > 0 ? (
                        data.primaryFactors.slice(0, 2).map((factor, idx) => (
                        <li key={idx} className="text-[10px] text-slate-500 flex items-start gap-1.5 leading-tight">
                            <span className="text-amber-500/50 mt-0.5 text-[8px]">●</span> 
                            {factor}
                        </li>
                        ))
                    ) : (
                        <li className="text-[10px] text-slate-500 italic">No major factors currently.</li>
                    )}
                </ul>
            </div>
          </div>
      )}
    </div>
  );
};

// --- Main Component ---

export const DashboardPanel: React.FC<DashboardPanelProps> = ({ astroData, userProfile }) => {
  const { isPremium } = useAuth();
  const [showUpgrade, setShowUpgrade] = useState(false);

  // Memoize calculation to prevent re-runs
  const scores = useMemo(() => astroData ? calculateDashboardScores(astroData) : null, [astroData]);
  const overallScore = useMemo(() => scores ? calculateOverallScore(scores) : 0, [scores]);
  
  if (!astroData || !scores) {
    return (
        <div className="flex items-center justify-center h-full text-cosmos-gold animate-pulse">
            Loading cosmic analytics...
        </div>
    );
  }

  // Prepare data for radar chart
  const radarData = [
    { area: 'Energy', value: scores.energy.score, fullMark: 100 },
    { area: 'Comm', value: scores.communication.score, fullMark: 100 },
    { area: 'Love', value: scores.relationships.score, fullMark: 100 },
    { area: 'Emotion', value: scores.emotions.score, fullMark: 100 },
    { area: 'Work', value: scores.work.score, fullMark: 100 },
    { area: 'Creative', value: scores.creativity.score, fullMark: 100 }
  ];

  return (
    <>
    <div className="h-full flex flex-col gap-6 overflow-y-auto custom-scrollbar pr-2 pb-8">
      {/* Header */}
      <div className="flex justify-between items-end flex-shrink-0">
        <div>
            <h1 className="text-3xl font-serif font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200">
                Transit Dashboard
            </h1>
            <p className="text-xs text-slate-400 uppercase tracking-widest mt-1">
                Cosmic Weather for {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
        </div>
        <div className="text-right hidden sm:block">
            <div className="text-xs text-slate-500">Last updated</div>
            <div className="text-xs text-slate-400 font-mono">{new Date().toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
            })}</div>
        </div>
      </div>

      {/* Top Row: Overall Score & Radar Chart */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 h-[280px]">
              <OverallScoreCard overallScore={overallScore} />
          </div>
          <div className="md:col-span-2 h-[280px]">
              <div className="glass-panel p-4 rounded-2xl relative overflow-hidden h-full flex flex-col justify-center bg-cosmos-900/40 border border-white/5">
                <div className="absolute top-0 right-0 w-40 h-40 bg-amber-500/5 rounded-full blur-3xl pointer-events-none"></div>
                <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                        <PolarGrid stroke="rgba(255,255,255,0.1)" />
                        <PolarAngleAxis 
                            dataKey="area" 
                            tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 700 }} 
                        />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 9 }} tickCount={5} axisLine={false} />
                        <Radar
                            name="Score"
                            dataKey="value"
                            stroke="#d4af37"
                            strokeWidth={2}
                            fill="#d4af37"
                            fillOpacity={0.25}
                            dot={{ fill: '#d4af37', r: 3, strokeWidth: 0 }}
                        />
                        <RechartsTooltip 
                            contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                            itemStyle={{ color: '#d4af37' }}
                        />
                        </RadarChart>
                    </ResponsiveContainer>
                </div>
              </div>
          </div>
      </div>

      {/* Combined Bar Chart */}
      <CombinedBarChart scores={scores} />

      {/* Individual Area Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
            { data: scores.energy, icon: Zap, delay: 0 },
            { data: scores.communication, icon: MessageSquare, delay: 100 },
            { data: scores.relationships, icon: Heart, delay: 200 },
            { data: scores.emotions, icon: Cloud, delay: 300 },
            { data: scores.work, icon: Briefcase, delay: 400 },
            { data: scores.creativity, icon: Palette, delay: 500 },
        ].map((item, index) => (
            <div key={index} className="relative group/card">
                <AreaCard
                    data={item.data}
                    icon={item.icon}
                    delay={item.delay}
                    isPremium={isPremium}
                    isLocked={!isPremium}
                    onUnlock={() => setShowUpgrade(true)}
                />
                
                {!isPremium && (
                    <div 
                        className="absolute inset-0 z-10 backdrop-blur-xl bg-black/75 rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all border border-cosmos-gold/20 hover:bg-black/80"
                        onClick={() => setShowUpgrade(true)}
                    >
                        <div className="p-3 bg-cosmos-gold/10 rounded-full border border-cosmos-gold/30 shadow-[0_0_15px_rgba(212,175,55,0.2)] group-hover/card:scale-110 transition-transform duration-300">
                            <Lock className="text-cosmos-gold" size={24} />
                        </div>
                        <div className="text-center">
                            <span className="text-white font-bold text-sm block tracking-wide">Unlock {item.data.area}</span>
                            <span className="text-slate-400 text-[10px] uppercase tracking-wider">Premium Insight</span>
                        </div>
                    </div>
                )}
            </div>
        ))}
      </div>
    </div>
    <UpgradeModal 
        isOpen={showUpgrade} 
        onClose={() => setShowUpgrade(false)}
        trigger="premium_feature"
    />
    </>
  );
};

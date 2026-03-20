
import React from 'react';
import { PlanetPosition, PlanetName } from '../types';

interface InfoPanelProps {
  planets: PlanetPosition[];
  secondaryPlanets?: PlanetPosition[] | null;
  labels?: { primary: string; secondary: string };
}

const PLANET_GRADIENTS: Record<PlanetName, string> = {
  [PlanetName.Sun]: 'from-yellow-400 to-orange-500',
  [PlanetName.Moon]: 'from-slate-100 to-slate-400',
  [PlanetName.Mercury]: 'from-gray-300 to-slate-400',
  [PlanetName.Venus]: 'from-pink-300 to-rose-400',
  [PlanetName.Mars]: 'from-red-400 to-red-600',
  [PlanetName.Jupiter]: 'from-orange-300 to-amber-500',
  [PlanetName.Saturn]: 'from-yellow-600 to-amber-700',
  [PlanetName.Uranus]: 'from-cyan-300 to-blue-400',
  [PlanetName.Neptune]: 'from-blue-400 to-indigo-500',
  [PlanetName.Pluto]: 'from-purple-400 to-violet-600',
  [PlanetName.MeanNode]: 'from-gray-400 to-slate-500',
  [PlanetName.TrueNode]: 'from-gray-500 to-slate-600',
  [PlanetName.Lilith]: 'from-slate-800 to-black',
  [PlanetName.Chiron]: 'from-teal-300 to-emerald-500'
};

const formatDegree = (dec: number) => {
  const d = Math.floor(dec);
  const m = Math.floor((dec - d) * 60);
  const s = Math.round(((dec - d) * 60 - m) * 60);
  return { d, m, s };
};

interface PlanetRowProps {
  planet: PlanetPosition;
  isSecondary?: boolean;
}

const PlanetRow: React.FC<PlanetRowProps> = ({ planet, isSecondary }) => {
    const { d, m, s } = formatDegree(planet.signDegree);
    const symbolChar = planet.name === PlanetName.MeanNode ? '☊' :
                       planet.name === PlanetName.TrueNode ? '☊' :
                       planet.name === PlanetName.Lilith ? '⚸' :
                       planet.name === PlanetName.Chiron ? '⚷' :
                       planet.name.charAt(0);

    return (
        <div className={`group relative p-3 rounded-xl border transition-all duration-300 ${isSecondary ? 'bg-indigo-950/20 border-indigo-900/50 hover:bg-indigo-900/30' : 'bg-slate-900/40 border-slate-800 hover:border-cosmos-gold/30 hover:bg-slate-800/60'}`}>
            <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
                {/* Planet Icon/Orb */}
                <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${PLANET_GRADIENTS[planet.name]} p-[1px] shadow-lg`}>
                    <div className="w-full h-full rounded-full bg-slate-950/80 flex items-center justify-center backdrop-blur-sm">
                    <span className={`text-lg bg-gradient-to-br ${PLANET_GRADIENTS[planet.name]} bg-clip-text text-transparent font-serif font-bold`}>
                        {symbolChar}
                    </span>
                    </div>
                </div>
                
                <div>
                <div className={`font-bold tracking-wide ${isSecondary ? 'text-indigo-200' : 'text-slate-100'}`}>{planet.name}</div>
                <div className="text-xs text-slate-500 flex items-center gap-1">
                    {!isSecondary && `House ${planet.house}`}
                    {planet.isRetrograde && <span className="text-red-400 ml-1">Rx</span>}
                </div>
                </div>
            </div>

            <div className="text-right">
                <div className={`font-serif text-lg tabular-nums ${isSecondary ? 'text-blue-300' : 'text-cosmos-gold'}`}>
                {d}° <span className="text-base text-slate-400">{m.toString().padStart(2, '0')}'</span> <span className="text-xs text-slate-600">{s.toString().padStart(2, '0')}''</span>
                </div>
                <div className="text-[10px] text-slate-400 uppercase tracking-[0.2em]">{planet.sign}</div>
            </div>
            </div>
            
            {/* Progress bar visual for degree in sign */}
            <div className="absolute bottom-0 left-3 right-3 h-[2px] bg-slate-800/50 rounded-full overflow-hidden">
                <div className={`h-full bg-gradient-to-r ${PLANET_GRADIENTS[planet.name]} opacity-50`} style={{ width: `${(planet.signDegree / 30) * 100}%` }}></div>
            </div>
        </div>
    );
}

export const InfoPanel: React.FC<InfoPanelProps> = ({ planets, secondaryPlanets, labels }) => {
  return (
    <div className="glass-panel rounded-2xl p-6 h-full flex flex-col relative overflow-hidden">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

      <div className="flex justify-between items-end mb-6 relative z-10 flex-shrink-0">
        <div>
           <h2 className="text-2xl font-serif text-transparent bg-clip-text bg-gradient-to-r from-cosmos-gold to-amber-100">Planetary Data</h2>
           <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">
               {secondaryPlanets ? 'Comparison Mode' : 'Real-time Ephemeris'}
           </p>
        </div>
      </div>

      <div className="overflow-y-auto flex-1 pr-2 custom-scrollbar relative z-10 space-y-3">
        {secondaryPlanets && (
            <div className="text-[10px] uppercase tracking-widest font-bold text-cosmos-gold border-b border-cosmos-gold/20 pb-1 mb-2 sticky top-0 bg-cosmos-900/90 backdrop-blur z-20">
                {labels?.primary || 'Natal (Inner)'}
            </div>
        )}
        
        {planets.map((planet) => (
            <PlanetRow key={`natal-${planet.name}`} planet={planet} />
        ))}

        {secondaryPlanets && (
            <>
                <div className="text-[10px] uppercase tracking-widest font-bold text-blue-400 border-b border-blue-400/20 pb-1 mb-2 mt-6 sticky top-0 bg-cosmos-900/90 backdrop-blur z-20">
                    {labels?.secondary || 'Transits (Outer)'}
                </div>
                {secondaryPlanets.map((planet) => (
                    <PlanetRow key={`transit-${planet.name}`} planet={planet} isSecondary />
                ))}
            </>
        )}
      </div>
    </div>
  );
};

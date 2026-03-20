
import React from 'react';
import { PlanetAspect, AspectType, PlanetName } from '../types';

interface AspectsPanelProps {
  aspects: PlanetAspect[];
  isBiWheel?: boolean;
  labels?: { primary: string; secondary: string };
}

const ASPECT_COLORS: Record<AspectType, string> = {
  [AspectType.Conjunction]: 'text-yellow-400',
  [AspectType.Opposition]: 'text-red-400',
  [AspectType.Square]: 'text-red-400',
  [AspectType.Trine]: 'text-blue-400',
  [AspectType.Sextile]: 'text-emerald-400'
};

const PLANET_ORDER = [
  PlanetName.Sun, PlanetName.Moon, PlanetName.Mercury, PlanetName.Venus, 
  PlanetName.Mars, PlanetName.Jupiter, PlanetName.Saturn, PlanetName.Uranus, 
  PlanetName.Neptune, PlanetName.Pluto, PlanetName.Chiron, PlanetName.Lilith,
  PlanetName.MeanNode, PlanetName.TrueNode
];

const formatOrb = (degrees: number): string => {
  const d = Math.floor(degrees);
  const m = Math.round((degrees - d) * 60);
  return `${d}°${m.toString().padStart(2, '0')}’`;
};

export const AspectsPanel: React.FC<AspectsPanelProps> = ({ aspects, isBiWheel, labels }) => {
  // Sort aspects based on standard astrological order
  const sortedAspects = [...aspects].sort((a, b) => {
    const p1IndexA = PLANET_ORDER.indexOf(a.planet1);
    const p1IndexB = PLANET_ORDER.indexOf(b.planet1);
    if (p1IndexA !== p1IndexB) return p1IndexA - p1IndexB;
    
    const p2IndexA = PLANET_ORDER.indexOf(a.planet2);
    const p2IndexB = PLANET_ORDER.indexOf(b.planet2);
    return p2IndexA - p2IndexB;
  });

  return (
    <div className="glass-panel rounded-2xl p-6 h-full flex flex-col relative overflow-hidden">
      <div className="flex justify-between items-end mb-4 relative z-10">
        <div>
           <h2 className="text-xl font-serif text-transparent bg-clip-text bg-gradient-to-r from-cosmos-gold to-amber-100">
               {isBiWheel ? (labels ? `${labels.primary} / ${labels.secondary} Aspects` : 'Transit Aspects') : 'Aspects'}
           </h2>
        </div>
      </div>

      <div className="overflow-y-auto flex-1 custom-scrollbar relative z-10 -mr-2 pr-2">
        <table className="w-full text-sm text-left border-collapse">
          <thead className="text-xs text-slate-500 uppercase tracking-wider font-mono sticky top-0 bg-cosmos-900/90 backdrop-blur-md z-20">
            <tr>
              <th className="pb-3 pt-1 font-medium">{isBiWheel ? (labels?.primary || 'Natal') : 'Planet'}</th>
              <th className="pb-3 pt-1 font-medium">Aspect</th>
              <th className="pb-3 pt-1 font-medium">{isBiWheel ? (labels?.secondary || 'Transit') : 'Planet'}</th>
              <th className="pb-3 pt-1 font-medium text-right">Orb</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {sortedAspects.map((aspect, idx) => (
              <tr key={idx} className="group hover:bg-white/5 transition-colors">
                <td className={`py-2.5 font-bold ${isBiWheel ? 'text-cosmos-gold' : 'text-slate-200'}`}>
                  {aspect.planet1}
                </td>
                <td className={`py-2.5 font-medium ${ASPECT_COLORS[aspect.type]}`}>
                  {aspect.type}
                </td>
                <td className={`py-2.5 ${isBiWheel ? 'text-blue-300' : 'text-slate-300'}`}>
                  {aspect.planet2}
                </td>
                <td className="py-2.5 text-right font-mono text-slate-400 group-hover:text-slate-200">
                  {formatOrb(aspect.orb)}
                </td>
              </tr>
            ))}
            {sortedAspects.length === 0 && (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-500 italic">
                  No major aspects currently active within orb.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

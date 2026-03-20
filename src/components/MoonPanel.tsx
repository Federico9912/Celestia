
import React, { useMemo } from 'react';
import { PlanetPosition, PlanetName } from '../types';
import { calculateMoonPhase } from '../services/astronomyMath';

interface MoonPanelProps {
  planets: PlanetPosition[];
}

export const MoonPanel: React.FC<MoonPanelProps> = ({ planets }) => {
  const moon = planets.find(p => p.name === PlanetName.Moon);
  const sun = planets.find(p => p.name === PlanetName.Sun);
  const trueNode = planets.find(p => p.name === PlanetName.TrueNode);
  
  const phaseData = useMemo(() => {
      if (!moon || !sun || !trueNode) return null;
      return calculateMoonPhase(sun.longitude, moon.longitude, trueNode.longitude);
  }, [moon, sun, trueNode]);

  if (!moon || !phaseData) return null;

  // Visual representation of phase using CSS gradient
  const getMoonGradient = (illumination: number, phaseAngle: number) => {
      // Very simplified visual approximation
      // Full Moon is white, New Moon is dark
      // We can use an SVG or complex gradient, but for now a simple lightness scaling
      const lightness = 10 + (illumination * 80);
      return `hsl(220, 20%, ${lightness}%)`;
  };

  return (
    <div className="glass-panel rounded-2xl p-6 h-full flex flex-col relative overflow-hidden border border-slate-700/50">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-slate-200/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

      <div className="flex justify-between items-start mb-6 relative z-10">
        <div>
           <h2 className="text-2xl font-serif text-slate-100">Lunar Station</h2>
           <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">
               Current Phase & Eclipse Watch
           </p>
        </div>
        <div className="text-right">
             <div className="text-3xl font-serif text-cosmos-gold font-bold">
                 {(phaseData.illumination * 100).toFixed(0)}%
             </div>
             <div className="text-[10px] uppercase text-slate-500 tracking-wide">Illuminated</div>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center gap-6 relative z-10">
          
          {/* Moon Graphic */}
          <div className="relative w-40 h-40 rounded-full shadow-[0_0_50px_rgba(255,255,255,0.1)] border border-slate-700/50 flex items-center justify-center overflow-hidden bg-slate-950">
               {/* Base Dark Moon */}
               <div className="absolute inset-0 bg-slate-900"></div>
               
               {/* Shadow Mask approximation for phase */}
               <div 
                 className="absolute inset-0 rounded-full transition-all duration-1000"
                 style={{
                     background: `radial-gradient(circle at ${phaseData.phaseAngle > 180 ? '30%' : '70%'} 50%, transparent 20%, #000 120%)`,
                     opacity: 1 - phaseData.illumination
                 }}
               ></div>

               {/* Lit part */}
               <div 
                className="absolute inset-0 rounded-full mix-blend-overlay"
                style={{ backgroundColor: getMoonGradient(phaseData.illumination, phaseData.phaseAngle) }}
               ></div>
               
               <div className="relative z-10 font-serif text-4xl text-white/90 drop-shadow-lg">
                   {phaseData.phaseName === 'New Moon' ? '🌑' : 
                    phaseData.phaseName === 'Full Moon' ? '🌕' : 
                    '🌖'} 
               </div>
          </div>

          <div className="text-center space-y-2">
              <h3 className="text-2xl font-serif text-slate-200">{phaseData.phaseName}</h3>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700 text-xs font-mono text-slate-300">
                  <span>Currently in</span>
                  <span className="text-cosmos-gold font-bold uppercase">{moon.sign}</span>
              </div>
          </div>
          
          {/* Eclipse Status Box */}
          <div className={`w-full p-4 rounded-xl border ${phaseData.isEclipsePossible ? 'bg-red-900/20 border-red-500/30' : 'bg-slate-900/40 border-slate-800'} mt-4 transition-colors`}>
               <div className="flex justify-between items-center mb-2">
                   <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Eclipse Status</span>
                   {phaseData.isEclipsePossible && (
                       <span className="animate-pulse flex h-2 w-2 rounded-full bg-red-500"></span>
                   )}
               </div>
               
               {phaseData.isEclipsePossible ? (
                   <div className="text-center py-2">
                       <div className="text-lg font-bold text-red-200 uppercase tracking-widest animate-pulse">
                           {phaseData.eclipseType} Eclipse Active
                       </div>
                       <p className="text-xs text-red-300/70 mt-1">
                           Sun/Moon alignment within orb of Nodes.
                       </p>
                   </div>
               ) : (
                   <div className="text-center py-2">
                       <div className="text-sm text-slate-400 font-mono">
                           No active eclipse alignment.
                       </div>
                       <div className="text-[10px] text-slate-600 mt-2">
                           Distance to Node: {phaseData.distanceToNode.toFixed(1)}°
                           <br/>
                           (Solar requires &lt;18.5°, Lunar &lt;12.5° at Syzygy)
                       </div>
                   </div>
               )}
          </div>

      </div>
    </div>
  );
};

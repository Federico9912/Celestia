
import React, { useEffect, useState } from 'react';
import { LunarEvent, calculateLunarPhases } from '../services/astronomyMath';
import { ZodiacSign } from '../types';

interface LunarCalendarPanelProps {
  currentDate: Date;
}

const ZODIAC_SYMBOLS: Record<ZodiacSign, string> = {
  [ZodiacSign.Aries]: '♈', [ZodiacSign.Taurus]: '♉', [ZodiacSign.Gemini]: '♊',
  [ZodiacSign.Cancer]: '♋', [ZodiacSign.Leo]: '♌', [ZodiacSign.Virgo]: '♍',
  [ZodiacSign.Libra]: '♎', [ZodiacSign.Scorpio]: '♏', [ZodiacSign.Sagittarius]: '♐',
  [ZodiacSign.Capricorn]: '♑', [ZodiacSign.Aquarius]: '♒', [ZodiacSign.Pisces]: '♓'
};

export const LunarCalendarPanel: React.FC<LunarCalendarPanelProps> = ({ currentDate }) => {
  const [events, setEvents] = useState<LunarEvent[]>([]);

  useEffect(() => {
    // Calculate phases for current month and next month to ensure we always show upcoming events
    const phases = calculateLunarPhases(currentDate, 2);
    setEvents(phases);
  }, [currentDate]);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Find the next upcoming event index to highlight it
  const now = new Date();
  const nextEventIdx = events.findIndex(e => e.date > now);

  return (
    <div className="glass-panel rounded-2xl p-6 h-full flex flex-col relative overflow-hidden">
      <div className="flex justify-between items-end mb-4 relative z-10">
        <div>
           <h2 className="text-xl font-serif text-transparent bg-clip-text bg-gradient-to-r from-cosmos-gold to-amber-100">
               Lunar Calendar
           </h2>
           <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">
               Upcoming New & Full Moons
           </p>
        </div>
      </div>

      <div className="overflow-y-auto flex-1 custom-scrollbar relative z-10 -mr-2 pr-2">
        <table className="w-full text-sm text-left border-collapse">
          <thead className="text-xs text-slate-500 uppercase tracking-wider font-mono sticky top-0 bg-cosmos-900/90 backdrop-blur-md z-20">
            <tr>
              <th className="pb-3 pt-1 font-medium">Event</th>
              <th className="pb-3 pt-1 font-medium text-center">Date</th>
              <th className="pb-3 pt-1 font-medium text-right">Sign</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/50">
            {events.map((evt, idx) => {
              const isNext = idx === nextEventIdx;
              const isPast = evt.date < now;
              
              return (
                <tr key={idx} className={`group transition-colors ${isNext ? 'bg-white/5' : ''} ${isPast ? 'opacity-50' : 'opacity-100'}`}>
                    <td className="py-3">
                        <div className="flex items-center gap-3">
                            <span className="text-xl leading-none">
                                {evt.type === 'New Moon' ? '🌑' : '🌕'}
                            </span>
                            <div className="flex flex-col">
                                <span className={`font-bold ${evt.type === 'New Moon' ? 'text-slate-300' : 'text-amber-100'}`}>
                                    {evt.type}
                                </span>
                                {evt.isEclipse && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-900/50 text-red-300 border border-red-800/50 w-fit mt-0.5 animate-pulse">
                                        {evt.eclipseType} Eclipse
                                    </span>
                                )}
                            </div>
                        </div>
                    </td>
                    <td className="py-3 text-center">
                        <div className={`font-mono ${isNext ? 'text-cosmos-gold font-bold' : 'text-slate-400'}`}>
                            {formatDate(evt.date)}
                        </div>
                        <div className="text-[10px] text-slate-600 font-mono">
                            {formatTime(evt.date)}
                        </div>
                    </td>
                    <td className="py-3 text-right">
                         <div className="flex items-center justify-end gap-2">
                             <span className="text-xs uppercase text-slate-500 font-bold tracking-wider">
                                 {evt.sign}
                             </span>
                             <span className={`text-lg font-serif ${isNext ? 'text-cosmos-gold' : 'text-slate-400'}`}>
                                 {ZODIAC_SYMBOLS[evt.sign]}
                             </span>
                         </div>
                         <div className="text-[10px] text-slate-600">
                             {Math.floor(evt.degree)}° {Math.round((evt.degree % 1) * 60)}'
                         </div>
                    </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

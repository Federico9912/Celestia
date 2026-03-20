
import React, { useState } from 'react';
import { UserProfile } from '../types';
import { searchCityCoordinates } from '../services/geocodingService';
import { MapPin, Search, Calendar, Clock, User, Check, X } from 'lucide-react';

interface ProfileSetupProps {
  onSave: (profile: UserProfile, saveToDb?: boolean) => void;
  onCancel: () => void;
  title?: string;
  subtitle?: string;
  buttonText?: string;
  initialName?: string;
  enableSave?: boolean;
}

export const ProfileSetup: React.FC<ProfileSetupProps> = ({ 
  onSave, 
  onCancel, 
  title = "Natal Chart", 
  subtitle = "Enter Birth Details", 
  buttonText = "GENERATE CHART",
  initialName = '',
  enableSave = false
}) => {
  const [name, setName] = useState(initialName);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [cityResult, setCityResult] = useState<{name: string, lat: number, lng: number} | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [saveToDb, setSaveToDb] = useState(true);

  const handleCitySearch = async () => {
    if (!cityQuery.trim()) return;
    setSearching(true);
    setError('');
    
    const result = await searchCityCoordinates(cityQuery);
    if (result) {
      setCityResult({
        name: result.name,
        lat: result.coords.latitude,
        lng: result.coords.longitude
      });
    } else {
      setError('City not found. Please try a different spelling.');
      setCityResult(null);
    }
    setSearching(false);
  };

  const handleSave = () => {
    if (!name || !date || !time || !cityResult) {
      setError('Please fill in all fields and verify the location.');
      return;
    }

    const birthDate = new Date(`${date}T${time}:00`);
    
    onSave({
      name,
      birthDate,
      birthLocation: { latitude: cityResult.lat, longitude: cityResult.lng },
      birthCityName: cityResult.name
    }, enableSave && saveToDb);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md glass-panel rounded-2xl p-8 relative animate-in zoom-in-95 duration-200 border border-cosmos-gold/20 shadow-2xl">
        <button onClick={onCancel} className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors">
          <X size={20} />
        </button>

        <h2 className="text-2xl font-serif text-cosmos-gold mb-1">{title}</h2>
        <p className="text-xs text-slate-400 mb-6 uppercase tracking-widest">{subtitle}</p>

        <div className="space-y-4">
          {/* Name */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Name</label>
            <div className="relative">
               <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
               <input 
                 type="text" 
                 value={name}
                 onChange={(e) => setName(e.target.value)}
                 className="w-full bg-slate-900/50 border border-slate-700 rounded-lg py-2.5 pl-10 pr-4 text-sm text-slate-200 focus:outline-none focus:border-cosmos-gold/50"
                 placeholder="Enter name"
               />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Date */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Date</label>
              <div className="relative">
                 <input 
                   type="date" 
                   value={date}
                   onChange={(e) => setDate(e.target.value)}
                   className="w-full bg-slate-900/50 border border-slate-700 rounded-lg py-2.5 pl-3 pr-2 text-sm text-slate-200 focus:outline-none focus:border-cosmos-gold/50 [color-scheme:dark]"
                 />
              </div>
            </div>
            
            {/* Time */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Time</label>
              <div className="relative">
                 <input 
                   type="time" 
                   value={time}
                   onChange={(e) => setTime(e.target.value)}
                   className="w-full bg-slate-900/50 border border-slate-700 rounded-lg py-2.5 pl-3 pr-2 text-sm text-slate-200 focus:outline-none focus:border-cosmos-gold/50 [color-scheme:dark]"
                 />
              </div>
            </div>
          </div>

          {/* Location */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Place of Birth</label>
            <div className="flex gap-2">
               <div className="relative flex-1">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                  <input 
                    type="text" 
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCitySearch()}
                    className="w-full bg-slate-900/50 border border-slate-700 rounded-lg py-2.5 pl-10 pr-4 text-sm text-slate-200 focus:outline-none focus:border-cosmos-gold/50"
                    placeholder="City name (e.g. Rome)"
                  />
               </div>
               <button 
                 onClick={handleCitySearch}
                 disabled={searching}
                 className="px-3 bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 rounded-lg hover:bg-indigo-600/40 transition-colors disabled:opacity-50"
               >
                 {searching ? <div className="animate-spin text-lg">✵</div> : <Search size={18} />}
               </button>
            </div>
            
            {cityResult && (
               <div className="mt-2 text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 p-2 rounded flex items-center gap-2">
                  <Check size={14} />
                  Found: {cityResult.name} ({cityResult.lat.toFixed(2)}, {cityResult.lng.toFixed(2)})
               </div>
            )}
          </div>
          
          {error && <div className="text-xs text-red-400 pt-2 text-center">{error}</div>}

          {enableSave && (
              <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer mt-2 mb-4 hover:text-slate-300 transition-colors bg-slate-900/30 p-2 rounded-lg border border-slate-800">
                  <input 
                     type="checkbox" 
                     checked={saveToDb}
                     onChange={(e) => setSaveToDb(e.target.checked)}
                     className="rounded border-slate-700 bg-slate-800 text-cosmos-gold focus:ring-cosmos-gold/50 accent-cosmos-gold"
                  />
                  Save this partner for future use
              </label>
          )}

          <button 
            onClick={handleSave}
            className="w-full mt-4 bg-gradient-to-r from-cosmos-gold to-amber-600 text-cosmos-950 font-bold py-3 rounded-lg hover:shadow-[0_0_15px_rgba(212,175,55,0.4)] transition-all font-serif tracking-wider"
          >
            {buttonText}
          </button>

        </div>
      </div>
    </div>
  );
};

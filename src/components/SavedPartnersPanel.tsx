
import React, { useState } from 'react';
import { Trash2, Plus, Calendar, MapPin, Users, Lock } from 'lucide-react';
import { PartnerProfile } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { UpgradeModal } from './UpgradeModal';

interface SavedPartnersPanelProps {
    partners: PartnerProfile[];
    onSelect: (partner: PartnerProfile) => void;
    onDelete: (id: string) => void;
    onAdd: () => void;
    currentPartnerId?: string;
    loading?: boolean;
}

export const SavedPartnersPanel: React.FC<SavedPartnersPanelProps> = ({
    partners,
    onSelect,
    onDelete,
    onAdd,
    currentPartnerId,
    loading
}) => {
    const { isPremium } = useAuth();
    const [showUpgrade, setShowUpgrade] = useState(false);

    const handleAddClick = () => {
        if (!isPremium && partners.length >= 1) {
            setShowUpgrade(true);
            return;
        }
        onAdd();
    };

    return (
        <>
        <div className="glass-panel rounded-2xl p-6 h-full flex flex-col relative overflow-hidden border border-pink-500/20">
             <div className="flex justify-between items-end mb-4 relative z-10">
                <div>
                   <h2 className="text-xl font-serif text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-rose-200 flex items-center gap-2">
                       <Users size={18} className="text-pink-400" /> Saved Partners
                   </h2>
                   <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">
                       Synastry Profiles {!isPremium && `(${partners.length}/1 Free)`}
                   </p>
                </div>
                <button 
                    onClick={handleAddClick}
                    className="p-2 bg-pink-600/20 hover:bg-pink-600/40 text-pink-300 rounded-lg transition-colors border border-pink-500/30 flex items-center gap-1"
                    title={!isPremium && partners.length >= 1 ? "Upgrade to add more partners" : "Add New Partner"}
                >
                    {!isPremium && partners.length >= 1 ? <Lock size={16} /> : <Plus size={16} />}
                </button>
            </div>

            <div className="overflow-y-auto flex-1 custom-scrollbar relative z-10 -mr-2 pr-2 space-y-2">
                {loading ? (
                    <div className="text-center py-4 text-slate-500 italic text-xs">Loading...</div>
                ) : partners.length === 0 ? (
                    <div className="text-center py-8 text-slate-500 italic text-xs border border-dashed border-slate-700/50 rounded-xl">
                        No saved partners yet.<br/>Add one to compare charts!
                    </div>
                ) : (
                    partners.map(partner => (
                        <div 
                            key={partner.id}
                            onClick={() => onSelect(partner)}
                            className={`
                                group relative p-3 rounded-xl border cursor-pointer transition-all duration-200
                                ${currentPartnerId === partner.id 
                                    ? 'bg-pink-900/30 border-pink-500/50 shadow-[0_0_15px_rgba(236,72,153,0.1)]' 
                                    : 'bg-slate-900/40 border-slate-800 hover:border-pink-500/30 hover:bg-slate-800/60'}
                            `}
                        >
                            <div className="flex justify-between items-start">
                                <div>
                                    <div className={`font-bold transition-colors ${currentPartnerId === partner.id ? 'text-pink-200' : 'text-slate-200 group-hover:text-white'}`}>
                                        {partner.partner_name}
                                    </div>
                                    <div className="flex flex-col gap-0.5 mt-1">
                                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                            <Calendar size={10} />
                                            {new Date(partner.birth_date).toLocaleDateString()}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                            <MapPin size={10} />
                                            {partner.birth_city}
                                        </div>
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); onDelete(partner.id); }}
                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-500 hover:text-red-400 transition-all hover:bg-red-900/20 rounded-md"
                                    title="Delete Partner"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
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

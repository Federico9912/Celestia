
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, PartnerProfile as DBPartnerProfile } from '../lib/supabase';
import { UserProfile } from '../types';

export const usePartnerProfiles = () => {
    const { user } = useAuth();
    const [partners, setPartners] = useState<DBPartnerProfile[]>([]);
    const [loading, setLoading] = useState(false);

    const loadPartners = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        const { data, error } = await supabase
            .from('partner_profiles')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });
        
        if (data) setPartners(data);
        if (error) console.error("Error loading partners:", error);
        setLoading(false);
    }, [user]);

    const savePartner = async (profile: UserProfile): Promise<string | null> => {
        if (!user) return null;
        
        const { data, error } = await supabase
            .from('partner_profiles')
            .insert({
                user_id: user.id,
                partner_name: profile.name,
                birth_date: profile.birthDate.toISOString(),
                birth_city: profile.birthCityName,
                birth_latitude: profile.birthLocation.latitude,
                birth_longitude: profile.birthLocation.longitude
            })
            .select('id')
            .single();
        
        if (error) {
            console.error('Error saving partner:', error);
            return null;
        }
        
        // Reload partners list
        loadPartners();
        
        // Return the new partner ID
        return data?.id || null;
    };

    const deletePartner = async (id: string) => {
        const { error } = await supabase
            .from('partner_profiles')
            .delete()
            .eq('id', id);
        
        if (!error) {
            setPartners(prev => prev.filter(p => p.id !== id));
        } else {
            console.error("Error deleting partner:", error);
        }
    };

    useEffect(() => {
        loadPartners();
    }, [loadPartners]);

    return { partners, savePartner, deletePartner, loading, refreshPartners: loadPartners };
};


import React, { useState } from 'react';
import { X, User, CreditCard, Settings as SettingsIcon, Info, Edit2, Calendar, MapPin, Mail, CheckCircle, ExternalLink, Loader2, RefreshCcw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PrivacyPolicy } from './legal/PrivacyPolicy';
import { TermsOfService } from './legal/TermsOfService';
import { supabase } from '../lib/supabase';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEditProfile: () => void;
  onUpgrade?: () => void;
}

type SettingsSection = 'profile' | 'payment' | 'preferences' | 'about';

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, onEditProfile, onUpgrade }) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const { profile, isPremium } = useAuth();

  if (!isOpen) return null;

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-4xl bg-cosmos-900 rounded-2xl shadow-2xl border border-white/10 overflow-hidden h-[80vh] flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 bg-cosmos-900/50 backdrop-blur-md flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-cosmos-gold/20">
              <SettingsIcon className="text-cosmos-gold" size={24} />
            </div>
            <h2 className="text-2xl font-serif font-bold text-white">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors text-slate-400 hover:text-white"
          >
            <X size={24} />
          </button>
        </div>

        {/* Body: Sidebar + Content */}
        <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0">
          
          {/* Sidebar Navigation */}
          <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-white/10 p-4 space-x-2 md:space-x-0 md:space-y-1 flex md:flex-col overflow-x-auto bg-cosmos-900/30 flex-shrink-0">
            <NavButton
              icon={User}
              label="Profile"
              active={activeSection === 'profile'}
              onClick={() => setActiveSection('profile')}
            />
            <NavButton
              icon={CreditCard}
              label="Payment"
              active={activeSection === 'payment'}
              onClick={() => setActiveSection('payment')}
            />
            <NavButton
              icon={SettingsIcon}
              label="Preferences"
              active={activeSection === 'preferences'}
              onClick={() => setActiveSection('preferences')}
            />
            <NavButton
              icon={Info}
              label="About"
              active={activeSection === 'about'}
              onClick={() => setActiveSection('about')}
            />
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-cosmos-900/20">
            {activeSection === 'profile' && <ProfileSection profile={profile} onEdit={onEditProfile} />}
            {activeSection === 'payment' && <PaymentSection isPremium={isPremium} profile={profile} onUpgrade={onUpgrade} />}
            {activeSection === 'preferences' && <PreferencesSection />}
            {activeSection === 'about' && <AboutSection onOpenPrivacy={() => setShowPrivacy(true)} onOpenTerms={() => setShowTerms(true)} />}
          </div>

        </div>

      </div>
    </div>
    <PrivacyPolicy isOpen={showPrivacy} onClose={() => setShowPrivacy(false)} />
    <TermsOfService isOpen={showTerms} onClose={() => setShowTerms(false)} />
    </>
  );
};

// Sidebar Navigation Button
const NavButton: React.FC<{ icon: any; label: string; active: boolean; onClick: () => void }> = ({ icon: Icon, label, active, onClick }) => (
  <button
    onClick={onClick}
    className={`flex-shrink-0 md:w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all text-sm font-medium ${
      active 
        ? 'bg-cosmos-gold/10 text-cosmos-gold border border-cosmos-gold/20 shadow-[0_0_15px_rgba(212,175,55,0.1)]' 
        : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
    }`}
  >
    <Icon size={18} />
    {label}
  </button>
);

// Sections

const ProfileSection: React.FC<{ profile: any; onEdit: () => void }> = ({ profile, onEdit }) => {
  if (!profile) return <div className="text-slate-400 animate-pulse">Loading profile...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold text-white mb-1">Profile Information</h3>
          <p className="text-sm text-slate-400">Your birth data and account details</p>
        </div>
        <button
          onClick={onEdit}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cosmos-gold/20 hover:bg-cosmos-gold/30 text-cosmos-gold border border-cosmos-gold/30 transition-all hover:shadow-[0_0_15px_rgba(212,175,55,0.2)] text-sm font-medium"
        >
          <Edit2 size={16} />
          Edit Profile
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6">
        
        {/* Account Info Card */}
        <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/40">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-white/5">
            <Mail className="text-cosmos-gold" size={18} />
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Account</h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Name</div>
              <div className="text-sm text-slate-200 font-medium">{profile.full_name || 'Not set'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Email</div>
              <div className="text-sm text-slate-200 font-medium">{profile.email}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Member Since</div>
              <div className="text-sm text-slate-200 font-mono">
                {new Date(profile.created_at).toLocaleDateString('en-US', { 
                  month: 'long', 
                  year: 'numeric' 
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Birth Data Card */}
        <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/40">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-white/5">
            <Calendar className="text-cosmos-gold" size={18} />
            <h4 className="text-sm font-bold text-white uppercase tracking-wider">Birth Chart Data</h4>
          </div>
          {profile.birth_date ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Birth Date</div>
                <div className="text-sm text-slate-200 font-medium">
                  {new Date(profile.birth_date).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Birth Time</div>
                <div className="text-sm text-slate-200 font-medium">
                  {new Date(profile.birth_date).toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Birth Location</div>
                <div className="text-sm text-slate-200 font-medium flex items-center gap-1">
                    <MapPin size={12} className="text-slate-500" />
                    {profile.birth_city || 'Not set'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider mb-1">Coordinates</div>
                <div className="text-xs text-slate-400 font-mono bg-black/20 p-1 rounded inline-block">
                  {profile.birth_latitude?.toFixed(4)}°, {profile.birth_longitude?.toFixed(4)}°
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-400 italic bg-white/5 p-3 rounded-lg border border-dashed border-white/10">
              No birth data set. Click "Edit Profile" above to add your birth information for accurate charts.
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

const PaymentSection: React.FC<{ isPremium: boolean; profile: any; onUpgrade?: () => void }> = ({ isPremium, profile, onUpgrade }) => {
  const [loading, setLoading] = useState(false);

  const openCustomerPortal = async () => {
    if (!profile?.stripe_customer_id) return;
    
    try {
      setLoading(true);
      
      const { data, error } = await supabase.functions.invoke('create-portal-session');
      
      if (error) throw error;
      
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No portal URL returned');
      }
    } catch (error) {
      console.error('Error opening portal:', error);
      alert('Failed to open billing portal. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold text-white mb-1">Payment & Billing</h3>
        <p className="text-sm text-slate-400">Manage your subscription and payment methods</p>
      </div>

      {/* Current Plan Card */}
      <div className="glass-panel p-6 rounded-xl border border-white/10 bg-slate-900/40">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div>
            <h4 className="text-lg font-semibold text-white mb-1">Current Plan</h4>
            <div className="flex items-center gap-2">
              {isPremium ? (
                <>
                  <span className="text-cosmos-gold font-bold text-lg">
                    {profile?.subscription_tier === 'monthly' ? 'Monthly Premium' : 'Annual Premium'}
                  </span>
                  <CheckCircle className="text-emerald-400" size={18} />
                </>
              ) : (
                <span className="text-slate-400 font-medium">Free Plan</span>
              )}
            </div>
          </div>
          {!isPremium && (
            <button 
                onClick={onUpgrade}
                className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold text-sm transition-all shadow-lg hover:shadow-amber-500/20"
            >
              Upgrade to Premium
            </button>
          )}
        </div>

        {isPremium ? (
          <div className="space-y-4 pt-4 border-t border-white/5">
            <div className="grid grid-cols-2 gap-4">
                <div className="text-sm">
                    <span className="text-slate-400 block text-xs uppercase tracking-wide mb-1">Status</span>
                    <span className="text-emerald-400 font-medium capitalize bg-emerald-900/20 px-2 py-0.5 rounded border border-emerald-900/50">
                        {profile?.subscription_status || 'Active'}
                    </span>
                </div>
                <div className="text-sm">
                    <span className="text-slate-400 block text-xs uppercase tracking-wide mb-1">Billing Cycle</span>
                    <span className="text-slate-200 capitalize">{profile?.subscription_tier}</span>
                </div>
            </div>
            
            {profile?.stripe_customer_id && (
              <div className="pt-4 mt-2">
                <button 
                  onClick={openCustomerPortal}
                  disabled={loading}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <ExternalLink size={16} />
                  )}
                  Manage Subscription
                </button>
                <p className="text-xs text-slate-500 mt-2">
                  Update payment method, view invoices, or cancel subscription securely via Stripe.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 pt-4 border-t border-white/5">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-400">Messages Used</span>
                <span className="text-slate-200">{profile?.messages_used || 0} / {profile?.message_limit || 20}</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-2">
                  <div 
                    className="bg-indigo-500 h-2 rounded-full transition-all" 
                    style={{ width: `${Math.min(100, ((profile?.messages_used || 0) / (profile?.message_limit || 20)) * 100)}%` }}
                  ></div>
              </div>
            </div>
            <div className="flex justify-between text-sm bg-white/5 p-3 rounded-lg">
              <span className="text-slate-400">Resets on</span>
              <span className="text-slate-200 font-mono">
                {profile?.reset_date ? new Date(profile.reset_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Next Month'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Features Comparison (only for free users) */}
      {!isPremium && (
        <div className="glass-panel p-6 rounded-xl border border-white/10 bg-gradient-to-br from-indigo-900/20 to-purple-900/20">
          <h4 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <span className="text-cosmos-gold">✦</span> Premium Features
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              'Unlimited AI conversations',
              'Access to all chart modes',
              'Chat history & saved sessions',
              'Advanced dashboard analytics',
              'Priority support',
              'Early access to new features'
            ].map((feature, i) => (
              <div key={i} className="flex items-center gap-3 text-sm text-slate-300">
                <CheckCircle className="text-cosmos-gold flex-shrink-0" size={16} />
                {feature}
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};

const PreferencesSection: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold text-white mb-1">Preferences</h3>
        <p className="text-sm text-slate-400">Customize your Celestia experience</p>
      </div>

      {/* Timezone */}
      <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/40">
        <h4 className="text-sm font-semibold text-white mb-3">Timezone</h4>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-slate-200">Auto-detected from browser</div>
            <div className="text-xs text-slate-500 mt-1 font-mono bg-black/20 px-2 py-1 rounded inline-block">
              {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </div>
          </div>
          <div className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-medium">
            Active
          </div>
        </div>
      </div>

      {/* Notifications (Future) */}
      <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/20 opacity-60 relative overflow-hidden">
        <div className="absolute top-2 right-2 text-[10px] uppercase tracking-wider font-bold text-indigo-400 border border-indigo-500/30 px-2 py-0.5 rounded bg-indigo-900/20">Coming Soon</div>
        <h4 className="text-sm font-semibold text-white mb-3">Email Notifications</h4>
        <p className="text-xs text-slate-400 italic">Get notified about major transits, retrograde periods, and lunar events tailored to your chart.</p>
      </div>

    </div>
  );
};

const AboutSection: React.FC<{onOpenPrivacy: () => void, onOpenTerms: () => void}> = ({ onOpenPrivacy, onOpenTerms }) => {
  const { clearAuthCache } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-semibold text-white mb-1">About Celestia</h3>
        <p className="text-sm text-slate-400">App information and resources</p>
      </div>

      {/* App Info */}
      <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/40">
        <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cosmos-gold to-amber-600 flex items-center justify-center shadow-lg">
                <span className="text-cosmos-950 font-serif font-bold text-lg">C</span>
            </div>
            <div>
                <h4 className="text-base font-serif font-bold text-white tracking-wide">CELESTIA</h4>
                <div className="text-[10px] text-slate-400 uppercase tracking-widest">Real-time Astrological Clock</div>
            </div>
        </div>
        
        <div className="space-y-3 text-sm border-t border-white/5 pt-4">
          <div className="flex justify-between">
            <span className="text-slate-400">Version</span>
            <span className="text-slate-200 font-mono bg-white/5 px-2 py-0.5 rounded text-xs">1.0.0</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Ephemeris</span>
            <span className="text-slate-200 text-xs">JPL Horizons (Approx)</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Last Updated</span>
            <span className="text-slate-200 text-xs">February 2026</span>
          </div>
        </div>
      </div>

      {/* Fair Use Policy */}
      <div className="glass-panel p-5 rounded-xl border border-white/10 bg-slate-900/40">
        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-white/5">
          <Info className="text-cosmos-gold" size={18} />
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">Fair Use Policy</h4>
        </div>
        
        <div className="space-y-3 text-sm">
          <div>
            <h5 className="text-white font-semibold mb-1">Premium Chat Access</h5>
            <p className="text-slate-400 text-xs leading-relaxed">
              Premium members enjoy unlimited AI chat access for reasonable personal use. 
              Typical usage is around 50-100 messages per day.
            </p>
          </div>
          
          <div>
            <h5 className="text-white font-semibold mb-1">Acceptable Use</h5>
            <ul className="text-slate-400 text-xs space-y-1 ml-4">
              <li className="flex gap-2">
                <span className="text-emerald-400 flex-shrink-0">✓</span>
                <span>Personal astrological guidance and exploration</span>
              </li>
              <li className="flex gap-2">
                <span className="text-emerald-400 flex-shrink-0">✓</span>
                <span>Learning about your birth chart and transits</span>
              </li>
              <li className="flex gap-2">
                <span className="text-emerald-400 flex-shrink-0">✓</span>
                <span>Regular daily check-ins and questions</span>
              </li>
            </ul>
          </div>
          
          <div>
            <h5 className="text-white font-semibold mb-1">Not Permitted</h5>
            <ul className="text-slate-400 text-xs space-y-1 ml-4">
              <li className="flex gap-2">
                <span className="text-red-400 flex-shrink-0">✗</span>
                <span>Automated scripts or bots</span>
              </li>
              <li className="flex gap-2">
                <span className="text-red-400 flex-shrink-0">✗</span>
                <span>Commercial resale or redistribution</span>
              </li>
              <li className="flex gap-2">
                <span className="text-red-400 flex-shrink-0">✗</span>
                <span>Excessive use beyond reasonable personal needs</span>
              </li>
            </ul>
          </div>
          
          <div className="pt-2 border-t border-white/5">
            <p className="text-slate-500 text-xs italic">
              We reserve the right to limit access if usage patterns indicate abuse. 
              99% of users will never encounter any restrictions.
            </p>
          </div>
        </div>
      </div>

      {/* Links */}
      <div className="glass-panel p-2 rounded-xl border border-white/10 bg-slate-900/40">
        <div className="space-y-1">
          <a href="#" onClick={(e) => { e.preventDefault(); onOpenPrivacy(); }} className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group">
            <span className="text-sm text-slate-300 group-hover:text-white font-medium">Privacy Policy</span>
            <ExternalLink className="text-slate-600 group-hover:text-cosmos-gold transition-colors" size={14} />
          </a>
          <a href="#" onClick={(e) => { e.preventDefault(); onOpenTerms(); }} className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group">
            <span className="text-sm text-slate-300 group-hover:text-white font-medium">Terms of Service</span>
            <ExternalLink className="text-slate-600 group-hover:text-cosmos-gold transition-colors" size={14} />
          </a>
          <a href="mailto:support@celestia.app" className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group">
            <span className="text-sm text-slate-300 group-hover:text-white font-medium">Contact Support</span>
            <ExternalLink className="text-slate-600 group-hover:text-cosmos-gold transition-colors" size={14} />
          </a>
          <div className="border-t border-white/5 my-1"></div>
          <button 
            onClick={clearAuthCache}
            className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group text-left"
          >
            <span className="text-sm text-red-400 group-hover:text-red-300 font-medium">Reset App Data</span>
            <span className="text-[10px] text-slate-600 group-hover:text-slate-500 uppercase tracking-wider">Fix Login Issues</span>
          </button>
        </div>
      </div>

      {/* Credits */}
      <div className="text-center pt-2">
        <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
          Made with <span className="text-red-400">♥</span> and Stardust
        </p>
        <p className="text-[10px] text-slate-600 mt-1">
          © 2026 Celestia. All rights reserved.
        </p>
      </div>

    </div>
  );
};

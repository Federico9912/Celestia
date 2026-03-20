import React, { useMemo, useState } from 'react';
import { X, Sparkles, Check, Zap, MessageSquare, History, TrendingUp, Clock, Star } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPlan?: (tier: 'monthly' | 'annual') => void; // optional testing hook
  trigger?: 'message_limit' | 'premium_feature' | 'manual' | 'history_unlock';
}

type Plan = 'monthly' | 'annual';

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  onSelectPlan,
  trigger = 'manual',
}) => {
  const [selectedPlan, setSelectedPlan] = useState<Plan>('annual');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // We pass only the plan key; server maps to STRIPE_PRICE_MONTHLY / STRIPE_PRICE_ANNUAL.
  const planPayload = useMemo(() => ({ plan: selectedPlan }), [selectedPlan]);

  if (!isOpen) return null;

  const ensureLoggedIn = async (): Promise<boolean> => {
    // First check
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (!userErr && userData?.user) return true;

    // Try a refresh once (handles stale sessions)
    const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
    if (refreshErr) return false;

    return !!refreshed?.session;
  };

  const handleSubscribe = async () => {
    setErrorMsg(null);

    // If parent provides handler, use it (testing)
    if (onSelectPlan) {
      onSelectPlan(selectedPlan);
      return;
    }

    try {
      setIsLoading(true);

      const ok = await ensureLoggedIn();
      if (!ok) {
        setErrorMsg('Please log in again to subscribe.');
        setIsLoading(false);
        return;
      }

      // IMPORTANT:
      // Do NOT pass Authorization manually. Supabase client will attach the right access token.
      // Also: Do NOT pass priceId. Pass only { plan }.
      const { data, error } = await supabase.functions.invoke('create-checkout-session', {
        body: planPayload,
      });

      if (error) {
        // Surface a readable message
        const em = error.message || 'Failed to create checkout session';
        throw new Error(em);
      }

      const url = (data as any)?.url;
      if (!url) throw new Error('Checkout URL missing from server response');

      window.location.href = url;
    } catch (e: any) {
      console.error('Checkout error:', e);

      const raw = (e?.message || '').toLowerCase();

      let msg = e?.message || 'Something went wrong while starting checkout.';
      if (raw.includes('invalid jwt') || raw.includes('missing authorization')) {
        msg = 'Session expired. Please log out and log in again, then retry.';
      } else if (raw.includes('profile not found')) {
        msg = 'Profile not found. Please complete signup (profile row missing).';
      } else if (raw.includes('missing stripe_price')) {
        msg = 'Server misconfigured: missing STRIPE_PRICE secrets.';
      }

      setErrorMsg(msg);
      setIsLoading(false);
    }
  };

  const getTriggerMessage = () => {
    switch (trigger) {
      case 'message_limit':
        return "You've reached your free message limit for this month";
      case 'premium_feature':
        return 'This insight is exclusive to Premium members';
      case 'history_unlock':
        return 'Unlock full chat history & past conversations';
      default:
        return 'Unlock the full power of Celestia';
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-4xl bg-gradient-to-b from-cosmos-900 to-black rounded-2xl shadow-2xl border border-cosmos-gold/20 overflow-hidden max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="relative p-8 text-center border-b border-white/10 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')]">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg hover:bg-white/5 transition-colors text-slate-400 hover:text-white"
          >
            <X size={24} />
          </button>

          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 to-orange-600 mb-4 shadow-lg shadow-orange-500/20">
            <Sparkles className="text-white" size={32} />
          </div>

          <h2 className="text-3xl font-serif font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-cosmos-gold to-amber-200 mb-2">
            Upgrade to Premium
          </h2>

          <p className="text-indigo-200/80 text-lg font-light">{getTriggerMessage()}</p>

          {errorMsg && (
            <div className="mt-4 mx-auto max-w-2xl rounded-lg border border-red-500/30 bg-red-500/10 text-red-200 px-4 py-3 text-sm">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 md:p-8 bg-cosmos-900/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <PricingCard
              title="Monthly"
              price="€9.99"
              period="per month"
              selected={selectedPlan === 'monthly'}
              onSelect={() => setSelectedPlan('monthly')}
              features={[
                'Unlimited AI conversations',
                'All chart modes (Synastry, Transits)',
                'Full chat history',
                'Priority support',
              ]}
            />

            <PricingCard
              title="Annual"
              price="€99"
              period="per year"
              savings="Save 17%"
              recommended
              selected={selectedPlan === 'annual'}
              onSelect={() => setSelectedPlan('annual')}
              features={['Everything in Monthly', '2 months free', 'Early access to new features', 'Premium badge']}
            />
          </div>

          <div className="glass-panel p-6 rounded-xl border border-white/5 mb-6 bg-slate-900/40">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Star className="text-cosmos-gold" size={20} />
              Premium Features
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Feature icon={MessageSquare} title="Unlimited Conversations" description="No message limits. Chat deeply with the AI astrologer." />
              <Feature icon={History} title="Full Chat History" description="Access and resume all your past conversations anytime." />
              <Feature icon={TrendingUp} title="Advanced Dashboard" description="Deep insights into your transit patterns and scores." />
              <Feature icon={Clock} title="Priority Support" description="Get help faster with premium support channel." />
              <Feature icon={Zap} title="Early Access" description="Try new astrology tools before anyone else." />
              <Feature icon={Sparkles} title="All Chart Modes" description="Full access to Synastry matching and detailed Transits." />
            </div>
          </div>

          <div className="glass-panel p-6 rounded-xl border border-white/5 bg-slate-900/40">
            <h3 className="text-lg font-semibold text-white mb-4">Plan Comparison</h3>
            <div className="space-y-3">
              <ComparisonRow feature="AI Chat Messages" free="20/month" premium="Unlimited" />
              <ComparisonRow feature="Chat History" free="Current session only" premium="Full history" />
              <ComparisonRow feature="Dashboard Analytics" free="Basic Overview" premium="Deep Analysis" />
              <ComparisonRow feature="Synastry Charts" free="Limited" premium="Unlimited partners" />
              <ComparisonRow feature="Support" free="Standard" premium="Priority" />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-white/10 bg-cosmos-950/80 backdrop-blur-md relative z-10">
          <button
            onClick={handleSubscribe}
            disabled={isLoading}
            className={`w-full py-4 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white font-bold text-lg transition-all shadow-lg flex items-center justify-center gap-2 ${
              isLoading
                ? 'opacity-50 cursor-not-allowed'
                : 'hover:from-amber-600 hover:via-orange-600 hover:to-amber-700 hover:shadow-amber-500/25 transform hover:scale-[1.01] active:scale-[0.99]'
            }`}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Redirecting to Stripe...
              </span>
            ) : (
              <>
                Subscribe to {selectedPlan === 'monthly' ? 'Monthly' : 'Annual'} Plan <Zap size={20} className="fill-white" />
              </>
            )}
          </button>

          <button onClick={onClose} className="w-full mt-3 text-sm text-slate-400 hover:text-slate-300 transition-colors py-2">
            Continue with Free plan
          </button>

          <p className="text-[10px] text-slate-500 text-center mt-3 uppercase tracking-wider">
            Secure payment • Cancel anytime • 30-day money-back guarantee
          </p>
        </div>
      </div>
    </div>
  );
};

interface PricingCardProps {
  title: string;
  price: string;
  period: string;
  savings?: string;
  recommended?: boolean;
  selected: boolean;
  onSelect: () => void;
  features: string[];
}

const PricingCard: React.FC<PricingCardProps> = ({ title, price, period, savings, recommended, selected, onSelect, features }) => (
  <div
    onClick={onSelect}
    className={`relative p-6 rounded-xl border-2 transition-all cursor-pointer group ${
      selected
        ? 'border-cosmos-gold bg-cosmos-gold/5 shadow-[0_0_20px_rgba(212,175,55,0.15)]'
        : 'border-white/10 bg-cosmos-900/40 hover:border-white/20 hover:bg-cosmos-900/60'
    }`}
  >
    {recommended && (
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-lg">
        Recommended
      </div>
    )}

    <div className="text-center mb-6">
      <h3 className={`text-xl font-bold mb-2 ${selected ? 'text-cosmos-gold' : 'text-white'}`}>{title}</h3>
      <div className="flex items-baseline justify-center gap-1 mb-1">
        <span className="text-4xl font-bold text-white">{price}</span>
      </div>
      <div className="text-sm text-slate-400">{period}</div>
      {savings && (
        <div className="mt-2 inline-block px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-xs font-bold border border-emerald-500/20">
          {savings}
        </div>
      )}
    </div>

    <ul className="space-y-3 mb-6">
      {features.map((feature, i) => (
        <li key={i} className="flex items-start gap-3 text-sm text-slate-300">
          <div className="mt-0.5 p-0.5 rounded-full bg-cosmos-gold/20 flex-shrink-0">
            <Check className="text-cosmos-gold w-3 h-3" strokeWidth={3} />
          </div>
          {feature}
        </li>
      ))}
    </ul>

    <div
      className={`w-full py-2 rounded-lg text-center text-sm font-bold transition-all ${
        selected ? 'bg-cosmos-gold text-cosmos-950 shadow-md' : 'bg-white/5 text-slate-400 group-hover:bg-white/10 group-hover:text-white'
      }`}
    >
      {selected ? 'Selected Plan' : 'Select Plan'}
    </div>
  </div>
);

interface FeatureProps {
  icon: any;
  title: string;
  description: string;
}

const Feature: React.FC<FeatureProps> = ({ icon: Icon, title, description }) => (
  <div className="flex gap-4 p-3 rounded-lg hover:bg-white/5 transition-colors">
    <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-cosmos-gold/10 flex items-center justify-center border border-cosmos-gold/20">
      <Icon className="text-cosmos-gold" size={20} />
    </div>
    <div>
      <h4 className="text-sm font-semibold text-white mb-1">{title}</h4>
      <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
    </div>
  </div>
);

interface ComparisonRowProps {
  feature: string;
  free: string;
  premium: string;
}

const ComparisonRow: React.FC<ComparisonRowProps> = ({ feature, free, premium }) => (
  <div className="grid grid-cols-3 gap-4 py-3 border-b border-white/5 last:border-0 items-center">
    <div className="text-sm text-slate-300 font-medium">{feature}</div>
    <div className="text-sm text-slate-500 text-center">{free}</div>
    <div className="text-sm text-cosmos-gold font-bold text-center flex items-center justify-center gap-1">
      {premium === 'Unlimited' && <span className="text-lg">∞</span>}
      {premium}
    </div>
  </div>
);
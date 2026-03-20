
import React from 'react';
import { X } from 'lucide-react';

interface TermsOfServiceProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TermsOfService: React.FC<TermsOfServiceProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-cosmos-900 rounded-2xl shadow-2xl border border-white/10 overflow-hidden max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
        
        <div className="flex items-center justify-between p-6 border-b border-white/10 flex-shrink-0 bg-cosmos-900/50 backdrop-blur-md">
          <h2 className="text-2xl font-serif font-bold text-white">Terms of Service</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 transition-colors text-slate-400 hover:text-white">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-slate-900/20">
          <div className="prose prose-invert max-w-none text-slate-300">
            
            <p className="text-sm text-slate-400 mb-6 font-mono">Last updated: February 2026</p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">1. Acceptance of Terms</h3>
            <p className="text-sm leading-relaxed mb-4">
              By accessing Celestia, you agree to these Terms of Service. If you disagree with any part, 
              you may not use our service.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">2. Service Description</h3>
            <p className="text-sm leading-relaxed mb-4">
              Celestia provides astrological chart calculations and AI-powered insights based on planetary positions. 
              Our service is for entertainment and educational purposes. Astrological interpretations are not 
              professional advice and should not be used as a substitute for professional consultation.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">3. Account Registration</h3>
            <p className="text-sm leading-relaxed mb-4">
              You must provide accurate birth data to use our service. You are responsible for maintaining 
              the security of your account credentials. Notify us immediately of any unauthorized access.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">4. Subscription and Payments</h3>
            <p className="text-sm leading-relaxed mb-4">
              Premium subscriptions renew automatically until cancelled. You may cancel at any time through 
              your account settings. Cancellations take effect at the end of the current billing period. 
              We offer a 30-day money-back guarantee for first-time subscribers.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">5. Fair Use Policy</h3>
            <p className="text-sm leading-relaxed mb-4">
              Premium "unlimited chat" means reasonable personal use (typically 50-100 messages per day). 
              We reserve the right to limit access if usage patterns indicate abuse, automated scraping, 
              or commercial resale.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">6. Prohibited Uses</h3>
            <p className="text-sm leading-relaxed mb-4">
              You may not: (a) use automated scripts or bots, (b) resell or redistribute our service, 
              (c) reverse engineer our software, (d) violate any applicable laws, or (e) harass or abuse 
              our support team.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">7. Intellectual Property</h3>
            <p className="text-sm leading-relaxed mb-4">
              All content, including charts, interpretations, and software, is owned by Celestia. 
              You receive a limited license for personal, non-commercial use.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">8. Disclaimer of Warranties</h3>
            <p className="text-sm leading-relaxed mb-4">
              The service is provided "as is" without warranties. We do not guarantee accuracy of 
              astrological calculations or interpretations. Use at your own discretion.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">9. Limitation of Liability</h3>
            <p className="text-sm leading-relaxed mb-4">
              Celestia is not liable for any decisions made based on astrological information. 
              Our maximum liability is limited to the amount paid for your subscription.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">10. Termination</h3>
            <p className="text-sm leading-relaxed mb-4">
              We reserve the right to suspend or terminate accounts that violate these terms.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">11. Contact</h3>
            <p className="text-sm leading-relaxed mb-4">
              For questions about these terms, contact support@celestia.app.
            </p>

          </div>
        </div>

      </div>
    </div>
  );
};

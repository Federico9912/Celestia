
import React from 'react';
import { X } from 'lucide-react';

interface PrivacyPolicyProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-cosmos-900 rounded-2xl shadow-2xl border border-white/10 overflow-hidden max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
        
        <div className="flex items-center justify-between p-6 border-b border-white/10 flex-shrink-0 bg-cosmos-900/50 backdrop-blur-md">
          <h2 className="text-2xl font-serif font-bold text-white">Privacy Policy</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 transition-colors text-slate-400 hover:text-white">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-slate-900/20">
          <div className="prose prose-invert max-w-none text-slate-300">
            
            <p className="text-sm text-slate-400 mb-6 font-mono">Last updated: February 2026</p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">1. Information We Collect</h3>
            <p className="text-sm leading-relaxed mb-4">
              We collect information you provide directly, including your name, email, birth date, birth time, 
              and birth location to generate your astrological charts. We also collect usage data and chat history 
              to improve our services.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">2. How We Use Your Information</h3>
            <p className="text-sm leading-relaxed mb-4">
              Your birth data is used solely to calculate astrological charts and provide personalized insights. 
              We use your email for account authentication and optional notifications. Chat history helps us 
              improve AI responses and may be used for service enhancement.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">3. Data Storage and Security</h3>
            <p className="text-sm leading-relaxed mb-4">
              All data is stored securely using Supabase with encryption at rest and in transit. 
              We implement industry-standard security measures to protect your personal information. 
              Payment information is processed securely through Stripe and never stored on our servers.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">4. Data Sharing</h3>
            <p className="text-sm leading-relaxed mb-4">
              We do not sell your personal data to third parties. We share data only with service providers 
              necessary for app functionality (Supabase for database, Stripe for payments, Google for authentication). 
              All providers are bound by strict confidentiality agreements.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">5. Your Rights</h3>
            <p className="text-sm leading-relaxed mb-4">
              You have the right to access, correct, or delete your personal data at any time through your account 
              settings. You can also request a copy of your data or opt-out of email communications. 
              To exercise these rights, contact us at privacy@celestia.app.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">6. Cookies and Tracking</h3>
            <p className="text-sm leading-relaxed mb-4">
              We use essential cookies for authentication and session management. We do not use third-party 
              tracking cookies or advertising networks.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">7. Children's Privacy</h3>
            <p className="text-sm leading-relaxed mb-4">
              Our service is not intended for users under 18. We do not knowingly collect data from minors.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">8. Changes to This Policy</h3>
            <p className="text-sm leading-relaxed mb-4">
              We may update this privacy policy from time to time. We will notify you of significant changes 
              via email or in-app notification.
            </p>

            <h3 className="text-white text-lg font-bold mt-6 mb-3 text-cosmos-gold">9. Contact Us</h3>
            <p className="text-sm leading-relaxed mb-4">
              For privacy-related questions or concerns, contact us at privacy@celestia.app.
            </p>

          </div>
        </div>

      </div>
    </div>
  );
};

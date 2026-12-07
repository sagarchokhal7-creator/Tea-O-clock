import React, { useState, useEffect } from 'react';
import { Cookie, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export const CookieConsent: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('tea_cookie_consent');
    if (!consent) {
      const timer = setTimeout(() => setVisible(true), 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('tea_cookie_consent', 'true');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-fadeIn">
      <div className="p-4 rounded-2xl bg-zinc-950/95 text-zinc-100 border border-red-600/40 backdrop-blur-md shadow-2xl flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <Cookie className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs leading-relaxed text-zinc-300">
            We use essential local storage to remember your order tray, dark/light theme preference, and login session. By continuing to explore Tea O'Clock, you agree to our{' '}
            <Link to="/privacy" className="text-red-400 underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </div>
          <button
            onClick={() => setVisible(false)}
            className="text-zinc-400 hover:text-white"
            aria-label="Dismiss cookie notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-zinc-800">
          <button
            onClick={() => setVisible(false)}
            className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white"
          >
            Preferences
          </button>
          <button
            onClick={handleAccept}
            className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs transition-colors shadow-sm"
          >
            Accept & Continue
          </button>
        </div>
      </div>
    </div>
  );
};

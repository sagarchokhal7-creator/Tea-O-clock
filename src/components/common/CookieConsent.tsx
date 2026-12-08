import React, { useState, useEffect } from 'react';
import { Cookie, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export const CookieConsent: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const { pathname } = useLocation();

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

  // On pages with floating/sticky bottom action bars above the mobile nav, raise slightly on mobile
  const hasStickyMobileAction =
    pathname.startsWith('/menu') || pathname.startsWith('/cart') || pathname.startsWith('/checkout');

  return (
    <div
      className={`fixed left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-50 transition-all ${
        hasStickyMobileAction
          ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom))] md:bottom-6'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6'
      }`}
    >
      <div className="p-3.5 sm:p-4 rounded-2xl bg-zinc-950/95 text-zinc-100 border border-red-600/40 backdrop-blur-md shadow-xl flex flex-col gap-2.5">
        <div className="flex items-start gap-2.5">
          <Cookie className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs leading-relaxed text-zinc-200">
            We use essential storage for your order tray, theme, and login session.{' '}
            <Link to="/privacy" className="text-red-400 underline underline-offset-2 font-medium">
              Privacy Policy
            </Link>
            .
          </div>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="w-11 h-11 -mr-2 -mt-2 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white transition-colors shrink-0"
            aria-label="Dismiss cookie notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="min-h-[44px] px-3.5 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
          >
            Later
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors"
          >
            Accept &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
};

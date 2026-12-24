import React from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { SmartImage } from '../components/common/SmartImage';
import { Home, UtensilsCrossed } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const { settings } = useSiteSettings();

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-16 text-center">
      <div className="max-w-md w-full space-y-6">
        <SmartImage
          src={settings.logoUrl}
          fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
          alt={settings.brandName || "Tea O'Clock"}
          className="h-20 w-auto max-w-[220px] object-contain mx-auto rounded-xl bg-white border border-zinc-200 shadow-sm"
        />

        <div className="space-y-2">
          <span className="text-xs font-mono font-bold tracking-widest text-red-600 dark:text-red-400 uppercase">
            Error 404 • Steeped Too Far
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            This Cup Is Empty
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            The page you are looking for has evaporated like morning mountain mist over Phewa Lake. Let&apos;s guide you back to warmth.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Return Home</span>
          </Link>
          <Link
            to="/menu"
            className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Browse Menu</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

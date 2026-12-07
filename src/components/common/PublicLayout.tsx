import React from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { MobileBottomBar } from './MobileBottomBar';
import { CartDrawer } from './CartDrawer';
import { CookieConsent } from './CookieConsent';
import { TeaSteamAnimation } from './TeaSteamAnimation';
import { SmartImage } from './SmartImage';
import { Phone, MessageCircle, MapPin, Wrench, ShieldCheck } from 'lucide-react';

export const PublicLayout: React.FC = () => {
  const { settings } = useSiteSettings();
  const { isAdmin } = useAuth();
  const location = useLocation();

  const isMaintenanceBlocked =
    settings.maintenanceMode && !isAdmin && location.pathname !== '/login';

  if (isMaintenanceBlocked) {
    return (
      <div className="min-h-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors">
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white dark:bg-zinc-900 rounded-2xl p-8 sm:p-10 border border-zinc-200/80 dark:border-zinc-800 text-center space-y-6">
            <div className="flex justify-center">
              <SmartImage
                src={settings.logoUrl}
                fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
                alt={settings.brandName}
                className="h-20 w-28 object-contain rounded-2xl bg-white p-1.5 border border-zinc-200/80"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 text-xs font-bold uppercase tracking-wider">
              <Wrench className="w-3.5 h-3.5" />
              <span>{settings.maintenanceBadge || 'Refreshing Our Tea House'}</span>
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-white">
                {settings.brandName}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {settings.maintenanceMessage ||
                  `Our online ordering website is briefly undergoing maintenance while we steep fresh updates. You can still reach us directly or visit us at ${settings.address}!`}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 text-xs font-bold">
              <a
                href={`tel:+977${settings.phone}`}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>Call +977 {settings.phone}</span>
              </a>
              <a
                href={`https://wa.me/977${settings.whatsapp || settings.phone}`}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Us</span>
              </a>
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-red-600" />
                {settings.shortLocation || 'Lakeside, Pokhara'}
              </span>
              <Link to="/login?redirect=/admin" className="hover:text-red-600 font-semibold">
                Admin Sign In →
              </Link>
            </div>
          </div>
        </div>
        <div className="py-4 text-center text-xs text-zinc-500">
          Website made by Sagar
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors">
      {settings.maintenanceMode && isAdmin && (
        <div className="bg-red-600 text-white px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-3 z-50">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Maintenance Mode is Active — Public visitors see the maintenance notice.</span>
          <Link to="/admin/settings" className="underline hover:text-zinc-200">
            Turn Off in Settings
          </Link>
        </div>
      )}
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomBar />
      <CartDrawer />
      <CookieConsent />
    </div>
  );
};

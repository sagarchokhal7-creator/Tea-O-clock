import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { SmartImage } from './SmartImage';
import { Home, UtensilsCrossed, ShoppingBag, User, Phone, Sun, Moon } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { settings, theme, toggleTheme } = useSiteSettings();
  const isDark = theme === 'dark';
  const { totalItemsCount, wishlist } = useCart();
  const { user, profile } = useAuth();

  const navItems = [
    { label: 'Home', path: '/', icon: Home, end: true, badge: 0 },
    { label: 'Menu', path: '/menu', icon: UtensilsCrossed, end: false, badge: 0 },
    { label: 'Cart', path: '/cart', icon: ShoppingBag, end: false, badge: totalItemsCount },
    {
      label: user ? profile?.name?.split(' ')[0] || user.displayName?.split(' ')[0] || 'Profile' : 'Profile',
      path: '/profile',
      icon: User,
      end: false,
      badge: wishlist.length,
    },
  ];

  const phoneNumber = settings.phone || '9864494204';

  return (
    <header className="site-header sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 flex items-center transition-colors">
      <div className="site-container flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 sm:gap-3 group rounded-xl py-1 pr-2 min-h-[44px] min-w-0 shrink"
        >
          <SmartImage
            src={settings.logoUrl}
            fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
            alt={settings.brandName || "Tea O'Clock"}
            priority
            className="h-9 w-12 md:h-11 md:w-16 object-contain rounded-xl bg-white p-0.5 border border-zinc-200/80 dark:border-zinc-700 shrink-0"
          />
          <span className="font-serif text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors truncate">
            {settings.brandName || "Tea O'Clock"}
          </span>
        </Link>

        {/* Mobile Minimal Utility Actions (hidden on tablet/desktop) */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-11 h-11 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light mode' : 'Dark mode'}
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <a
            href={`tel:+977${phoneNumber}`}
            className="w-11 h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors"
            aria-label={`Call Tea O'Clock at +977 ${phoneNumber}`}
            title={`Call +977 ${phoneNumber}`}
          >
            <Phone className="w-4 h-4" />
          </a>
        </div>

        {/* Desktop & Tablet horizontal navigation */}
        <nav aria-label="Desktop navigation" className="desktop-nav-links">
          {navItems.map((item) => {
            const IconComp = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `relative inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`
                }
              >
                <IconComp className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 bg-red-600 text-white text-xs font-bold rounded-full flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={toggleTheme}
            className="w-11 h-11 ml-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors shrink-0"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light mode' : 'Dark mode'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
};

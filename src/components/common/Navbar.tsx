import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useCart } from '../../context/CartContext';
import { SmartImage } from './SmartImage';
import { Home, UtensilsCrossed, ShoppingBag, User } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { settings } = useSiteSettings();
  const { totalItemsCount, wishlist } = useCart();

  const navItems = [
    { label: 'Home', path: '/', icon: Home, end: true, badge: 0 },
    { label: 'Menu', path: '/menu', icon: UtensilsCrossed, end: false, badge: 0 },
    { label: 'Cart', path: '/cart', icon: ShoppingBag, end: false, badge: totalItemsCount },
    { label: 'Profile', path: '/profile', icon: User, end: false, badge: wishlist.length },
  ];

  return (
    <header className="site-header sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 flex items-center transition-colors">
      <div className="site-container flex items-center justify-center md:justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-3 group focus:outline-none shrink-0"
        >
          <SmartImage
            src={settings.logoUrl}
            fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
            alt={settings.brandName || "Tea O'Clock"}
            className="h-9 w-12 md:h-11 md:w-16 object-contain rounded-xl bg-white p-0.5 border border-zinc-200/80 dark:border-zinc-700 shrink-0"
          />
          <span className="font-serif text-xl md:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors whitespace-nowrap">
            {settings.brandName || "Tea O'Clock"}
          </span>
        </Link>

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
                  `relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`
                }
              >
                <IconComp className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

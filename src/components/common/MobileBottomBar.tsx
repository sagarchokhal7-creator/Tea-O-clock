import React from 'react';
import { NavLink } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { Home, UtensilsCrossed, ClipboardList, ShoppingBag, User } from 'lucide-react';

export const MobileBottomBar: React.FC = () => {
  const { totalItemsCount, wishlist } = useCart();

  const navItems = [
    { label: 'Home', path: '/', icon: Home, end: true, badge: 0 },
    { label: 'Menu', path: '/menu', icon: UtensilsCrossed, end: false, badge: 0 },
    { label: 'Orders', path: '/orders', icon: ClipboardList, end: false, badge: 0 },
    { label: 'Cart', path: '/cart', icon: ShoppingBag, end: false, badge: totalItemsCount },
    { label: 'Profile', path: '/profile', icon: User, end: false, badge: wishlist.length },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 px-1.5 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
        {navItems.map((item) => {
          const IconComp = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center min-h-[48px] py-1 px-0.5 rounded-xl transition-colors ${
                  isActive
                    ? 'text-red-600 dark:text-red-400 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 w-8 h-0.5 rounded-xl bg-red-600 dark:bg-red-500"
                    />
                  )}
                  <div className="relative flex items-center justify-center w-6 h-6 mb-0.5">
                    <IconComp className="w-5 h-5" />
                    {item.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs leading-tight whitespace-nowrap tracking-tight">
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

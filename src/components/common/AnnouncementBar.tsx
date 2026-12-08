import React, { useState } from 'react';
import { Coupon } from '../../types';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatNPR } from '../../lib/nepalTime';
import { X, Tag, Copy, Check, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const ANNOUNCEMENT_DISMISS_KEY = 'toc_announcement_dismissed';

export const AnnouncementBar: React.FC = () => {
  const { settings, activeOffers } = useSiteSettings();
  const { subtotal, applyCoupon } = useCart();
  const { showToast } = useToast();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ANNOUNCEMENT_DISMISS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!settings.announcementEnabled || dismissed) {
    return null;
  }

  const hasAnnouncement = Boolean(settings.announcement?.trim());
  const hasOffers = activeOffers.length > 0;

  if (!hasAnnouncement && !hasOffers) {
    return null;
  }

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(ANNOUNCEMENT_DISMISS_KEY, 'true');
    } catch {
      // Ignore storage failures
    }
    setDismissed(true);
  };

  const handleOfferClick = (offer: Coupon) => {
    navigator.clipboard?.writeText(offer.code).catch(() => {});
    setCopiedCode(offer.code);
    setTimeout(() => setCopiedCode(null), 2000);

    if (subtotal >= offer.minOrder && subtotal > 0) {
      applyCoupon(offer);
    } else {
      showToast({
        type: 'success',
        title: `Promo Code ${offer.code} Copied`,
        message:
          offer.minOrder > 0
            ? `Use at checkout on orders above ${formatNPR(offer.minOrder)}.`
            : 'Apply this code in your order tray at checkout.',
      });
    }
  };

  return (
    <div className="bg-zinc-950 text-zinc-100 border-b border-red-600/40 px-3 sm:px-4 py-1.5 text-xs font-medium relative z-40 transition-colors">
      <div className="site-container flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 flex-1 text-center min-w-0">
          {hasAnnouncement && (
            <span className="text-zinc-100 leading-snug">{settings.announcement}</span>
          )}

          {hasAnnouncement && hasOffers && (
            <span className="text-zinc-600 hidden md:inline" aria-hidden="true">
              |
            </span>
          )}

          {hasOffers && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {activeOffers.slice(0, 2).map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => handleOfferClick(offer)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Click to copy promo code"
                >
                  {copiedCode === offer.code ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Tag className="w-3.5 h-3.5 text-red-400" />
                  )}
                  <span className="font-mono font-bold tracking-wider text-white">
                    {offer.code}
                  </span>
                  <span className="text-red-300">·</span>
                  <span>
                    {offer.discountType === 'percentage'
                      ? `${offer.discountValue}% Off`
                      : `${formatNPR(offer.discountValue)} Off`}
                  </span>
                  <Copy className="w-3 h-3 opacity-70" />
                </button>
              ))}

              <Link
                to="/#offers"
                className="underline underline-offset-2 text-red-400 hover:text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <span>
                  {activeOffers.length > 2
                    ? `View All ${activeOffers.length} Offers`
                    : 'See Offers'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="text-zinc-400 hover:text-white transition-colors w-11 h-11 flex items-center justify-center rounded-xl shrink-0"
          aria-label="Dismiss announcement"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

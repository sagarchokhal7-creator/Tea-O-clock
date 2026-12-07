import React, { useState, useEffect } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Coupon } from '../../types';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatNPR } from '../../lib/nepalTime';
import { X, Tag, Copy, Check, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export const AnnouncementBar: React.FC = () => {
  const { settings } = useSiteSettings();
  const { subtotal, applyCoupon } = useCart();
  const { showToast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [activeOffers, setActiveOffers] = useState<Coupon[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'coupons'), limit(20)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Coupon), id: d.id }))
          .filter((c) => c.active);
        setActiveOffers(list);
      },
      (err) => {
        console.error('AnnouncementBar coupons listener error:', err);
        setActiveOffers([]);
      }
    );
    return () => unsub();
  }, []);

  if (!settings.announcementEnabled || dismissed) {
    return null;
  }

  const hasAnnouncement = Boolean(settings.announcement?.trim());
  const hasOffers = activeOffers.length > 0;

  if (!hasAnnouncement && !hasOffers) {
    return null;
  }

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
    <div className="bg-zinc-950 text-zinc-100 border-b border-red-600/40 px-3 sm:px-4 py-2 text-xs font-medium relative z-40 transition-colors">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Click to copy promo code"
                >
                  {copiedCode === offer.code ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Tag className="w-3 h-3 text-red-400" />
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
                  <Copy className="w-2.5 h-2.5 opacity-70" />
                </button>
              ))}

              <Link
                to="/#offers"
                className="underline underline-offset-2 text-red-400 hover:text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>
                  {activeOffers.length > 2
                    ? `View All ${activeOffers.length} Offers`
                    : 'See Offers'}
                </span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-zinc-400 hover:text-white transition-colors p-1 shrink-0"
          aria-label="Dismiss announcement"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

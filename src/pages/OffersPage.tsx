import React, { useState } from 'react';
import { Coupon } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import { Tag, Copy, Check, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export const OffersPage: React.FC = () => {
  const { getSection } = usePageContent('offers');
  const headerSec = getSection('header');
  const { activeOffers: coupons, loading } = useSiteSettings();
  const { applyCoupon } = useCart();
  const { showToast } = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = (coupon: Coupon) => {
    navigator.clipboard?.writeText(coupon.code).catch(() => {});
    setCopiedCode(coupon.code);
    const applied = applyCoupon(coupon);
    if (!applied) {
      showToast({
        type: 'info',
        title: `Code ${coupon.code} Copied`,
        message:
          coupon.minOrder > 0
            ? `Add items worth at least ${formatNPR(coupon.minOrder)} to apply at checkout.`
            : 'Paste this code in your order tray at checkout.',
      });
    }
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-14 space-y-8">
      {/* Header */}
      {headerSec?.visible !== false && (
        <div className="max-w-2xl space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          {headerSec?.subtitle && (
            <p className="text-xs uppercase font-semibold tracking-[0.12em] text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </p>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Special Deals & Vouchers'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={3} />
      ) : coupons.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
          <Tag className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold">
            No active vouchers right now. Check back soon for seasonal offers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              className="p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-red-600 dark:text-red-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    <span>
                      {coupon.discountType === 'percentage'
                        ? `${coupon.discountValue}% Off Entire Order`
                        : `${formatNPR(coupon.discountValue)} Flat Discount`}
                    </span>
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Expires {coupon.expiryDate || 'Dec 31, 2027'}
                  </span>
                </div>

                <h3 className="font-serif text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-100">
                  {coupon.description}
                </h3>

                <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1 tabular-nums">
                  <p>Minimum order amount: {formatNPR(coupon.minOrder)}</p>
                  {coupon.maxDiscount && (
                    <p>Maximum savings cap: {formatNPR(coupon.maxDiscount)}</p>
                  )}
                  <p>Valid on online delivery orders at Tea O&apos;Clock Lakeside</p>
                </div>
              </div>

              {/* Coupon Code Strip */}
              <div className="border-t border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-3 bg-[#FAF8F5] dark:bg-zinc-800/60 p-3 rounded-lg">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-mono font-bold text-sm tracking-widest text-zinc-950 dark:text-white">
                    {coupon.code}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(coupon)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copiedCode === coupon.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Applied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy &amp; Apply</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {coupons.length > 0 && (
        <div className="pt-2">
          <Link
            to="/menu"
            className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-red-600 text-white font-semibold text-sm hover:bg-red-700 transition-colors"
          >
            <span>Browse Menu &amp; Order</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Coupon } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import { Tag, Copy, Check, Sparkles, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export const OffersPage: React.FC = () => {
  const { getSection } = usePageContent('offers');
  const headerSec = getSection('header');
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const { applyCoupon } = useCart();
  const { showToast } = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'coupons'),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as Coupon), id: d.id }));
        setCoupons(source.filter((c) => c.active));
        setLoading(false);
      },
      (err) => {
        console.error('Failed to load coupons:', err);
        setCoupons([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleCopy = (coupon: Coupon) => {
    navigator.clipboard.writeText(coupon.code);
    setCopiedCode(coupon.code);
    applyCoupon(coupon);
    showToast({
      type: 'success',
      title: 'Promo Code Copied!',
      message: `Coupon "${coupon.code}" activated for your tray.`,
    });
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-10">
      {/* Header */}
      {headerSec?.visible !== false && (
        <div className="text-center max-w-2xl mx-auto space-y-2">
          {headerSec?.subtitle && (
            <span className="text-xs uppercase font-bold tracking-widest text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </span>
          )}
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-zinc-950 dark:text-zinc-100">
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
        <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
          <Tag className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold">
            No active vouchers right now. Check back soon for seasonal offers!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between space-y-6 relative overflow-hidden"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    {coupon.discountType === 'percentage'
                      ? `${coupon.discountValue}% Off Entire Order`
                      : `${formatNPR(coupon.discountValue)} Flat Discount`}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Expires {coupon.expiryDate || 'Dec 31, 2027'}
                  </span>
                </div>

                <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100">
                  {coupon.description}
                </h3>

                <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                  <p>• Minimum order amount: {formatNPR(coupon.minOrder)}</p>
                  {coupon.maxDiscount && (
                    <p>• Maximum savings cap: {formatNPR(coupon.maxDiscount)}</p>
                  )}
                  <p>• Valid for both Dine-In and Delivery</p>
                </div>
              </div>

              {/* Coupon Code Strip */}
              <div className="border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-800/60 p-3 rounded-xl">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-red-600" />
                  <span className="font-mono font-bold text-sm tracking-widest text-zinc-950 dark:text-white">
                    {coupon.code}
                  </span>
                </div>

                <button
                  onClick={() => handleCopy(coupon)}
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copiedCode === coupon.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Applied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy & Apply</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {coupons.length > 0 && (
        <div className="text-center pt-4">
          <Link
            to="/menu"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 text-white font-bold text-xs hover:bg-red-700 transition-colors"
          >
            <span>Use Promo Code on Menu Now</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </div>
  );
};

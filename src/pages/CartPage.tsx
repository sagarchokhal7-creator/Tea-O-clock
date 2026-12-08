import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db, getReadableFirestoreError } from '../lib/firebase';
import { Coupon } from '../types';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { SmartImage } from '../components/common/SmartImage';
import { CheckoutSteps } from '../components/common/CheckoutSteps';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Tag,
  CheckCircle2,
  ArrowLeft,
  X,
} from 'lucide-react';

export const CartPage: React.FC = () => {
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    discount,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    totalItemsCount,
  } = useCart();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const handleApplyCouponCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    setCheckingCoupon(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'coupons'), where('active', '==', true), limit(50))
      );
      const sourceCoupons: Coupon[] = snap.docs.map((d) => ({
        ...(d.data() as Coupon),
        id: d.id,
      }));

      const foundCoupon = sourceCoupons.find(
        (c) => c.code.toUpperCase() === code && c.active
      );

      if (foundCoupon) {
        const success = applyCoupon(foundCoupon);
        if (success) {
          setCouponInput('');
        }
      } else {
        showToast({
          type: 'error',
          title: 'Coupon Not Found',
          message: `Promo code "${code}" is invalid or expired.`,
        });
      }
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Coupon Verification Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setCheckingCoupon(false);
    }
  };

  const deliveryPreview = settings.deliveryEnabled ? settings.deliveryFee : 0;
  const taxableAmount = Math.max(0, subtotal - discount);
  const estimatedTax = (taxableAmount * settings.taxPercentage) / 100;
  const estimatedService = (taxableAmount * settings.serviceChargePercentage) / 100;
  const estimatedFinal = taxableAmount + deliveryPreview + estimatedTax + estimatedService;

  if (items.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-14 sm:py-16 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 mx-auto">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
          Your order tray is empty
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          Looks like you haven&apos;t added any teas, momos, or specials yet. Explore our handcrafted menu to build your feast.
        </p>
        <Link
          to="/menu"
          className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Browse Menu</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-36 md:pb-12 space-y-6">
      <CheckoutSteps currentStep={1} />

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-200/80 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Order Tray &amp; Review
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Review your selected tea house favorites before entering table or delivery details.
          </p>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="min-h-[44px] px-3 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          <span>Clear Tray</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Items List */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item, index) => (
            <div
              key={`${item.itemId}-${item.selectedVariant || 'def'}-${index}`}
              className="bg-white dark:bg-zinc-900 p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 w-full">
                <SmartImage
                  src={item.imageUrl}
                  fallback={RESTAURANT_IMAGES.himalayanMomo}
                  alt={item.name}
                  className="w-20 sm:w-24 aspect-[4/3] rounded-xl object-cover shrink-0 border border-zinc-200/80 dark:border-zinc-800"
                />
                <div className="min-w-0">
                  <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 truncate">
                    {item.name}
                  </h2>
                  {item.selectedVariant && (
                    <span className="inline-block text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded-lg mt-1">
                      {item.selectedVariant}
                    </span>
                  )}
                  {item.notes && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 italic mt-1 truncate">
                      &ldquo;{item.notes}&rdquo;
                    </p>
                  )}
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                    Price: {formatNPR(item.price)} each
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800">
                {/* Quantity Controls (>=44px height) */}
                <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-xl bg-zinc-50 dark:bg-zinc-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.itemId, item.selectedVariant, -1)}
                    className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                    aria-label={`Decrease quantity of ${item.name}`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-bold min-w-[26px] text-center tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.itemId, item.selectedVariant, 1)}
                    className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                    aria-label={`Increase quantity of ${item.name}`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Subtotal */}
                <div className="text-right min-w-[80px]">
                  <span className="font-serif text-base sm:text-lg font-bold text-zinc-950 dark:text-red-400 tabular-nums">
                    {formatNPR(item.price * item.quantity)}
                  </span>
                </div>

                {/* Remove button (>=44x44px) */}
                <button
                  type="button"
                  onClick={() => removeItem(item.itemId, item.selectedVariant)}
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                  aria-label={`Remove ${item.name} from tray`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          <div className="pt-2">
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 min-h-[44px] text-sm font-bold text-zinc-950 dark:text-red-400 hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Add more items from menu</span>
            </Link>
          </div>
        </div>

        {/* Order Summary & Coupon Card */}
        <div className="space-y-6">
          {/* Coupon Box */}
          <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-red-600 dark:text-red-400" />
              <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                Promo Code / Voucher
              </h2>
            </div>

            {appliedCoupon ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-xs">
                <div>
                  <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{appliedCoupon.code} Applied</span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    {appliedCoupon.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-red-600 shrink-0"
                  aria-label="Remove coupon"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCouponCode} className="flex gap-2">
                <label htmlFor="coupon-input" className="sr-only">
                  Enter promo code
                </label>
                <input
                  id="coupon-input"
                  type="text"
                  placeholder="e.g. TEAFIRST"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-base sm:text-sm uppercase font-bold tracking-wider rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-red-600"
                />
                <button
                  type="submit"
                  disabled={checkingCoupon || !couponInput.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm transition-colors disabled:opacity-50 shrink-0"
                >
                  {checkingCoupon ? '...' : 'Apply'}
                </button>
              </form>
            )}

            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>Have code TEAFIRST?</span>
              <span className="font-semibold text-red-600 dark:text-red-400">10% Welcome Discount</span>
            </div>
          </div>

          {/* Pricing Breakdown */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              Pricing Breakdown
            </h2>

            <div className="space-y-2.5 text-sm text-zinc-600 dark:text-zinc-400">
              <div className="flex justify-between">
                <span>Items Subtotal</span>
                <span className="font-semibold text-zinc-950 dark:text-zinc-100 tabular-nums">
                  {formatNPR(subtotal)}
                </span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Coupon Discount ({appliedCoupon?.code})</span>
                  <span>-{formatNPR(discount)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>Standard Delivery (if applicable)</span>
                <span className="tabular-nums">{settings.deliveryEnabled ? formatNPR(settings.deliveryFee) : 'Free'}</span>
              </div>

              <div className="flex justify-between">
                <span>Govt VAT ({settings.taxPercentage}%)</span>
                <span className="tabular-nums">{formatNPR(estimatedTax)}</span>
              </div>

              <div className="flex justify-between">
                <span>Service Charge ({settings.serviceChargePercentage}%)</span>
                <span className="tabular-nums">{formatNPR(estimatedService)}</span>
              </div>

              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex justify-between items-baseline text-sm font-bold text-zinc-950 dark:text-zinc-100">
                <span>Estimated Total</span>
                <span className="font-serif text-2xl text-red-600 dark:text-red-400 tabular-nums">
                  {formatNPR(estimatedFinal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
            >
              <span>Continue to Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Bottom Action Bar above MobileBottomBar */}
      <div className="fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] left-4 right-4 z-30 md:hidden">
        <button
          type="button"
          onClick={() => navigate('/checkout')}
          className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white shadow-xl flex items-center justify-between gap-3 transition-colors"
        >
          <div className="text-left min-w-0">
            <span className="text-xs text-red-100 block leading-tight">
              {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'} · Est. Total
            </span>
            <span className="text-sm font-bold tabular-nums">{formatNPR(estimatedFinal)}</span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-bold text-sm shrink-0">
            <span>Continue</span>
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </div>
    </div>
  );
};

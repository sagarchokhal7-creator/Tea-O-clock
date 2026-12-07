import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db, getReadableFirestoreError } from '../lib/firebase';
import { Coupon } from '../types';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { SmartImage } from '../components/common/SmartImage';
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
      const snap = await getDocs(collection(db, 'coupons'));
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
        <h2 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
          Your order tray is empty
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          Looks like you haven't added any teas, momos, or specials yet. Explore our handcrafted menu to build your feast.
        </p>
        <Link
          to="/menu"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Browse Menu</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-200/80 dark:border-zinc-800 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Order Tray & Review
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            Review your selected tea house favorites before entering table or delivery details.
          </p>
        </div>
        <button
          onClick={clearCart}
          className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Tray</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Items List */}
        <div className="lg:col-span-2 space-y-4">
          {items.map((item, index) => (
            <div
              key={`${item.itemId}-${item.selectedVariant}-${index}`}
              className="bg-white dark:bg-zinc-900 p-4 sm:p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0 w-full">
                <SmartImage
                  src={item.imageUrl}
                  fallback={RESTAURANT_IMAGES.himalayanMomo}
                  alt={item.name}
                  className="w-24 aspect-[4/3] rounded-xl object-cover shrink-0 border border-zinc-200/80 dark:border-zinc-800"
                />
                <div className="min-w-0">
                  <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 truncate">
                    {item.name}
                  </h3>
                  {item.selectedVariant && (
                    <span className="inline-block text-[11px] font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded mt-1">
                      {item.selectedVariant}
                    </span>
                  )}
                  {item.notes && (
                    <p className="text-xs text-zinc-400 italic mt-1 truncate">
                      "{item.notes}"
                    </p>
                  )}
                  <p className="text-xs text-zinc-500 mt-1">
                    Price: {formatNPR(item.price)} each
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800">
                {/* Quantity Controls */}
                <div className="flex items-center gap-2 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2.5 py-1 bg-zinc-50 dark:bg-zinc-800">
                  <button
                    onClick={() => updateQuantity(item.itemId, item.selectedVariant, -1)}
                    className="text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 p-0.5"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold min-w-[20px] text-center tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQuantity(item.itemId, item.selectedVariant, 1)}
                    className="text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 p-0.5"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Subtotal */}
                <div className="text-right min-w-[80px]">
                  <span className="font-serif text-base font-bold text-zinc-950 dark:text-red-400 tabular-nums">
                    {formatNPR(item.price * item.quantity)}
                  </span>
                </div>

                {/* Remove button */}
                <button
                  onClick={() => removeItem(item.itemId, item.selectedVariant)}
                  className="text-zinc-400 hover:text-red-600 transition-colors p-1"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          <div className="pt-2">
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 text-xs font-bold text-zinc-950 dark:text-red-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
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
              <h4 className="font-serif font-bold text-sm text-zinc-950 dark:text-zinc-100">
                Promo Code / Voucher
              </h4>
            </div>

            {appliedCoupon ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-xs">
                <div>
                  <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{appliedCoupon.code} Applied</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {appliedCoupon.description}
                  </p>
                </div>
                <button
                  onClick={removeCoupon}
                  className="text-zinc-400 hover:text-red-600 p-1"
                  title="Remove coupon"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCouponCode} className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. TEAFIRST"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  className="flex-1 min-w-0 px-3 py-2 text-xs uppercase font-bold tracking-wider rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-red-600"
                />
                <button
                  type="submit"
                  disabled={checkingCoupon || !couponInput.trim()}
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors disabled:opacity-50 shrink-0"
                >
                  {checkingCoupon ? '...' : 'Apply'}
                </button>
              </form>
            )}

            <div className="text-[11px] text-zinc-500 flex items-center justify-between">
              <span>Have code TEAFIRST?</span>
              <span className="font-semibold text-red-600 dark:text-red-400">10% Welcome Discount</span>
            </div>
          </div>

          {/* Pricing Breakdown */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h4 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              Pricing Breakdown
            </h4>

            <div className="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-400">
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
                <span>{settings.deliveryEnabled ? formatNPR(settings.deliveryFee) : 'Free'}</span>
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
              onClick={() => navigate('/checkout')}
              className="w-full py-3 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

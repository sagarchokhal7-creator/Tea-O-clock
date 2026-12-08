import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, getReadableFirestoreError, stripUndefined } from '../lib/firebase';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR, isValidNepaliPhone } from '../lib/nepalTime';
import { CartItem, Coupon, MenuItem, Order, OrderType } from '../types';
import { SmartImage } from '../components/common/SmartImage';
import { CheckoutSteps } from '../components/common/CheckoutSteps';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import { getRemainingCooldownSeconds, markClientCooldown } from '../lib/urlSafety';
import {
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  QrCode,
  Banknote,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  LogIn,
  CheckCircle2,
  Loader2,
  Clock,
} from 'lucide-react';

type FieldErrors = Partial<
  Record<'customerName' | 'customerPhone' | 'tableNo' | 'deliveryAddress', string>
>;

interface ConfirmedOrderSnapshot {
  id: string;
  total: number;
  estimateLabel: string;
  orderType: OrderType;
  tableNo?: string;
  paymentMethod: 'cash' | 'qr_counter';
  items: CartItem[];
}

export const CheckoutPage: React.FC = () => {
  const { items, subtotal, discount, appliedCoupon, removeCoupon, clearCart } = useCart();
  const { user, profile } = useAuth();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [tableNo, setTableNo] = useState<string>('Table 4');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>(
    user?.displayName || profile?.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState<string>(profile?.phone || '');
  const [notes, setNotes] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qr_counter'>('cash');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderSnapshot | null>(null);

  const tableInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLTextAreaElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!customerName && (profile?.name || user?.displayName)) {
      setCustomerName(profile?.name || user?.displayName || '');
    }
    if (!customerPhone && profile?.phone) {
      setCustomerPhone(profile.phone);
    }
  }, [user, profile, customerName, customerPhone]);

  // If cart is empty and no order placed yet
  if (items.length === 0 && !confirmedOrder) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-16 text-center space-y-4">
        <h1 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100">
          No items to checkout
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Your order tray is currently empty. Please add delicious items first.
        </p>
        <Link
          to="/menu"
          className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm transition-colors"
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  // Delivery fee is only charged if orderType is delivery
  const actualDeliveryFee =
    orderType === 'delivery' && settings.deliveryEnabled ? settings.deliveryFee : 0;
  const taxableAmount = Math.max(0, subtotal - discount);
  const tax = (taxableAmount * settings.taxPercentage) / 100;
  const serviceCharge = (taxableAmount * settings.serviceChargePercentage) / 100;
  const grandTotal = taxableAmount + actualDeliveryFee + tax + serviceCharge;

  const focusFirstError = (errors: FieldErrors) => {
    const order: (keyof FieldErrors)[] = [
      'tableNo',
      'deliveryAddress',
      'customerName',
      'customerPhone',
    ];
    for (const key of order) {
      if (!errors[key]) continue;
      const target =
        key === 'tableNo'
          ? tableInputRef.current
          : key === 'deliveryAddress'
          ? addressInputRef.current
          : key === 'customerName'
          ? nameInputRef.current
          : phoneInputRef.current;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus();
      }
      break;
    }
  };

  const handlePlaceOrder = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (!settings.onlineOrdersEnabled) {
      showToast({
        type: 'error',
        title: 'Online Ordering Paused',
        message:
          settings.onlineOrdersPausedMessage ||
          'We are temporarily pausing online orders. Please call us or visit in person.',
      });
      return;
    }

    if (!user) {
      showToast({
        type: 'error',
        title: 'Sign In Required',
        message: 'Please sign in to place your order and track live kitchen updates.',
      });
      navigate('/login?redirect=/checkout');
      return;
    }

    // Inline field validation
    const errors: FieldErrors = {};
    if (orderType === 'dine-in' && !tableNo.trim()) {
      errors.tableNo = 'Please enter your table number or seating area.';
    }
    if (orderType === 'delivery' && !deliveryAddress.trim()) {
      errors.deliveryAddress = 'Please enter your delivery address and nearby landmark.';
    }
    if (!customerName.trim()) {
      errors.customerName = 'Please enter your full name.';
    }
    if (!customerPhone.trim() || !isValidNepaliPhone(customerPhone)) {
      errors.customerPhone = 'Enter a valid 10-digit Nepali mobile number (98XXXXXXXX or 97XXXXXXXX).';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstError(errors);
      return;
    }
    setFieldErrors({});

    const waitSeconds = getRemainingCooldownSeconds('checkout_submit', 5000);
    if (waitSeconds > 0) {
      showToast({
        type: 'info',
        title: 'Please wait a moment',
        message: `You can submit another order in ${waitSeconds}s.`,
      });
      return;
    }

    try {
      setIsSubmitting(true);

      // Verify item availability and unit prices directly from Firestore catalog before order submission
      const uniqueIds = Array.from(new Set(items.map((item) => item.itemId)));
      const itemSnaps = await Promise.all(
        uniqueIds.map((id) => getDoc(doc(db, 'menuItems', id)))
      );
      const catalogMap = new Map<string, MenuItem>();
      itemSnaps.forEach((snap) => {
        if (snap.exists()) {
          catalogMap.set(snap.id, { ...(snap.data() as MenuItem), id: snap.id });
        }
      });

      const verifiedItems: CartItem[] = [];
      let verifiedSubtotal = 0;

      for (const cartItem of items) {
        const liveItem = catalogMap.get(cartItem.itemId);
        if (!liveItem || !liveItem.isAvailable) {
          showToast({
            type: 'error',
            title: 'Item Unavailable',
            message: `${cartItem.name} is currently unavailable. Please update your tray.`,
          });
          setIsSubmitting(false);
          return;
        }

        let livePrice = liveItem.price;
        if (cartItem.selectedVariant) {
          const matchedVariant = liveItem.variants?.find(
            (v) => v.name === cartItem.selectedVariant
          );
          if (!matchedVariant) {
            showToast({
              type: 'error',
              title: 'Option Changed',
              message: `The selected size for ${cartItem.name} is no longer offered.`,
            });
            setIsSubmitting(false);
            return;
          }
          livePrice = matchedVariant.price;
        }

        const safeQty = Math.max(1, Math.min(50, Math.floor(cartItem.quantity)));
        verifiedSubtotal += livePrice * safeQty;

        verifiedItems.push(
          stripUndefined({
            itemId: liveItem.id,
            name: liveItem.name,
            price: livePrice,
            quantity: safeQty,
            imageUrl: liveItem.imageUrl || cartItem.imageUrl,
            ...(cartItem.selectedVariant ? { selectedVariant: cartItem.selectedVariant } : {}),
            ...(cartItem.notes?.trim() ? { notes: cartItem.notes.trim().slice(0, 200) } : {}),
          })
        );
      }

      verifiedSubtotal = Math.round(verifiedSubtotal * 100) / 100;

      if (orderType === 'delivery' && verifiedSubtotal < settings.minOrderAmount) {
        showToast({
          type: 'error',
          title: 'Minimum Order Not Met',
          message: `Delivery requires a minimum order of ${formatNPR(settings.minOrderAmount)}.`,
        });
        setIsSubmitting(false);
        return;
      }

      // Re-verify applied coupon against Firestore
      let verifiedDiscount = 0;
      let verifiedCouponCode: string | undefined;

      if (appliedCoupon?.id) {
        const couponSnap = await getDoc(doc(db, 'coupons', appliedCoupon.id));
        if (couponSnap.exists()) {
          const liveCoupon = couponSnap.data() as Coupon;
          const nowDate = new Date().toISOString().split('T')[0];
          const notExpired = !liveCoupon.expiryDate || liveCoupon.expiryDate >= nowDate;
          if (liveCoupon.active && notExpired && verifiedSubtotal >= (liveCoupon.minOrder || 0)) {
            verifiedCouponCode = liveCoupon.code;
            if (liveCoupon.discountType === 'percentage') {
              const rawDisc = (verifiedSubtotal * liveCoupon.discountValue) / 100;
              verifiedDiscount = liveCoupon.maxDiscount
                ? Math.min(rawDisc, liveCoupon.maxDiscount)
                : rawDisc;
            } else {
              verifiedDiscount = Math.min(liveCoupon.discountValue, verifiedSubtotal);
            }
            verifiedDiscount = Math.round(verifiedDiscount * 100) / 100;
          } else {
            removeCoupon();
          }
        }
      }

      const verifiedDeliveryFee =
        orderType === 'delivery' && settings.deliveryEnabled ? settings.deliveryFee : 0;
      const verifiedTaxable = Math.max(0, verifiedSubtotal - verifiedDiscount);
      const verifiedTax = Math.round(((verifiedTaxable * settings.taxPercentage) / 100) * 100) / 100;
      const verifiedService =
        Math.round(((verifiedTaxable * settings.serviceChargePercentage) / 100) * 100) / 100;
      const verifiedTotal =
        Math.round(
          (verifiedTaxable + verifiedDeliveryFee + verifiedTax + verifiedService) * 100
        ) / 100;

      const nowIso = new Date().toISOString();
      const orderId = `ord-${Date.now()}`;
      const trimmedNotes = notes.trim().slice(0, 500);
      const trimmedName = customerName.trim().slice(0, 100);
      const trimmedTable = tableNo.trim().slice(0, 60);
      const trimmedAddress = deliveryAddress.trim().slice(0, 300);

      const dineInPrep = settings.defaultPrepTimeMinutes || 25;
      const takeawayPrep = settings.takeawayPrepMinutes ?? 15;
      const computedEstimatedMinutes =
        orderType === 'takeaway'
          ? takeawayPrep
          : orderType === 'delivery'
          ? dineInPrep + 15
          : dineInPrep;
      const estimateLabel =
        orderType === 'delivery'
          ? settings.deliveryTimeEstimate || '30–45 mins'
          : `~${computedEstimatedMinutes} minutes`;

      const newOrder: Order = stripUndefined({
        id: orderId,
        userId: user.uid,
        customerName: trimmedName,
        customerPhone: customerPhone.trim().slice(0, 20),
        customerEmail: (user.email || '').slice(0, 120),
        orderType,
        ...(orderType === 'dine-in' ? { tableNo: trimmedTable } : {}),
        ...(orderType === 'delivery' ? { deliveryAddress: trimmedAddress } : {}),
        items: verifiedItems,
        subtotal: verifiedSubtotal,
        discount: verifiedDiscount,
        deliveryFee: verifiedDeliveryFee,
        tax: verifiedTax,
        serviceCharge: verifiedService,
        total: verifiedTotal,
        status: 'Pending',
        paymentMethod,
        paymentStatus: 'pending',
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        ...(verifiedCouponCode ? { couponCode: verifiedCouponCode } : {}),
        estimatedTime: computedEstimatedMinutes,
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          {
            status: 'Pending',
            timestamp: nowIso,
            note: 'Order submitted to kitchen',
          },
        ],
      });

      await setDoc(doc(db, 'orders', orderId), newOrder);
      markClientCooldown('checkout_submit');

      setConfirmedOrder({
        id: orderId,
        total: verifiedTotal,
        estimateLabel,
        orderType,
        tableNo: orderType === 'dine-in' ? trimmedTable : undefined,
        paymentMethod,
        items: verifiedItems,
      });
      clearCart();

      showToast({
        type: 'order',
        title: 'Order Confirmed!',
        message: `Order #${orderId.slice(0, 8).toUpperCase()} sent to kitchen.`,
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Order Submission Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // SUCCESS CONFIRMATION VIEW
  if (confirmedOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10 sm:py-14 pb-24 space-y-6">
        <CheckoutSteps currentStep={3} />

        <div className="text-center space-y-3 pt-2">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto border border-emerald-500/30">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <span className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
            Order Successfully Placed
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            Dhan-ya-bad! Your Order is Cooking
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Order Reference:{' '}
            <span className="font-mono font-bold text-zinc-950 dark:text-zinc-100">
              #{confirmedOrder.id.slice(0, 8).toUpperCase()}
            </span>
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-3.5">
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">Service Type</span>
            <span className="font-bold uppercase text-zinc-950 dark:text-zinc-100">
              {confirmedOrder.orderType}{' '}
              {confirmedOrder.orderType === 'dine-in' && confirmedOrder.tableNo
                ? `(${confirmedOrder.tableNo})`
                : ''}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">
              {confirmedOrder.orderType === 'delivery'
                ? 'Est. Delivery Time'
                : 'Est. Preparation Time'}
            </span>
            <span className="font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
              <Clock className="w-4 h-4" />
              {confirmedOrder.estimateLabel}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">Payment Instructions</span>
            <span className="font-bold text-zinc-950 dark:text-zinc-100">
              {confirmedOrder.paymentMethod === 'cash'
                ? 'Cash at Counter / Delivery'
                : 'Scan QR at Counter / Table'}
            </span>
          </div>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Itemized Summary ({confirmedOrder.items.length})
            </p>
            {confirmedOrder.items.map((it, idx) => (
              <div key={idx} className="flex justify-between text-sm text-zinc-700 dark:text-zinc-300">
                <span className="truncate pr-2">
                  {it.quantity}x {it.name}
                  {it.selectedVariant ? ` (${it.selectedVariant})` : ''}
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatNPR(it.price * it.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-between items-baseline text-sm font-bold border-t border-zinc-200 dark:border-zinc-800 pt-3">
            <span>Total Payable</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-serif text-xl tabular-nums">
              {formatNPR(confirmedOrder.total)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
          <Link
            to="/orders"
            className="min-h-[48px] px-6 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <span>Track Live Status in My Orders</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/menu"
            className="min-h-[48px] px-6 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center"
          >
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-36 md:pb-12 space-y-6">
      <CheckoutSteps currentStep={2} />

      <div>
        <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
          Checkout &amp; Details
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Tell us how you would like to enjoy your {settings.brandName} experience today.
        </p>
      </div>

      {!settings.onlineOrdersEnabled && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm text-red-800 dark:text-red-200">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          <span>
            {settings.onlineOrdersPausedMessage ||
              'Online ordering is currently paused by the restaurant manager.'}{' '}
            Please call{' '}
            <a href={`tel:+977${settings.phone}`} className="font-bold underline">
              +977 {settings.phone}
            </a>{' '}
            to place your order directly.
          </span>
        </div>
      )}

      {/* Guest Notice */}
      {!user && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              Please sign in to finalize your order so you can track real-time kitchen preparation.
            </p>
          </div>
          <Link
            to="/login?redirect=/checkout"
            className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Left 2 Cols: Form */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* Order Type Selector */}
          <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              1. Choose Order Type
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setOrderType('dine-in')}
                className={`min-h-[56px] p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'dine-in'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-1.5">
                  <UtensilsCrossed className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">Dine-In</span>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                  ~{settings.defaultPrepTimeMinutes || 25} min prep
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrderType('takeaway')}
                className={`min-h-[56px] p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'takeaway'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-1.5">
                  <ShoppingBag className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">Takeaway</span>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                  ~{settings.takeawayPrepMinutes ?? 15} min pick-up
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrderType('delivery')}
                className={`min-h-[56px] p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'delivery'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-1.5">
                  <Bike className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">Delivery</span>
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                  {settings.deliveryTimeEstimate || '30–45 mins'}
                </span>
              </button>
            </div>

            {orderType === 'dine-in' && (
              <div className="pt-2">
                <label
                  htmlFor="checkout-table"
                  className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5"
                >
                  Table Number or Seating Area:
                </label>
                <input
                  id="checkout-table"
                  ref={tableInputRef}
                  type="text"
                  maxLength={60}
                  placeholder="e.g. Table 4 (Balcony) or Garden Table 2"
                  value={tableNo}
                  onChange={(e) => {
                    setTableNo(e.target.value);
                    if (fieldErrors.tableNo) setFieldErrors((prev) => ({ ...prev, tableNo: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.tableNo)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none ${
                    fieldErrors.tableNo
                      ? 'border-red-600'
                      : 'border-zinc-300 dark:border-zinc-700 focus:border-red-600'
                  }`}
                />
                {fieldErrors.tableNo && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
                    {fieldErrors.tableNo}
                  </p>
                )}
              </div>
            )}

            {orderType === 'delivery' && (
              <div className="pt-2 space-y-2">
                <label
                  htmlFor="checkout-address"
                  className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block"
                >
                  Delivery Address &amp; Landmark in Pokhara:
                </label>
                <textarea
                  id="checkout-address"
                  ref={addressInputRef}
                  rows={2}
                  autoComplete="street-address"
                  maxLength={300}
                  placeholder="e.g. Hotel Mountain View, Room 204, Baidam 6, Lakeside, Pokhara"
                  value={deliveryAddress}
                  onChange={(e) => {
                    setDeliveryAddress(e.target.value);
                    if (fieldErrors.deliveryAddress) {
                      setFieldErrors((prev) => ({ ...prev, deliveryAddress: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.deliveryAddress)}
                  className={`w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none ${
                    fieldErrors.deliveryAddress
                      ? 'border-red-600'
                      : 'border-zinc-300 dark:border-zinc-700 focus:border-red-600'
                  }`}
                />
                {fieldErrors.deliveryAddress && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.deliveryAddress}
                  </p>
                )}
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Standard delivery charge: {formatNPR(settings.deliveryFee)} (Min order:{' '}
                  {formatNPR(settings.minOrderAmount)}).
                </p>
              </div>
            )}
          </div>

          {/* Customer Details */}
          <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              2. Contact Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="checkout-name"
                  className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5"
                >
                  Your Full Name:
                </label>
                <input
                  id="checkout-name"
                  ref={nameInputRef}
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (fieldErrors.customerName) {
                      setFieldErrors((prev) => ({ ...prev, customerName: undefined }));
                    }
                  }}
                  placeholder="e.g. Sagar Chokhal"
                  aria-invalid={Boolean(fieldErrors.customerName)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none ${
                    fieldErrors.customerName
                      ? 'border-red-600'
                      : 'border-zinc-300 dark:border-zinc-700 focus:border-red-600'
                  }`}
                />
                {fieldErrors.customerName && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
                    {fieldErrors.customerName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5"
                >
                  Nepali Mobile Number:
                </label>
                <input
                  id="checkout-phone"
                  ref={phoneInputRef}
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={20}
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    if (fieldErrors.customerPhone) {
                      setFieldErrors((prev) => ({ ...prev, customerPhone: undefined }));
                    }
                  }}
                  placeholder="e.g. 9864494204"
                  aria-invalid={Boolean(fieldErrors.customerPhone)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none ${
                    fieldErrors.customerPhone
                      ? 'border-red-600'
                      : 'border-zinc-300 dark:border-zinc-700 focus:border-red-600'
                  }`}
                />
                {fieldErrors.customerPhone ? (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
                    {fieldErrors.customerPhone}
                  </p>
                ) : (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 block">
                    10-digit mobile (98XXXXXXXX or 97XXXXXXXX).
                  </span>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="checkout-notes"
                className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5"
              >
                Order Notes / Special Allergies:
              </label>
              <input
                id="checkout-notes"
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please bring extra napkins and glass for water"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              3. Payment Method
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`min-h-[60px] p-4 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                  paymentMethod === 'cash'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">Pay with Cash</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Pay at counter or on delivery</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('qr_counter')}
                className={`min-h-[60px] p-4 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                  paymentMethod === 'qr_counter'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">QR Payment (FonePay / eSewa)</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Scan QR code at table or now</p>
                </div>
              </button>
            </div>

            {paymentMethod === 'qr_counter' && settings.qrPaymentImageUrl && (
              <div className="mt-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 flex flex-col sm:flex-row items-center gap-4">
                <SmartImage
                  src={settings.qrPaymentImageUrl}
                  fallback={RESTAURANT_IMAGES.heroLakeside}
                  alt="Tea O'Clock Payment QR"
                  className="w-32 h-32 rounded-xl object-contain bg-white p-2 border border-zinc-200"
                />
                <div className="text-xs space-y-1 text-center sm:text-left">
                  <p className="font-bold text-sm text-zinc-950 dark:text-zinc-100">
                    FonePay &amp; Mobile Banking QR
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    You can scan this QR right now or scan the printed standee at your table when food arrives.
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400 font-medium">
                    Account Name: {settings.qrAccountName || settings.brandName}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Summary & Place Order */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              Order Summary ({items.length} {items.length === 1 ? 'item' : 'items'})
            </h2>

            <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
              {items.map((it, idx) => (
                <div key={idx} className="flex justify-between text-sm text-zinc-600 dark:text-zinc-300">
                  <div className="truncate max-w-[200px]">
                    <span className="font-semibold">{it.quantity}x</span> {it.name}
                    {it.selectedVariant && (
                      <span className="text-xs text-red-600 dark:text-red-400 ml-1">
                        ({it.selectedVariant})
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-zinc-950 dark:text-zinc-100 tabular-nums shrink-0">
                    {formatNPR(it.price * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-sm text-zinc-600 dark:text-zinc-400">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatNPR(subtotal)}</span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span>-{formatNPR(discount)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="tabular-nums">{actualDeliveryFee > 0 ? formatNPR(actualDeliveryFee) : 'Free'}</span>
              </div>

              <div className="flex justify-between">
                <span>VAT ({settings.taxPercentage}%)</span>
                <span className="tabular-nums">{formatNPR(tax)}</span>
              </div>

              <div className="flex justify-between">
                <span>Service Charge ({settings.serviceChargePercentage}%)</span>
                <span className="tabular-nums">{formatNPR(serviceCharge)}</span>
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-between items-baseline text-sm font-bold text-zinc-950 dark:text-zinc-100">
                <span>Total Amount</span>
                <span className="font-serif text-2xl text-red-600 dark:text-red-400 tabular-nums">
                  {formatNPR(grandTotal)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !user || !settings.onlineOrdersEnabled}
              className="w-full min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? 'Verifying & Sending...' : 'Confirm & Place Order'}</span>
              {!isSubmitting && <ArrowRight className="w-4 h-4" />}
            </button>

            <div className="flex items-center justify-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Prices verified with live menu before submission</span>
            </div>
          </div>
        </div>
      </form>

      {/* Sticky Mobile Bottom Action Bar above MobileBottomBar */}
      <div className="fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] left-4 right-4 z-30 md:hidden">
        <button
          type="button"
          onClick={() => handlePlaceOrder()}
          disabled={isSubmitting || !user || !settings.onlineOrdersEnabled}
          className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white shadow-xl flex items-center justify-between gap-3 transition-colors"
        >
          <div className="text-left min-w-0">
            <span className="text-xs text-red-100 block leading-tight">Total Payable</span>
            <span className="text-sm font-bold tabular-nums">{formatNPR(grandTotal)}</span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-bold text-sm shrink-0">
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Placing...</span>
              </>
            ) : (
              <>
                <span>{user ? 'Place Order' : 'Sign In First'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );
};

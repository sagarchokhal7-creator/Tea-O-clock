import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { doc, setDoc } from 'firebase/firestore';
import { db, getReadableFirestoreError, stripUndefined } from '../lib/firebase';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR, isValidNepaliPhone } from '../lib/nepalTime';
import { Order, OrderType } from '../types';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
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
} from 'lucide-react';

export const CheckoutPage: React.FC = () => {
  const { items, subtotal, discount, appliedCoupon, clearCart } = useCart();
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
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [placedTotal, setPlacedTotal] = useState<number>(0);
  const [placedEstimateLabel, setPlacedEstimateLabel] = useState<string>('');

  useEffect(() => {
    if (!customerName && (profile?.name || user?.displayName)) {
      setCustomerName(profile?.name || user?.displayName || '');
    }
    if (!customerPhone && profile?.phone) {
      setCustomerPhone(profile.phone);
    }
  }, [user, profile, customerName, customerPhone]);

  // If cart is empty and no order placed yet
  if (items.length === 0 && !placedOrderId) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-16 text-center space-y-4">
        <h2 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100">
          No items to checkout
        </h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Your order tray is currently empty. Please add delicious items first.
        </p>
        <Link
          to="/menu"
          className="inline-block px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors"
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

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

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

    if (!customerName.trim()) {
      showToast({ type: 'error', title: 'Name required', message: 'Please enter your name.' });
      return;
    }

    if (!customerPhone.trim() || !isValidNepaliPhone(customerPhone)) {
      showToast({
        type: 'error',
        title: 'Valid Phone Required',
        message: 'Please enter a valid Nepali mobile number (e.g. 98XXXXXXXX or 97XXXXXXXX).',
      });
      return;
    }

    if (orderType === 'dine-in' && !tableNo.trim()) {
      showToast({
        type: 'error',
        title: 'Table number required',
        message: 'Please enter your table number.',
      });
      return;
    }

    if (orderType === 'delivery' && !deliveryAddress.trim()) {
      showToast({
        type: 'error',
        title: 'Delivery address required',
        message: 'Please provide your hotel, lodge, or residence address in Pokhara.',
      });
      return;
    }

    if (orderType === 'delivery' && subtotal < settings.minOrderAmount) {
      showToast({
        type: 'error',
        title: 'Minimum Order Not Met',
        message: `Delivery requires a minimum order of ${formatNPR(settings.minOrderAmount)}.`,
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const nowIso = new Date().toISOString();
      const orderId = `ord-${Date.now()}`;
      const trimmedNotes = notes.trim();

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
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: user.email || '',
        orderType,
        ...(orderType === 'dine-in' ? { tableNo: tableNo.trim() } : {}),
        ...(orderType === 'delivery' ? { deliveryAddress: deliveryAddress.trim() } : {}),
        items: items.map((item) => stripUndefined(item)),
        subtotal,
        discount,
        deliveryFee: actualDeliveryFee,
        tax,
        serviceCharge,
        total: grandTotal,
        status: 'Pending',
        paymentMethod,
        paymentStatus: 'pending',
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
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

      setPlacedTotal(grandTotal);
      setPlacedEstimateLabel(estimateLabel);
      setPlacedOrderId(orderId);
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
  if (placedOrderId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 sm:py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto border border-emerald-500/30">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            Order Successfully Placed
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            Dhan-ya-bad! Your Order is Cooking
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            Order Reference:{' '}
            <span className="font-mono font-bold text-zinc-950 dark:text-zinc-100">
              #{placedOrderId.slice(0, 8).toUpperCase()}
            </span>
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-left space-y-3">
          <div className="flex justify-between text-xs">
            <span className="text-zinc-500">Service Type:</span>
            <span className="font-bold uppercase text-zinc-950 dark:text-zinc-100">
              {orderType} {orderType === 'dine-in' && tableNo ? `(${tableNo})` : ''}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-zinc-500">
              {orderType === 'delivery' ? 'Est. Delivery Time:' : 'Est. Preparation Time:'}
            </span>
            <span className="font-bold text-red-600 dark:text-red-400">
              {placedEstimateLabel || `~${settings.defaultPrepTimeMinutes || 25} minutes`}
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-zinc-500">Payment:</span>
            <span className="font-bold text-zinc-950 dark:text-zinc-100">
              {paymentMethod === 'cash' ? 'Cash at Counter / Delivery' : 'QR Payment'}
            </span>
          </div>
          <div className="flex justify-between text-sm font-bold border-t border-zinc-100 dark:border-zinc-800 pt-2">
            <span>Total Payable:</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-serif">
              {formatNPR(placedTotal)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            to="/orders"
            className="px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2"
          >
            <span>Track Live Status in My Orders</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/menu"
            className="px-6 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
          >
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
          Checkout & Details
        </h1>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
          Tell us how you would like to enjoy your {settings.brandName} experience today.
        </p>
      </div>

      {!settings.onlineOrdersEnabled && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-xs text-red-800 dark:text-red-200">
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
            <p className="text-xs text-zinc-700 dark:text-zinc-300">
              Please sign in to finalize your order so you can track real-time kitchen preparation.
            </p>
          </div>
          <Link
            to="/login?redirect=/checkout"
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Left 2 Cols: Form */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* Order Type Selector */}
          <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              1. Choose Order Type
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setOrderType('dine-in')}
                className={`p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'dine-in'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-2">
                  <UtensilsCrossed className="w-5 h-5 shrink-0" />
                  <span className="text-xs font-bold">Dine-In</span>
                </div>
                <span className="text-[10px] text-zinc-400 shrink-0">
                  ~{settings.defaultPrepTimeMinutes || 25} min prep
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrderType('takeaway')}
                className={`p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'takeaway'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-2">
                  <ShoppingBag className="w-5 h-5 shrink-0" />
                  <span className="text-xs font-bold">Takeaway</span>
                </div>
                <span className="text-[10px] text-zinc-400 shrink-0">
                  ~{settings.takeawayPrepMinutes ?? 15} min pick-up
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrderType('delivery')}
                className={`p-3.5 sm:p-4 rounded-xl border flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 text-left sm:text-center transition-colors ${
                  orderType === 'delivery'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:flex-col sm:gap-2">
                  <Bike className="w-5 h-5 shrink-0" />
                  <span className="text-xs font-bold">Delivery</span>
                </div>
                <span className="text-[10px] text-zinc-400 shrink-0">
                  {settings.deliveryTimeEstimate || '30–45 mins'}
                </span>
              </button>
            </div>

            {/* Sub-fields depending on order type */}
            {orderType === 'dine-in' && (
              <div className="pt-2">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Table Number or Seating Area:
                </label>
                <input
                  type="text"
                  placeholder="e.g. Table 4 (Balcony) or Garden Table 2"
                  value={tableNo}
                  onChange={(e) => setTableNo(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
              </div>
            )}

            {orderType === 'delivery' && (
              <div className="pt-2 space-y-2">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block">
                  Delivery Address & Landmark in Pokhara:
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Hotel Mountain View, Room 204, Baidam 6, Lakeside, Pokhara"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
                <p className="text-[11px] text-zinc-400">
                  Standard delivery charge: {formatNPR(settings.deliveryFee)} (Min order:{' '}
                  {formatNPR(settings.minOrderAmount)}).
                </p>
              </div>
            )}
          </div>

          {/* Customer Details */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              2. Contact Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Your Full Name:
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Sagar Chokhal"
                  required
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Nepali Mobile Number (for call/WhatsApp):
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g. 9864494204"
                  required
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
                <span className="text-[10px] text-zinc-400 mt-1 block">
                  Must be a valid 10-digit number (98XXXXXXXX or 97XXXXXXXX).
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Order Notes / Special Allergies:
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please bring extra napkins and glass for water"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              3. Payment Method
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                  paymentMethod === 'cash'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold">Pay with Cash</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Pay at counter or on delivery</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('qr_counter')}
                className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                  paymentMethod === 'qr_counter'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/30 text-zinc-950 dark:text-red-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold">QR Payment (FonePay / eSewa)</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Scan QR code at table or now</p>
                </div>
              </button>
            </div>

            {/* QR code view if chosen */}
            {paymentMethod === 'qr_counter' && settings.qrPaymentImageUrl && (
              <div className="mt-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 flex flex-col sm:flex-row items-center gap-4">
                <SmartImage
                  src={settings.qrPaymentImageUrl}
                  fallback={RESTAURANT_IMAGES.heroLakeside}
                  alt="Tea O'Clock Payment QR"
                  className="w-32 h-32 rounded-xl object-contain bg-white p-2 border border-zinc-200"
                />
                <div className="text-xs space-y-1 text-center sm:text-left">
                  <p className="font-bold text-zinc-950 dark:text-zinc-100">
                    FonePay & Mobile Banking QR
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    You can scan this QR right now or scan the printed standee at your table when food arrives.
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">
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
            <h4 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              Order Summary ({items.length} items)
            </h4>

            <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
              {items.map((it, idx) => (
                <div key={idx} className="flex justify-between text-xs text-zinc-600 dark:text-zinc-300">
                  <div className="truncate max-w-[180px]">
                    <span className="font-semibold">{it.quantity}x</span> {it.name}
                    {it.selectedVariant && (
                      <span className="text-[10px] text-red-600 ml-1">({it.selectedVariant})</span>
                    )}
                  </div>
                  <span className="font-semibold text-zinc-950 dark:text-zinc-100 tabular-nums">
                    {formatNPR(it.price * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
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
              className="w-full py-3.5 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <span>{isSubmitting ? 'Sending to Kitchen...' : 'Confirm & Place Order'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-zinc-400 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Safe & direct restaurant ordering</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

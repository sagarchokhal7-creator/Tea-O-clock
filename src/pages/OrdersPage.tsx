import React, { useState, useEffect } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, getReadableFirestoreError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatDateTimeInTimezone, formatNPR } from '../lib/nepalTime';
import { Order, OrderStatus } from '../types';
import { Link } from 'react-router-dom';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import {
  ChefHat,
  RotateCcw,
  Printer,
  ChevronDown,
  ChevronUp,
  LogIn,
  ShoppingBag,
  Clock,
  Heart,
} from 'lucide-react';

const STATUS_STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Completed'];

export const OrdersPage: React.FC = () => {
  const { user } = useAuth();
  const { addItem, openCart } = useCart();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [printReceiptOrder, setPrintReceiptOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, 'orders'), where('userId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Order), id: d.id }))
          .sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
        setOrders(list);
        setLoading(false);
      },
      (error) => {
        console.error('Failed to load orders:', error);
        setLoading(false);
        showToast({
          type: 'error',
          title: 'Failed to load orders',
          message: getReadableFirestoreError(error),
        });
      }
    );

    return () => unsub();
  }, [user, showToast]);

  const handleReorder = (order: Order) => {
    order.items.forEach((item) => {
      addItem(
        {
          id: item.itemId,
          name: item.name,
          description: '',
          categoryId: '',
          price: item.price,
          imageUrl: item.imageUrl,
          isVeg: false,
          isSpicy: false,
          isBestseller: false,
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
        },
        item.selectedVariant,
        item.price,
        item.notes,
        item.quantity
      );
    });

    showToast({
      type: 'success',
      title: 'Items Added to Tray',
      message: `${order.items.length} dishes added from order #${order.id.slice(0, 6)}.`,
    });
    openCart();
  };

  const handlePrint = (order: Order) => {
    setPrintReceiptOrder(order);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
          <LogIn className="w-8 h-8" />
        </div>
        <h2 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100">
          Sign In to View Orders
        </h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Sign in to check the real-time status of your food preparation and view past tea house orders.
        </p>
        <Link
          to="/login?redirect=/orders"
          className="inline-block px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors"
        >
          Sign In Now
        </Link>
      </div>
    );
  }

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case 'Pending':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300';
      case 'Confirmed':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300';
      case 'Preparing':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300';
      case 'Ready':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300';
      case 'Completed':
        return 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300';
      case 'Cancelled':
        return 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border-red-300';
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            My Order History & Live Tracking
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            Follow the journey from tea steeping and momo steaming to your table.
          </p>
        </div>

        <Link
          to="/profile"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
        >
          <Heart className="w-3.5 h-3.5 text-red-600" />
          <span>Profile &amp; Favourites</span>
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-zinc-100 dark:bg-zinc-900 rounded-2xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
          <ShoppingBag className="w-12 h-12 text-zinc-400 mx-auto" />
          <h3 className="font-serif text-xl font-bold text-zinc-800 dark:text-zinc-200">
            No past orders found
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-sm mx-auto">
            You haven't placed an order with us yet. Head over to our menu and treat yourself!
          </p>
          <Link
            to="/menu"
            className="inline-block px-6 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs transition-colors"
          >
            Explore Menu
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isExpanded = expandedOrderId === order.id;
            const currentStepIdx = STATUS_STEPS.indexOf(order.status);

            return (
              <div
                key={order.id}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden"
              >
                {/* Header row */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-zinc-950 dark:text-zinc-100">
                        #{order.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span
                        className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg border ${getStatusColor(
                          order.status
                        )}`}
                      >
                        {order.status}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 uppercase font-semibold">
                        • {order.orderType}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Placed on{' '}
                      {formatDateTimeInTimezone(order.createdAt, {
                        timezone: settings.timezone,
                        timeFormat: settings.timeFormat,
                      })}
                      {order.tableNo && ` • ${order.tableNo}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-xs uppercase font-semibold text-zinc-500 dark:text-zinc-400 block">
                        Total
                      </span>
                      <span className="font-serif text-lg font-bold text-zinc-950 dark:text-red-400 tabular-nums">
                        {formatNPR(order.total)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      aria-label={isExpanded ? 'Collapse order details' : 'Expand order details'}
                    >
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Cancelled Reason Banner */}
                {order.status === 'Cancelled' && order.cancelReason && (
                  <div className="px-5 py-3 bg-red-50 dark:bg-red-950/30 border-b border-red-200/60 dark:border-red-900/40 text-xs text-red-700 dark:text-red-300">
                    <span className="font-bold">Cancellation Reason:</span> {order.cancelReason}
                  </div>
                )}

                {/* Live Progress Bar (if not cancelled) */}
                {order.status !== 'Cancelled' && (
                  <div className="px-5 py-4 bg-zinc-50/70 dark:bg-zinc-800/30 border-b border-zinc-100 dark:border-zinc-800">
                    <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-3 flex items-center justify-between flex-wrap gap-2">
                      <span>Kitchen Progression Status</span>
                      <span className="flex items-center gap-3">
                        {order.estimatedTime &&
                          ['Pending', 'Confirmed', 'Preparing'].includes(order.status) && (
                            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                              Est. ~{order.estimatedTime} mins
                            </span>
                          )}
                        {order.status === 'Preparing' && (
                          <span className="text-red-600 dark:text-red-400 flex items-center gap-1 font-bold animate-pulse">
                            <ChefHat className="w-4 h-4" /> Cooking now...
                          </span>
                        )}
                      </span>
                    </p>

                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {STATUS_STEPS.map((step, idx) => {
                        const isDone = currentStepIdx >= idx;
                        const isCurrent = currentStepIdx === idx;

                        return (
                          <div key={step} className="flex flex-col items-center">
                            <div
                              className={`w-full h-1.5 rounded-xl mb-1.5 transition-colors ${
                                isDone
                                  ? 'bg-emerald-500'
                                  : 'bg-zinc-200 dark:bg-zinc-700'
                              } ${isCurrent ? 'ring-2 ring-emerald-400' : ''}`}
                            />
                            <span
                              className={`text-xs truncate max-w-full ${
                                isCurrent
                                  ? 'font-bold text-zinc-950 dark:text-zinc-100'
                                  : isDone
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {step}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Collapsible Details */}
                {isExpanded && (
                  <div className="p-5 space-y-4 animate-fadeIn">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Dishes in this order:
                    </h4>

                    <div className="space-y-2">
                      {order.items.map((item, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between text-sm py-2 border-b border-zinc-100 dark:border-zinc-800"
                        >
                          <div className="flex items-center gap-3">
                            <SmartImage
                              src={item.imageUrl}
                              fallback={RESTAURANT_IMAGES.himalayanMomo}
                              alt={item.name}
                              className="w-14 aspect-[4/3] rounded-xl object-cover border border-zinc-200/80 dark:border-zinc-800"
                            />
                            <div>
                              <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                                {item.quantity}x {item.name}
                              </p>
                              {item.selectedVariant && (
                                <p className="text-xs text-red-600 dark:text-red-400">
                                  Variant: {item.selectedVariant}
                                </p>
                              )}
                              {item.notes && (
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
                                  Note: {item.notes}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="font-semibold text-zinc-950 dark:text-zinc-100 tabular-nums">
                            {formatNPR(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.deliveryAddress && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 pt-2">
                        <span className="font-bold">Delivery Address:</span> {order.deliveryAddress}
                      </p>
                    )}

                    {order.notes && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                        <span className="font-bold">Special Requests:</span> {order.notes}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="pt-3 flex flex-wrap items-center justify-end gap-3 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => handlePrint(order)}
                        className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1.5"
                      >
                        <Printer className="w-4 h-4" />
                        <span>Print Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReorder(order)}
                        className="min-h-[44px] px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Re-order Items</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* HIDDEN PRINTABLE RECEIPT TEMPLATE (Standard 80mm thermal receipt format) */}
      {printReceiptOrder && (
        <div id="printable-receipt" className="hidden">
          <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', margin: '0' }}>{settings.brandName}</h2>
            <p style={{ margin: '2px 0', fontSize: '11px' }}>{settings.address}</p>
            <p style={{ margin: '2px 0', fontSize: '11px' }}>Tel: +977 {settings.phone}</p>
            <p style={{ margin: '4px 0', borderBottom: '1px dashed #000', paddingBottom: '6px' }}>
              {settings.receiptHeaderTitle || 'Tax Invoice / Cash Receipt'}
            </p>
          </div>

          <div style={{ fontSize: '11px', marginBottom: '8px' }}>
            <p style={{ margin: '2px 0' }}>Order #: {printReceiptOrder.id.slice(0, 8).toUpperCase()}</p>
            <p style={{ margin: '2px 0' }}>Customer: {printReceiptOrder.customerName}</p>
            <p style={{ margin: '2px 0' }}>Phone: {printReceiptOrder.customerPhone}</p>
            <p style={{ margin: '2px 0' }}>Type: {printReceiptOrder.orderType.toUpperCase()} {printReceiptOrder.tableNo || ''}</p>
            <p style={{ margin: '2px 0' }}>
              Date:{' '}
              {formatDateTimeInTimezone(printReceiptOrder.createdAt, {
                timezone: settings.timezone,
                timeFormat: settings.timeFormat,
              })}
            </p>
          </div>

          <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse', marginBottom: '10px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #000' }}>
                <th style={{ textAlign: 'left', padding: '4px 0' }}>Item</th>
                <th style={{ textAlign: 'center', padding: '4px 0' }}>Qty</th>
                <th style={{ textAlign: 'right', padding: '4px 0' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {printReceiptOrder.items.map((it, i) => (
                <tr key={i} style={{ borderBottom: '1px dotted #ccc' }}>
                  <td style={{ padding: '3px 0' }}>
                    {it.name} {it.selectedVariant ? `(${it.selectedVariant})` : ''}
                  </td>
                  <td style={{ textAlign: 'center', padding: '3px 0' }}>{it.quantity}</td>
                  <td style={{ textAlign: 'right', padding: '3px 0' }}>{formatNPR(it.price * it.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ fontSize: '11px', borderTop: '1px dashed #000', paddingTop: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
              <span>Subtotal:</span>
              <span>{formatNPR(printReceiptOrder.subtotal)}</span>
            </div>
            {printReceiptOrder.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
                <span>Discount ({printReceiptOrder.couponCode}):</span>
                <span>-{formatNPR(printReceiptOrder.discount)}</span>
              </div>
            )}
            {printReceiptOrder.deliveryFee > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
                <span>Delivery:</span>
                <span>{formatNPR(printReceiptOrder.deliveryFee)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
              <span>VAT ({settings.taxPercentage}%):</span>
              <span>{formatNPR(printReceiptOrder.tax)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', margin: '2px 0' }}>
              <span>Service Charge ({settings.serviceChargePercentage}%):</span>
              <span>{formatNPR(printReceiptOrder.serviceCharge)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                margin: '6px 0 0 0',
                fontSize: '13px',
                fontWeight: 'bold',
                borderTop: '1px solid #000',
                paddingTop: '4px',
              }}
            >
              <span>Total Paid/Payable:</span>
              <span>{formatNPR(printReceiptOrder.total)}</span>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '15px', fontSize: '10px' }}>
            <p style={{ margin: '2px 0' }}>
              {settings.receiptFooterNote || `Thank you for visiting ${settings.brandName}!`}
            </p>
            <p style={{ margin: '2px 0' }}>{settings.tagline}</p>
            <p style={{ margin: '6px 0 0 0', fontWeight: 'bold' }}>Website made by Sagar</p>
          </div>
        </div>
      )}
    </div>
  );
};

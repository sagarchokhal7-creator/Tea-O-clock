import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { formatNPR, getRestaurantDateISO } from '../../lib/nepalTime';
import { Order, Review, Message } from '../../types';
import { db, getReadableFirestoreError } from '../../lib/firebase';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import {
  Banknote,
  ShoppingBag,
  Inbox,
  TrendingUp,
  Clock,
  ArrowRight,
  UtensilsCrossed,
  Star,
  FileText,
  HelpCircle,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let loaded = 0;
    const markLoaded = () => {
      loaded += 1;
      if (loaded >= 3) setLoading(false);
    };

    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Order), id: d.id }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setOrders(list);
        markLoaded();
      },
      (err) => {
        showToast({ type: 'error', title: 'Orders Load Failed', message: getReadableFirestoreError(err) });
        markLoaded();
      }
    );

    const unsubMsg = onSnapshot(
      collection(db, 'messages'),
      (snap) => {
        setMessages(snap.docs.map((d) => ({ ...(d.data() as Message), id: d.id })));
        markLoaded();
      },
      () => markLoaded()
    );

    const unsubRev = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        setReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
        markLoaded();
      },
      () => markLoaded()
    );

    return () => {
      unsubOrders();
      unsubMsg();
      unsubRev();
    };
  }, [showToast]);

  const todayStr = getRestaurantDateISO(0, settings.timezone);
  const activeValidOrders = orders.filter((o) => o.status !== 'Cancelled');
  const todayOrders = activeValidOrders.filter((o) => (o.createdAt || '').startsWith(todayStr));
  const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const totalRevenue = activeValidOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const pendingOrders = orders.filter(
    (o) => o.status === 'Pending' || o.status === 'Confirmed' || o.status === 'Preparing'
  );
  const pendingReviews = reviews.filter((r) => r.status === 'pending');
  const unreadMessages = messages.filter((m) => !m.isRead);

  const itemCounts: Record<string, { name: string; count: number; revenue: number }> = {};
  activeValidOrders.forEach((o) => {
    o.items?.forEach((it) => {
      if (!itemCounts[it.name]) {
        itemCounts[it.name] = { name: it.name, count: 0, revenue: 0 };
      }
      itemCounts[it.name].count += it.quantity;
      itemCounts[it.name].revenue += it.price * it.quantity;
    });
  });
  const topItems = Object.values(itemCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Restaurant Operations Dashboard
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Real-time snapshot of {settings.brandName} orders, revenue, and guest inquiries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/orders"
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow flex items-center gap-1.5"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Manage Orders ({pendingOrders.length} active)</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Banknote className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-zinc-500 font-medium">Today's Revenue</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
              {formatNPR(todayRevenue)}
            </h3>
            <span className="text-[10px] text-zinc-400">Total: {formatNPR(totalRevenue)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-zinc-500 font-medium">Active Kitchen Orders</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
              {pendingOrders.length}
            </h3>
            <span className="text-[10px] text-red-600 dark:text-red-400 font-semibold">
              {todayOrders.length} orders today
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-zinc-950/10 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-200 flex items-center justify-center shrink-0">
            <Inbox className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-zinc-500 font-medium">Unread Inquiries</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
              {unreadMessages.length}
            </h3>
            <span className="text-[10px] text-zinc-400">
              {pendingReviews.length} reviews to moderate
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 shadow-xs space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
            <h3 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              Recent Live Orders
            </h3>
            <Link
              to="/admin/orders"
              className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
            >
              <span>View all orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <TableSkeleton rows={4} />
          ) : orders.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No orders recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-zinc-400 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                    <th className="pb-2 font-medium">Order ID</th>
                    <th className="pb-2 font-medium">Customer</th>
                    <th className="pb-2 font-medium">Type</th>
                    <th className="pb-2 font-medium">Total</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {orders.slice(0, 6).map((order) => (
                    <tr key={order.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 font-mono font-bold text-zinc-950 dark:text-zinc-100">
                        #{order.id.slice(0, 6).toUpperCase()}
                      </td>
                      <td className="py-3">
                        <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                          {order.customerName}
                        </p>
                        <p className="text-[10px] text-zinc-400">{order.customerPhone}</p>
                      </td>
                      <td className="py-3 uppercase text-[10px] font-semibold text-zinc-500">
                        {order.orderType} {order.tableNo ? `(${order.tableNo})` : ''}
                      </td>
                      <td className="py-3 font-serif font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
                        {formatNPR(order.total)}
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            order.status === 'Pending'
                              ? 'bg-orange-100 text-orange-800'
                              : order.status === 'Preparing'
                              ? 'bg-purple-100 text-purple-800'
                              : order.status === 'Ready'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.status === 'Cancelled'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-xs space-y-4">
            <h3 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              Top Selling Dishes
            </h3>

            {topItems.length === 0 ? (
              <p className="text-xs text-zinc-500">Items will appear here as orders come in.</p>
            ) : (
              <div className="space-y-3">
                {topItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                        {idx + 1}. {item.name}
                      </p>
                      <p className="text-[10px] text-zinc-400">{item.count} orders placed</p>
                    </div>
                    <span className="font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {formatNPR(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 shadow-xs space-y-3 min-w-0">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              Quick Admin Actions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <Link
                to="/admin/menu"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <UtensilsCrossed className="w-4 h-4 text-red-600" />
                <span>Add Menu Item</span>
              </Link>
              <Link
                to="/admin/settings"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <Clock className="w-4 h-4 text-red-600" />
                <span>Adjust Hours</span>
              </Link>
              <Link
                to="/admin/coupons"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <TrendingUp className="w-4 h-4 text-red-600" />
                <span>New Coupon</span>
              </Link>
              <Link
                to="/admin/gallery"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <Star className="w-4 h-4 text-red-600" />
                <span>Add Photo</span>
              </Link>
              <Link
                to="/admin/content"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-red-600" />
                <span>Edit Pages</span>
              </Link>
              <Link
                to="/admin/faqs"
                className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2"
              >
                <HelpCircle className="w-4 h-4 text-red-600" />
                <span>Manage FAQs</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

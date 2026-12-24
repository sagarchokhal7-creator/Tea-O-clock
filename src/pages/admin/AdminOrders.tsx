import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, updateDoc } from 'firebase/firestore';
import { Order, OrderStatus } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { formatNPR, formatDateTimeInTimezone } from '../../lib/nepalTime';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { downloadCsvSafely } from '../../lib/urlSafety';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import {
  ShoppingBag,
  Search,
  Printer,
  Download,
  Clock,
  Eye,
  X,
  Trash2,
  CheckCircle2,
} from 'lucide-react';

const ALL_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready',
  'Completed',
  'Cancelled',
];

export const AdminOrders: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { settings, updateSettings } = useSiteSettings();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('Item sold out / unavailable');
  const [cancelError, setCancelError] = useState<string>('');
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [printKOTOrder, setPrintKOTOrder] = useState<Order | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [orderEtaInput, setOrderEtaInput] = useState<number>(25);

  const [prepTimeInput, setPrepTimeInput] = useState<number>(
    settings.defaultPrepTimeMinutes || 25
  );

  useEffect(() => {
    if (selectedOrder) {
      setOrderEtaInput(selectedOrder.estimatedTime ?? settings.defaultPrepTimeMinutes ?? 25);
    }
  }, [selectedOrder?.id, selectedOrder?.estimatedTime, settings.defaultPrepTimeMinutes]);

  useEffect(() => {
    setPrepTimeInput(settings.defaultPrepTimeMinutes || 25);
  }, [settings.defaultPrepTimeMinutes]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, 'orders'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Order), id: d.id }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setOrders(list);
        setSelectedOrder((prev) => (prev ? list.find((o) => o.id === prev.id) || null : null));
        setLoading(false);
      },
      (err) => {
        showToast({
          type: 'error',
          title: 'Failed to Load Orders',
          message: getReadableFirestoreError(err),
        });
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [showToast]);

  const handleUpdateStatus = async (order: Order, newStatus: OrderStatus) => {
    if (authLoading || !isAdmin || updatingOrderId === order.id) return;
    const nowIso = new Date().toISOString();
    const nextHistory = [
      ...(order.statusHistory || []),
      { status: newStatus, timestamp: nowIso },
    ].slice(-30);

    try {
      setUpdatingOrderId(order.id);
      await ensureVerifiedAdminSession();
      await updateDoc(
        doc(db, 'orders', order.id),
        stripUndefined({
          status: newStatus,
          updatedAt: nowIso,
          statusHistory: nextHistory,
        })
      );

      showToast({
        type: 'success',
        title: 'Status Updated',
        message: `Order #${order.id.slice(0, 6).toUpperCase()} is now ${newStatus}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCancelOrder = async () => {
    if (!selectedOrder || authLoading || !isAdmin || cancelling) return;
    const reason = cancelReason.trim().slice(0, 300);
    if (!reason) {
      setCancelError('Please provide a reason for cancelling this order.');
      return;
    }
    setCancelError('');
    const nowIso = new Date().toISOString();
    const nextHistory = [
      ...(selectedOrder.statusHistory || []),
      { status: 'Cancelled' as OrderStatus, timestamp: nowIso, note: reason },
    ].slice(-30);

    try {
      setCancelling(true);
      await ensureVerifiedAdminSession();
      await updateDoc(
        doc(db, 'orders', selectedOrder.id),
        stripUndefined({
          status: 'Cancelled',
          cancelReason: reason,
          updatedAt: nowIso,
          statusHistory: nextHistory,
        })
      );

      showToast({
        type: 'info',
        title: 'Order Cancelled',
        message: `Reason: ${reason}`,
      });
      setCancelModalOpen(false);
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setCancelError(msg);
      showToast({ type: 'error', title: 'Cancel Failed', message: msg });
    } finally {
      setCancelling(false);
    }
  };

  const handleSavePrepTime = async () => {
    if (authLoading || !isAdmin) return;
    const clamped = Number.isFinite(Number(prepTimeInput))
      ? Math.max(0, Math.min(300, Math.round(Number(prepTimeInput))))
      : settings.defaultPrepTimeMinutes || 25;
    setPrepTimeInput(clamped);
    if (clamped === (settings.defaultPrepTimeMinutes ?? 25)) return;
    try {
      await updateSettings({ defaultPrepTimeMinutes: clamped });
      showToast({
        type: 'success',
        title: 'Preparation Time Saved',
        message: `Default prep time set to ${clamped} minutes.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getReadableFirestoreError(err),
      });
    }
  };

  const handleTogglePaymentStatus = async (order: Order) => {
    if (authLoading || !isAdmin || updatingOrderId === order.id) return;
    const nextStatus = order.paymentStatus === 'paid' ? 'pending' : 'paid';
    try {
      setUpdatingOrderId(order.id);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      showToast({
        type: 'success',
        title: nextStatus === 'paid' ? 'Marked as Paid' : 'Marked Payment Pending',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Payment Update Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveOrderEta = async (order: Order) => {
    if (authLoading || !isAdmin || updatingOrderId === order.id) return;
    const clampedEta = Number.isFinite(Number(orderEtaInput))
      ? Math.max(0, Math.min(300, Math.round(Number(orderEtaInput))))
      : 0;
    try {
      setUpdatingOrderId(order.id);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'orders', order.id), {
        estimatedTime: clampedEta,
        updatedAt: new Date().toISOString(),
      });
      showToast({
        type: 'success',
        title: 'Order ETA Updated',
        message: `Estimated time updated to ${clampedEta} mins.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ETA Update Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleConfirmDeleteOrder = async () => {
    if (!deleteTarget || authLoading || !isAdmin) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'orders', deleteTarget.id));
      if (selectedOrder?.id === deleteTarget.id) setSelectedOrder(null);
      showToast({
        type: 'info',
        title: 'Order Deleted',
        message: `Order #${deleteTarget.id.slice(0, 6).toUpperCase()} removed.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handlePrintKOT = (order: Order) => {
    setPrintKOTOrder(order);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const handleExportCSV = () => {
    if (orders.length === 0) return;
    const headers = [
      'OrderID',
      'Date',
      'Customer',
      'Phone',
      'OrderType',
      'Table_Address',
      'Total',
      'Status',
      'PaymentMethod',
      'Notes',
    ];
    const rows = orders.map((o) => [
      o.id,
      formatDateTimeInTimezone(o.createdAt, { timezone: settings.timezone, timeFormat: settings.timeFormat }),
      o.customerName,
      o.customerPhone,
      o.orderType,
      o.tableNo || o.deliveryAddress || '',
      o.total,
      o.status,
      o.paymentMethod,
      o.notes || '',
    ]);

    downloadCsvSafely(
      `tea_oclock_orders_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (typeFilter !== 'all' && o.orderType !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = o.id.toLowerCase().includes(q);
      const matchCust = o.customerName.toLowerCase().includes(q);
      const matchPhone = o.customerPhone.includes(q);
      if (!matchId && !matchCust && !matchPhone) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Live Order Stream & Kitchen Management
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Real-time Firestore listener with automatic audio alerts and Kitchen Order Ticket (KOT) printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs">
            <Clock className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-zinc-500">Est. Prep:</span>
            <input
              type="number"
              min={0}
              max={300}
              disabled={authLoading || !isAdmin}
              value={prepTimeInput}
              onChange={(e) => setPrepTimeInput(Number(e.target.value))}
              onBlur={handleSavePrepTime}
              className="w-12 px-1 text-center font-bold bg-transparent border-b border-zinc-300 dark:border-zinc-700 disabled:opacity-50"
            />
            <span className="text-zinc-400">min</span>
          </div>

          <button
            onClick={handleExportCSV}
            disabled={orders.length === 0}
            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-zinc-900 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Order #, Customer, Phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-red-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-semibold text-zinc-700 dark:text-zinc-300 focus:outline-none"
          >
            <option value="all">All Statuses ({orders.length})</option>
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st} ({orders.filter((o) => o.status === st).length})
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-semibold text-zinc-700 dark:text-zinc-300 focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="dine-in">Dine-In</option>
            <option value="takeaway">Takeaway</option>
            <option value="delivery">Delivery</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={5} />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-zinc-400 space-y-2">
            <ShoppingBag className="w-10 h-10 mx-auto" />
            <p className="font-semibold text-sm">No orders match current filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Ref #</th>
                  <th className="py-3 px-4 font-semibold">Time</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Order Type</th>
                  <th className="py-3 px-4 font-semibold">Items</th>
                  <th className="py-3 px-4 font-semibold">Total</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-zinc-950 dark:text-zinc-100">
                      #{order.id.slice(0, 6).toUpperCase()}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-500 whitespace-nowrap">
                      {formatDateTimeInTimezone(order.createdAt, {
                        includeDate: false,
                        timezone: settings.timezone,
                        timeFormat: settings.timeFormat,
                      })}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-zinc-950 dark:text-zinc-100">
                        {order.customerName}
                      </p>
                      <p className="text-[10px] text-zinc-400 font-mono">{order.customerPhone}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold uppercase text-[10px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {order.orderType}
                      </span>
                      {order.tableNo && (
                        <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
                          {order.tableNo}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-[200px] truncate text-zinc-600 dark:text-zinc-300">
                      {order.items?.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                    </td>
                    <td className="py-3.5 px-4 font-serif font-bold text-zinc-950 dark:text-red-400 tabular-nums">
                      <div>{formatNPR(order.total)}</div>
                      <button
                        type="button"
                        disabled={updatingOrderId === order.id}
                        onClick={() => handleTogglePaymentStatus(order)}
                        className={`mt-1 px-2 py-0.5 rounded-full text-[9px] font-sans font-bold uppercase ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                        title="Click to toggle payment status"
                      >
                        {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={order.status}
                        disabled={updatingOrderId === order.id}
                        onChange={(e) => {
                          const val = e.target.value as OrderStatus;
                          if (val === 'Cancelled') {
                            setSelectedOrder(order);
                            setCancelError('');
                            setCancelModalOpen(true);
                          } else {
                            handleUpdateStatus(order, val);
                          }
                        }}
                        className={`text-[11px] font-bold uppercase rounded-lg px-2.5 py-1 focus:outline-none border disabled:opacity-50 ${
                          order.status === 'Pending'
                            ? 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950 dark:text-orange-300'
                            : order.status === 'Confirmed'
                            ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300'
                            : order.status === 'Preparing'
                            ? 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950 dark:text-purple-300'
                            : order.status === 'Ready'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300'
                            : order.status === 'Completed'
                            ? 'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300'
                            : 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {ALL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedOrder(order)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="View order details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handlePrintKOT(order)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Print KOT / Receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(order)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Delete order"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DETAIL MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-lg w-full max-h-[90vh] overflow-y-auto my-auto rounded-3xl p-4 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl relative space-y-4">
            <button
              onClick={() => setSelectedOrder(null)}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-zinc-600"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100">
                Order #{selectedOrder.id.slice(0, 8).toUpperCase()}
              </h3>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold uppercase bg-red-500/10 text-red-700 dark:text-red-300">
                {selectedOrder.status}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-zinc-500">Customer:</span>
                <span className="font-bold">{selectedOrder.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Phone:</span>
                <a
                  href={`tel:${selectedOrder.customerPhone}`}
                  className="font-bold text-red-600 underline"
                >
                  {selectedOrder.customerPhone}
                </a>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Service:</span>
                <span className="font-bold uppercase">
                  {selectedOrder.orderType} {selectedOrder.tableNo || ''}
                </span>
              </div>
              {selectedOrder.deliveryAddress && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Address:</span>
                  <span className="font-medium text-right max-w-[220px]">
                    {selectedOrder.deliveryAddress}
                  </span>
                </div>
              )}
              {selectedOrder.notes && (
                <div className="flex justify-between pt-1 border-t border-zinc-200 dark:border-zinc-700">
                  <span className="text-zinc-500">Kitchen Note:</span>
                  <span className="font-medium italic text-red-600 dark:text-red-400">
                    "{selectedOrder.notes}"
                  </span>
                </div>
              )}
              {selectedOrder.cancelReason && (
                <div className="flex justify-between pt-1 border-t border-zinc-200 dark:border-zinc-700">
                  <span className="text-zinc-500">Cancel Reason:</span>
                  <span className="font-medium text-red-600">{selectedOrder.cancelReason}</span>
                </div>
              )}
            </div>

            {/* Quick Status Buttons & Payment / ETA */}
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(['Pending', 'Confirmed', 'Preparing', 'Ready', 'Completed'] as OrderStatus[]).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={updatingOrderId === selectedOrder.id || selectedOrder.status === st}
                      onClick={() => handleUpdateStatus(selectedOrder, st)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        selectedOrder.status === st
                          ? 'bg-red-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 font-semibold">Payment:</span>
                  <button
                    type="button"
                    disabled={updatingOrderId === selectedOrder.id}
                    onClick={() => handleTogglePaymentStatus(selectedOrder)}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 ${
                      selectedOrder.paymentStatus === 'paid'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-500/15 text-red-700 dark:text-red-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedOrder.paymentStatus === 'paid' ? 'Paid (Toggle)' : 'Mark Paid'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-500 font-semibold">ETA:</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={orderEtaInput}
                    onChange={(e) => setOrderEtaInput(Number(e.target.value))}
                    className="w-14 px-2 py-1 rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-center font-bold"
                  />
                  <span className="text-zinc-400">m</span>
                  <button
                    type="button"
                    disabled={updatingOrderId === selectedOrder.id}
                    onClick={() => handleSaveOrderEta(selectedOrder)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-950 dark:bg-red-600 text-white font-bold"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 text-xs">
              {selectedOrder.items?.map((it, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-lg bg-zinc-50 dark:bg-zinc-800"
                >
                  <div>
                    <p className="font-bold">
                      {it.quantity}x {it.name}
                    </p>
                    {it.selectedVariant && (
                      <p className="text-[10px] text-red-600">Variant: {it.selectedVariant}</p>
                    )}
                    {it.notes && (
                      <p className="text-[10px] text-zinc-400 italic">"{it.notes}"</p>
                    )}
                  </div>
                  <span className="font-bold font-serif tabular-nums">
                    {formatNPR(it.price * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-zinc-500 text-xs block">Grand Total:</span>
                <span className="font-serif text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                  {formatNPR(selectedOrder.total)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handlePrintKOT(selectedOrder)}
                  className="px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print KOT</span>
                </button>

                {selectedOrder.status !== 'Cancelled' && (
                  <button
                    onClick={() => {
                      setCancelError('');
                      setCancelModalOpen(true);
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL MODAL */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-sm w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <h4 className="font-serif font-bold text-base text-red-600">
              Cancel Order Confirmation
            </h4>
            <p className="text-xs text-zinc-500">
              Please specify the cancellation reason for our kitchen logs and customer notification:
            </p>
            {cancelError && (
              <p className="text-xs text-red-600 font-medium">{cancelError}</p>
            )}
            <input
              type="text"
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelModalOpen(false)}
                className="px-3 py-1.5 text-xs text-zinc-500 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cancelling || authLoading || !isAdmin}
                onClick={handleCancelOrder}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE KOT */}
      {printKOTOrder && (
        <div id="printable-receipt" className="hidden">
          <div style={{ textAlign: 'center', borderBottom: '2px solid black', paddingBottom: '6px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>KITCHEN ORDER TICKET (KOT)</h2>
            <p style={{ margin: '2px 0', fontSize: '14px', fontWeight: 'bold' }}>
              {printKOTOrder.orderType.toUpperCase()} - {printKOTOrder.tableNo || 'PICKUP / DELIVERY'}
            </p>
            <p style={{ margin: '2px 0', fontSize: '11px' }}>
              Order #{printKOTOrder.id.slice(0, 8).toUpperCase()} • {formatDateTimeInTimezone(printKOTOrder.createdAt, { includeDate: false, timezone: settings.timezone, timeFormat: settings.timeFormat })}
            </p>
          </div>

          <div style={{ margin: '10px 0' }}>
            <table style={{ width: '100%', fontSize: '13px', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid black' }}>
                  <th style={{ textAlign: 'left', padding: '4px 0' }}>QTY</th>
                  <th style={{ textAlign: 'left', padding: '4px 0' }}>ITEM</th>
                </tr>
              </thead>
              <tbody>
                {printKOTOrder.items?.map((it, i) => (
                  <tr key={i} style={{ borderBottom: '1px dotted #888' }}>
                    <td style={{ padding: '6px 0', fontWeight: 'bold', fontSize: '15px', width: '40px' }}>
                      {it.quantity}x
                    </td>
                    <td style={{ padding: '6px 0' }}>
                      <span style={{ fontWeight: 'bold' }}>{it.name}</span>
                      {it.selectedVariant && (
                        <div style={{ fontSize: '11px', color: '#444' }}>[{it.selectedVariant}]</div>
                      )}
                      {it.notes && (
                        <div style={{ fontSize: '11px', fontStyle: 'italic', color: '#b91c1c' }}>
                          *NOTE: {it.notes}*
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {printKOTOrder.notes && (
            <div style={{ border: '1px dashed black', padding: '6px', fontSize: '11px', margin: '8px 0' }}>
              <strong>KITCHEN SPECIAL INSTRUCTION:</strong> {printKOTOrder.notes}
            </div>
          )}

          <div style={{ textAlign: 'center', fontSize: '10px', marginTop: '10px', borderTop: '1px solid black', paddingTop: '4px' }}>
            {settings.kotFooterText || `${settings.brandName} • Kitchen Pass`}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Order Record"
        message={`Permanently delete Order #${deleteTarget?.id.slice(0, 6).toUpperCase() || ''} for ${deleteTarget?.customerName || 'this customer'}?`}
        confirmLabel="Delete Order"
        loading={deleting}
        onConfirm={handleConfirmDeleteOrder}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

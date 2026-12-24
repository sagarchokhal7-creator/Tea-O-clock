import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, updateDoc } from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  ADMIN_EMAILS,
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { UserProfile, Order } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import {
  formatDateOnlyInTimezone,
  formatDateTimeInTimezone,
  formatNPR,
} from '../../lib/nepalTime';
import { Users, Search, Edit2, Trash2, ShoppingBag, X } from 'lucide-react';

export const AdminCustomers: React.FC = () => {
  const { user: currentUser, loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { settings } = useSiteSettings();
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Edit modal
  const [editingCustomer, setEditingCustomer] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'customer' | 'staff' | 'admin'>('customer');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Order history modal
  const [viewingOrdersFor, setViewingOrdersFor] = useState<UserProfile | null>(null);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as UserProfile), uid: d.id }))
          .filter((u) => {
            const email = (u.email || '').trim().toLowerCase();
            return u.role !== 'admin' && !ADMIN_EMAILS.includes(email);
          })
          .sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
        setCustomers(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        if (import.meta.env.DEV) {
          console.error('[AdminCustomers] Failed to load customers:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load customers',
          message: getReadableFirestoreError(error),
        });
      }
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(200)),
      (snap) => {
        setOrders(
          snap.docs
            .map((d) => ({ ...(d.data() as Order), id: d.id }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.error('[AdminCustomers] Failed to load orders:', error);
        }
      }
    );

    return () => {
      unsubUsers();
      unsubOrders();
    };
  }, [showToast]);

  const handleOpenEdit = (c: UserProfile) => {
    setFormError('');
    setEditingCustomer(c);
    setEditName(c.name || '');
    setEditPhone(c.phone || '');
    setEditRole(
      c.email?.toLowerCase() === ADMIN_EMAIL ? 'admin' : c.role || 'customer'
    );
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || saving || authLoading) return;
    setFormError('');

    const isPrimaryAdmin = editingCustomer.email?.toLowerCase() === ADMIN_EMAIL;
    const nextRole = isPrimaryAdmin ? 'admin' : editRole;
    if (isPrimaryAdmin && editRole !== 'admin') {
      setFormError(`The primary admin (${ADMIN_EMAIL}) must remain an admin.`);
      return;
    }

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await updateDoc(
        doc(db, 'users', editingCustomer.uid),
        stripUndefined({
          name: editName.trim().slice(0, 100),
          phone: editPhone.trim().slice(0, 30),
          role: nextRole,
        })
      );
      showToast({
        type: 'success',
        title: 'Customer Updated',
        message: `${editName.trim() || editingCustomer.email} has been updated.`,
      });
      setEditingCustomer(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || authLoading) return;
    if (deleteTarget.email?.toLowerCase() === ADMIN_EMAIL) {
      showToast({
        type: 'error',
        title: 'Action Blocked',
        message: 'Cannot delete the primary restaurant administrator account.',
      });
      setDeleteTarget(null);
      return;
    }
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'users', deleteTarget.uid));
      showToast({
        type: 'info',
        title: 'Customer Profile Deleted',
        message: `${deleteTarget.name || deleteTarget.email} was removed from users.`,
      });
      setDeleteTarget(null);
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setDeleting(false);
    }
  };

  const filteredCustomers = customers.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.role || '').toLowerCase().includes(q)
    );
  });

  const customerOrdersHistory = viewingOrdersFor
    ? orders.filter((o) => o.userId === viewingOrdersFor.uid)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Customer Directory & Loyalty
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            View, edit roles/details, inspect order histories, or manage registered users.
          </p>
        </div>

        <div className="relative w-full sm:w-72 text-xs">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, phone..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-red-600"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={5} />
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-12 text-center text-zinc-400">
            <Users className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
            <p className="text-xs font-semibold">
              {customers.length === 0
                ? 'Registered customers will appear here.'
                : 'No customers match your search.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Orders</th>
                  <th className="py-3 px-4 font-semibold">Joined</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredCustomers.map((c) => {
                  const customerOrders = orders.filter((o) => o.userId === c.uid);
                  const totalSpent = customerOrders
                    .filter((o) => o.status !== 'Cancelled')
                    .reduce((sum, o) => sum + (o.total || 0), 0);
                  const isSelf = currentUser?.uid === c.uid;

                  return (
                    <tr
                      key={c.uid}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-zinc-900 dark:text-zinc-100">
                        {c.name || 'Tea Enthusiast'}
                      </td>
                      <td className="py-3 px-4 text-zinc-500">{c.email}</td>
                      <td className="py-3 px-4 text-zinc-500">{c.phone || '—'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            c.role === 'admin'
                              ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                              : c.role === 'staff'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {c.role}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => setViewingOrdersFor(c)}
                          className="font-bold text-zinc-950 dark:text-red-400 hover:underline flex items-center gap-1"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>
                            {customerOrders.length} ({formatNPR(totalSpent)})
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-zinc-400">
                        {c.createdAt ? formatDateOnlyInTimezone(c.createdAt, settings.timezone) : 'Recent'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={authLoading || !isAdmin}
                            onClick={() => handleOpenEdit(c)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                            title="Edit customer details & role"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {!isSelf && c.email?.toLowerCase() !== ADMIN_EMAIL && (
                            <button
                              type="button"
                              disabled={authLoading || !isAdmin}
                              onClick={() => setDeleteTarget(c)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                              title="Delete customer profile"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl relative space-y-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditingCustomer(null)}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-zinc-100">
              Edit User Profile
            </h3>
            <p className="text-xs text-zinc-500">{editingCustomer.email}</p>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveCustomer} className="space-y-4 text-xs">
              <div>
                <label className="font-bold block mb-1">Full Name:</label>
                <input
                  type="text"
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Phone Number:</label>
                <input
                  type="text"
                  maxLength={30}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Account Role:</label>
                <select
                  value={editRole}
                  disabled={editingCustomer.email?.toLowerCase() === ADMIN_EMAIL}
                  onChange={(e) =>
                    setEditRole(e.target.value as 'customer' | 'staff' | 'admin')
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-semibold disabled:opacity-60"
                >
                  <option value="customer">Customer</option>
                  <option value="staff">Staff</option>
                </select>
                {editingCustomer.email?.toLowerCase() === ADMIN_EMAIL && (
                  <p className="text-[11px] text-zinc-400 mt-1">
                    Primary restaurant administrator role cannot be changed.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || authLoading || !isAdmin}
                  className="px-6 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Orders Modal */}
      {viewingOrdersFor && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-lg w-full max-h-[90vh] overflow-y-auto my-auto rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl relative space-y-4">
            <button
              onClick={() => setViewingOrdersFor(null)}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-zinc-600"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="font-serif text-xl font-bold text-zinc-900 dark:text-zinc-100">
                Orders by {viewingOrdersFor.name || viewingOrdersFor.email}
              </h3>
              <p className="text-xs text-zinc-500">
                {customerOrdersHistory.length} total orders recorded
              </p>
            </div>

            {customerOrdersHistory.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                This customer has not placed any orders yet.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2.5 text-xs">
                {customerOrdersHistory.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">
                        #{ord.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                        {ord.status}
                      </span>
                    </div>
                    <p className="text-zinc-500">
                      {ord.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-400">
                      <span>
                        {formatDateTimeInTimezone(ord.createdAt, {
                          timezone: settings.timezone,
                          timeFormat: settings.timeFormat,
                        })}
                      </span>
                      <span className="font-serif font-bold text-sm text-zinc-950 dark:text-red-400">
                        {formatNPR(ord.total)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete User Profile"
        message={`Remove profile for "${deleteTarget?.name || deleteTarget?.email || 'this user'}" from Firestore? Their past orders remain intact.`}
        confirmLabel="Delete Profile"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

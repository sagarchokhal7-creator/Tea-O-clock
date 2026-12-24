import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc, updateDoc } from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { Coupon } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { formatNPR } from '../../lib/nepalTime';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Plus, Trash2, Edit2, Tag, X, Eye, EyeOff } from 'lucide-react';

export const AdminCoupons: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { settings, updateSettings } = useSiteSettings();
  const [togglingBar, setTogglingBar] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCoupon, setEditingCoupon] = useState<Partial<Coupon> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'coupons'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Coupon), id: d.id }))
          .sort((a, b) => a.code.localeCompare(b.code));
        setCoupons(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        showToast({
          type: 'error',
          title: 'Failed to load coupons',
          message: getReadableFirestoreError(error),
        });
      }
    );
    return () => unsub();
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading || !isAdmin || saving) return;
    setFormError('');

    const code = (editingCoupon?.code?.trim().toUpperCase() || '').slice(0, 30);
    const discountType = editingCoupon?.discountType === 'flat' ? 'flat' : 'percentage';
    const discountValue = Number(editingCoupon?.discountValue ?? 0);
    const minOrder = Number(editingCoupon?.minOrder ?? 0);
    const maxDiscount = editingCoupon?.maxDiscount ? Number(editingCoupon.maxDiscount) : undefined;

    if (!code) {
      setFormError('Coupon code is required.');
      return;
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0 || discountValue > 100000) {
      setFormError('Discount value must be between 1 and 100,000.');
      return;
    }
    if (discountType === 'percentage' && discountValue > 100) {
      setFormError('Percentage discount cannot exceed 100%.');
      return;
    }
    if (!Number.isFinite(minOrder) || minOrder < 0 || minOrder > 100000) {
      setFormError('Minimum order must be between 0 and 100,000.');
      return;
    }
    if (maxDiscount !== undefined && (!Number.isFinite(maxDiscount) || maxDiscount < 0 || maxDiscount > 100000)) {
      setFormError('Max discount cap must be between 0 and 100,000.');
      return;
    }

    const sanitizedId =
      code.toLowerCase().replace(/[^a-z0-9_-]+/g, '') || `coupon-${Date.now()}`;
    const id = editingCoupon?.id || sanitizedId;

    const updatedCoupon: Coupon = stripUndefined({
      id,
      code,
      discountType,
      discountValue,
      minOrder,
      ...(maxDiscount && maxDiscount > 0 ? { maxDiscount } : {}),
      description: (editingCoupon?.description?.trim() || `${code} Promotional Discount`).slice(0, 300),
      expiryDate: (editingCoupon?.expiryDate || '2027-12-31').slice(0, 30),
      active: editingCoupon?.active !== false,
    });

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'coupons', id), updatedCoupon);
      showToast({
        type: 'success',
        title: editingCoupon?.id ? 'Coupon Updated' : 'New Coupon Created',
      });
      setEditingCoupon(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCouponActive = async (coupon: Coupon) => {
    if (authLoading || !isAdmin || togglingCouponId === coupon.id) return;
    try {
      setTogglingCouponId(coupon.id);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'coupons', coupon.id), { active: !coupon.active });
      showToast({
        type: 'info',
        title: coupon.active ? 'Coupon Disabled' : 'Coupon Activated',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Toggle Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setTogglingCouponId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || authLoading || !isAdmin || deleting) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'coupons', deleteTarget.id));
      showToast({ type: 'info', title: 'Coupon deleted' });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Promotions & Coupon Vouchers
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Create discount codes for welcome promos, seasonal festivals, or local discounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingBar}
            onClick={async () => {
              const nextVal = !settings.announcementEnabled;
              try {
                setTogglingBar(true);
                await updateSettings({ announcementEnabled: nextVal });
                showToast({
                  type: 'info',
                  title: nextVal
                    ? 'Top Announcement Bar Shown'
                    : 'Top Announcement Bar Hidden',
                });
              } catch (err) {
                showToast({
                  type: 'error',
                  title: 'Toggle Failed',
                  message: getReadableFirestoreError(err),
                });
              } finally {
                setTogglingBar(false);
              }
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
              settings.announcementEnabled
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {settings.announcementEnabled ? (
              <Eye className="w-4 h-4" />
            ) : (
              <EyeOff className="w-4 h-4" />
            )}
            <span>
              {settings.announcementEnabled
                ? 'Top Bar: Visible'
                : 'Top Bar: Hidden'}
            </span>
          </button>

          <button
            onClick={() => {
              setFormError('');
              setEditingCoupon({
                code: '',
                discountType: 'percentage',
                discountValue: 10,
                minOrder: 500,
                expiryDate: '2027-12-31',
                active: true,
              });
            }}
            className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" />
            <span>New Coupon</span>
          </button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : coupons.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-400">
          <Tag className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            No promotional coupons created yet.
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Click "New Coupon" to create your first discount voucher.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {coupons.map((c) => (
            <div
              key={c.id}
              className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-base text-zinc-950 dark:text-red-400 tracking-wider">
                  {c.code}
                </span>
                <button
                  type="button"
                  disabled={authLoading || !isAdmin || togglingCouponId === c.id}
                  onClick={() => handleToggleCouponActive(c)}
                  className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase transition-colors disabled:opacity-50 ${
                    c.active
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                  }`}
                  title="Click to toggle coupon active state"
                >
                  {c.active ? 'Active' : 'Disabled'}
                </button>
              </div>

              <p className="font-medium text-zinc-800 dark:text-zinc-200">{c.description}</p>

              <div className="text-zinc-500 space-y-1 text-[11px] pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <p>
                  Discount:{' '}
                  <span className="font-bold">
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}%`
                      : formatNPR(c.discountValue)}
                  </span>
                </p>
                <p>Min Order: {formatNPR(c.minOrder)}</p>
                {c.maxDiscount && <p>Max Discount: {formatNPR(c.maxDiscount)}</p>}
                <p>Expiry: {c.expiryDate}</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => {
                    setFormError('');
                    setEditingCoupon(c);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600"
                  title="Edit coupon"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setDeleteTarget(c)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600"
                  title="Delete coupon"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit modal */}
      {editingCoupon && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-sm w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {editingCoupon.id ? 'Edit Coupon' : 'Create Coupon Voucher'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingCoupon(null)}
                className="text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="font-bold block mb-1">Coupon Code (e.g. TEAFIRST):</label>
                <input
                  type="text"
                  value={editingCoupon.code || ''}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })
                  }
                  required
                  placeholder="POKHARA10"
                  className="w-full px-3 py-2 uppercase font-mono font-bold rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="font-bold block mb-1">Discount Type:</label>
                  <select
                    value={editingCoupon.discountType || 'percentage'}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        discountType: e.target.value as Coupon['discountType'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat Amount (Rs.)</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="font-bold block mb-1">Value:</label>
                  <input
                    type="number"
                    min={1}
                    max={editingCoupon.discountType === 'percentage' ? 100 : 100000}
                    value={editingCoupon.discountValue ?? ''}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        discountValue: Number(e.target.value),
                      })
                    }
                    required
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold block mb-1">Min Order (Rs.):</label>
                  <input
                    type="number"
                    min={0}
                    value={editingCoupon.minOrder ?? 0}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, minOrder: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Max Cap (Rs.):</label>
                  <input
                    type="number"
                    min={0}
                    value={editingCoupon.maxDiscount ?? ''}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        maxDiscount: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Promo Description:</label>
                <input
                  type="text"
                  value={editingCoupon.description || ''}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, description: e.target.value })
                  }
                  placeholder="10% off on all specialty teas"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Expiry Date:</label>
                <input
                  type="date"
                  value={editingCoupon.expiryDate || '2027-12-31'}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, expiryDate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-bold pt-1">
                <input
                  type="checkbox"
                  checked={editingCoupon.active !== false}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, active: e.target.checked })
                  }
                  className="rounded text-red-600"
                />
                <span>Active Voucher</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingCoupon(null)}
                  className="px-3 py-1.5 text-zinc-500 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || authLoading || !isAdmin}
                  className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Coupon"
        message={`Delete voucher "${deleteTarget?.code || ''}"?`}
        confirmLabel="Delete Coupon"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { GalleryItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ImageInput } from '../../components/admin/ImageInput';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { SmartImage } from '../../components/common/SmartImage';
import { isWebpageShareLink, normalizeImageUrl, RESTAURANT_IMAGES } from '../../lib/restaurantImages';
import { sanitizeImageUrl } from '../../lib/urlSafety';
import { Plus, Trash2, Edit2, Image as ImageIcon, X } from 'lucide-react';

export const AdminGallery: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<Partial<GalleryItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<GalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'gallery'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as GalleryItem), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setItems(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        if (import.meta.env.DEV) {
          console.error('[AdminGallery] Failed to load gallery:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load gallery',
          message: getReadableFirestoreError(error),
        });
      }
    );
    return () => unsub();
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || authLoading) return;
    setFormError('');

    const rawUrl = editingItem?.imageUrl?.trim() || '';
    if (!rawUrl) {
      setFormError('Please provide an image link for this gallery photo.');
      return;
    }
    if (isWebpageShareLink(rawUrl)) {
      setFormError(
        'That looks like a webpage link rather than a direct image file. Please paste the Direct Link URL.'
      );
      return;
    }

    const imageUrl = sanitizeImageUrl(normalizeImageUrl(rawUrl) || '');
    const caption = (editingItem?.caption?.trim() || '').slice(0, 200);

    if (!imageUrl) {
      setFormError('Please provide a valid public https:// image URL.');
      return;
    }
    if (!caption) {
      setFormError('Please enter a caption for this photo.');
      return;
    }

    const parsedOrder = Number(editingItem?.sortOrder ?? items.length + 1);
    const sortOrder = Math.min(10000, Math.max(0, Math.round(Number.isFinite(parsedOrder) ? parsedOrder : items.length + 1)));

    const id = editingItem?.id || `gal-${Date.now()}`;
    const payload: GalleryItem = stripUndefined({
      id,
      imageUrl,
      caption,
      category: editingItem?.category || 'ambience',
      sortOrder,
      createdAt: editingItem?.createdAt || new Date().toISOString(),
    });

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'gallery', id), payload);
      showToast({
        type: 'success',
        title: editingItem?.id ? 'Photo Updated' : 'New Photo Added to Gallery',
      });
      setEditingItem(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || authLoading) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'gallery', deleteTarget.id));
      showToast({ type: 'info', title: 'Photo deleted' });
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
            Lakeside Photo Gallery Manager
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Showcase sunset views, tea steeping rituals, and fresh culinary presentations.
          </p>
        </div>

        <button
          type="button"
          disabled={authLoading || !isAdmin}
          onClick={() => {
            setFormError('');
            setEditingItem({
              imageUrl: '',
              caption: '',
              category: 'ambience',
              sortOrder: items.length + 1,
            });
          }}
          className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add Photo</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-60 rounded-2xl bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-400">
          <ImageIcon className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            No gallery photos yet.
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Click "Add Photo" to showcase Lakeside Pokhara views and dishes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="group relative h-60 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-xs bg-zinc-100 dark:bg-zinc-800"
            >
              <SmartImage
                src={item.imageUrl}
                fallback={RESTAURANT_IMAGES.heroLakeside}
                alt={item.caption}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-3 flex flex-col justify-between">
                <div className="self-end flex items-center gap-1">
                  <button
                    type="button"
                    disabled={authLoading || !isAdmin}
                    onClick={() => {
                      setFormError('');
                      setEditingItem(item);
                    }}
                    className="p-1.5 rounded bg-black/50 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                    title="Edit photo"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={authLoading || !isAdmin}
                    onClick={() => setDeleteTarget(item)}
                    className="p-1.5 rounded bg-black/50 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                    title="Delete photo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                    {item.category}
                  </span>
                  <p className="text-white text-xs font-medium truncate">{item.caption}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {editingItem.id ? 'Edit Photo' : 'Add Photo to Gallery'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingItem(null)}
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

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <ImageInput
                label="Direct Image URL (Imgur / Postimages / Unsplash)"
                value={editingItem.imageUrl || ''}
                onChange={(val) => setEditingItem({ ...editingItem, imageUrl: val })}
                required
              />

              <div>
                <label className="font-bold block mb-1">Caption / Description:</label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="e.g. Sunset view from our second-floor balcony"
                  value={editingItem.caption || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, caption: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Gallery Category:</label>
                  <select
                    value={editingItem.category || 'ambience'}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        category: e.target.value as GalleryItem['category'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-semibold"
                  >
                    <option value="tea">Artisan Teas</option>
                    <option value="food">Momo & Cuisine</option>
                    <option value="ambience">Tea House Ambience</option>
                    <option value="lake_view">Phewa Lake Views</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold block mb-1">Sort Order:</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editingItem.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingItem(null)}
                  className="px-3 py-1.5 text-zinc-500 font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || authLoading || !isAdmin}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Photo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Gallery Photo"
        message={`Remove "${deleteTarget?.caption || 'this photo'}" from the gallery?`}
        confirmLabel="Delete Photo"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import { db, ensureVerifiedAdminSession, getReadableFirestoreError, stripUndefined } from '../../lib/firebase';
import { sanitizeExternalUrl } from '../../lib/urlSafety';
import { SocialLink } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Plus, Edit2, Trash2, Share2, X } from 'lucide-react';

export const AdminSocial: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingLink, setEditingLink] = useState<Partial<SocialLink> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SocialLink | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'socialLinks'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as SocialLink), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setLinks(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        showToast({
          type: 'error',
          title: 'Failed to load social links',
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

    const platform = (editingLink?.platform?.trim() || '').slice(0, 50);
    const rawUrl = editingLink?.url?.trim() || '';
    const url = sanitizeExternalUrl(rawUrl).slice(0, 500);

    if (!platform) {
      setFormError('Platform name is required.');
      return;
    }
    if (!url) {
      setFormError('Please enter a valid public https:// URL.');
      return;
    }

    const slugId =
      platform.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
      `social-${Date.now()}`;
    const id = editingLink?.id || slugId;
    const sortOrd = Number.isFinite(Number(editingLink?.sortOrder))
      ? Math.max(0, Math.min(10000, Math.round(Number(editingLink?.sortOrder))))
      : Math.min(10000, links.length + 1);

    const payload: SocialLink = stripUndefined({
      id,
      platform,
      url,
      icon: (editingLink?.icon || 'Share2').slice(0, 50),
      sortOrder: sortOrd,
      active: editingLink?.active !== false,
    });

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'socialLinks', id), payload);
      showToast({ type: 'success', title: 'Social Link Saved' });
      setEditingLink(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || authLoading || !isAdmin || deleting) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'socialLinks', deleteTarget.id));
      showToast({ type: 'info', title: 'Social link removed' });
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
            Social Media & Web Directory Links
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Configure your Instagram, WhatsApp, TikTok, Facebook, TripAdvisor, and Google Business links.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError('');
            setEditingLink({
              platform: '',
              url: 'https://',
              icon: 'Share2',
              sortOrder: links.length + 1,
              active: true,
            });
          }}
          className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow"
        >
          <Plus className="w-4 h-4" />
          <span>Add Profile Link</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : links.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-400">
          <Share2 className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            No social media links configured yet.
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Add your Instagram, Facebook, TikTok, or TripAdvisor profiles above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {links.map((link) => (
            <div
              key={link.id}
              className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-xs flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-zinc-900 dark:text-zinc-100">{link.platform}</h4>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                      link.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                    }`}
                  >
                    {link.active ? 'Active' : 'Hidden'}
                  </span>
                </div>
                <a
                  href={sanitizeExternalUrl(link.url) || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-400 hover:text-red-600 truncate block mt-0.5"
                >
                  {link.url}
                </a>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    setFormError('');
                    setEditingLink(link);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title="Edit link"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setDeleteTarget(link)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title="Delete link"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit modal */}
      {editingLink && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-sm w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {editingLink.id ? 'Edit Social Link' : 'Add Social Profile'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingLink(null)}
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

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Platform Name:</label>
                <input
                  type="text"
                  maxLength={50}
                  placeholder="e.g. TikTok, TripAdvisor, Instagram"
                  value={editingLink.platform || ''}
                  onChange={(e) => setEditingLink({ ...editingLink, platform: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Profile Link URL:</label>
                <input
                  type="url"
                  maxLength={500}
                  placeholder="https://..."
                  value={editingLink.url || ''}
                  onChange={(e) => setEditingLink({ ...editingLink, url: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="font-bold block mb-1">Sort Order:</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editingLink.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingLink({ ...editingLink, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-bold sm:pt-4">
                  <input
                    type="checkbox"
                    checked={editingLink.active !== false}
                    onChange={(e) => setEditingLink({ ...editingLink, active: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>Active Link</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingLink(null)}
                  className="px-3 py-1.5 text-zinc-500 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || authLoading || !isAdmin}
                  className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Social Link"
        message={`Remove ${deleteTarget?.platform || 'this social profile'} link?`}
        confirmLabel="Remove Link"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

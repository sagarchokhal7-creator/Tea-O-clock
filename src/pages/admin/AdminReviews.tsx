import React, { useState, useEffect } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  query,
  updateDoc,
} from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
} from '../../lib/firebase';
import { Review } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { formatDateOnlyInTimezone } from '../../lib/nepalTime';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Star, Trash2, MessageSquare, Sparkles, X } from 'lucide-react';

export const AdminReviews: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { settings } = useSiteSettings();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [replyingReview, setReplyingReview] = useState<Review | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [savingReply, setSavingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'reviews'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Review), id: d.id }))
          .sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
        setReviews(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        if (import.meta.env.DEV) {
          console.error('[AdminReviews] Failed to load reviews:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load reviews',
          message: getReadableFirestoreError(error),
        });
      }
    );
    return () => unsub();
  }, [showToast]);

  const handleSetStatus = async (reviewId: string, status: 'approved' | 'hidden') => {
    if (updatingId || authLoading) return;
    try {
      setUpdatingId(reviewId);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'reviews', reviewId), { status });
      showToast({
        type: 'success',
        title: status === 'approved' ? 'Review Approved' : 'Review Hidden',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleFeature = async (review: Review) => {
    if (updatingId || authLoading) return;
    try {
      setUpdatingId(review.id);
      await ensureVerifiedAdminSession();
      const next = !review.isFeatured;
      await updateDoc(doc(db, 'reviews', review.id), { isFeatured: next });
      showToast({
        type: 'info',
        title: next ? 'Featured on Home Page' : 'Removed from Home Feature',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || authLoading) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'reviews', deleteTarget.id));
      showToast({ type: 'info', title: 'Review deleted.' });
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

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingReview || savingReply || authLoading) return;
    setReplyError('');

    const trimmedReply = replyText.trim().slice(0, 1000);
    if (!trimmedReply) {
      setReplyError('Please enter a reply message before posting.');
      return;
    }

    try {
      setSavingReply(true);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'reviews', replyingReview.id), {
        reply: trimmedReply,
      });
      showToast({ type: 'success', title: 'Public Reply Saved' });
      setReplyingReview(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setReplyError(msg);
      showToast({ type: 'error', title: 'Reply Failed', message: msg });
    } finally {
      setSavingReply(false);
    }
  };

  const handleClearReply = async () => {
    if (!replyingReview || savingReply || authLoading) return;
    try {
      setSavingReply(true);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'reviews', replyingReview.id), {
        reply: deleteField(),
      });
      showToast({ type: 'info', title: 'Reply removed' });
      setReplyingReview(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setReplyError(msg);
      showToast({ type: 'error', title: 'Action Failed', message: msg });
    } finally {
      setSavingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
          Guest Reviews Moderation & Public Replies
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Approve incoming reviews, feature best testimonials on the homepage, or send grateful management responses.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : reviews.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-400">
          <Star className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            No guest reviews yet.
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Customer reviews submitted on the Reviews page will appear here for moderation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-zinc-950 text-white dark:bg-red-600 flex items-center justify-center font-bold text-sm uppercase">
                    {(rev.userName || 'G')[0]}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {rev.userName}
                    </h4>
                    <div className="flex items-center gap-2">
                      <div className="flex text-red-500">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < rev.rating ? 'fill-red-500' : 'text-zinc-300'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {formatDateOnlyInTimezone(rev.createdAt, settings.timezone)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status and Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      rev.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : rev.status === 'pending'
                        ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800'
                    }`}
                  >
                    {rev.status}
                  </span>

                  {rev.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={authLoading || !isAdmin || updatingId === rev.id}
                      onClick={() => handleSetStatus(rev.id, 'approved')}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}

                  {rev.status === 'approved' && (
                    <button
                      type="button"
                      disabled={authLoading || !isAdmin || updatingId === rev.id}
                      onClick={() => handleSetStatus(rev.id, 'hidden')}
                      className="px-3 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 text-[11px] hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Hide
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={authLoading || !isAdmin || updatingId === rev.id}
                    onClick={() => handleToggleFeature(rev)}
                    className={`p-1.5 rounded-lg border text-[11px] disabled:opacity-50 ${
                      rev.isFeatured
                        ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-400'
                    }`}
                    title="Feature on home page"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={authLoading || !isAdmin}
                    onClick={() => {
                      setReplyError('');
                      setReplyingReview(rev);
                      setReplyText(rev.reply || '');
                    }}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-red-600 disabled:opacity-50"
                    title="Public reply"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={authLoading || !isAdmin}
                    onClick={() => setDeleteTarget(rev)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 disabled:opacity-50"
                    title="Delete review"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <h5 className="font-serif font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  "{rev.title}"
                </h5>
                <p className="text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                  {rev.comment}
                </p>
              </div>

              {rev.reply && (
                <div className="p-3 rounded-xl bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 text-xs space-y-1">
                  <span className="font-bold text-red-700 dark:text-red-300">
                    Manager Reply:
                  </span>
                  <p className="italic text-zinc-700 dark:text-zinc-300">"{rev.reply}"</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reply modal */}
      {replyingReview && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                Reply to {replyingReview.userName}'s Review
              </h3>
              <button
                type="button"
                disabled={savingReply}
                onClick={() => setReplyingReview(null)}
                className="text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {replyError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {replyError}
              </div>
            )}

            <form onSubmit={handleSaveReply} className="space-y-3">
              <textarea
                rows={4}
                maxLength={1000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Thank the guest for visiting Tea O'Clock Lakeside..."
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div>
                  {replyingReview.reply && (
                    <button
                      type="button"
                      disabled={savingReply}
                      onClick={handleClearReply}
                      className="px-3 py-1.5 text-red-600 hover:underline font-semibold disabled:opacity-50"
                    >
                      Remove Reply
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingReply}
                    onClick={() => setReplyingReview(null)}
                    className="px-3 py-1.5 text-zinc-500 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingReply}
                    className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                  >
                    {savingReply ? 'Saving...' : 'Post Reply'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Review"
        message={`Permanently delete the review from ${deleteTarget?.userName || 'this guest'}?`}
        confirmLabel="Delete Review"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

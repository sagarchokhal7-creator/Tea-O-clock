import React, { useState, useEffect, useMemo } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, getReadableFirestoreError, stripUndefined } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatDateOnlyInTimezone } from '../lib/nepalTime';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import { Review } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES, isWebpageShareLink, normalizeImageUrl } from '../lib/restaurantImages';
import {
  getRemainingCooldownSeconds,
  isValidImageUrl,
  markClientCooldown,
} from '../lib/urlSafety';
import {
  Star,
  Trash2,
  Edit2,
  MessageSquare,
  LogIn,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const ReviewsPage: React.FC = () => {
  const { user, profile, isAdmin } = useAuth();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const { getSection } = usePageContent('reviews');
  const headerSec = getSection('header');

  const [approvedReviews, setApprovedReviews] = useState<Review[]>([]);
  const [ownReviews, setOwnReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [rating, setRating] = useState<number>(5);
  const [title, setTitle] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const qApproved = query(
      collection(db, 'reviews'),
      where('status', '==', 'approved'),
      limit(50)
    );
    const unsubApproved = onSnapshot(
      qApproved,
      (snap) => {
        setApprovedReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[ReviewsPage] Failed to load approved reviews:', error);
        }
        setLoading(false);
      }
    );

    let unsubOwn: (() => void) | undefined;
    if (user) {
      const qOwn = query(
        collection(db, 'reviews'),
        where('userId', '==', user.uid),
        limit(20)
      );
      unsubOwn = onSnapshot(
        qOwn,
        (snap) => {
          setOwnReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
        },
        (error) => {
          if (import.meta.env.DEV) {
            console.warn('[ReviewsPage] Failed to load user reviews:', error);
          }
        }
      );
    } else {
      setOwnReviews([]);
    }

    return () => {
      unsubApproved();
      if (unsubOwn) unsubOwn();
    };
  }, [user]);

  const reviews = useMemo(() => {
    const map = new Map<string, Review>();
    approvedReviews.forEach((r) => map.set(r.id, r));
    ownReviews.forEach((r) => {
      if (r.status !== 'hidden') {
        map.set(r.id, r);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [approvedReviews, ownReviews]);

  // Compute distribution & average based on approved reviews
  const stats = useMemo(() => {
    const approvedOnly = reviews.filter((r) => r.status === 'approved');
    if (approvedOnly.length === 0) {
      return { avg: 0, count: 0, distribution: [0, 0, 0, 0, 0] };
    }
    const totalStars = approvedOnly.reduce((sum, r) => sum + r.rating, 0);
    const avg = totalStars / approvedOnly.length;
    const distribution = [5, 4, 3, 2, 1].map(
      (star) => approvedOnly.filter((r) => Math.round(r.rating) === star).length
    );
    return { avg, count: approvedOnly.length, distribution };
  }, [reviews]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError('');
    setSubmittedNotice('');

    if (!user) {
      showToast({
        type: 'error',
        title: 'Sign In Required',
        message: 'Please sign in to post a review.',
      });
      return;
    }

    if (!title.trim() || !comment.trim()) {
      const msg = 'Please provide both a headline and your review comments.';
      setFormError(msg);
      showToast({
        type: 'error',
        title: 'Missing Fields',
        message: msg,
      });
      return;
    }

    const waitSeconds = getRemainingCooldownSeconds('review_submit', 10000);
    if (waitSeconds > 0 && !editingReviewId) {
      showToast({
        type: 'info',
        title: 'Please wait a moment',
        message: `You can post another review in ${waitSeconds}s.`,
      });
      return;
    }

    const rawPhoto = photoUrl.trim();
    if (rawPhoto && isWebpageShareLink(rawPhoto)) {
      const msg =
        'That looks like a webpage link rather than a direct image file. Please paste the Direct Link URL ending in .jpg or .png.';
      setFormError(msg);
      showToast({ type: 'error', title: 'Invalid Photo URL', message: msg });
      return;
    }

    const normalizedPhoto = rawPhoto ? normalizeImageUrl(rawPhoto) : '';
    if (rawPhoto && !isValidImageUrl(normalizedPhoto)) {
      const msg = 'Please enter a valid HTTPS image URL (e.g. https://i.imgur.com/...).';
      setFormError(msg);
      showToast({
        type: 'error',
        title: 'Invalid Photo URL',
        message: msg,
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const safeTitle = title.trim().slice(0, 150);
      const safeComment = comment.trim().slice(0, 2000);
      const safeUserPhoto =
        user.photoURL && isValidImageUrl(user.photoURL) ? user.photoURL : undefined;
      const publishDirectly = Boolean(isAdmin && user.emailVerified);

      if (editingReviewId) {
        await updateDoc(doc(db, 'reviews', editingReviewId), {
          rating,
          title: safeTitle,
          comment: safeComment,
          photoUrl: normalizedPhoto || deleteField(),
        });
        setSubmittedNotice('Your updated review has been saved.');
        showToast({
          type: 'success',
          title: 'Review Updated',
          message: 'Your updated review has been saved.',
        });
        setEditingReviewId(null);
      } else {
        const newReviewPayload = stripUndefined({
          userId: user.uid,
          userName: (
            user.displayName ||
            profile?.name ||
            user.email?.split('@')[0] ||
            'Lakeside Guest'
          ).slice(0, 100),
          ...(safeUserPhoto ? { userPhoto: safeUserPhoto } : {}),
          rating,
          title: safeTitle,
          comment: safeComment,
          ...(normalizedPhoto ? { photoUrl: normalizedPhoto } : {}),
          status: publishDirectly ? 'approved' : 'pending',
          createdAt: new Date().toISOString(),
        });

        await addDoc(collection(db, 'reviews'), newReviewPayload);
        markClientCooldown('review_submit');
        setSubmittedNotice(
          publishDirectly
            ? "Thank you! Your review has been published."
            : "Thank you! Your review has been submitted and is awaiting approval."
        );
        showToast({
          type: 'success',
          title: publishDirectly ? 'Review Published!' : 'Review Submitted for Approval!',
          message: publishDirectly
            ? "Thank you for sharing your Tea O'Clock experience."
            : 'Thank you! Your review is visible to you now and awaiting manager approval.',
        });
      }

      setTitle('');
      setComment('');
      setPhotoUrl('');
      setRating(5);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({
        type: 'error',
        title: 'Review Submission Failed',
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteOwnReview = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await deleteDoc(doc(db, 'reviews', deleteTarget.id));
      showToast({ type: 'success', title: 'Review deleted.' });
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

  const handleStartEdit = (rev: Review) => {
    setEditingReviewId(rev.id);
    setRating(rev.rating);
    setTitle(rev.title);
    setComment(rev.comment);
    setPhotoUrl(rev.photoUrl || '');
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-10">
      {/* Header */}
      {headerSec?.visible !== false && (
        <div className="max-w-2xl space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          {headerSec?.subtitle && (
            <p className="text-xs uppercase font-semibold tracking-[0.12em] text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </p>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Words from Our Guests'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {/* Ratings Overview Card */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
        {/* Left score */}
        <div className="text-center md:border-r border-zinc-200 dark:border-zinc-800 md:pr-6 space-y-2">
          <span className="font-serif text-5xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {stats.avg.toFixed(1)}
          </span>
          <div className="flex items-center justify-center gap-1 text-red-600">
            {[...Array(5)].map((_, i) => (
              <Star
                key={i}
                className={`w-4 h-4 ${
                  i < Math.round(stats.avg) ? 'fill-red-600' : 'text-zinc-300 dark:text-zinc-700'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Based on {stats.count} guest {stats.count === 1 ? 'review' : 'reviews'}
          </p>
        </div>

        {/* Middle distribution bars */}
        <div className="space-y-2 md:col-span-2">
          {[5, 4, 3, 2, 1].map((stars, idx) => {
            const count = stats.distribution[idx];
            const percent = stats.count > 0 ? (count / stats.count) * 100 : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="w-12 text-zinc-600 dark:text-zinc-400 flex items-center gap-1 tabular-nums">
                  {stars} <Star className="w-3 h-3 fill-red-600 text-red-600 inline" />
                </span>
                <div className="flex-1 h-2 rounded-sm bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-red-600 rounded-sm transition-all duration-500"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <span className="w-8 text-right font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        {/* Left 2 cols: Reviews list */}
        <div className="lg:col-span-2 space-y-6">
          <h2 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100">
            Guest Reviews ({reviews.length})
          </h2>

          {loading ? (
            <TableSkeleton rows={3} />
          ) : reviews.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
              <Star className="w-8 h-8 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
              <p className="text-xs font-semibold">
                No guest reviews yet. Be the first to share your experience!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => {
                const isOwner = user && rev.userId === user.uid;

                return (
                  <div
                    key={rev.id}
                    className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {rev.userPhoto ? (
                          <SmartImage
                            src={rev.userPhoto}
                            fallback={RESTAURANT_IMAGES.teaCraftsmanship}
                            alt={rev.userName}
                            className="w-10 h-10 rounded-xl object-cover border border-red-500/30"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-zinc-950 text-white border border-red-600/40 font-bold flex items-center justify-center text-sm uppercase">
                            {(rev.userName || 'G')[0]}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-zinc-950 dark:text-zinc-100">
                              {rev.userName}
                            </h4>
                            {rev.status === 'pending' && (
                              <span className="px-2 py-0.5 rounded-lg bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300 font-bold text-[10px] uppercase">
                                Pending Approval
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center text-red-600">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${
                                    i < rev.rating ? 'fill-red-600' : 'text-zinc-300 dark:text-zinc-700'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              {formatDateOnlyInTimezone(rev.createdAt, settings.timezone)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {isOwner && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(rev)}
                            className="w-11 h-11 rounded-xl text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center"
                            aria-label="Edit your review"
                            title="Edit your review"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rev)}
                            className="w-11 h-11 rounded-xl text-zinc-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors flex items-center justify-center"
                            aria-label="Delete your review"
                            title="Delete your review"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <h5 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                        "{rev.title}"
                      </h5>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>

                    {rev.photoUrl && (
                      <SmartImage
                        src={rev.photoUrl}
                        fallback={RESTAURANT_IMAGES.himalayanMomo}
                        alt="Guest upload"
                        className="w-44 aspect-[4/3] rounded-2xl object-cover border border-zinc-200/80 dark:border-zinc-800"
                      />
                    )}

                    {/* Public Reply by Admin */}
                    {rev.reply && (
                      <div className="p-3.5 rounded-lg bg-[#FAF8F5] dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                        <p className="font-bold text-zinc-950 dark:text-zinc-100 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                          <span>Tea O&apos;Clock Team Response:</span>
                        </p>
                        <p className="italic">&ldquo;{rev.reply}&rdquo;</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right col: Submit Review Form */}
        <div>
          <div className="sticky top-24 bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100 flex items-center justify-between">
              <span>{editingReviewId ? 'Edit Your Review' : 'Write a Review'}</span>
              {editingReviewId && (
                <button
                  onClick={() => {
                    setEditingReviewId(null);
                    setTitle('');
                    setComment('');
                    setPhotoUrl('');
                    setRating(5);
                  }}
                  className="text-zinc-400 hover:text-zinc-600 p-1 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </h3>

            {!user ? (
              <div className="p-6 text-center space-y-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl border border-zinc-200/60 dark:border-zinc-800">
                <LogIn className="w-8 h-8 text-red-600 mx-auto" />
                <p className="text-xs text-zinc-600 dark:text-zinc-300 font-medium">
                  Please sign in to rate your experience and submit photos.
                </p>
                <Link
                  to="/login?redirect=/reviews"
                  className="inline-block px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs font-bold transition-colors"
                >
                  Sign In to Review
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmitReview} noValidate className="space-y-4 text-xs">
                {submittedNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{submittedNotice}</span>
                  </div>
                )}

                {formError && (
                  <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Star rating selector */}
                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Your Rating:
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => setRating(s)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:scale-110 transition-transform"
                        aria-label={`${s} Stars`}
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= rating
                              ? 'fill-red-600 text-red-600'
                              : 'text-zinc-300 dark:text-zinc-700'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-1 font-bold text-zinc-700 dark:text-zinc-300">
                      {rating} / 5 Stars
                    </span>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Review Headline / Title:
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Best Masala Chai with Sunset View"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Your Experience:
                  </label>
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Tell other travelers about the flavors, service, and atmosphere..."
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Optional Photo URL (Imgur / Postimages direct link):
                  </label>
                  <input
                    type="url"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="https://i.imgur.com/your-dish.jpg"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600 text-base sm:text-sm"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Paste an image URL ending in .jpg/.png to attach a photo.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Submitting...'
                    : editingReviewId
                    ? 'Save Updated Review'
                    : 'Submit Review'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Your Review"
        message={`Are you sure you want to delete your review "${deleteTarget?.title || ''}"?`}
        confirmLabel="Delete Review"
        loading={deleting}
        onConfirm={handleConfirmDeleteOwnReview}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

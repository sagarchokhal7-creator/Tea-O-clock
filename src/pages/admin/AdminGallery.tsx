import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { GalleryCategory, GalleryItem, PageContent } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { mergePageContent } from '../../hooks/usePageContent';
import { ImageInput } from '../../components/admin/ImageInput';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { SmartImage } from '../../components/common/SmartImage';
import { isWebpageShareLink, normalizeImageUrl, RESTAURANT_IMAGES } from '../../lib/restaurantImages';
import {
  getGalleryCategories,
  getGalleryCategoryLabel,
  slugifyGalleryCategoryId,
} from '../../lib/galleryCategories';
import { sanitizeImageUrl } from '../../lib/urlSafety';
import { Plus, Trash2, Edit2, Image as ImageIcon, X, Tag, Eye, EyeOff } from 'lucide-react';

export const AdminGallery: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { settings, updateSettings } = useSiteSettings();
  const { showToast } = useToast();
  const galleryCategories = getGalleryCategories(settings);

  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<Partial<GalleryItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<GalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<GalleryCategory | null>(null);

  const [aboutPage, setAboutPage] = useState<PageContent>(() => mergePageContent('about'));
  const [editingSpace, setEditingSpace] = useState<{
    index: number | null;
    imageUrl: string;
    title: string;
    desc: string;
  } | null>(null);
  const [spaceFormError, setSpaceFormError] = useState('');
  const [savingSpace, setSavingSpace] = useState(false);
  const [deleteSpaceTarget, setDeleteSpaceTarget] = useState<{ index: number; title: string } | null>(null);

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

    const unsubAbout = onSnapshot(
      doc(db, 'pages', 'about'),
      (snap) => {
        setAboutPage(
          snap.exists()
            ? mergePageContent('about', snap.data() as Partial<PageContent>)
            : mergePageContent('about')
        );
      },
      () => {
        setAboutPage(mergePageContent('about'));
      }
    );

    return () => {
      unsub();
      unsubAbout();
    };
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

    const defaultCatId = galleryCategories[0]?.id || 'ambience';
    const id = editingItem?.id || `gal-${Date.now()}`;
    const payload: GalleryItem = stripUndefined({
      id,
      imageUrl,
      caption,
      category: editingItem?.category || defaultCatId,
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

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCategory || authLoading || !isAdmin) return;
    setCategoryError('');

    const label = newCategoryLabel.trim().slice(0, 60);
    if (!label) {
      setCategoryError('Enter a category name first.');
      return;
    }
    const id = slugifyGalleryCategoryId(label);
    if (!id || id === 'all') {
      setCategoryError('Please use letters or numbers for the category name.');
      return;
    }
    if (galleryCategories.length >= 30) {
      setCategoryError('You can have up to 30 gallery categories.');
      return;
    }
    if (
      galleryCategories.some(
        (c) => c.id === id || c.label.trim().toLowerCase() === label.toLowerCase()
      )
    ) {
      setCategoryError('That gallery category already exists.');
      return;
    }

    const nextCategories: GalleryCategory[] = [...galleryCategories, { id, label }];
    try {
      setSavingCategory(true);
      await updateSettings({ galleryCategories: nextCategories });
      setNewCategoryLabel('');
      showToast({
        type: 'success',
        title: 'Category Added',
        message: `"${label}" is now available in the gallery.`,
      });
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setCategoryError(msg);
      showToast({ type: 'error', title: 'Could Not Add Category', message: msg });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteCategoryTarget || savingCategory || authLoading || !isAdmin) return;
    if (galleryCategories.length <= 1) {
      showToast({
        type: 'error',
        title: 'Cannot Remove Last Category',
        message: 'Keep at least one gallery category.',
      });
      setDeleteCategoryTarget(null);
      return;
    }

    const nextCategories = galleryCategories.filter((c) => c.id !== deleteCategoryTarget.id);
    try {
      setSavingCategory(true);
      await updateSettings({ galleryCategories: nextCategories });
      showToast({
        type: 'info',
        title: 'Category Removed',
        message: `"${deleteCategoryTarget.label}" has been removed from gallery filters.`,
      });
      setDeleteCategoryTarget(null);
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setSavingCategory(false);
    }
  };

  const spacesSection = aboutPage.sections?.find((s) => s.id === 'spaces');
  const spaceCards: { imageUrl?: string; title: string; desc?: string }[] = Array.isArray(
    spacesSection?.extra?.cards
  )
    ? spacesSection.extra.cards
    : [];

  const saveAboutSpaces = async (
    nextCards: { imageUrl?: string; title: string; desc?: string }[],
    nextVisible?: boolean
  ) => {
    const hasSpaces = (aboutPage.sections || []).some((s) => s.id === 'spaces');
    const nextSections = hasSpaces
      ? aboutPage.sections.map((s) =>
          s.id === 'spaces'
            ? {
                ...s,
                visible: nextVisible !== undefined ? nextVisible : s.visible,
                extra: { ...(s.extra || {}), cards: nextCards },
              }
            : s
        )
      : [
          ...(aboutPage.sections || []),
          {
            id: 'spaces',
            name: 'Our Spaces & Kitchen Showcase',
            visible: nextVisible !== undefined ? nextVisible : true,
            subtitle: 'Our Tea House & Kitchen',
            title: 'Craftsmanship in Every Room',
            description:
              'Warm teak woodwork, handcrafted stoneware, and panoramic lakeside seating designed for slow moments.',
            extra: { cards: nextCards },
          },
        ];

    const updatedPage: PageContent = stripUndefined({
      ...aboutPage,
      pageId: 'about',
      title: (aboutPage.title || "About Us - Tea O'Clock Lakeside Pokhara").slice(0, 200),
      metaDescription: (aboutPage.metaDescription || '').slice(0, 500),
      sections: nextSections.slice(0, 30),
      updatedAt: new Date().toISOString(),
    });

    await ensureVerifiedAdminSession();
    await setDoc(doc(db, 'pages', 'about'), updatedPage);
    setAboutPage(updatedPage);
  };

  const handleToggleSpacesVisibility = async () => {
    if (savingSpace || authLoading || !isAdmin) return;
    const nextVisible = spacesSection ? spacesSection.visible === false : false;
    try {
      setSavingSpace(true);
      await saveAboutSpaces(spaceCards, nextVisible);
      showToast({
        type: 'success',
        title: nextVisible ? 'Showcase Section Visible' : 'Showcase Section Hidden',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setSavingSpace(false);
    }
  };

  const handleSaveSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpace || savingSpace || authLoading || !isAdmin) return;
    setSpaceFormError('');

    const rawUrl = editingSpace.imageUrl.trim();
    if (!rawUrl) {
      setSpaceFormError('Please provide an image URL for this showcase photo.');
      return;
    }
    if (isWebpageShareLink(rawUrl)) {
      setSpaceFormError(
        'That looks like a webpage link rather than a direct image file. Please paste the Direct Link URL.'
      );
      return;
    }
    const imageUrl = sanitizeImageUrl(normalizeImageUrl(rawUrl) || '');
    const title = editingSpace.title.trim().slice(0, 120);
    const desc = editingSpace.desc.trim().slice(0, 240);

    if (!imageUrl) {
      setSpaceFormError('Please provide a valid public https:// image URL or local asset path.');
      return;
    }
    if (!title) {
      setSpaceFormError('Please enter a title for this photo.');
      return;
    }

    const nextCard = { imageUrl, title, desc };
    const nextCards =
      editingSpace.index === null
        ? [...spaceCards, nextCard]
        : spaceCards.map((c, idx) => (idx === editingSpace.index ? nextCard : c));

    try {
      setSavingSpace(true);
      await saveAboutSpaces(nextCards);
      setEditingSpace(null);
      showToast({
        type: 'success',
        title: editingSpace.index === null ? 'Showcase Photo Added' : 'Showcase Photo Updated',
      });
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setSpaceFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSavingSpace(false);
    }
  };

  const handleConfirmDeleteSpace = async () => {
    if (!deleteSpaceTarget || savingSpace || authLoading || !isAdmin) return;
    const nextCards = spaceCards.filter((_, idx) => idx !== deleteSpaceTarget.index);
    try {
      setSavingSpace(true);
      await saveAboutSpaces(nextCards);
      showToast({ type: 'info', title: 'Showcase photo removed' });
      setDeleteSpaceTarget(null);
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setSavingSpace(false);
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
              category: galleryCategories[0]?.id || 'ambience',
              sortOrder: items.length + 1,
            });
          }}
          className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add Photo</span>
        </button>
      </div>

      {/* Gallery Categories Manager */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 shadow-xs space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-red-600 shrink-0" />
            <div>
              <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                Gallery Categories
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Add or remove filter tabs shown on the public Gallery page.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddCategory} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              maxLength={60}
              value={newCategoryLabel}
              onChange={(e) => {
                setNewCategoryLabel(e.target.value);
                if (categoryError) setCategoryError('');
              }}
              placeholder="e.g. Events & Music"
              aria-label="New gallery category name"
              className="flex-1 sm:w-52 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-red-600"
            />
            <button
              type="submit"
              disabled={savingCategory || authLoading || !isAdmin || !newCategoryLabel.trim()}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingCategory ? 'Saving...' : 'Add Category'}</span>
            </button>
          </form>
        </div>

        {categoryError && (
          <p className="text-xs text-red-600 dark:text-red-400 font-medium">{categoryError}</p>
        )}

        <div className="flex flex-wrap gap-2">
          {galleryCategories.map((cat) => {
            const count = items.filter((item) => item.category === cat.id).length;
            return (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
              >
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{cat.label}</span>
                <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">
                  {count}
                </span>
                <button
                  type="button"
                  disabled={savingCategory || authLoading || !isAdmin || galleryCategories.length <= 1}
                  onClick={() => setDeleteCategoryTarget(cat)}
                  aria-label={`Remove ${cat.label} category`}
                  title={
                    galleryCategories.length <= 1
                      ? 'Keep at least one category'
                      : `Remove ${cat.label}`
                  }
                  className="p-1 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:hover:text-zinc-400 disabled:hover:bg-transparent"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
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
                    {getGalleryCategoryLabel(item.category, galleryCategories)}
                  </span>
                  <p className="text-white text-xs font-medium truncate">{item.caption}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* About Page Showcase Photos Manager */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              About Page Showcase Photos
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Manage the &ldquo;{spacesSection?.title || 'Craftsmanship in Every Room'}&rdquo; photos shown on the About page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingSpace || authLoading || !isAdmin}
              onClick={handleToggleSpacesVisibility}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors disabled:opacity-50 ${
                !spacesSection || spacesSection.visible !== false
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {!spacesSection || spacesSection.visible !== false ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Visible</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hidden</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={savingSpace || authLoading || !isAdmin}
              onClick={() => {
                setSpaceFormError('');
                setEditingSpace({ index: null, imageUrl: '', title: '', desc: '' });
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Showcase Photo</span>
            </button>
          </div>
        </div>

        {spaceCards.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-700 text-zinc-400">
            <ImageIcon className="w-8 h-8 mx-auto mb-1.5 text-zinc-300 dark:text-zinc-600" />
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              No showcase photos configured.
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              This section is hidden on the About page until you add a photo.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {spaceCards.map((space, idx) => (
              <div
                key={idx}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900"
              >
                <SmartImage
                  src={space.imageUrl}
                  fallback={RESTAURANT_IMAGES.heroLakeside}
                  alt={space.title || 'Showcase photo'}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent p-3 flex flex-col justify-between">
                  <div className="self-end flex items-center gap-1">
                    <button
                      type="button"
                      disabled={savingSpace || authLoading || !isAdmin}
                      onClick={() => {
                        setSpaceFormError('');
                        setEditingSpace({
                          index: idx,
                          imageUrl: space.imageUrl || '',
                          title: space.title || '',
                          desc: space.desc || '',
                        });
                      }}
                      className="p-1.5 rounded bg-black/60 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                      title="Edit showcase photo"
                      aria-label={`Edit ${space.title}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingSpace || authLoading || !isAdmin}
                      onClick={() =>
                        setDeleteSpaceTarget({ index: idx, title: space.title || `Photo #${idx + 1}` })
                      }
                      className="p-1.5 rounded bg-black/60 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                      title="Delete showcase photo"
                      aria-label={`Delete ${space.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div>
                    <p className="text-white text-xs font-bold leading-snug line-clamp-1">
                      {space.title}
                    </p>
                    {space.desc && (
                      <p className="text-zinc-200 text-[11px] line-clamp-1 mt-0.5">{space.desc}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
                    value={editingItem.category || galleryCategories[0]?.id || 'ambience'}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        category: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-semibold"
                  >
                    {galleryCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                    {editingItem.category &&
                      !galleryCategories.some((c) => c.id === editingItem.category) && (
                        <option value={editingItem.category}>
                          {getGalleryCategoryLabel(editingItem.category, galleryCategories)} (Removed)
                        </option>
                      )}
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

      {/* Edit / Add Showcase Photo Modal */}
      {editingSpace && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {editingSpace.index === null ? 'Add Showcase Photo' : 'Edit Showcase Photo'}
              </h3>
              <button
                type="button"
                disabled={savingSpace}
                onClick={() => setEditingSpace(null)}
                className="text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {spaceFormError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {spaceFormError}
              </div>
            )}

            <form onSubmit={handleSaveSpace} className="space-y-4 text-xs">
              <ImageInput
                label="Image URL (Imgur / Postimages / Unsplash / Local)"
                value={editingSpace.imageUrl}
                onChange={(val) => setEditingSpace({ ...editingSpace, imageUrl: val })}
                required
              />

              <div>
                <label className="font-bold block mb-1">Title:</label>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Panoramic Phewa Lake Terrace"
                  value={editingSpace.title}
                  onChange={(e) => setEditingSpace({ ...editingSpace, title: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Description:</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  placeholder="Short description shown on the photo card"
                  value={editingSpace.desc}
                  onChange={(e) => setEditingSpace({ ...editingSpace, desc: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={savingSpace}
                  onClick={() => setEditingSpace(null)}
                  className="px-3 py-1.5 text-zinc-500 font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSpace || authLoading || !isAdmin}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {savingSpace ? 'Saving...' : 'Save Photo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteSpaceTarget)}
        title="Delete Showcase Photo"
        message={`Remove "${deleteSpaceTarget?.title || 'this photo'}" from the About page?`}
        confirmLabel="Delete Photo"
        loading={savingSpace}
        onConfirm={handleConfirmDeleteSpace}
        onCancel={() => setDeleteSpaceTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteCategoryTarget)}
        title="Remove Gallery Category"
        message={(() => {
          if (!deleteCategoryTarget) return '';
          const usedCount = items.filter((i) => i.category === deleteCategoryTarget.id).length;
          return usedCount > 0
            ? `Remove "${deleteCategoryTarget.label}" from gallery filters? The ${usedCount} existing photo${usedCount === 1 ? '' : 's'} using it will remain visible under All Photos.`
            : `Remove "${deleteCategoryTarget.label}" from gallery categories?`;
        })()}
        confirmLabel="Remove Category"
        loading={savingCategory}
        onConfirm={handleConfirmDeleteCategory}
        onCancel={() => setDeleteCategoryTarget(null)}
      />
    </div>
  );
};

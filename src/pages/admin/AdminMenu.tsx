import React, { useState, useEffect } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Category, MenuItem, MenuItemType, MenuItemVariant } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatNPR } from '../../lib/nepalTime';
import { ImageInput } from '../../components/admin/ImageInput';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { SmartImage } from '../../components/common/SmartImage';
import { isWebpageShareLink, normalizeImageUrl, RESTAURANT_IMAGES } from '../../lib/restaurantImages';
import {
  MENU_ITEM_TYPE_OPTIONS,
  getMenuItemBadge,
  resolveMenuItemType,
} from '../../lib/menuItemType';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { sanitizeImageUrl } from '../../lib/urlSafety';
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Flame,
  Star,
  FolderPlus,
  UtensilsCrossed,
  GripVertical,
  Sparkles,
} from 'lucide-react';

export const AdminMenu: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  // Edit / Add Item State
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);
  const [variantsList, setVariantsList] = useState<MenuItemVariant[]>([]);
  const [newVariantName, setNewVariantName] = useState('');
  const [newVariantPrice, setNewVariantPrice] = useState<string>('');
  const [itemFormError, setItemFormError] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  // Edit / Add Category State
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [catFormError, setCatFormError] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'item' | 'category';
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Drag-and-drop state
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [draggedCatId, setDraggedCatId] = useState<string | null>(null);

  useEffect(() => {
    let loadedCount = 0;
    const checkLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 2) setLoading(false);
    };

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Category), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setCategories(list);
        checkLoaded();
      },
      (err) => {
        showToast({
          type: 'error',
          title: 'Failed to load categories',
          message: getReadableFirestoreError(err),
        });
        checkLoaded();
      }
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'menuItems'), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as MenuItem), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setMenuItems(list);
        checkLoaded();
      },
      (err) => {
        showToast({
          type: 'error',
          title: 'Failed to load menu items',
          message: getReadableFirestoreError(err),
        });
        checkLoaded();
      }
    );

    return () => {
      unsubCats();
      unsubItems();
    };
  }, [showToast]);

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading || !isAdmin || savingItem) return;
    setItemFormError('');

    if (!editingItem?.name?.trim()) {
      setItemFormError('Please enter a dish or beverage name.');
      return;
    }
    if (!editingItem.categoryId) {
      setItemFormError('Please select a category.');
      return;
    }
    const numericPrice = Number(editingItem.price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 100000) {
      setItemFormError('Please enter a valid price between 0 and 100,000.');
      return;
    }

    const rawImageInput = editingItem.imageUrl?.trim() || '';
    const normalizedImg = rawImageInput ? normalizeImageUrl(rawImageInput) : '';
    const safeImageUrl = normalizedImg ? sanitizeImageUrl(normalizedImg) : '';
    if (rawImageInput && (!safeImageUrl || isWebpageShareLink(normalizedImg))) {
      setItemFormError('Please enter a valid direct https:// image URL.');
      return;
    }

    const itemId =
      editingItem.id ||
      `${editingItem.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'item'}-${Date.now()}`;

    const resolvedType: MenuItemType =
      editingItem.itemType || (editingItem.isVeg ? 'veg' : 'non-veg');
    const cleanCustomTag =
      resolvedType === 'other' ? (editingItem.customTag?.trim() || '').slice(0, 40) : '';
    const prepTime = Number.isFinite(Number(editingItem.preparationTime))
      ? Math.max(0, Math.min(300, Math.round(Number(editingItem.preparationTime))))
      : 15;
    const sortOrd = Number.isFinite(Number(editingItem.sortOrder))
      ? Math.max(0, Math.min(10000, Math.round(Number(editingItem.sortOrder))))
      : Math.min(10000, menuItems.length + 1);

    const newItem: MenuItem = stripUndefined({
      id: itemId,
      name: editingItem.name.trim().slice(0, 150),
      description: (editingItem.description?.trim() || '').slice(0, 1000),
      categoryId: editingItem.categoryId.slice(0, 100),
      price: numericPrice,
      imageUrl: safeImageUrl,
      isVeg: resolvedType === 'veg' || resolvedType === 'vegan',
      itemType: resolvedType,
      ...(cleanCustomTag ? { customTag: cleanCustomTag } : {}),
      isSpicy: Boolean(editingItem.isSpicy),
      isBestseller: Boolean(editingItem.isBestseller),
      isAvailable: editingItem.isAvailable !== false,
      isFeatured: Boolean(editingItem.isFeatured),
      preparationTime: prepTime,
      sortOrder: sortOrd,
      ...(variantsList.length > 0 ? { variants: variantsList.slice(0, 20) } : {}),
    });

    try {
      setSavingItem(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'menuItems', itemId), newItem);
      showToast({
        type: 'success',
        title: isNewItem ? 'New Menu Item Created!' : 'Menu Item Updated!',
      });
      setEditingItem(null);
      setVariantsList([]);
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setItemFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    if (authLoading || !isAdmin || updatingItemId === item.id) return;
    try {
      setUpdatingItemId(item.id);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'menuItems', item.id), { isAvailable: !item.isAvailable });
      showToast({
        type: 'info',
        title: item.isAvailable ? 'Marked as Sold Out' : 'Marked as Available',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleToggleFeatured = async (item: MenuItem) => {
    if (authLoading || !isAdmin || updatingItemId === item.id) return;
    try {
      setUpdatingItemId(item.id);
      await ensureVerifiedAdminSession();
      await updateDoc(doc(db, 'menuItems', item.id), { isFeatured: !item.isFeatured });
      showToast({
        type: 'info',
        title: item.isFeatured ? 'Removed from Featured' : 'Featured on Home Page',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading || !isAdmin || savingCat) return;
    setCatFormError('');

    if (!editingCategory?.name?.trim()) {
      setCatFormError('Please enter a category name.');
      return;
    }

    const cleanSlug =
      (editingCategory.slug?.trim() || editingCategory.name.trim())
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 100) || `cat-${Date.now()}`;

    const catId = editingCategory.id || cleanSlug;
    const sortOrd = Number.isFinite(Number(editingCategory.sortOrder))
      ? Math.max(0, Math.min(10000, Math.round(Number(editingCategory.sortOrder))))
      : Math.min(10000, categories.length + 1);

    const newCat: Category = stripUndefined({
      id: catId,
      name: editingCategory.name.trim().slice(0, 100),
      slug: cleanSlug,
      description: (editingCategory.description?.trim() || '').slice(0, 300),
      ...(editingCategory.icon ? { icon: editingCategory.icon.slice(0, 50) } : {}),
      active: editingCategory.active !== false,
      sortOrder: sortOrd,
    });

    try {
      setSavingCat(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'categories', catId), newCat);
      showToast({
        type: 'success',
        title: isNewCategory ? 'New Category Added' : 'Category Updated',
      });
      setEditingCategory(null);
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setCatFormError(msg);
      showToast({ type: 'error', title: 'Category Save Failed', message: msg });
    } finally {
      setSavingCat(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || authLoading || !isAdmin || deleting) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      if (deleteTarget.type === 'item') {
        await deleteDoc(doc(db, 'menuItems', deleteTarget.id));
        showToast({ type: 'info', title: 'Item removed from menu' });
      } else {
        await deleteDoc(doc(db, 'categories', deleteTarget.id));
        if (selectedCategoryId === deleteTarget.id) setSelectedCategoryId('all');
        setEditingCategory(null);
        showToast({ type: 'info', title: 'Category deleted' });
      }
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

  // Drag and drop reorder for menu items
  const handleItemDrop = async (targetItemId: string) => {
    if (reordering || authLoading || !isAdmin || !draggedItemId || draggedItemId === targetItemId) {
      setDraggedItemId(null);
      return;
    }

    const oldIdx = menuItems.findIndex((i) => i.id === draggedItemId);
    const newIdx = menuItems.findIndex((i) => i.id === targetItemId);
    if (oldIdx === -1 || newIdx === -1) {
      setDraggedItemId(null);
      return;
    }

    const reordered = [...menuItems];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    setMenuItems(reordered);
    setDraggedItemId(null);

    try {
      setReordering(true);
      await ensureVerifiedAdminSession();
      const batch = writeBatch(db);
      reordered.forEach((it, index) => {
        batch.update(doc(db, 'menuItems', it.id), { sortOrder: Math.min(10000, index + 1) });
      });
      await batch.commit();
      showToast({ type: 'success', title: 'Menu order saved' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Reorder Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setReordering(false);
    }
  };

  // Drag and drop reorder for categories
  const handleCategoryDrop = async (targetCatId: string) => {
    if (reordering || authLoading || !isAdmin || !draggedCatId || draggedCatId === targetCatId) {
      setDraggedCatId(null);
      return;
    }

    const oldIdx = categories.findIndex((c) => c.id === draggedCatId);
    const newIdx = categories.findIndex((c) => c.id === targetCatId);
    if (oldIdx === -1 || newIdx === -1) {
      setDraggedCatId(null);
      return;
    }

    const reordered = [...categories];
    const [moved] = reordered.splice(oldIdx, 1);
    reordered.splice(newIdx, 0, moved);
    setCategories(reordered);
    setDraggedCatId(null);

    try {
      setReordering(true);
      await ensureVerifiedAdminSession();
      const batch = writeBatch(db);
      reordered.forEach((cat, index) => {
        batch.update(doc(db, 'categories', cat.id), { sortOrder: Math.min(10000, index + 1) });
      });
      await batch.commit();
      showToast({ type: 'success', title: 'Category order saved' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Category Reorder Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setReordering(false);
    }
  };

  const displayedItems =
    selectedCategoryId === 'all'
      ? menuItems
      : menuItems.filter((i) => i.categoryId === selectedCategoryId);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Menu & Category Manager
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Manage teas, coffees, momos, pricing, variants, availability, and drag-and-drop order in Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => {
              setIsNewCategory(true);
              setCatFormError('');
              setEditingCategory({ active: true, sortOrder: categories.length + 1 });
            }}
            className="px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold flex items-center gap-1.5 shadow-xs hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>New Category</span>
          </button>

          <button
            onClick={() => {
              setIsNewItem(true);
              setItemFormError('');
              setEditingItem({
                categoryId:
                  selectedCategoryId !== 'all'
                    ? selectedCategoryId
                    : categories[0]?.id || 'specialty-tea',
                price: 250,
                isAvailable: true,
                isVeg: true,
                itemType: 'veg',
                customTag: '',
                isFeatured: false,
              });
              setVariantsList([]);
            }}
            className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" />
            <span>New Item</span>
          </button>
        </div>
      </div>

      {/* Category Tabs (drag-and-drop reorderable) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setSelectedCategoryId('all')}
          className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
            selectedCategoryId === 'all'
              ? 'bg-red-600 text-white shadow'
              : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
          }`}
        >
          All Categories ({menuItems.length})
        </button>

        {categories.map((cat) => (
          <div
            key={cat.id}
            draggable
            onDragStart={() => setDraggedCatId(cat.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleCategoryDrop(cat.id)}
            className={`relative group flex items-center rounded-full cursor-grab active:cursor-grabbing ${
              draggedCatId === cat.id ? 'opacity-50' : ''
            }`}
          >
            <button
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedCategoryId === cat.id
                  ? 'bg-red-600 text-white shadow'
                  : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <GripVertical className="w-3 h-3 opacity-50" />
              <span>
                {cat.name} ({menuItems.filter((i) => i.categoryId === cat.id).length})
              </span>
            </button>
            <button
              onClick={() => {
                setIsNewCategory(false);
                setCatFormError('');
                setEditingCategory(cat);
              }}
              className="ml-1 p-1 text-zinc-400 hover:text-red-600 text-xs"
              title="Edit category"
            >
              <Edit2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* Items List Table */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={6} />
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="p-12 text-center text-zinc-400 space-y-3">
            <UtensilsCrossed className="w-10 h-10 mx-auto text-zinc-300" />
            <p className="font-semibold text-sm text-zinc-700 dark:text-zinc-300">
              No menu items found
            </p>
            <p className="text-xs max-w-sm mx-auto">
              Click &quot;New Item&quot; above to add your first item to Tea O&apos;Clock&apos;s menu.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-3 font-semibold w-8">Order</th>
                  <th className="py-3 px-4 font-semibold">Image</th>
                  <th className="py-3 px-4 font-semibold">Dish Name</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Base Price</th>
                  <th className="py-3 px-4 font-semibold">Variants</th>
                  <th className="py-3 px-4 font-semibold">Tags</th>
                  <th className="py-3 px-4 font-semibold">Featured</th>
                  <th className="py-3 px-4 font-semibold">Availability</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {displayedItems.map((item) => (
                  <tr
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggedItemId(item.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleItemDrop(item.id)}
                    className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors cursor-grab active:cursor-grabbing ${
                      draggedItemId === item.id ? 'opacity-40' : ''
                    }`}
                  >
                    <td className="py-3 px-3 text-zinc-400">
                      <GripVertical className="w-4 h-4" />
                    </td>
                    <td className="py-3 px-4">
                      <SmartImage
                        src={item.imageUrl}
                        fallback={RESTAURANT_IMAGES.himalayanMomo}
                        alt={item.name}
                        className="w-12 h-12 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-zinc-900 dark:text-zinc-100">{item.name}</p>
                      <p className="text-[10px] text-zinc-400 max-w-xs truncate">
                        {item.description}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-zinc-500 font-semibold">
                      {categories.find((c) => c.id === item.categoryId)?.name || item.categoryId}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-serif font-bold text-zinc-900 dark:text-zinc-100 block">
                        {formatNPR(item.price)}
                      </span>
                      {item.preparationTime !== undefined && (
                        <span className="text-[10px] text-zinc-400 font-medium">
                          {item.preparationTime} min prep
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {item.variants && item.variants.length > 0 ? (
                        <span className="text-[10px] font-semibold text-red-600 bg-red-500/10 px-2 py-0.5 rounded">
                          {item.variants.length} styles
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400">Single</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const typeBadge = getMenuItemBadge(item);
                          return typeBadge ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${typeBadge.adminBadgeClass}`}
                            >
                              {typeBadge.shortLabel}
                            </span>
                          ) : (
                            <span className="text-[10px] text-zinc-400">No tag</span>
                          );
                        })()}
                        {item.isSpicy && (
                          <span title="Spicy">
                            <Flame className="w-3.5 h-3.5 text-red-500" />
                          </span>
                        )}
                        {item.isBestseller && (
                          <span title="Bestseller">
                            <Star className="w-3.5 h-3.5 text-red-500 fill-red-500" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={authLoading || !isAdmin || updatingItemId === item.id}
                        onClick={() => handleToggleFeatured(item)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                          item.isFeatured
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{item.isFeatured ? 'Featured' : 'Standard'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={authLoading || !isAdmin || updatingItemId === item.id}
                        onClick={() => handleToggleAvailable(item)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase transition-colors disabled:opacity-50 ${
                          item.isAvailable
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {item.isAvailable ? 'In Stock' : 'Sold Out'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setIsNewItem(false);
                            setItemFormError('');
                            setEditingItem({
                              ...item,
                              itemType: resolveMenuItemType(item),
                              customTag: item.customTag || '',
                            });
                            setVariantsList(item.variants || []);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Edit dish"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            setDeleteTarget({ type: 'item', id: item.id, name: item.name })
                          }
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Delete dish"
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

      {/* EDIT / ADD DISH MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-3xl p-4 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-lg text-zinc-900 dark:text-zinc-100">
                {isNewItem ? 'Add New Menu Item' : 'Edit Menu Item'}
              </h3>
              <button
                type="button"
                disabled={savingItem}
                onClick={() => setEditingItem(null)}
                aria-label="Close item editor"
                className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {itemFormError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-medium">
                {itemFormError}
              </div>
            )}

            <form onSubmit={handleSaveItem} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Dish Name:
                  </label>
                  <input
                    type="text"
                    value={editingItem.name || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    required
                    placeholder="e.g. Steamed Buff Momo"
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Category:
                  </label>
                  <select
                    value={editingItem.categoryId || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold"
                  >
                    {categories.length === 0 ? (
                      <option value="specialty-tea">Specialty Teas</option>
                    ) : (
                      categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Description:
                </label>
                <textarea
                  rows={2}
                  value={editingItem.description || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  placeholder="Ingredients, origin, brewing ritual..."
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Base Price (Rs.):
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.price ?? ''}
                    onChange={(e) => setEditingItem({ ...editingItem, price: Number(e.target.value) })}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Prep Time (Minutes):
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.preparationTime ?? 15}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, preparationTime: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <ImageInput
                label="Dish Image URL (Imgur, Postimages, Unsplash link)"
                value={editingItem.imageUrl || ''}
                onChange={(val) => setEditingItem({ ...editingItem, imageUrl: val })}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    Item Type / Tag:
                  </label>
                  <select
                    value={editingItem.itemType || (editingItem.isVeg ? 'veg' : 'non-veg')}
                    onChange={(e) => {
                      const nextType = e.target.value as MenuItemType;
                      setEditingItem({
                        ...editingItem,
                        itemType: nextType,
                        isVeg: nextType === 'veg' || nextType === 'vegan',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold"
                  >
                    {MENU_ITEM_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {(editingItem.itemType || (editingItem.isVeg ? 'veg' : 'non-veg')) === 'other' && (
                  <div>
                    <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                      Custom Tag Label:
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={editingItem.customTag || ''}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, customTag: e.target.value })
                      }
                      placeholder="e.g. Herbal Shisha, Mocktail, Combo"
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}
              </div>

              <div className="p-3 sm:p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.isSpicy ?? false}
                    onChange={(e) => setEditingItem({ ...editingItem, isSpicy: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>Spicy</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.isBestseller ?? false}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, isBestseller: e.target.checked })
                    }
                    className="rounded text-red-600"
                  />
                  <span>Bestseller</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.isFeatured ?? false}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, isFeatured: e.target.checked })
                    }
                    className="rounded text-red-600"
                  />
                  <span>Feature on Home</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.isAvailable !== false}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, isAvailable: e.target.checked })
                    }
                    className="rounded text-red-600"
                  />
                  <span>In Stock</span>
                </label>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-700 rounded-xl p-3.5 space-y-2 bg-zinc-50 dark:bg-zinc-800/40">
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block">
                  Item Variants / Sizes (e.g. Small / Large, Cup / Pot):
                </label>

                <div className="space-y-1.5">
                  {variantsList.map((v, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs"
                    >
                      <span className="font-semibold min-w-0 truncate">{v.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold">{formatNPR(v.price)}</span>
                        <button
                          type="button"
                          onClick={() => setVariantsList(variantsList.filter((_, idx) => idx !== i))}
                          className="text-zinc-400 hover:text-red-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Variant (e.g. Glass Infuser Pot)"
                    value={newVariantName}
                    onChange={(e) => setNewVariantName(e.target.value)}
                    className="w-full sm:flex-1 min-w-0 px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      placeholder="Price (Rs.)"
                      value={newVariantPrice}
                      onChange={(e) => setNewVariantPrice(e.target.value)}
                      className="flex-1 sm:w-24 min-w-0 px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const vName = newVariantName.trim();
                        const vPrice = Number(newVariantPrice);
                        if (!vName || newVariantPrice === '' || !Number.isFinite(vPrice) || vPrice < 0 || vPrice > 100000) {
                          setItemFormError('Enter a variant name and valid price (0 or greater).');
                          return;
                        }
                        if (variantsList.length >= 20) {
                          setItemFormError('Maximum 20 variants per item.');
                          return;
                        }
                        setItemFormError('');
                        setVariantsList([
                          ...variantsList,
                          { name: vName.slice(0, 80), price: vPrice },
                        ]);
                        setNewVariantName('');
                        setNewVariantPrice('');
                      }}
                      className="px-4 py-2 sm:py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-zinc-500 font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem || authLoading || !isAdmin}
                  className="px-6 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold shadow disabled:opacity-50"
                >
                  {savingItem ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT / ADD CATEGORY MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-sm w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {isNewCategory ? 'New Category' : 'Edit Category'}
              </h3>
              <button
                type="button"
                disabled={savingCat}
                onClick={() => setEditingCategory(null)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {catFormError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {catFormError}
              </div>
            )}

            <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Category Name:</label>
                <input
                  type="text"
                  value={editingCategory.name || ''}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, name: e.target.value })
                  }
                  required
                  placeholder="e.g. Specialty Teas"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Description:</label>
                <textarea
                  rows={2}
                  value={editingCategory.description || ''}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, description: e.target.value })
                  }
                  placeholder="Category highlights..."
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={editingCategory.active !== false}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, active: e.target.checked })
                  }
                  className="rounded text-red-600"
                />
                <span>Visible on Public Menu</span>
              </label>

              <div className="flex justify-between items-center pt-2">
                {!isNewCategory && editingCategory.id && (
                  <button
                    type="button"
                    disabled={savingCat}
                    onClick={() =>
                      setDeleteTarget({
                        type: 'category',
                        id: editingCategory.id!,
                        name: editingCategory.name || 'this category',
                      })
                    }
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Delete Category
                  </button>
                )}
                <div className="flex gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={savingCat}
                    onClick={() => setEditingCategory(null)}
                    className="px-3 py-1.5 text-zinc-500 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCat || authLoading || !isAdmin}
                    className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                  >
                    {savingCat ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-APP DELETE CONFIRMATION MODAL */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === 'category' ? 'Delete Category?' : 'Delete Menu Item?'}
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { MenuItem, Category, MenuItemType } from '../types';
import { getMenuItemBadge, resolveMenuItemType } from '../lib/menuItemType';
import { usePageContent } from '../hooks/usePageContent';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import {
  Search,
  Leaf,
  Flame,
  Star,
  Plus,
  Minus,
  Heart,
  Share2,
  X,
  SlidersHorizontal,
  Info,
  Clock,
  ShoppingBag,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';

interface MenuCardProps {
  item: MenuItem;
  cartQuantity: number;
  wishlisted: boolean;
  onQuickAdd: (item: MenuItem) => void;
  onStepQuantity: (item: MenuItem, delta: number) => void;
  onOpenCustomize: (item: MenuItem) => void;
  onToggleWishlist: (itemId: string) => void;
  onShare: (item: MenuItem) => void;
}

const MenuCard: React.FC<MenuCardProps> = React.memo(
  ({
    item,
    cartQuantity,
    wishlisted,
    onQuickAdd,
    onStepQuantity,
    onOpenCustomize,
    onToggleWishlist,
    onShare,
  }) => {
    const hasVariants = Boolean(item.variants && item.variants.length > 0);
    const typeBadge = getMenuItemBadge(item);

    return (
      <article
        className={`group bg-white dark:bg-zinc-900 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col justify-between ${
          !item.isAvailable ? 'opacity-75 grayscale-30' : ''
        }`}
      >
        <div>
          <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
            <SmartImage
              src={item.imageUrl}
              fallback={RESTAURANT_IMAGES.himalayanMomo}
              alt={item.name}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            />

            {!item.isAvailable && (
              <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center">
                <span className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold text-xs uppercase tracking-wider">
                  Sold Out Today
                </span>
              </div>
            )}

            {/* Quick Share & Wishlist Actions */}
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onShare(item)}
                className="w-10 h-10 rounded-lg bg-black/55 hover:bg-black/80 flex items-center justify-center text-white transition-colors"
                aria-label={`Share ${item.name}`}
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggleWishlist(item.id)}
                className="w-10 h-10 rounded-lg bg-black/55 hover:bg-black/80 flex items-center justify-center text-white transition-colors"
                aria-label={wishlisted ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
              >
                <Heart
                  className={`w-4 h-4 ${
                    wishlisted ? 'fill-red-500 text-red-500' : 'text-white'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="p-5">
            {(typeBadge || item.isBestseller || item.isSpicy) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                {typeBadge && (
                  <span
                    className={
                      typeBadge.type === 'veg' || typeBadge.type === 'vegan'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : ''
                    }
                  >
                    {typeBadge.label}
                  </span>
                )}
                {item.isBestseller && (
                  <>
                    {typeBadge && <span aria-hidden="true">·</span>}
                    <span className="text-red-600 dark:text-red-400">Bestseller</span>
                  </>
                )}
                {item.isSpicy && (
                  <>
                    {(typeBadge || item.isBestseller) && <span aria-hidden="true">·</span>}
                    <span>Spicy</span>
                  </>
                )}
              </div>
            )}

            <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
              {item.name}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
              {item.description}
            </p>

            {hasVariants && item.variants && (
              <p className="mt-2.5 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums leading-relaxed">
                {item.variants.map((v, idx) => (
                  <React.Fragment key={v.name}>
                    {idx > 0 && <span className="mx-1.5 text-zinc-400" aria-hidden="true">·</span>}
                    <span>
                      {v.name}: <strong className="font-semibold text-zinc-900 dark:text-zinc-200">{formatNPR(v.price)}</strong>
                    </span>
                  </React.Fragment>
                ))}
              </p>
            )}
          </div>
        </div>

        {/* Price & Action / Stepper */}
        <div className="px-5 py-4 flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium block tabular-nums">
              {item.preparationTime !== undefined && item.preparationTime > 0
                ? `~${item.preparationTime} min prep · ${hasVariants ? 'From' : 'Price'}`
                : hasVariants
                ? 'Starting from'
                : 'Price'}
            </span>
            <span className="font-serif text-lg sm:text-xl font-bold tabular-nums text-zinc-950 dark:text-white">
              {formatNPR(item.price)}
            </span>
          </div>

          {!hasVariants && cartQuantity > 0 ? (
            <div className="flex items-center border border-red-600 rounded-lg bg-red-50 dark:bg-red-950/40 overflow-hidden">
              <button
                type="button"
                onClick={() => onStepQuantity(item, -1)}
                className="w-10 h-11 flex items-center justify-center text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                aria-label={`Remove one ${item.name}`}
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold tabular-nums px-2 min-w-[26px] text-center text-zinc-950 dark:text-white">
                {cartQuantity}
              </span>
              <button
                type="button"
                onClick={() => onStepQuantity(item, 1)}
                className="w-10 h-11 flex items-center justify-center text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                aria-label={`Add one more ${item.name}`}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!item.isAvailable}
              onClick={() => (hasVariants ? onOpenCustomize(item) : onQuickAdd(item))}
              className="min-h-[42px] px-4 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>
                {hasVariants
                  ? cartQuantity > 0
                    ? `Add (${cartQuantity})`
                    : 'Choose Size'
                  : 'Add'}
              </span>
            </button>
          )}
        </div>
      </article>
    );
  }
);

MenuCard.displayName = 'MenuCard';

export const MenuPage: React.FC = () => {
  const {
    items: cartItems,
    addItem,
    updateQuantity,
    isWishlisted,
    toggleWishlist,
    totalItemsCount,
    subtotal,
    discount,
  } = useCart();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const { getSection } = usePageContent('menu');
  const headerSec = getSection('header');

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Active filters + debounced search
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [filterVegOnly, setFilterVegOnly] = useState<boolean>(false);
  const [filterItemType, setFilterItemType] = useState<MenuItemType | 'all'>('all');
  const [filterSpicyOnly, setFilterSpicyOnly] = useState<boolean>(false);
  const [filterBestsellerOnly, setFilterBestsellerOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name'>('default');

  // Modal for variants & notes
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  const categoryButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let loaded = 0;
    const markLoaded = () => {
      loaded += 1;
      if (loaded >= 2) setLoading(false);
    };

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), limit(50)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }));
        setCategories(
          source
            .filter((c) => c.active)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        );
        markLoaded();
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[MenuPage] Failed to load categories:', error);
        }
        setCategories([]);
        markLoaded();
      }
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'menuItems'), limit(250)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as MenuItem), id: d.id }));
        setItems(source.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
        markLoaded();
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[MenuPage] Failed to load menuItems:', error);
        }
        setItems([]);
        markLoaded();
      }
    );

    return () => {
      unsubCats();
      unsubItems();
    };
  }, []);

  const visibleItems = useMemo(() => {
    const activeCatIds = new Set(categories.map((c) => c.id));
    return categories.length > 0
      ? items.filter((item) => !item.categoryId || activeCatIds.has(item.categoryId))
      : items;
  }, [items, categories]);

  const categoryCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of visibleItems) {
      if (item.categoryId) {
        map[item.categoryId] = (map[item.categoryId] || 0) + 1;
      }
    }
    return map;
  }, [visibleItems]);

  const cartQtyByItemId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ci of cartItems) {
      map[ci.itemId] = (map[ci.itemId] || 0) + ci.quantity;
    }
    return map;
  }, [cartItems]);

  const hasHookahItems = useMemo(
    () => visibleItems.some((item) => item.itemType === 'hookah'),
    [visibleItems]
  );
  const hasBeverageItems = useMemo(
    () => visibleItems.some((item) => item.itemType === 'beverage'),
    [visibleItems]
  );

  const filteredItems = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return visibleItems
      .filter((item) => {
        if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) {
          return false;
        }
        if (q) {
          const matchName = item.name.toLowerCase().includes(q);
          const matchDesc = item.description.toLowerCase().includes(q);
          if (!matchName && !matchDesc) return false;
        }
        const resolvedType = resolveMenuItemType(item);
        if (filterVegOnly && resolvedType !== 'veg' && resolvedType !== 'vegan') return false;
        if (filterItemType !== 'all' && resolvedType !== filterItemType) return false;
        if (filterSpicyOnly && !item.isSpicy) return false;
        if (filterBestsellerOnly && !item.isBestseller) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
  }, [
    visibleItems,
    selectedCategory,
    debouncedQuery,
    filterVegOnly,
    filterItemType,
    filterSpicyOnly,
    filterBestsellerOnly,
    sortBy,
  ]);

  const handleSelectCategory = (catId: string) => {
    setSelectedCategory(catId);
    const btn = categoryButtonRefs.current[catId];
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const handleOpenCustomize = useCallback((item: MenuItem) => {
    setActiveItem(item);
    setSelectedVariant(item.variants && item.variants.length > 0 ? item.variants[0].name : '');
    setCustomNote('');
    setQuantity(1);
  }, []);

  const handleQuickAdd = useCallback(
    (item: MenuItem) => {
      if (!item.isAvailable) return;
      addItem(item, undefined, item.price, '', 1);
    },
    [addItem]
  );

  const handleStepQuantity = useCallback(
    (item: MenuItem, delta: number) => {
      updateQuantity(item.id, undefined, delta);
    },
    [updateQuantity]
  );

  const handleAddToCart = () => {
    if (!activeItem) return;
    const variantObj = activeItem.variants?.find((v) => v.name === selectedVariant);
    const finalPrice = variantObj ? variantObj.price : activeItem.price;

    addItem(activeItem, selectedVariant || undefined, finalPrice, customNote, quantity);
    setActiveItem(null);
  };

  const handleShare = useCallback(
    async (item: MenuItem) => {
      if (navigator.share) {
        try {
          await navigator.share({
            title: `${item.name} at ${settings.brandName}`,
            text: `Check out ${item.name} (${formatNPR(item.price)}) at ${settings.brandName}!`,
            url: window.location.href,
          });
        } catch {
          // user cancelled share
        }
      } else {
        navigator.clipboard?.writeText(window.location.href).catch(() => {});
        showToast({ type: 'success', title: 'Link copied to clipboard!' });
      }
    },
    [settings.brandName, showToast]
  );

  const clearAllFilters = () => {
    setSelectedCategory('all');
    setFilterVegOnly(false);
    setFilterItemType('all');
    setFilterSpicyOnly(false);
    setFilterBestsellerOnly(false);
    setSearchInput('');
    setDebouncedQuery('');
    setSortBy('default');
  };

  const hasActiveFilters = Boolean(
    selectedCategory !== 'all' ||
      filterVegOnly ||
      filterItemType !== 'all' ||
      filterSpicyOnly ||
      filterBestsellerOnly ||
      searchInput.trim()
  );

  const estimatedTotal = Math.max(0, subtotal - discount);

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-36 md:pb-14 space-y-6">
      {/* Header */}
      {headerSec?.visible !== false && (
        <div className="max-w-3xl space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          {headerSec?.subtitle && (
            <p className="text-xs uppercase font-semibold tracking-[0.12em] text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </p>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Our Handcrafted Menu'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {!settings.onlineOrdersEnabled && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800 flex items-center gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            {settings.onlineOrdersPausedMessage ||
              'Online ordering is temporarily paused.'}{' '}
            You can still browse our menu or call{' '}
            <a
              href={`tel:+977${settings.phone || '9856004204'}`}
              className="font-bold underline"
            >
              +977 {settings.phone || '9856004204'}
            </a>
            .
          </span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-zinc-900 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search bar */}
          <div className="relative flex-1 w-full flex items-center">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
            <label htmlFor="menu-search" className="sr-only">
              Search menu items
            </label>
            <input
              id="menu-search"
              type="search"
              placeholder="Search tea, momo, spices, dish name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-12 py-2 text-base sm:text-sm rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-red-600"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="absolute right-0 w-11 h-11 flex items-center justify-center text-zinc-500 hover:text-zinc-800 dark:hover:text-white rounded-lg"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sort dropdown */}
          <div className="w-full sm:w-auto flex items-center gap-2 shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-zinc-400 shrink-0 hidden sm:block" />
            <label htmlFor="menu-sort" className="sr-only">
              Sort menu items
            </label>
            <select
              id="menu-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 text-base sm:text-sm font-semibold rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 focus:outline-none focus:border-red-600"
            >
              <option value="default">Default Order</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name">Alphabetical</option>
            </select>
          </div>
        </div>

        {/* Harmonized Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex-nowrap">
          <button
            type="button"
            onClick={() => setFilterVegOnly(!filterVegOnly)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              filterVegOnly
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
            }`}
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>Veg</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterSpicyOnly(!filterSpicyOnly)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              filterSpicyOnly
                ? 'bg-red-600 border-red-600 text-white'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Spicy</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterBestsellerOnly(!filterBestsellerOnly)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              filterBestsellerOnly
                ? 'bg-zinc-950 border-zinc-950 dark:bg-red-600 dark:border-red-600 text-white'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Bestseller</span>
          </button>

          {hasBeverageItems && (
            <button
              type="button"
              onClick={() =>
                setFilterItemType((prev) => (prev === 'beverage' ? 'all' : 'beverage'))
              }
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                filterItemType === 'beverage'
                  ? 'bg-zinc-950 border-zinc-950 dark:bg-red-600 dark:border-red-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
              }`}
            >
              <span>Beverages</span>
            </button>
          )}

          {hasHookahItems && (
            <button
              type="button"
              onClick={() =>
                setFilterItemType((prev) => (prev === 'hookah' ? 'all' : 'hookah'))
              }
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                filterItemType === 'hookah'
                  ? 'bg-zinc-950 border-zinc-950 dark:bg-red-600 dark:border-red-600 text-white'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
              }`}
            >
              <span>Hookah</span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[40px] px-3 rounded-lg text-xs text-red-600 dark:text-red-400 hover:underline font-semibold whitespace-nowrap shrink-0 ml-auto"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Sticky Scrollable Category Tabs */}
      <div className="sticky top-[58px] md:top-[68px] min-[1200px]:top-[74px] z-30 bg-[#FAF8F5]/95 dark:bg-zinc-950/95 backdrop-blur-md -mx-4 px-4 sm:-mx-6 sm:px-6 min-[1200px]:mx-0 min-[1200px]:px-0 py-2 border-b border-zinc-200/80 dark:border-zinc-800">
        <div
          role="tablist"
          aria-label="Menu categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap"
        >
          <button
            ref={(el) => {
              categoryButtonRefs.current['all'] = el;
            }}
            role="tab"
            aria-selected={selectedCategory === 'all'}
            type="button"
            onClick={() => handleSelectCategory('all')}
            className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'all'
                ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
            }`}
          >
            All Items ({visibleItems.length})
          </button>

          {categories.map((cat) => {
            const count = categoryCountMap[cat.id] || 0;
            return (
              <button
                key={cat.id}
                ref={(el) => {
                  categoryButtonRefs.current[cat.id] = el;
                }}
                role="tab"
                aria-selected={selectedCategory === cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`min-h-[42px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
                    : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Menu Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-8 space-y-4">
          <Info className="w-10 h-10 text-zinc-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-zinc-200">
              {items.length === 0
                ? 'No menu items available yet'
                : 'No culinary items match your filters'}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-sm mx-auto">
              {items.length === 0
                ? 'Please check back soon for updated dishes and beverages.'
                : 'Try adjusting your search keywords, clearing dietary filters, or choosing a different category.'}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[44px] px-6 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center justify-center transition-colors"
            >
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filteredItems.map((item) => (
            <MenuCard
              key={item.id}
              item={item}
              cartQuantity={cartQtyByItemId[item.id] || 0}
              wishlisted={isWishlisted(item.id)}
              onQuickAdd={handleQuickAdd}
              onStepQuantity={handleStepQuantity}
              onOpenCustomize={handleOpenCustomize}
              onToggleWishlist={toggleWishlist}
              onShare={handleShare}
            />
          ))}
        </div>
      )}

      {/* Floating Mobile View Cart Bar (above MobileBottomBar) */}
      {totalItemsCount > 0 && (
        <div className="fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] left-4 right-4 z-30 md:hidden">
          <Link
            to="/cart"
            className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white shadow-xl flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className="w-5 h-5 shrink-0" />
              <span className="text-sm font-bold truncate">
                View Cart ({totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'})
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-bold text-sm tabular-nums shrink-0">
              <span>{formatNPR(estimatedTotal)}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>
      )}

      {/* CUSTOMIZE MODAL (For variant selection & notes) */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl relative">
            <button
              type="button"
              onClick={() => setActiveItem(null)}
              className="absolute top-3 right-3 w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              aria-label="Close customize modal"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100 pr-10">
              {activeItem.name}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 mb-2 leading-relaxed">
              {activeItem.description}
            </p>
            {activeItem.preparationTime !== undefined && activeItem.preparationTime > 0 && (
              <p className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 mb-4 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Estimated preparation: ~{activeItem.preparationTime} mins</span>
              </p>
            )}

            {/* Variants */}
            {activeItem.variants && activeItem.variants.length > 0 && (
              <div className="mb-4">
                <label className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-2">
                  Choose Size / Style:
                </label>
                <div className="space-y-2">
                  {activeItem.variants.map((v) => (
                    <button
                      type="button"
                      key={v.name}
                      onClick={() => setSelectedVariant(v.name)}
                      className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl border text-sm font-semibold transition-all ${
                        selectedVariant === v.name
                          ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-zinc-950 dark:text-red-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="font-bold tabular-nums">{formatNPR(v.price)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Special Requests */}
            <div className="mb-4">
              <label className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                Kitchen / Preparation Notes (Optional):
              </label>
              <input
                type="text"
                placeholder="e.g. Extra spicy, no onions, hot water on the side..."
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

            {/* Quantity */}
            <div className="flex items-center justify-between mb-6">
              <span className="text-sm font-bold text-zinc-700 dark:text-zinc-300">Quantity</span>
              <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-xl bg-zinc-50 dark:bg-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold tabular-nums min-w-[28px] text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-bold text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddToCart}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors"
              >
                Add to Tray
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

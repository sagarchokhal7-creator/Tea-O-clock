import React, { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatNPR } from '../lib/nepalTime';
import { MenuItem, Category } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import {
  Search,
  Filter,
  Leaf,
  Flame,
  Star,
  Plus,
  Heart,
  Share2,
  X,
  SlidersHorizontal,
  Info,
  Clock,
} from 'lucide-react';

export const MenuPage: React.FC = () => {
  const { addItem, isWishlisted, toggleWishlist } = useCart();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const { getSection } = usePageContent('menu');
  const headerSec = getSection('header');

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Active filters
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterVegOnly, setFilterVegOnly] = useState<boolean>(false);
  const [filterSpicyOnly, setFilterSpicyOnly] = useState<boolean>(false);
  const [filterBestsellerOnly, setFilterBestsellerOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name'>('default');

  // Modal for variants & notes
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    let loaded = 0;
    const markLoaded = () => {
      loaded += 1;
      if (loaded >= 2) setLoading(false);
    };

    const unsubCats = onSnapshot(
      collection(db, 'categories'),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }));
        setCategories(
          source
            .filter((c) => c.active)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        );
        markLoaded();
      },
      (err) => {
        console.error('Failed to load categories:', err);
        setCategories([]);
        markLoaded();
      }
    );

    const unsubItems = onSnapshot(
      collection(db, 'menuItems'),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as MenuItem), id: d.id }));
        setItems(source.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
        markLoaded();
      },
      (err) => {
        console.error('Failed to load menu items:', err);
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

  // Filter and sort items
  const filteredItems = useMemo(() => {
    return visibleItems
      .filter((item) => {
        if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchName = item.name.toLowerCase().includes(q);
          const matchDesc = item.description.toLowerCase().includes(q);
          if (!matchName && !matchDesc) return false;
        }
        if (filterVegOnly && !item.isVeg) return false;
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
    searchQuery,
    filterVegOnly,
    filterSpicyOnly,
    filterBestsellerOnly,
    sortBy,
  ]);

  const handleOpenCustomize = (item: MenuItem) => {
    setActiveItem(item);
    setSelectedVariant(item.variants && item.variants.length > 0 ? item.variants[0].name : '');
    setCustomNote('');
    setQuantity(1);
  };

  const handleAddToCart = () => {
    if (!activeItem) return;
    const variantObj = activeItem.variants?.find((v) => v.name === selectedVariant);
    const finalPrice = variantObj ? variantObj.price : activeItem.price;

    addItem(activeItem, selectedVariant || undefined, finalPrice, customNote, quantity);
    setActiveItem(null);
  };

  const handleShare = async (item: MenuItem) => {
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
      navigator.clipboard.writeText(window.location.href);
      showToast({ type: 'success', title: 'Link copied to clipboard!' });
    }
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-8">
      {/* Header */}
      {headerSec?.visible !== false && (
        <div className="text-center max-w-3xl mx-auto space-y-2.5">
          {headerSec?.subtitle && (
            <span className="text-xs uppercase font-bold tracking-widest text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </span>
          )}
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Our Handcrafted Menu'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-zinc-900 p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          {/* Search bar */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by tea, momo, spices, dish name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-red-600"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sort dropdown */}
          <div className="w-full sm:w-auto flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-zinc-400 shrink-0 hidden sm:block" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full sm:w-auto px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 focus:outline-none"
            >
              <option value="default">Default Sorting</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name">Alphabetical</option>
            </select>
          </div>
        </div>

        {/* Dietary Tag Toggles */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Filters:
          </span>

          <button
            onClick={() => setFilterVegOnly(!filterVegOnly)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              filterVegOnly
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>Vegetarian Only</span>
          </button>

          <button
            onClick={() => setFilterSpicyOnly(!filterSpicyOnly)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              filterSpicyOnly
                ? 'bg-red-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Spicy Treats</span>
          </button>

          <button
            onClick={() => setFilterBestsellerOnly(!filterBestsellerOnly)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              filterBestsellerOnly
                ? 'bg-zinc-950 dark:bg-red-600 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Bestsellers</span>
          </button>

          {(filterVegOnly || filterSpicyOnly || filterBestsellerOnly || searchQuery) && (
            <button
              onClick={() => {
                setFilterVegOnly(false);
                setFilterSpicyOnly(false);
                setFilterBestsellerOnly(false);
                setSearchQuery('');
              }}
              className="text-xs text-red-600 hover:underline ml-auto font-medium"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
            selectedCategory === 'all'
              ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
          }`}
        >
          All Items ({visibleItems.length})
        </button>

        {categories.map((cat) => {
          const count = visibleItems.filter((i) => i.categoryId === cat.id).length;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
                  : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              {cat.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Menu Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-8">
          <Info className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
          <h3 className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-200">
            {items.length === 0
              ? 'No menu items available yet'
              : 'No culinary items match your filters'}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
            {items.length === 0
              ? 'Please check back soon for updated dishes and beverages.'
              : 'Try adjusting your search keywords, clearing dietary filters, or choosing a different category.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`group bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 hover:border-red-500/40 transition-colors flex flex-col justify-between ${
                !item.isAvailable ? 'opacity-70 grayscale-30' : ''
              }`}
            >
              {/* Image & Badges */}
              <div>
                <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                  <SmartImage
                    src={item.imageUrl}
                    fallback={RESTAURANT_IMAGES.himalayanMomo}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  {/* Availability Badge */}
                  {!item.isAvailable && (
                    <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center">
                      <span className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold text-xs uppercase tracking-wider">
                        Sold Out Today
                      </span>
                    </div>
                  )}

                  {/* Dietary & Bestseller Badges */}
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    {item.isBestseller && (
                      <span className="px-2.5 py-1 rounded-xl bg-red-600 text-white font-bold text-[10px] uppercase tracking-wider">
                        Bestseller
                      </span>
                    )}
                    {item.isVeg ? (
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-semibold text-[10px] flex items-center gap-1">
                        <Leaf className="w-2.5 h-2.5" /> Veg
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-xl bg-zinc-950/90 text-white font-semibold text-[10px]">
                        Non-Veg
                      </span>
                    )}
                    {item.isSpicy && (
                      <span className="px-2.5 py-1 rounded-xl bg-red-700 text-white font-semibold text-[10px] flex items-center gap-1">
                        <Flame className="w-2.5 h-2.5" /> Spicy
                      </span>
                    )}
                  </div>

                  {/* Floating Action Icons */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    <button
                      onClick={() => handleShare(item)}
                      className="w-9 h-9 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md flex items-center justify-center text-white transition-colors"
                      title="Share dish"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => toggleWishlist(item.id)}
                      className="w-9 h-9 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md flex items-center justify-center text-white transition-colors"
                      title="Favorite"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isWishlisted(item.id) ? 'fill-red-500 text-red-500' : 'text-white'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Body */}
                <div className="p-5">
                  <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                    {item.name}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  {/* Variants display preview if present */}
                  {item.variants && item.variants.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.variants.map((v) => (
                        <span
                          key={v.name}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {v.name}: {formatNPR(v.price)}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.preparationTime !== undefined && item.preparationTime > 0 && (
                    <div className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      <span>~{item.preparationTime} min prep</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Price & Action */}
              <div className="p-5 pt-3 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800">
                <div>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-semibold block">
                    {item.variants && item.variants.length > 0 ? 'From' : 'Price'}
                  </span>
                  <span className="font-serif text-lg font-bold tabular-nums text-zinc-950 dark:text-white">
                    {formatNPR(item.price)}
                  </span>
                </div>

                <button
                  disabled={!item.isAvailable}
                  onClick={() => handleOpenCustomize(item)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:pointer-events-none"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{item.variants && item.variants.length > 0 ? 'Customize' : 'Add'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CUSTOMIZE MODAL */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl relative">
            <button
              onClick={() => setActiveItem(null)}
              className="absolute top-4 right-4 p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100 pr-8">
              {activeItem.name}
            </h3>
            <p className="text-xs text-zinc-500 mt-1 mb-2 leading-relaxed">
              {activeItem.description}
            </p>
            {activeItem.preparationTime !== undefined && activeItem.preparationTime > 0 && (
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 mb-4">
                <Clock className="w-3 h-3" />
                <span>Estimated preparation: ~{activeItem.preparationTime} mins</span>
              </p>
            )}

            {/* Variants */}
            {activeItem.variants && activeItem.variants.length > 0 && (
              <div className="mb-4">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-2">
                  Choose Size / Style:
                </label>
                <div className="space-y-2">
                  {activeItem.variants.map((v) => (
                    <button
                      key={v.name}
                      onClick={() => setSelectedVariant(v.name)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition-all ${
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
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Kitchen / Preparation Notes (Optional):
              </label>
              <input
                type="text"
                placeholder="e.g. Extra spicy, no onions, hot water on the side..."
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

            {/* Quantity */}
            <div className="flex items-center justify-between mb-6">
              <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Quantity</span>
              <div className="flex items-center gap-3 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-1 bg-zinc-50 dark:bg-zinc-800">
                <button
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 font-bold px-1"
                >
                  -
                </button>
                <span className="text-sm font-bold tabular-nums min-w-[20px] text-center">{quantity}</span>
                <button
                  onClick={() => setQuantity((q) => q + 1)}
                  className="text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 font-bold px-1"
                >
                  +
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setActiveItem(null)}
                className="flex-1 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={handleAddToCart}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow transition-colors"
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

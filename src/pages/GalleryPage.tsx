import React, { useState, useEffect } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GalleryItem } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { getGalleryCategories } from '../lib/galleryCategories';
import { SmartImage } from '../components/common/SmartImage';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import { X, ChevronLeft, ChevronRight, Maximize2, Image as ImageIcon } from 'lucide-react';

export const GalleryPage: React.FC = () => {
  const { getSection } = usePageContent('gallery');
  const { settings } = useSiteSettings();
  const headerSec = getSection('header');
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'gallery'), limit(60)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as GalleryItem), id: d.id }));
        setGallery(source.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[GalleryPage] Failed to load gallery:', error);
        }
        setGallery([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const dynamicCategories = getGalleryCategories(settings);
  const categories = [{ id: 'all', label: 'All Photos' }, ...dynamicCategories];

  useEffect(() => {
    if (
      activeCategory !== 'all' &&
      !dynamicCategories.some((cat) => cat.id === activeCategory)
    ) {
      setActiveCategory('all');
    }
  }, [activeCategory, dynamicCategories]);

  const filtered =
    activeCategory === 'all'
      ? gallery
      : gallery.filter((item) => item.category === activeCategory);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lightboxIndex === null || filtered.length === 0) return;
    setLightboxIndex((lightboxIndex - 1 + filtered.length) % filtered.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lightboxIndex === null || filtered.length === 0) return;
    setLightboxIndex((lightboxIndex + 1) % filtered.length);
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-8">
      {/* Title */}
      {headerSec?.visible !== false && (
        <div className="text-center max-w-2xl mx-auto space-y-2">
          {headerSec?.subtitle && (
            <span className="text-xs uppercase font-bold tracking-widest text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </span>
          )}
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Lakeside Moments'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {/* Category Buttons */}
      <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => {
              setActiveCategory(cat.id);
              setLightboxIndex(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeCategory === cat.id
                ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
                : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Photo Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="aspect-[4/3] rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
          <ImageIcon className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold">
            {gallery.length === 0
              ? 'No gallery photos published yet.'
              : 'No photos found in this category.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item, index) => (
            <div
              key={item.id || index}
              onClick={() => setLightboxIndex(index)}
              className="group relative aspect-[4/3] rounded-2xl overflow-hidden cursor-pointer border border-zinc-200/80 dark:border-zinc-800"
            >
              <SmartImage
                src={item.imageUrl}
                fallback={RESTAURANT_IMAGES.heroLakeside}
                alt={item.caption}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent p-5 flex flex-col justify-between">
                <div className="self-end p-2 rounded-xl bg-red-600/90 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-4 h-4" />
                </div>
                <p className="text-white text-sm font-semibold">{item.caption}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxIndex !== null && filtered[lightboxIndex] && (
        <div
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
        >
          <button
            onClick={() => setLightboxIndex(null)}
            className="absolute top-6 right-6 p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Close image"
          >
            <X className="w-6 h-6" />
          </button>

          {/* Prev */}
          <button
            onClick={handlePrev}
            className="absolute left-4 sm:left-8 p-3 rounded-xl bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          {/* Image & Caption */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] flex flex-col items-center"
          >
            <SmartImage
              src={filtered[lightboxIndex].imageUrl}
              fallback={RESTAURANT_IMAGES.heroLakeside}
              alt={filtered[lightboxIndex].caption}
              priority
              className="max-h-[75vh] w-auto rounded-2xl object-contain"
            />
            <p className="text-white text-sm mt-4 text-center font-medium bg-black/60 px-4 py-1.5 rounded-xl">
              {filtered[lightboxIndex].caption}
            </p>
          </div>

          {/* Next */}
          <button
            onClick={handleNext}
            className="absolute right-4 sm:right-8 p-3 rounded-xl bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
};

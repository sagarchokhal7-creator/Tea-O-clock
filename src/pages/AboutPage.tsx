import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GalleryItem } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { getGalleryCategories } from '../lib/galleryCategories';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import { SmartImage } from '../components/common/SmartImage';
import { Leaf, Heart, X, ChevronLeft, ChevronRight, Maximize2, Image as ImageIcon } from 'lucide-react';

const ABOUT_SPACES = [
  {
    src: RESTAURANT_IMAGES.heroLakeside,
    title: 'Panoramic Phewa Lake Terrace',
    subtitle: 'Open-air wooden balcony overlooking the Annapurna skyline at sunset',
  },
  {
    src: RESTAURANT_IMAGES.interiorBrewing,
    title: 'The Artisanal Tea Bar',
    subtitle: 'Single-estate orthodox infusions steeped to temperature in small batches',
  },
  {
    src: RESTAURANT_IMAGES.himalayanMomo,
    title: 'Himalayan Kitchen & Momo Steamer',
    subtitle: 'Hand-pleated momos served piping hot with slow-simmered jhol broth',
  },
  {
    src: RESTAURANT_IMAGES.teaCraftsmanship,
    title: 'Direct Estate Leaf Library',
    subtitle: 'Whole-leaf harvests selected directly from partner farms in Ilam & Dhankuta',
  },
];

export const AboutPage: React.FC = () => {
  const { content: aboutContent, getSection } = usePageContent('about');
  const { getSection: getGallerySection } = usePageContent('gallery');
  const { settings } = useSiteSettings();
  const location = useLocation();

  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedMemberIdx, setFailedMemberIdx] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'gallery'), limit(40)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as GalleryItem), id: d.id }));
        setGallery(source.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
        setGalleryLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[AboutPage] Failed to load gallery:', error);
        }
        setGallery([]);
        setGalleryLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (location.hash === '#gallery') {
      const el = document.getElementById('gallery');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
    }
  }, [location.hash]);

  const heroSection = getSection('hero');
  const missionSection = getSection('mission');
  const timelineSection = getSection('timeline');
  const teamSection = getSection('team');
  const ctaSection = getSection('cta');
  const galleryHeaderSec = getGallerySection('header');

  const milestones: { year: string; title: string; desc: string }[] = Array.isArray(
    timelineSection?.extra?.milestones
  )
    ? timelineSection.extra.milestones
    : [];

  const team: { name: string; role: string; photoUrl: string; bio: string }[] = Array.isArray(
    teamSection?.extra?.members
  )
    ? teamSection.extra.members
    : [];

  const dynamicGalleryCategories = getGalleryCategories(settings);
  const galleryCategories = [{ id: 'all', label: 'All Photos' }, ...dynamicGalleryCategories];

  useEffect(() => {
    if (
      activeCategory !== 'all' &&
      !dynamicGalleryCategories.some((cat) => cat.id === activeCategory)
    ) {
      setActiveCategory('all');
    }
  }, [activeCategory, dynamicGalleryCategories]);

  const filteredGallery =
    activeCategory === 'all'
      ? gallery
      : gallery.filter((item) => item.category === activeCategory);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lightboxIndex === null || filteredGallery.length === 0) return;
    setLightboxIndex((lightboxIndex - 1 + filteredGallery.length) % filteredGallery.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lightboxIndex === null || filteredGallery.length === 0) return;
    setLightboxIndex((lightboxIndex + 1) % filteredGallery.length);
  };

  return (
    <div className="space-y-12 sm:space-y-16 pb-20">
      {/* Hero Banner */}
      {(!heroSection || heroSection.visible !== false) && (
        <section className="relative py-16 sm:py-24 bg-zinc-950 text-white overflow-hidden text-center">
          <div className="absolute inset-0">
            <SmartImage
              src={heroSection?.imageUrl}
              fallback={RESTAURANT_IMAGES.aboutTeaGarden}
              alt="Misty Himalayan organic tea garden terraces in Ilam Nepal"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/75 to-black/90" />
          </div>
          <div className="relative z-10 max-w-4xl mx-auto px-4 space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-[#FAF3E8] drop-shadow-sm">
              {heroSection?.subtitle || 'Our Heritage & Philosophy'}
            </span>
            <h1 className="font-serif text-4xl sm:text-5xl font-bold text-white text-balance drop-shadow-md">
              {heroSection?.title || "The Story of Tea O'Clock"}
            </h1>
            <p className="text-sm sm:text-base text-zinc-100 max-w-2xl mx-auto leading-relaxed drop-shadow-sm">
              {heroSection?.description ||
                aboutContent.metaDescription ||
                'From the mist-crowned slopes of the high Himalayas to our lakeside sanctuary in Pokhara — every cup tells a story of patience, earth, and passion.'}
            </p>
          </div>
        </section>
      )}

      {/* Narrative Section */}
      {(!missionSection || missionSection.visible !== false) && (
        <section className="site-container">
          <div className="bg-white dark:bg-zinc-900 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-6 sm:p-10 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 leading-tight text-balance">
                  {missionSection?.title || 'Rooted in Himalayan Mist & Pure Mountain Waters'}
                </h2>
                <p className="text-zinc-600 dark:text-zinc-300 text-sm sm:text-base leading-relaxed">
                  {missionSection?.description ||
                    "Nepal's tea culture runs deep into the verdant valleys of eastern hills."}
                </p>
                {missionSection?.extra?.secondParagraph && (
                  <p className="text-zinc-600 dark:text-zinc-300 text-sm leading-relaxed">
                    {missionSection.extra.secondParagraph}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-start gap-3">
                  <Leaf className="w-5 h-5 text-zinc-950 dark:text-white shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-zinc-950 dark:text-zinc-100">
                      {missionSection?.extra?.card1Title || '100% Organic Sourcing'}
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {missionSection?.extra?.card1Desc || 'Zero synthetic fertilizers or pesticides.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Heart className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-zinc-950 dark:text-zinc-100">
                      {missionSection?.extra?.card2Title || 'Fair Trade Support'}
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {missionSection?.extra?.card2Desc || 'Ethical wages directly to farming families.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-full bg-zinc-900">
              <SmartImage
                src={missionSection?.imageUrl}
                fallback={RESTAURANT_IMAGES.lakesideBalcony}
                alt="Evening wooden balcony dining overlooking calm lake waters at Tea O'Clock"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* Inside Our Lakeside Restaurant Photography Showcase */}
      <section className="site-container">
        <div className="max-w-2xl mb-8 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-red-600 dark:text-red-400 mb-1.5">
            Our Tea House &amp; Kitchen
          </p>
          <h2 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
            Craftsmanship in Every Room
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
            Warm teak woodwork, handcrafted stoneware, and panoramic lakeside seating designed for slow moments.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {ABOUT_SPACES.map((space, idx) => (
            <div
              key={idx}
              className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
            >
              <SmartImage
                src={space.src}
                fallback={RESTAURANT_IMAGES.heroLakeside}
                alt={space.title}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-6 flex flex-col justify-end">
                <h3 className="font-serif text-lg font-bold text-white">{space.title}</h3>
                <p className="text-xs text-zinc-200 mt-1">{space.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Timeline */}
      {(!timelineSection || timelineSection.visible !== false) && milestones.length > 0 && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
              {timelineSection?.title || 'Our Journey Along Phewa Lake'}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              {timelineSection?.subtitle || 'Milestones from our humble beginnings to today.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            {milestones.map((m, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between"
              >
                <div>
                  <span className="font-serif text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                    {m.year}
                  </span>
                  <h3 className="font-bold text-sm text-zinc-950 dark:text-zinc-100 mt-2">
                    {m.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
                    {m.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Team */}
      {(!teamSection || teamSection.visible !== false) && team.length > 0 && (
        <section className="site-container">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="font-serif text-3xl font-bold text-zinc-950 dark:text-zinc-100">
              {teamSection?.title || 'Meet the Masters Behind Your Cup'}
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
              {teamSection?.subtitle || 'Dedicated hearts crafting unforgettable Pokhara memories.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {team.map((member, i) => {
              const showFallback = !member.photoUrl || failedMemberIdx[i];
              const initials = member.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={i}
                  className="bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 text-center p-6 space-y-4"
                >
                  {showFallback ? (
                    <div className="w-24 h-24 rounded-2xl mx-auto bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center font-serif text-2xl font-bold text-zinc-700 dark:text-zinc-200">
                      {initials}
                    </div>
                  ) : (
                    <SmartImage
                      src={member.photoUrl}
                      fallback={RESTAURANT_IMAGES.teaCraftsmanship}
                      alt={member.name}
                      onError={() => setFailedMemberIdx((prev) => ({ ...prev, [i]: true }))}
                      className="w-24 h-24 rounded-2xl object-cover mx-auto border border-zinc-200 dark:border-zinc-700"
                    />
                  )}
                  <div>
                    <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100">
                      {member.name}
                    </h3>
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-0.5">
                      {member.role}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {member.bio}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Gallery Section inside About */}
      {galleryHeaderSec?.visible !== false && (
        <section id="gallery" className="site-container space-y-6 scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            {galleryHeaderSec?.subtitle && (
              <span className="text-xs uppercase font-bold tracking-widest text-red-600 dark:text-red-400">
                {galleryHeaderSec.subtitle}
              </span>
            )}
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
              {galleryHeaderSec?.title || 'Lakeside Moments & Photo Gallery'}
            </h2>
            {galleryHeaderSec?.description && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {galleryHeaderSec.description}
              </p>
            )}
          </div>

          {/* Interactive Category Filter Controls */}
          <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {galleryCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  setLightboxIndex(null);
                }}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-zinc-950 text-white dark:bg-red-600 dark:text-white'
                    : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {galleryLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="aspect-[4/3] rounded-xl bg-zinc-200 dark:bg-zinc-800" />
              ))}
            </div>
          ) : filteredGallery.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
              <ImageIcon className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
              <p className="text-xs font-semibold">
                {gallery.length === 0
                  ? 'No gallery photos published yet.'
                  : 'No photos found in this category.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredGallery.map((item, index) => (
                <div
                  key={item.id || index}
                  onClick={() => setLightboxIndex(index)}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer border border-zinc-200 dark:border-zinc-800 bg-zinc-900"
                >
                  <SmartImage
                    src={item.imageUrl}
                    fallback={RESTAURANT_IMAGES.heroLakeside}
                    alt={item.caption}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-5 flex flex-col justify-between">
                    <div className="self-end p-2 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                      <Maximize2 className="w-4 h-4" />
                    </div>
                    <p className="text-white text-sm font-semibold">{item.caption}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxIndex !== null && filteredGallery[lightboxIndex] && (
        <div
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-6 right-6 p-2.5 rounded-lg bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Close image"
          >
            <X className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-4 sm:left-8 p-3 rounded-lg bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] flex flex-col items-center"
          >
            <SmartImage
              src={filteredGallery[lightboxIndex].imageUrl}
              fallback={RESTAURANT_IMAGES.heroLakeside}
              alt={filteredGallery[lightboxIndex].caption}
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
            <p className="text-white text-sm mt-4 text-center font-medium bg-black/60 px-4 py-2 rounded-lg backdrop-blur-sm">
              {filteredGallery[lightboxIndex].caption}
            </p>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="absolute right-4 sm:right-8 p-3 rounded-lg bg-white/10 text-white hover:bg-white/25 transition-colors"
            aria-label="Next image"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* CTA */}
      {(!ctaSection || ctaSection.visible !== false) && (
        <section className="max-w-5xl mx-auto px-4 text-center">
          <div className="bg-white dark:bg-zinc-900 p-8 sm:p-10 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white">
              {ctaSection?.title || 'Come Share a Cup with Us in Lakeside'}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
              {ctaSection?.description ||
                'Whether you just stepped off the trekking trail or are savoring a relaxed morning, our doors are open.'}
            </p>
            <div className="pt-2">
              <Link
                to={
                  ctaSection?.buttonLink && ctaSection.buttonLink !== '/reservation'
                    ? ctaSection.buttonLink
                    : '/menu'
                }
                className="min-h-[44px] px-6 py-2.5 rounded-lg bg-red-600 text-white font-semibold text-sm hover:bg-red-700 transition-colors inline-flex items-center justify-center"
              >
                {ctaSection?.buttonText &&
                !/reserv|book\s*table/i.test(ctaSection.buttonText)
                  ? ctaSection.buttonText
                  : 'Explore Our Menu'}
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { usePageContent } from '../hooks/usePageContent';
import { formatNPR } from '../lib/nepalTime';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import { getMenuItemBadge } from '../lib/menuItemType';
import { DEFAULT_FAQS } from '../lib/seedData';
import {
  sanitizeExternalUrl,
  sanitizeGoogleMapsEmbedUrl,
  sanitizeInternalOrExternalLink,
} from '../lib/urlSafety';
import { Coupon, FaqItem, GalleryItem, MenuItem, Review } from '../types';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { SmartImage } from '../components/common/SmartImage';
import { LazyMapEmbed } from '../components/common/LazyMapEmbed';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  MapPin,
  Star,
  CheckCircle2,
  Heart,
  Leaf,
  ChevronRight,
  Plus,
  Minus,
  Tag,
  Copy,
  Check,
  UtensilsCrossed,
  Instagram,
  Facebook,
  Youtube,
  Video,
  MessageCircle,
  Compass,
  Share2,
  Phone,
  Navigation,
  X,
  ChevronDown,
  ChevronUp,
  Mail,
} from 'lucide-react';

const RESTAURANT_MOMENTS = [
  {
    src: RESTAURANT_IMAGES.interiorBrewing,
    caption: 'Artisanal Loose-Leaf Tea Bar',
    detail: 'Freshly steeped Ilam & spiced masala infusions',
  },
  {
    src: RESTAURANT_IMAGES.himalayanMomo,
    caption: 'Steamed Momos & Kulhad Chai',
    detail: 'Handmade to order with house-roasted achar',
  },
  {
    src: RESTAURANT_IMAGES.teaCraftsmanship,
    caption: 'Single-Estate Nepali Leaves',
    detail: 'Direct harvests from Ilam & Dhankuta gardens',
  },
  {
    src: RESTAURANT_IMAGES.lakesideBalcony,
    caption: 'Evening Terrace on Phewa Lake',
    detail: 'Dusk dining & open-air lakeside seating',
  },
];

const renderSocialIcon = (platform: string, iconName?: string) => {
  const key = (iconName || platform).toLowerCase();
  if (key.includes('instagram')) return <Instagram className="w-4 h-4" />;
  if (key.includes('facebook')) return <Facebook className="w-4 h-4" />;
  if (key.includes('whatsapp') || key.includes('message')) return <MessageCircle className="w-4 h-4" />;
  if (key.includes('youtube')) return <Youtube className="w-4 h-4" />;
  if (key.includes('tiktok') || key.includes('video')) return <Video className="w-4 h-4" />;
  if (key.includes('tripadvisor') || key.includes('compass')) return <Compass className="w-4 h-4" />;
  if (key.includes('map') || key.includes('google')) return <MapPin className="w-4 h-4" />;
  return <Share2 className="w-4 h-4" />;
};

export const HomePage: React.FC = () => {
  const { settings, socialLinks, activeOffers, isOpenStatus } = useSiteSettings();
  const { addItem, toggleWishlist, isWishlisted, wishlist, applyCoupon, subtotal } = useCart();
  const { showToast } = useToast();
  const { getSection } = usePageContent('home');
  const location = useLocation();

  const [featuredItems, setFeaturedItems] = useState<MenuItem[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>(() => DEFAULT_FAQS.filter((f) => f.active).slice(0, 4));
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Quick variant selection state for item modal
  const [activeModalItem, setActiveModalItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [itemNote, setItemNote] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    const unsubItems = onSnapshot(
      query(collection(db, 'menuItems'), limit(60)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as MenuItem), id: d.id }));
        const featured = source
          .filter((i) => i.isFeatured && i.isAvailable)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .slice(0, 6);
        setFeaturedItems(featured);
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[HomePage] Failed to load menuItems:', error);
        }
        setFeaturedItems([]);
        setLoading(false);
      }
    );

    const unsubGallery = onSnapshot(
      query(collection(db, 'gallery'), limit(8)),
      (snap) => {
        const source = snap.docs
          .map((d) => ({ ...(d.data() as GalleryItem), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .slice(0, 4);
        setGalleryItems(source);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[HomePage] Failed to load gallery:', error);
        }
        setGalleryItems([]);
      }
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('status', '==', 'approved'), limit(12)),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id }));
        const sorted = [...source].sort((a, b) => {
          if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
            return b.isFeatured ? 1 : -1;
          }
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });
        setReviews(sorted.slice(0, 3));
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[HomePage] Failed to load reviews:', error);
        }
        setReviews([]);
      }
    );

    const unsubFaqs = onSnapshot(
      query(collection(db, 'faqs'), limit(20)),
      (snap) => {
        if (snap.empty) {
          setFaqs(DEFAULT_FAQS.filter((f) => f.active).slice(0, 4));
          return;
        }
        const activeList = snap.docs
          .map((d) => ({ ...(d.data() as FaqItem), id: d.id }))
          .filter((f) => f.active)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .slice(0, 4);
        setFaqs(activeList);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[HomePage] Failed to load faqs:', error);
        }
        setFaqs(DEFAULT_FAQS.filter((f) => f.active).slice(0, 4));
      }
    );

    return () => {
      unsubItems();
      unsubGallery();
      unsubReviews();
      unsubFaqs();
    };
  }, []);

  useEffect(() => {
    if (location.hash === '#offers' && activeOffers.length > 0) {
      const el = document.getElementById('offers');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [location.hash, activeOffers.length]);

  const heroSection = getSection('hero');
  const highlightsSection = getSection('highlights');
  const featuredSection = getSection('featured');
  const storySection = getSection('story');
  const offerSection = getSection('offerBanner');
  const gallerySection = getSection('galleryPreview');
  const reviewsSection = getSection('reviewsPreview');
  const reservationSection = getSection('reservationBanner');

  const highlightIcons = [Leaf, Compass, UtensilsCrossed, Clock];
  const highlightCards: { title: string; desc: string }[] = Array.isArray(
    highlightsSection?.extra?.cards
  )
    ? highlightsSection.extra.cards
    : [
        { title: 'Single-Estate Teas', desc: 'Organic Ilam & Dhankuta leaves' },
        { title: 'Lakeside Views', desc: 'Serene Phewa Lake balcony' },
        { title: 'Fresh Artisan Momo', desc: 'Steamed, fried & rich Jhol broth' },
        {
          title: 'Swift Kitchen & Delivery',
          desc: `Average ${settings.defaultPrepTimeMinutes || 25} min prep time`,
        },
      ];

  const handleOpenItem = (item: MenuItem) => {
    setActiveModalItem(item);
    setSelectedVariant(item.variants && item.variants.length > 0 ? item.variants[0].name : '');
    setItemNote('');
    setQuantity(1);
  };

  const handleConfirmAddToCart = () => {
    if (!activeModalItem) return;
    const variantObj = activeModalItem.variants?.find((v) => v.name === selectedVariant);
    const price = variantObj ? variantObj.price : activeModalItem.price;

    addItem(activeModalItem, selectedVariant || undefined, price, itemNote, quantity);
    setActiveModalItem(null);
  };

  const handleCopyOffer = (coupon: Coupon) => {
    navigator.clipboard?.writeText(coupon.code).catch(() => {});
    setCopiedCode(coupon.code);
    setTimeout(() => setCopiedCode(null), 2200);

    if (subtotal >= coupon.minOrder && subtotal > 0) {
      applyCoupon(coupon);
    } else {
      showToast({
        type: 'success',
        title: `Promo Code ${coupon.code} Copied`,
        message:
          coupon.minOrder > 0
            ? `Apply at checkout on orders of ${formatNPR(coupon.minOrder)} or more.`
            : 'Apply this code in your order tray at checkout.',
      });
    }
  };

  const rawReviewsSubtitle = reviewsSection?.subtitle || '';
  const safeReviewsSubtitle =
    rawReviewsSubtitle && !/4\.9\s*out\s*of\s*5/i.test(rawReviewsSubtitle)
      ? rawReviewsSubtitle
      : 'Words from guests who visited us in Lakeside, Pokhara.';

  return (
    <div className="space-y-14 sm:space-y-16 pb-24 md:pb-16">
      {/* 1. HERO SECTION */}
      {(!heroSection || heroSection.visible !== false) && (
        <section className="relative bg-zinc-950 overflow-hidden">
          <div className="absolute inset-0 z-0">
            <SmartImage
              src={heroSection?.imageUrl}
              fallback={RESTAURANT_IMAGES.heroLakeside}
              alt={`${settings.brandName || "Tea O'Clock"} lakeside restaurant terrace overlooking Phewa Lake in Pokhara`}
              priority
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/35" />
          </div>

          <div className="relative z-10 site-container py-16 sm:py-24 lg:py-28">
            <div className="max-w-2xl text-white">
              <p className="text-xs font-semibold tracking-[0.16em] uppercase text-red-400 mb-3">
                {settings.shortLocation || 'Lakeside, Pokhara'}
                {heroSection?.subtitle && !/tea house/i.test(heroSection.subtitle)
                  ? ` · ${heroSection.subtitle}`
                  : ' · Tea House & Himalayan Kitchen'}
              </p>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight text-white leading-[1.08] mb-3 text-balance">
                {settings.brandName || "Tea O'Clock"}
              </h1>

              <p className="font-serif italic text-xl sm:text-2xl text-stone-200 mb-4 text-balance">
                {settings.tagline || heroSection?.title || 'Where every sip is a moment'}
              </p>

              <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-xl mb-7">
                {heroSection?.description ||
                  'Single-estate loose-leaf teas from Ilam, handmade Himalayan momos, and calm open-air seating by Phewa Lake.'}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={sanitizeInternalOrExternalLink(heroSection?.buttonLink, '/menu')}
                  className="min-h-[46px] px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 group whitespace-nowrap shrink-0"
                >
                  <span>{heroSection?.buttonText || 'View Menu & Order'}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                <a
                  href={sanitizeExternalUrl(
                    settings.googleMapsUrl,
                    'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-5 py-2.5 rounded-lg border border-white/30 bg-black/35 hover:bg-black/60 text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-4 h-4 text-red-400" />
                  <span>Directions</span>
                </a>
              </div>

              <div className="mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-200">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>{isOpenStatus.isOpen ? 'Open Now' : 'Currently Closed'}</span>
                </span>
                <span className="text-zinc-500" aria-hidden="true">
                  ·
                </span>
                <span>{isOpenStatus.message}</span>
                <span className="text-zinc-500 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden sm:inline text-zinc-300">
                  {settings.onlineOrdersEnabled
                    ? 'Online Ordering Open'
                    : 'Online Ordering Paused'}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {!settings.onlineOrdersEnabled && (
        <section className="site-container">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800 flex items-center gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {settings.onlineOrdersPausedMessage ||
                'Online ordering is temporarily paused.'}{' '}
              Please call{' '}
              <a
                href={`tel:+977${settings.phone || '9856004204'}`}
                className="font-bold underline"
              >
                +977 {settings.phone || '9856004204'}
              </a>{' '}
              or visit us in Lakeside.
            </span>
          </div>
        </section>
      )}

      {/* 2. ARCHITECTURAL HIGHLIGHTS BAND */}
      {(!highlightsSection || highlightsSection.visible !== false) && (
        <section className="site-container -mt-6 sm:-mt-8">
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
            {highlightCards.map((item, idx) => {
              const IconComp = highlightIcons[idx % highlightIcons.length];
              return (
                <div key={idx} className="p-5 sm:p-6 flex items-start gap-3.5 min-w-0">
                  <IconComp className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. ACTIVE OFFERS SECTION (Rendered ONLY when active offers exist in Firestore) */}
      {(!offerSection || offerSection.visible !== false) && activeOffers.length > 0 && (
        <section id="offers" className="site-container scroll-mt-24">
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 sm:p-8 border border-zinc-200 dark:border-zinc-800 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200/80 dark:border-zinc-800 pb-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-red-600 dark:text-red-400">
                  {offerSection?.subtitle || 'Active Deals & Vouchers'}
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white text-balance">
                  {offerSection?.title || 'Current Offers at Tea O’Clock'}
                </h2>
                {offerSection?.description && (
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-xl">
                    {offerSection.description}
                  </p>
                )}
              </div>

              <Link
                to="/menu"
                className="min-h-[42px] px-4 py-2 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-semibold text-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                <span>Order With Offer</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div
              className={`grid gap-4 ${
                activeOffers.length === 1
                  ? 'grid-cols-1'
                  : activeOffers.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {activeOffers.map((coupon) => (
                <div
                  key={coupon.id}
                  className="p-5 rounded-xl bg-[#FAF8F5] dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-red-600 dark:text-red-400 uppercase tracking-wider">
                        {coupon.discountType === 'percentage'
                          ? `${coupon.discountValue}% Off Order`
                          : `${formatNPR(coupon.discountValue)} Flat Off`}
                      </span>
                      {coupon.expiryDate && (
                        <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                          Valid til {coupon.expiryDate}
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-white leading-snug">
                      {coupon.description}
                    </h3>

                    <p className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                      Min. order {formatNPR(coupon.minOrder)}
                      {coupon.maxDiscount ? ` · Max savings ${formatNPR(coupon.maxDiscount)}` : ''}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-700/70 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                      <span className="font-mono font-bold text-sm tracking-widest text-zinc-950 dark:text-white truncate">
                        {coupon.code}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyOffer(coupon)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-red-600 hover:text-red-600 dark:hover:text-red-400 text-zinc-900 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCode === coupon.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. FEATURED SPECIALS */}
      {(!featuredSection || featuredSection.visible !== false) &&
        (loading || featuredItems.length > 0) && (
          <section className="site-container">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <p className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.12em] mb-1.5">
                  {featuredSection?.subtitle || "Kitchen & Tea Bar Highlights"}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                  {featuredSection?.title || `Popular Delights at ${settings.brandName}`}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 max-w-2xl">
                  {featuredSection?.description ||
                    'Freshly steeped loose-leaf infusions and comforting Himalayan dishes prepared to order.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                {wishlist.length > 0 && (
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
                  >
                    <Heart className="w-4 h-4 fill-red-600 text-red-600" />
                    <span>Favourites ({wishlist.length})</span>
                  </Link>
                )}
                <Link
                  to={featuredSection?.buttonLink || '/menu'}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-950 dark:text-white hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{featuredSection?.buttonText || 'Explore Full Menu'}</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <CardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {featuredItems.map((item) => {
                  const typeBadge = getMenuItemBadge(item);
                  return (
                    <article
                      key={item.id}
                      className="group bg-white dark:bg-zinc-900 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex flex-col"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                        <SmartImage
                          src={item.imageUrl}
                          fallback={RESTAURANT_IMAGES.himalayanMomo}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />

                        <button
                          type="button"
                          onClick={() => toggleWishlist(item.id)}
                          className="absolute top-2.5 right-2.5 w-10 h-10 rounded-lg bg-black/55 hover:bg-black/80 flex items-center justify-center text-white transition-colors"
                          aria-label={`Save ${item.name} to favorites`}
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isWishlisted(item.id) ? 'fill-red-500 text-red-500' : 'text-white'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          {(typeBadge || item.isBestseller || item.isSpicy) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                              {typeBadge && <span>{typeBadge.label}</span>}
                              {item.isBestseller && (
                                <>
                                  {typeBadge && <span aria-hidden="true">·</span>}
                                  <span className="text-red-600 dark:text-red-400">Bestseller</span>
                                </>
                              )}
                              {item.isSpicy && (
                                <>
                                  {(typeBadge || item.isBestseller) && (
                                    <span aria-hidden="true">·</span>
                                  )}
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
                        </div>

                        <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                          <div>
                            {item.preparationTime !== undefined && item.preparationTime > 0 && (
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block tabular-nums">
                                ~{item.preparationTime} min prep
                              </span>
                            )}
                            <span className="font-serif text-xl font-bold tabular-nums text-zinc-950 dark:text-white">
                              {formatNPR(item.price)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenItem(item)}
                            className="min-h-[42px] px-4 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add to Tray</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

      {/* 5. OUR STORY EDITORIAL SPLIT */}
      {(!storySection || storySection.visible !== false) && (
        <section className="site-container">
          <div className="bg-white dark:bg-zinc-900 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-[0.12em] uppercase text-red-600 dark:text-red-400">
                  {storySection?.subtitle || 'The Tea O’Clock Heritage'}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold leading-tight text-zinc-950 dark:text-white text-balance">
                  {storySection?.title || 'Born by Phewa Lake, Brewed with High-Himalayan Leaves'}
                </h2>
                <p className="text-zinc-600 dark:text-zinc-300 text-sm sm:text-base leading-relaxed">
                  {storySection?.description ||
                    "Tea O'Clock was built around a quiet idea: a welcoming spot in Lakeside Pokhara where friends and travelers can slow down over genuine Ilam tea, fresh momos, and relaxed conversation."}
                </p>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-6 pt-5 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {storySection?.extra?.stat1Value || '100%'}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {storySection?.extra?.stat1Label || 'Single-Estate Nepali Leaves'}
                    </p>
                  </div>
                  <div>
                    <p className="font-serif text-2xl sm:text-3xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {storySection?.extra?.stat2Value || '30+'}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                      {storySection?.extra?.stat2Label || 'Teas, Blends & Coffee Origins'}
                    </p>
                  </div>
                </div>

                <div>
                  <Link
                    to={storySection?.buttonLink || '/about'}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                  >
                    <span>{storySection?.buttonText || 'Read Our Story'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[340px] lg:min-h-full bg-zinc-900">
              <SmartImage
                src={storySection?.imageUrl}
                fallback={RESTAURANT_IMAGES.interiorBrewing}
                alt="Artisanal tea bar pouring fresh Ilam tea at Tea O'Clock Pokhara"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* 6. UNIFIED ATMOSPHERE, GALLERY & COMMUNITY SHOWCASE */}
      {(!gallerySection || gallerySection.visible !== false) && (
        <section className="site-container">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.12em] mb-1.5">
                Lakeside Atmosphere
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                {gallerySection?.title || 'Freshly Steeped Tea & Himalayan Plates'}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 max-w-2xl">
                {gallerySection?.subtitle ||
                  'Warm wood interiors, open-air lake views, and steaming plates shared daily in Pokhara.'}
              </p>
            </div>

            <Link
              to="/about#gallery"
              className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-950 dark:text-white hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore Photo Gallery</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(galleryItems.length > 0
              ? galleryItems.map((item) => ({
                  src: item.imageUrl,
                  caption: item.caption,
                  detail:
                    item.category === 'tea'
                      ? 'Artisan Teas'
                      : item.category === 'food'
                      ? 'Momo & Cuisine'
                      : item.category === 'lake_view'
                      ? 'Phewa Lake Views'
                      : 'Tea House Ambience',
                }))
              : RESTAURANT_MOMENTS
            ).map((photo, idx) => (
              <div
                key={idx}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
              >
                <SmartImage
                  src={photo.src}
                  fallback={RESTAURANT_IMAGES.heroLakeside}
                  alt={photo.caption}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-4 sm:p-5 flex flex-col justify-end">
                  <p className="font-serif text-base font-bold text-white leading-snug">
                    {photo.caption}
                  </p>
                  <p className="text-xs text-zinc-200 mt-0.5">{photo.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {socialLinks.length > 0 && (
            <div className="mt-6 pt-5 border-t border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Follow our daily pours &amp; updates across channels:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {socialLinks.map((link) => {
                  const safeHref = sanitizeExternalUrl(link.url, '');
                  if (!safeHref) return null;
                  return (
                    <a
                      key={link.id}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors"
                    >
                      {renderSocialIcon(link.platform, link.icon)}
                      <span>{link.platform}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 7. GUEST REVIEWS (Firestore Real Reviews Only) */}
      {(!reviewsSection || reviewsSection.visible !== false) && reviews.length > 0 && (
        <section className="site-container">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.12em] mb-1.5">
                Guest Stories
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                {reviewsSection?.title || 'Loved by Travelers & Locals Alike'}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">{safeReviewsSubtitle}</p>
            </div>

            <Link
              to={reviewsSection?.buttonLink || '/reviews'}
              className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-950 dark:text-white hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{reviewsSection?.buttonText || 'All Guest Reviews'}</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 3).map((rev) => (
              <div
                key={rev.id}
                className="p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-red-600">
                    {[...Array(rev.rating || 5)].map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-red-600" />
                    ))}
                  </div>
                  <h4 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                    &ldquo;{rev.title}&rdquo;
                  </h4>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-200">
                      {rev.userName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Guest Review</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. VISIT & DIRECTIONS SPLIT */}
      {(!reservationSection || reservationSection.visible !== false) && (
        <section className="site-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white dark:bg-zinc-900 p-6 sm:p-10 rounded-xl border border-zinc-200 dark:border-zinc-800">
            <div className="lg:col-span-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.12em]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {reservationSection?.subtitle &&
                    !/table\s*booking|reserv/i.test(reservationSection.subtitle)
                      ? reservationSection.subtitle
                      : 'Visit Us in Lakeside'}
                  </span>
                </div>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                  {reservationSection?.title &&
                  !/reserv|book\s*table/i.test(reservationSection.title)
                    ? reservationSection.title
                    : 'Experience Phewa Lake Over Fresh Tea'}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {reservationSection?.description &&
                  !/book your|table in seconds|reserv/i.test(reservationSection.description)
                    ? reservationSection.description
                    : 'Whether stopping by for morning Ilam tea, handmade momos, or evening views by Phewa Lake, our lakeside doors are open daily.'}
                </p>

                <div className="pt-2 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                  <p className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-red-600 shrink-0" />
                    <a
                      href={`tel:+977${settings.phone || '9856004204'}`}
                      className="font-semibold hover:text-red-600 tabular-nums"
                    >
                      +977 {settings.phone || '9856004204'}
                    </a>
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-red-600 shrink-0" />
                    <a
                      href={`mailto:${settings.email || 'teaoclockpokhara@gmail.com'}`}
                      className="hover:text-red-600 break-all"
                    >
                      {settings.email || 'teaoclockpokhara@gmail.com'}
                    </a>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 pt-2">
                <Link
                  to={
                    reservationSection?.buttonLink &&
                    reservationSection.buttonLink !== '/reservation'
                      ? reservationSection.buttonLink
                      : '/menu'
                  }
                  className="col-span-2 sm:col-span-1 min-h-[44px] px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>
                    {reservationSection?.buttonText &&
                    !/book\s*table|reserv/i.test(reservationSection.buttonText)
                      ? reservationSection.buttonText
                      : 'Explore Menu'}
                  </span>
                </Link>
                <a
                  href={`https://wa.me/977${settings.whatsapp || settings.phone || '9856004204'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={sanitizeExternalUrl(
                    settings.googleMapsUrl,
                    'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span>{reservationSection?.extra?.directionsButtonText || 'Directions'}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <LazyMapEmbed
                embedSrc={sanitizeGoogleMapsEmbedUrl(settings.mapEmbedUrl, '')}
                directionsUrl={settings.googleMapsUrl}
                title={`${settings.brandName || "Tea O'Clock"} Location Map`}
                address={settings.address || 'Lakeside, Pokhara, Nepal'}
                heightClassName="aspect-[4/3] sm:h-80 lg:h-full lg:min-h-[320px] sm:aspect-auto"
              />
            </div>
          </div>
        </section>
      )}

      {/* 9. FREQUENTLY ASKED QUESTIONS */}
      {faqs.length > 0 && (
        <section className="site-container">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-[0.12em] mb-1.5">
                Quick Answers
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                Frequently Asked Questions
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                Everything you need to know about our teas, delivery, and ordering.
              </p>
            </div>

            <Link
              to="/faq"
              className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-950 dark:text-white hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
            >
              <span>View All FAQs</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.id || idx}
                  className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden self-start"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full min-h-[56px] p-5 text-left flex items-center justify-between gap-3 font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-red-600 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 pt-2 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed border-t border-zinc-100 dark:border-zinc-800">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* QUICK CUSTOMIZE / ADD MODAL */}
      {activeModalItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl relative">
            <button
              type="button"
              onClick={() => setActiveModalItem(null)}
              className="absolute top-3 right-3 w-11 h-11 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              aria-label="Close item dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100 mb-1 pr-10">
              {activeModalItem.name}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-2">{activeModalItem.description}</p>
            {activeModalItem.preparationTime !== undefined && activeModalItem.preparationTime > 0 && (
              <p className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 mb-4 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Estimated preparation: ~{activeModalItem.preparationTime} mins</span>
              </p>
            )}

            {activeModalItem.variants && activeModalItem.variants.length > 0 && (
              <div className="mb-4">
                <label className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-2">
                  Select Size / Style:
                </label>
                <div className="space-y-2">
                  {activeModalItem.variants.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setSelectedVariant(v.name)}
                      className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-lg border text-sm font-semibold transition-colors ${
                        selectedVariant === v.name
                          ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-zinc-950 dark:text-red-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="font-bold tabular-nums">{formatNPR(v.price)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-4">
              <label className="text-sm font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                Special Requests / Preparation Notes (Optional):
              </label>
              <input
                type="text"
                placeholder="e.g. Less sugar, extra hot, oat milk..."
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="flex items-center justify-between mb-6">
              <span className="text-sm font-bold text-zinc-700 dark:text-zinc-300">Quantity</span>
              <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-800 overflow-hidden">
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

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                className="flex-1 min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-bold text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddToCart}
                className="flex-1 min-h-[44px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors"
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

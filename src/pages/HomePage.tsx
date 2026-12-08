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
import {
  sanitizeExternalUrl,
  sanitizeGoogleMapsEmbedUrl,
  sanitizeInternalOrExternalLink,
} from '../lib/urlSafety';
import { Coupon, MenuItem, Review } from '../types';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { SmartImage } from '../components/common/SmartImage';
import { LazyMapEmbed } from '../components/common/LazyMapEmbed';
import {
  Sparkles,
  ArrowRight,
  Clock,
  MapPin,
  Star,
  CheckCircle2,
  Heart,
  Flame,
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
  ExternalLink,
  Phone,
  Navigation,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';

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

const INSTAGRAM_HIGHLIGHTS = [
  {
    src: RESTAURANT_IMAGES.himalayanMomo,
    title: 'Steam & Spice Tray',
    tag: 'Signature Momos · House Achar',
  },
  {
    src: RESTAURANT_IMAGES.interiorBrewing,
    title: 'First-Flush Pour',
    tag: 'Ilam Orthodox Loose Leaf',
  },
  {
    src: RESTAURANT_IMAGES.lakesideBalcony,
    title: 'Sunset by Phewa Lake',
    tag: 'Open-Air Balcony Tables',
  },
  {
    src: RESTAURANT_IMAGES.teaCraftsmanship,
    title: 'Crafted by Tea Masters',
    tag: 'Mountain Mist & Pure Brews',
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
  const [reviews, setReviews] = useState<Review[]>([]);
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
      () => {
        setFeaturedItems([]);
        setLoading(false);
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
      () => {
        setReviews([]);
      }
    );

    return () => {
      unsubItems();
      unsubReviews();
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

  const highlightIcons = [Leaf, Sparkles, Flame, Clock];
  const highlightCards: { title: string; desc: string }[] = Array.isArray(
    highlightsSection?.extra?.cards
  )
    ? highlightsSection.extra.cards
    : [
        { title: 'Single-Estate Teas', desc: 'Organic Ilam & Dhankuta leaves' },
        { title: 'Lakeside Views', desc: 'Serene Phewa Lake balcony' },
        { title: 'Fresh Artisan Momo', desc: 'Steamed, fried & rich Jhol broth' },
        {
          title: 'Swift Table & Delivery',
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

  const instagramEntry = socialLinks.find((l) =>
    l.platform.toLowerCase().includes('instagram')
  );
  const instagramUrl = sanitizeExternalUrl(instagramEntry?.url, 'https://www.instagram.com');

  return (
    <div className="space-y-12 sm:space-y-16 pb-20 md:pb-14">
      {/* 1. HERO WELCOME BANNER */}
      {(!heroSection || heroSection.visible !== false) && (
        <section className="relative min-h-[470px] sm:min-h-[530px] lg:min-h-[560px] flex items-center justify-center overflow-hidden bg-zinc-950">
          <div className="absolute inset-0 z-0">
            <SmartImage
              src={heroSection?.imageUrl}
              fallback={RESTAURANT_IMAGES.heroLakeside}
              alt={`${settings.brandName || "Tea O'Clock"} lakeside restaurant terrace overlooking Phewa Lake in Pokhara`}
              priority
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/75 to-black/90" />
          </div>

          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 text-center text-white">
            <p className="text-xs sm:text-sm font-semibold tracking-wider uppercase text-[#FAF3E8] mb-2.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              Welcome to {settings.shortLocation || 'Lakeside, Pokhara'}
              {heroSection?.subtitle ? ` · ${heroSection.subtitle}` : ' · Artisanal Tea House & Kitchen'}
            </p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="font-serif text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.08] mb-2 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] text-balance"
            >
              {settings.brandName || "Tea O'Clock"}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="font-serif italic text-xl sm:text-3xl text-[#FDEBD3] mb-3.5 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] text-balance"
            >
              {settings.tagline || heroSection?.title || 'Where every sip is a moment'}
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="text-sm sm:text-base text-zinc-100 max-w-2xl mx-auto font-normal leading-relaxed mb-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
            >
              {heroSection?.description ||
                'Experience single-estate high-altitude teas from Ilam, hand-crafted Himalayan momos, and serene Phewa Lake sunsets.'}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.12 }}
              className="flex flex-wrap items-center justify-center gap-3"
            >
              <Link
                to={sanitizeInternalOrExternalLink(heroSection?.buttonLink, '/menu')}
                className="min-h-[48px] px-7 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 group whitespace-nowrap shrink-0"
              >
                <span>{heroSection?.buttonText || 'View Menu & Order'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>

              <a
                href={sanitizeExternalUrl(
                  settings.googleMapsUrl,
                  'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-5 rounded-xl bg-black/55 hover:bg-black/75 text-white border border-white/25 backdrop-blur-md font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Navigation className="w-4 h-4 text-[#FDEBD3]" />
                <span>Directions</span>
              </a>
            </motion.div>

            {/* Open Hours & Trust Cues */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-100">
              <div className="inline-flex items-center gap-2 bg-black/55 px-3.5 py-2 rounded-xl border border-white/15 backdrop-blur-md">
                <Clock className="w-4 h-4 text-[#FDEBD3] shrink-0" />
                <span className="font-semibold text-white">
                  {isOpenStatus.isOpen ? 'Open Now' : 'Currently Closed'}
                </span>
                <span className="text-zinc-400" aria-hidden="true">
                  ·
                </span>
                <span>{isOpenStatus.message}</span>
              </div>
              <div className="inline-flex items-center gap-1.5 bg-black/55 px-3.5 py-2 rounded-xl border border-white/15 backdrop-blur-md">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                <span className="font-semibold text-white">4.9★ Rated · Cash &amp; QR Pay</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. HIGHLIGHTS STRIP */}
      {(!highlightsSection || highlightsSection.visible !== false) && (
        <section className="site-container">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
            {highlightCards.map((item, idx) => {
              const IconComp = highlightIcons[idx % highlightIcons.length];
              return (
                <div
                  key={idx}
                  className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col items-center text-center hover:border-red-500/40 transition-colors min-w-0"
                >
                  <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mb-3">
                    <IconComp className="w-7 h-7 stroke-[2.2]" />
                  </div>
                  <h3 className="font-serif font-bold text-sm sm:text-base text-zinc-950 dark:text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. ACTIVE OFFERS SECTION (Rendered ONLY when active offers exist in Firestore) */}
      {(!offerSection || offerSection.visible !== false) && activeOffers.length > 0 && (
        <section id="offers" className="site-container scroll-mt-24">
          <div className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-8 border border-zinc-200/80 dark:border-zinc-800 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-5">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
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
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                <span>Order With Offer</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div
              className={`grid gap-4 sm:gap-5 ${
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
                  className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/70 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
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

                  <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-700/70 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                      <span className="font-mono font-bold text-sm tracking-widest text-zinc-950 dark:text-white truncate">
                        {coupon.code}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyOffer(coupon)}
                      className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-zinc-900 dark:hover:bg-red-600 text-white font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCode === coupon.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied!</span>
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
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider mb-1.5">
                  {featuredSection?.subtitle || "Chef's & Tea Master's Selection"}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                  {featuredSection?.title || `Popular Delights at ${settings.brandName}`}
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                  {featuredSection?.description ||
                    'Handcrafted infusions and comforting Himalayan recipes loved by Pokhara travelers.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                {wishlist.length > 0 && (
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
                  >
                    <Heart className="w-4 h-4 fill-red-600 text-red-600" />
                    <span>View Favourites ({wishlist.length})</span>
                  </Link>
                )}
                <Link
                  to={featuredSection?.buttonLink || '/menu'}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-red-400 hover:text-red-600 hover:underline whitespace-nowrap shrink-0"
                >
                  <span>{featuredSection?.buttonText || 'Explore All Menu'}</span>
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
                {featuredItems.map((item) => (
                  <div
                    key={item.id}
                    className="group bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 hover:border-red-500/40 transition-colors flex flex-col"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                      <SmartImage
                        src={item.imageUrl}
                        fallback={RESTAURANT_IMAGES.himalayanMomo}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />

                      <button
                        type="button"
                        onClick={() => toggleWishlist(item.id)}
                        className="absolute top-2.5 right-2.5 w-11 h-11 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md flex items-center justify-center text-white transition-colors"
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
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                          <span>{item.isVeg ? 'Vegetarian' : 'Non-Veg'}</span>
                          {item.isBestseller && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-600 dark:text-red-400">Bestseller</span>
                            </>
                          )}
                          {item.isSpicy && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Spicy</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                          {item.name}
                        </h3>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                        {item.preparationTime !== undefined && item.preparationTime > 0 && (
                          <div className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                            <span>~{item.preparationTime} min prep</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 block font-medium">
                            Starting from
                          </span>
                          <span className="font-serif text-xl font-bold tabular-nums text-zinc-950 dark:text-white">
                            {formatNPR(item.price)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          className="min-h-[44px] px-4 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add to Tray</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

      {/* 5. OUR STORY TEASER */}
      {(!storySection || storySection.visible !== false) && (
        <section className="site-container">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 p-6 sm:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div className="space-y-5 flex flex-col justify-center">
                <p className="text-xs font-bold tracking-wider uppercase text-red-600 dark:text-red-400">
                  {storySection?.subtitle || 'The Tea O’Clock Heritage'}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold leading-tight text-zinc-950 dark:text-white text-balance">
                  {storySection?.title || 'Born by Phewa Lake, Brewed with High-Himalayan Passion'}
                </h2>
                <p className="text-zinc-600 dark:text-zinc-300 text-sm sm:text-base leading-relaxed">
                  {storySection?.description ||
                    "Tea O'Clock was founded on a simple belief: in a rushing world, tea is an invitation to pause. Sourcing exclusively from high-altitude orthodox gardens in Ilam and Dhankuta, our teas absorb the pristine mountain mist and crystal glacial waters of Nepal."}
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60">
                    <h4 className="font-serif text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {storySection?.extra?.stat1Value || '100%'}
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                      {storySection?.extra?.stat1Label || 'Single-Estate Nepali Leaves'}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60">
                    <h4 className="font-serif text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {storySection?.extra?.stat2Value || '30+'}
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                      {storySection?.extra?.stat2Label || 'Teas, Blends & Coffee Origins'}
                    </p>
                  </div>
                </div>
                <div>
                  <Link
                    to={storySection?.buttonLink || '/about'}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{storySection?.buttonText || 'Read Our Full Story'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
                <SmartImage
                  src={storySection?.imageUrl}
                  fallback={RESTAURANT_IMAGES.interiorBrewing}
                  alt="Artisanal tea bar pouring fresh Ilam tea at Tea O'Clock Pokhara"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. HIGH-QUALITY TEA & FOOD PHOTOGRAPHY SHOWCASE */}
      {(!gallerySection || gallerySection.visible !== false) && (
        <section className="site-container">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider mb-1.5">
                Tea &amp; Kitchen Craft
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                {gallerySection?.title || 'Freshly Brewed Tea & Himalayan Plates'}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                {gallerySection?.subtitle ||
                  'Warm ambiance, mountain breezes, and the aroma of freshly steeped tea leaves and handmade dishes.'}
              </p>
            </div>

            <Link
              to="/about#gallery"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-red-400 hover:text-red-600 hover:underline whitespace-nowrap shrink-0"
            >
              <span>View Gallery in About</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {RESTAURANT_MOMENTS.map((photo, idx) => (
              <div
                key={idx}
                className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800"
              >
                <SmartImage
                  src={photo.src}
                  fallback={RESTAURANT_IMAGES.heroLakeside}
                  alt={photo.caption}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/10 p-4 sm:p-5 flex flex-col justify-end">
                  <p className="font-serif text-base font-bold text-white leading-snug drop-shadow-sm">
                    {photo.caption}
                  </p>
                  <p className="text-xs text-zinc-200 mt-0.5 drop-shadow-sm">{photo.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. INSTAGRAM & SOCIAL MEDIA HIGHLIGHTS */}
      <section className="site-container">
        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-5">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <Instagram className="w-3.5 h-3.5" />
                <span>Social Community · Lakeside Pokhara</span>
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
                Instagram &amp; Social Highlights
              </h2>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
                Daily pours, steaming momo platters, and golden sunsets shared from{' '}
                {settings.brandName || "Tea O'Clock"}.
              </p>
            </div>

            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors self-start md:self-auto"
            >
              <Instagram className="w-4 h-4" />
              <span>Follow on Instagram</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {INSTAGRAM_HIGHLIGHTS.map((post, idx) => (
              <a
                key={idx}
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800"
              >
                <SmartImage
                  src={post.src}
                  fallback={RESTAURANT_IMAGES.interiorBrewing}
                  alt={post.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute top-3 right-3 w-8 h-8 rounded-xl bg-black/60 backdrop-blur-md text-white flex items-center justify-center group-hover:bg-red-600 transition-colors">
                  <Instagram className="w-4 h-4" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10 p-4 flex flex-col justify-end">
                  <p className="font-serif text-base font-bold text-white leading-snug drop-shadow-sm">
                    {post.title}
                  </p>
                  <p className="text-xs text-zinc-200 mt-0.5 line-clamp-1 drop-shadow-sm">
                    {post.tag}
                  </p>
                </div>
              </a>
            ))}
          </div>

          {socialLinks.length > 0 && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Connect with us across social channels:
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {socialLinks.map((link) => {
                  const safeHref = sanitizeExternalUrl(link.url, '');
                  if (!safeHref) return null;
                  return (
                    <a
                      key={link.id}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors"
                    >
                      {renderSocialIcon(link.platform, link.icon)}
                      <span>{link.platform}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 8. CUSTOMER REVIEWS */}
      {(!reviewsSection || reviewsSection.visible !== false) && reviews.length > 0 && (
        <section className="site-container">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <div className="flex items-center justify-center gap-1 text-red-600 mb-2">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-5 h-5 fill-red-600" />
              ))}
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100 text-balance">
              {reviewsSection?.title || 'Loved by Travelers & Locals Alike'}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
              {reviewsSection?.subtitle ||
                '4.9 out of 5 stars based on verified guest stories.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 3).map((rev) => (
              <div
                key={rev.id}
                className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-red-600">
                    {[...Array(rev.rating || 5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-red-600" />
                    ))}
                  </div>
                  <h4 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                    "{rev.title}"
                  </h4>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed italic">
                    "{rev.comment}"
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-zinc-950 dark:text-zinc-200">
                      {rev.userName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">Verified Diner</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-6">
            <Link
              to={reviewsSection?.buttonLink || '/reviews'}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-red-400 hover:text-red-600 hover:underline"
            >
              <span>{reviewsSection?.buttonText || 'Read All Reviews or Share Your Experience'}</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      )}

      {/* 9. VISIT & DIRECTIONS CARD */}
      {(!reservationSection || reservationSection.visible !== false) && (
        <section className="site-container">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center bg-white dark:bg-zinc-900 p-6 sm:p-10 rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider">
                <MapPin className="w-4 h-4" />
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
                  : 'Experience Phewa Lake Sunset Over Fresh Tea'}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {reservationSection?.description &&
                !/book your|table in seconds|reserv/i.test(reservationSection.description)
                  ? reservationSection.description
                  : 'Whether you are stopping by for morning Ilam tea, handmade momos, or sunset views over Phewa Lake, our lakeside doors are open daily.'}
              </p>

              {/* Prominent Call, WhatsApp, Directions & Menu quick actions */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5">
                <Link
                  to={
                    reservationSection?.buttonLink &&
                    reservationSection.buttonLink !== '/reservation'
                      ? reservationSection.buttonLink
                      : '/menu'
                  }
                  className="col-span-2 sm:col-span-1 min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>
                    {reservationSection?.buttonText &&
                    !/book\s*table|reserv/i.test(reservationSection.buttonText)
                      ? reservationSection.buttonText
                      : 'Explore Our Menu'}
                  </span>
                </Link>
                <a
                  href={`tel:+977${settings.phone || '9864494204'}`}
                  className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Phone className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span>Call Us</span>
                </a>
                <a
                  href={`https://wa.me/977${settings.whatsapp || settings.phone || '9864494204'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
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
                  className="col-span-2 sm:col-span-1 min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-4 h-4 text-red-600 dark:text-red-400" />
                  <span>{reservationSection?.extra?.directionsButtonText || 'Directions'}</span>
                </a>
              </div>
            </div>

            <LazyMapEmbed
              embedSrc={sanitizeGoogleMapsEmbedUrl(settings.mapEmbedUrl, '')}
              directionsUrl={settings.googleMapsUrl}
              title={`${settings.brandName || "Tea O'Clock"} Location Map`}
              address={settings.address || 'Lakeside, Pokhara, Nepal'}
              heightClassName="aspect-[4/3] sm:h-80 sm:aspect-auto"
            />
          </div>
        </section>
      )}

      {/* QUICK CUSTOMIZE / ADD MODAL */}
      {activeModalItem && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl relative">
            <button
              type="button"
              onClick={() => setActiveModalItem(null)}
              className="absolute top-3 right-3 w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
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
                      className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl border text-sm font-semibold transition-colors ${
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
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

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

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-bold text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddToCart}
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

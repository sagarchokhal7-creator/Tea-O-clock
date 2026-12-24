import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { collection, doc, limit, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { Coupon, SiteSettings, SocialLink } from '../types';
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_GALLERY,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_COUPONS,
  DEFAULT_REVIEWS,
  DEFAULT_PAGES_CONTENT,
  DEFAULT_FAQS,
} from '../lib/seedData';
import {
  getRestaurantDateISO,
  isRestaurantOpenNow,
  setActiveCurrency,
  setActiveTimeConfig,
} from '../lib/nepalTime';
import {
  db,
  ensureVerifiedAdminSession,
  handleFirestoreError,
  OperationType,
  stripUndefined,
} from '../lib/firebase';
import { normalizeImageUrl } from '../lib/restaurantImages';
import {
  DEFAULT_GALLERY_CATEGORIES,
  sanitizeGalleryCategories,
} from '../lib/galleryCategories';

import {
  isValidEmail,
  sanitizeExternalUrl,
  sanitizeGoogleMapsEmbedUrl,
  sanitizeImageUrl,
} from '../lib/urlSafety';

interface SiteSettingsContextType {
  settings: SiteSettings;
  socialLinks: SocialLink[];
  activeOffers: Coupon[];
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  isOpenStatus: { isOpen: boolean; message: string };
  updateSettings: (newSettings: Partial<SiteSettings>) => Promise<void>;
  seedAllDefaultData: () => Promise<void>;
  loading: boolean;
}

const SiteSettingsContext = createContext<SiteSettingsContextType | undefined>(undefined);

const clampNumber = (val: unknown, fallback: number, min: number, max: number): number => {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
};

const safeString = (val: unknown, fallback: string, maxLen: number): string => {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  return val.slice(0, maxLen);
};

const safeNonEmptyString = (val: unknown, fallback: string, maxLen: number): string => {
  if (typeof val !== 'string' || !val.trim()) return fallback.slice(0, maxLen);
  return val.trim().slice(0, maxLen);
};

const sanitizeSiteSettings = (raw: Partial<SiteSettings>): SiteSettings => {
  const merged = { ...DEFAULT_SITE_SETTINGS, ...raw };
  const slots = Array.isArray(merged.reservationTimeSlots)
    ? merged.reservationTimeSlots
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 30))
        .slice(0, 40)
    : DEFAULT_SITE_SETTINGS.reservationTimeSlots || [];

  const validDays: SiteSettings['openingHours'][number]['day'][] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  const hours: SiteSettings['openingHours'] = Array.isArray(merged.openingHours)
    ? merged.openingHours.slice(0, 7).map((h, idx) => {
        const fallbackDay = DEFAULT_SITE_SETTINGS.openingHours[idx]?.day || 'Sunday';
        const candidateDay = typeof h?.day === 'string' ? h.day.trim() : fallbackDay;
        const normalizedDay = validDays.includes(candidateDay as SiteSettings['openingHours'][number]['day'])
          ? (candidateDay as SiteSettings['openingHours'][number]['day'])
          : fallbackDay;
        return {
          day: normalizedDay,
          open: safeNonEmptyString(h?.open, '07:30', 10),
          close: safeNonEmptyString(h?.close, '22:30', 10),
          isClosed: Boolean(h?.isClosed),
        };
      })
    : DEFAULT_SITE_SETTINGS.openingHours;

  return {
    brandName: safeNonEmptyString(merged.brandName, DEFAULT_SITE_SETTINGS.brandName, 100),
    tagline: safeString(merged.tagline, DEFAULT_SITE_SETTINGS.tagline, 200),
    phone: safeNonEmptyString(merged.phone, DEFAULT_SITE_SETTINGS.phone, 30),
    whatsapp: safeString(merged.whatsapp, DEFAULT_SITE_SETTINGS.whatsapp, 30),
    email: isValidEmail(merged.email)
      ? merged.email.trim().slice(0, 100)
      : DEFAULT_SITE_SETTINGS.email,
    address: safeNonEmptyString(merged.address, DEFAULT_SITE_SETTINGS.address, 200),
    googleMapsUrl: sanitizeExternalUrl(
      merged.googleMapsUrl,
      DEFAULT_SITE_SETTINGS.googleMapsUrl
    ).slice(0, 500),
    mapEmbedUrl: sanitizeGoogleMapsEmbedUrl(
      merged.mapEmbedUrl,
      DEFAULT_SITE_SETTINGS.mapEmbedUrl
    ).slice(0, 1000),
    currency: safeString(merged.currency, DEFAULT_SITE_SETTINGS.currency, 10),
    qrPaymentImageUrl: sanitizeImageUrl(
      normalizeImageUrl(merged.qrPaymentImageUrl) || merged.qrPaymentImageUrl,
      DEFAULT_SITE_SETTINGS.qrPaymentImageUrl
    ).slice(0, 4000),
    logoUrl: sanitizeImageUrl(
      normalizeImageUrl(merged.logoUrl) || merged.logoUrl,
      DEFAULT_SITE_SETTINGS.logoUrl || ''
    ).slice(0, 4000),
    shortLocation: safeString(merged.shortLocation, DEFAULT_SITE_SETTINGS.shortLocation || '', 100),
    footerBio: safeString(merged.footerBio, DEFAULT_SITE_SETTINGS.footerBio || '', 500),
    newsletterTitle: safeString(
      merged.newsletterTitle,
      DEFAULT_SITE_SETTINGS.newsletterTitle || '',
      100
    ),
    newsletterDescription: safeString(
      merged.newsletterDescription,
      DEFAULT_SITE_SETTINGS.newsletterDescription || '',
      300
    ),
    announcement: safeString(merged.announcement, DEFAULT_SITE_SETTINGS.announcement, 300),
    announcementEnabled: Boolean(merged.announcementEnabled),
    onlineOrdersEnabled: Boolean(merged.onlineOrdersEnabled),
    defaultPrepTimeMinutes: clampNumber(merged.defaultPrepTimeMinutes, 25, 0, 300),
    takeawayPrepMinutes: clampNumber(merged.takeawayPrepMinutes, 15, 0, 300),
    deliveryTimeEstimate: safeString(
      merged.deliveryTimeEstimate,
      DEFAULT_SITE_SETTINGS.deliveryTimeEstimate || '30–45 mins',
      60
    ),
    onlineOrdersPausedMessage: safeString(
      merged.onlineOrdersPausedMessage,
      DEFAULT_SITE_SETTINGS.onlineOrdersPausedMessage || '',
      300
    ),
    timezone: safeNonEmptyString(merged.timezone, 'Asia/Kathmandu', 80),
    timezoneLabel: safeString(merged.timezoneLabel, 'Nepal Time', 60),
    timeFormat: merged.timeFormat === '24h' ? '24h' : '12h',
    reservationsEnabled: merged.reservationsEnabled !== false,
    reservationTimeSlots: slots,
    reservationHoldMinutes: clampNumber(merged.reservationHoldMinutes, 15, 0, 180),
    reservationMaxGuests: clampNumber(merged.reservationMaxGuests, 20, 1, 200),
    reservationAdvanceDays: clampNumber(merged.reservationAdvanceDays, 60, 1, 365),
    reservationsPausedMessage: safeString(
      merged.reservationsPausedMessage,
      DEFAULT_SITE_SETTINGS.reservationsPausedMessage || '',
      300
    ),
    qrAccountName: safeString(merged.qrAccountName, DEFAULT_SITE_SETTINGS.qrAccountName || '', 150),
    receiptHeaderTitle: safeString(
      merged.receiptHeaderTitle,
      DEFAULT_SITE_SETTINGS.receiptHeaderTitle || '',
      100
    ),
    receiptFooterNote: safeString(
      merged.receiptFooterNote,
      DEFAULT_SITE_SETTINGS.receiptFooterNote || '',
      300
    ),
    kotFooterText: safeString(merged.kotFooterText, DEFAULT_SITE_SETTINGS.kotFooterText || '', 150),
    maintenanceBadge: safeString(
      merged.maintenanceBadge,
      DEFAULT_SITE_SETTINGS.maintenanceBadge || '',
      100
    ),
    maintenanceMessage: safeString(
      merged.maintenanceMessage,
      DEFAULT_SITE_SETTINGS.maintenanceMessage || '',
      500
    ),
    footerHoursHeading: safeString(
      merged.footerHoursHeading,
      DEFAULT_SITE_SETTINGS.footerHoursHeading || '',
      100
    ),
    footerExploreHeading: safeString(
      merged.footerExploreHeading,
      DEFAULT_SITE_SETTINGS.footerExploreHeading || '',
      60
    ),
    footerVisitHeading: safeString(
      merged.footerVisitHeading,
      DEFAULT_SITE_SETTINGS.footerVisitHeading || '',
      60
    ),
    deliveryEnabled: Boolean(merged.deliveryEnabled),
    deliveryFee: clampNumber(merged.deliveryFee, 100, 0, 10000),
    minOrderAmount: clampNumber(merged.minOrderAmount, 400, 0, 50000),
    taxPercentage: 0,
    serviceChargePercentage: 0,
    maintenanceMode: Boolean(merged.maintenanceMode),
    openingHours: hours,
    themePrimaryColor: safeString(
      merged.themePrimaryColor,
      DEFAULT_SITE_SETTINGS.themePrimaryColor || '#111111',
      30
    ),
    themeAccentColor: safeString(
      merged.themeAccentColor,
      DEFAULT_SITE_SETTINGS.themeAccentColor || '#DC2626',
      30
    ),
    galleryCategories: Array.isArray(merged.galleryCategories)
      ? sanitizeGalleryCategories(merged.galleryCategories)
      : DEFAULT_GALLERY_CATEGORIES,
    updatedAt: new Date().toISOString().slice(0, 50),
  };
};

const ALLOWED_SITE_SETTINGS_KEYS = new Set<string>([
  'brandName',
  'tagline',
  'phone',
  'whatsapp',
  'email',
  'address',
  'googleMapsUrl',
  'mapEmbedUrl',
  'currency',
  'qrPaymentImageUrl',
  'logoUrl',
  'shortLocation',
  'footerBio',
  'newsletterTitle',
  'newsletterDescription',
  'announcement',
  'announcementEnabled',
  'onlineOrdersEnabled',
  'defaultPrepTimeMinutes',
  'takeawayPrepMinutes',
  'deliveryTimeEstimate',
  'onlineOrdersPausedMessage',
  'timezone',
  'timezoneLabel',
  'timeFormat',
  'reservationsEnabled',
  'reservationTimeSlots',
  'reservationHoldMinutes',
  'reservationMaxGuests',
  'reservationAdvanceDays',
  'reservationsPausedMessage',
  'qrAccountName',
  'receiptHeaderTitle',
  'receiptFooterNote',
  'kotFooterText',
  'maintenanceBadge',
  'maintenanceMessage',
  'footerHoursHeading',
  'footerExploreHeading',
  'footerVisitHeading',
  'deliveryEnabled',
  'deliveryFee',
  'minOrderAmount',
  'taxPercentage',
  'serviceChargePercentage',
  'maintenanceMode',
  'openingHours',
  'themePrimaryColor',
  'themeAccentColor',
  'galleryCategories',
  'updatedAt',
]);

const SAFE_RULE_URL_REGEX = /^(https:\/\/.+|\/(assets|src\/assets)\/.+)$/;
const SAFE_RULE_HTTPS_REGEX = /^https:\/\/.+$/;
const SAFE_RULE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateSiteSettingsForRules = (data: SiteSettings): string | null => {
  const keys = Object.keys(data);
  for (const key of keys) {
    if (!ALLOWED_SITE_SETTINGS_KEYS.has(key)) {
      return `Unexpected field "${key}" is not allowed in siteSettings.`;
    }
  }
  if (!data.brandName || data.brandName.length > 150) {
    return 'Brand Name must be between 1 and 150 characters.';
  }
  if (!data.phone || data.phone.length > 40) {
    return 'Phone must be between 1 and 40 characters.';
  }
  if (!data.email || data.email.length < 5 || data.email.length > 120 || !SAFE_RULE_EMAIL_REGEX.test(data.email)) {
    return 'Contact Email is invalid.';
  }
  if (!data.address || data.address.length > 300) {
    return 'Address must be between 1 and 300 characters.';
  }
  if (data.googleMapsUrl && (data.googleMapsUrl.length > 1000 || !SAFE_RULE_HTTPS_REGEX.test(data.googleMapsUrl))) {
    return 'Google Maps Direct Link must be an https:// URL (max 1000 characters).';
  }
  if (data.mapEmbedUrl && (data.mapEmbedUrl.length > 2000 || !SAFE_RULE_HTTPS_REGEX.test(data.mapEmbedUrl))) {
    return 'Google Maps Embed URL must be an https:// URL (max 2000 characters).';
  }
  if (data.qrPaymentImageUrl && (data.qrPaymentImageUrl.length > 4000 || !SAFE_RULE_URL_REGEX.test(data.qrPaymentImageUrl))) {
    return 'Payment QR URL must be an https:// URL or /assets/ path (max 4000 characters).';
  }
  if (data.logoUrl && (data.logoUrl.length > 4000 || !SAFE_RULE_URL_REGEX.test(data.logoUrl))) {
    return 'Logo URL must be an https:// URL or /assets/ path (max 4000 characters).';
  }
  if (data.timeFormat && data.timeFormat !== '12h' && data.timeFormat !== '24h') {
    return 'Time Format must be 12h or 24h.';
  }
  if (Array.isArray(data.openingHours) && data.openingHours.length > 7) {
    return 'Opening Hours can contain at most 7 days.';
  }
  if (Array.isArray(data.reservationTimeSlots) && data.reservationTimeSlots.length > 40) {
    return 'Reservation time slots can have at most 40 entries.';
  }
  return null;
};

export const SiteSettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [rawActiveCoupons, setRawActiveCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('tea_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  const [isOpenStatus, setIsOpenStatus] = useState(() =>
    isRestaurantOpenNow(
      DEFAULT_SITE_SETTINGS.openingHours,
      DEFAULT_SITE_SETTINGS.timezone,
      DEFAULT_SITE_SETTINGS.timeFormat
    )
  );

  useEffect(() => {
    setActiveCurrency(settings.currency);
    setActiveTimeConfig(settings.timezone, settings.timeFormat);
    setIsOpenStatus(
      isRestaurantOpenNow(settings.openingHours, settings.timezone, settings.timeFormat)
    );
    const root = document.documentElement;
    if (settings.themePrimaryColor) {
      root.style.setProperty('--brand-primary', settings.themePrimaryColor);
    }
    if (settings.themeAccentColor) {
      root.style.setProperty('--brand-accent', settings.themeAccentColor);
    }
  }, [
    settings.currency,
    settings.timezone,
    settings.timeFormat,
    settings.openingHours,
    settings.themePrimaryColor,
    settings.themeAccentColor,
  ]);

  useEffect(() => {
    const settingsRef = doc(db, 'siteSettings', 'main');
    const unsubscribe = onSnapshot(
      settingsRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as Partial<SiteSettings>;
          const normalizedPhone =
            data.phone === '9864494204' ? DEFAULT_SITE_SETTINGS.phone : data.phone;
          const normalizedWhatsapp =
            data.whatsapp === '9864494204' ? DEFAULT_SITE_SETTINGS.whatsapp : data.whatsapp;
          const normalizedEmail =
            data.email === 'teaoclockpkr@gmail.com' ? DEFAULT_SITE_SETTINGS.email : data.email;
          const merged: SiteSettings = {
            ...DEFAULT_SITE_SETTINGS,
            ...data,
            phone: normalizedPhone || DEFAULT_SITE_SETTINGS.phone,
            whatsapp: normalizedWhatsapp || DEFAULT_SITE_SETTINGS.whatsapp,
            email: normalizedEmail || DEFAULT_SITE_SETTINGS.email,
            googleMapsUrl: sanitizeExternalUrl(
              data.googleMapsUrl,
              DEFAULT_SITE_SETTINGS.googleMapsUrl
            ),
            mapEmbedUrl: sanitizeGoogleMapsEmbedUrl(
              data.mapEmbedUrl,
              DEFAULT_SITE_SETTINGS.mapEmbedUrl
            ),
            logoUrl: sanitizeImageUrl(
              normalizeImageUrl(data.logoUrl) || data.logoUrl,
              DEFAULT_SITE_SETTINGS.logoUrl || ''
            ),
            qrPaymentImageUrl: sanitizeImageUrl(
              normalizeImageUrl(data.qrPaymentImageUrl) || data.qrPaymentImageUrl,
              DEFAULT_SITE_SETTINGS.qrPaymentImageUrl
            ),
            openingHours:
              Array.isArray(data.openingHours) && data.openingHours.length > 0
                ? data.openingHours
                : DEFAULT_SITE_SETTINGS.openingHours,
            reservationTimeSlots:
              Array.isArray(data.reservationTimeSlots) && data.reservationTimeSlots.length > 0
                ? data.reservationTimeSlots
                : DEFAULT_SITE_SETTINGS.reservationTimeSlots,
            galleryCategories:
              Array.isArray(data.galleryCategories) && data.galleryCategories.length > 0
                ? sanitizeGalleryCategories(data.galleryCategories)
                : DEFAULT_GALLERY_CATEGORIES,
            taxPercentage: 0,
            serviceChargePercentage: 0,
          };
          setSettings(merged);
          setActiveCurrency(merged.currency);
          setActiveTimeConfig(merged.timezone, merged.timeFormat);
          setIsOpenStatus(
            isRestaurantOpenNow(merged.openingHours, merged.timezone, merged.timeFormat)
          );
        }
        setLoading(false);
      },
      (err) => {
        if (import.meta.env.DEV) {
          console.warn('Site settings listener error:', err);
        }
        setLoading(false);
      }
    );

    const unsubSocial = onSnapshot(
      query(collection(db, 'socialLinks'), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as SocialLink;
            const rawUrl =
              typeof raw.url === 'string' && raw.url.includes('9779864494204')
                ? raw.url.replace('9779864494204', '9779856004204')
                : raw.url;
            return {
              ...raw,
              id: d.id,
              url: sanitizeExternalUrl(rawUrl, ''),
            };
          })
          .filter((l) => l.active && Boolean(l.url))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setSocialLinks(list);
      },
      (err) => {
        if (import.meta.env.DEV) {
          console.warn('Social links listener error:', err);
        }
        setSocialLinks([]);
      }
    );

    const unsubOffers = onSnapshot(
      query(collection(db, 'coupons'), where('active', '==', true), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Coupon), id: d.id }))
          .filter((c) => Boolean(c.active))
          .sort((a, b) => (a.code || '').localeCompare(b.code || ''));
        setRawActiveCoupons(list);
      },
      (err) => {
        if (import.meta.env.DEV) {
          console.warn('Active offers listener error:', err);
        }
        setRawActiveCoupons([]);
      }
    );

    return () => {
      unsubscribe();
      unsubSocial();
      unsubOffers();
    };
  }, []);

  const activeOffers = useMemo(() => {
    const todayISO = getRestaurantDateISO(0, settings.timezone);
    return rawActiveCoupons.filter((c) => !c.expiryDate || c.expiryDate >= todayISO);
  }, [rawActiveCoupons, settings.timezone]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (theme === 'dark') {
      root.classList.add('dark');
      body.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      body.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }
    localStorage.setItem('tea_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setIsOpenStatus(
        isRestaurantOpenNow(settings.openingHours, settings.timezone, settings.timeFormat)
      );
    }, 60000);

    return () => clearInterval(interval);
  }, [settings.openingHours, settings.timezone, settings.timeFormat]);

  const updateSettings = async (newSettings: Partial<SiteSettings>) => {
    const sanitized = stripUndefined(
      sanitizeSiteSettings({
        ...settings,
        ...newSettings,
      })
    );
    const path = 'siteSettings/main';
    try {
      const validationError = validateSiteSettingsForRules(sanitized);
      if (validationError) {
        throw new Error(`Settings validation failed: ${validationError}`);
      }
      await ensureVerifiedAdminSession();
      try {
        await setDoc(doc(db, 'siteSettings', 'main'), sanitized);
      } catch (firstErr) {
        const msg = (firstErr instanceof Error ? firstErr.message : String(firstErr)).toLowerCase();
        const code =
          typeof firstErr === 'object' && firstErr !== null && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code || '').toLowerCase()
            : '';
        if (
          code.includes('permission-denied') ||
          msg.includes('permission-denied') ||
          msg.includes('missing or insufficient permissions')
        ) {
          await ensureVerifiedAdminSession(true);
          await setDoc(doc(db, 'siteSettings', 'main'), sanitized);
        } else {
          throw firstErr;
        }
      }
      setSettings(sanitized);
      setActiveTimeConfig(sanitized.timezone, sanitized.timeFormat);
      setIsOpenStatus(
        isRestaurantOpenNow(sanitized.openingHours, sanitized.timezone, sanitized.timeFormat)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const seedAllDefaultData = async () => {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    batch.set(
      doc(db, 'siteSettings', 'main'),
      stripUndefined(sanitizeSiteSettings({ ...DEFAULT_SITE_SETTINGS, updatedAt: nowIso }))
    );

    Object.entries(DEFAULT_PAGES_CONTENT).forEach(([pageId, content]) => {
      batch.set(doc(db, 'pages', pageId), stripUndefined({ ...content, updatedAt: nowIso }));
    });

    DEFAULT_CATEGORIES.forEach((cat) => {
      batch.set(doc(db, 'categories', cat.id), stripUndefined(cat));
    });

    DEFAULT_MENU_ITEMS.forEach((item) => {
      batch.set(doc(db, 'menuItems', item.id), stripUndefined(item));
    });

    DEFAULT_GALLERY.forEach((gal) => {
      batch.set(doc(db, 'gallery', gal.id), stripUndefined(gal));
    });

    DEFAULT_SOCIAL_LINKS.forEach((link) => {
      batch.set(doc(db, 'socialLinks', link.id), stripUndefined(link));
    });

    DEFAULT_COUPONS.forEach((coupon) => {
      batch.set(doc(db, 'coupons', coupon.id), stripUndefined(coupon));
    });

    DEFAULT_REVIEWS.forEach((rev) => {
      batch.set(doc(db, 'reviews', rev.id), stripUndefined(rev));
    });

    DEFAULT_FAQS.forEach((faq) => {
      batch.set(doc(db, 'faqs', faq.id), stripUndefined(faq));
    });

    try {
      await ensureVerifiedAdminSession();
      await batch.commit();
      setSettings(DEFAULT_SITE_SETTINGS);
      setActiveTimeConfig(DEFAULT_SITE_SETTINGS.timezone, DEFAULT_SITE_SETTINGS.timeFormat);
      setIsOpenStatus(
        isRestaurantOpenNow(
          DEFAULT_SITE_SETTINGS.openingHours,
          DEFAULT_SITE_SETTINGS.timezone,
          DEFAULT_SITE_SETTINGS.timeFormat
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed');
    }
  };

  return (
    <SiteSettingsContext.Provider
      value={{
        settings,
        socialLinks,
        activeOffers,
        theme,
        toggleTheme,
        isOpenStatus,
        updateSettings,
        seedAllDefaultData,
        loading,
      }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
};

export const useSiteSettings = (): SiteSettingsContextType => {
  const context = useContext(SiteSettingsContext);
  if (!context) {
    throw new Error('useSiteSettings must be used within a SiteSettingsProvider');
  }
  return context;
};

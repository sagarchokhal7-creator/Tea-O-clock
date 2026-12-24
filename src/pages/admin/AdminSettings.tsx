import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { ImageInput } from '../../components/admin/ImageInput';
import { FirestoreRulesPanel } from '../../components/admin/FirestoreRulesPanel';
import { DayHours } from '../../types';
import {
  ACTIVE_FIREBASE_PROJECT_ID,
  AdminSessionDiagnostics,
  ensureVerifiedAdminSession,
  getAdminSessionDiagnostics,
  getReadableFirestoreError,
} from '../../lib/firebase';
import { DEFAULT_SITE_SETTINGS } from '../../lib/seedData';
import { isWebpageShareLink, normalizeImageUrl } from '../../lib/restaurantImages';
import {
  isValidEmail,
  sanitizeExternalUrl,
  sanitizeGoogleMapsEmbedUrl,
  sanitizeImageUrl,
} from '../../lib/urlSafety';
import {
  formatDateTimeInTimezone,
  summarizeOpeningHours,
} from '../../lib/nepalTime';
import {
  Save,
  Store,
  Clock,
  MapPin,
  Percent,
  Palette,
  FileText,
  RotateCcw,
  Receipt,
  Copy,
  AlertTriangle,
  Image as ImageIcon,
  ExternalLink,
  RefreshCw,
  Search,
  X,
  Check,
} from 'lucide-react';
import { SmartImage } from '../../components/common/SmartImage';
import firestoreRulesText from '../../../firestore.rules?raw';

type SettingsSectionId =
  | 'logo'
  | 'brand'
  | 'maps'
  | 'hours'
  | 'operations'
  | 'receipts'
  | 'footer'
  | 'theme'
  | 'rules';

const SETTINGS_SECTIONS: ReadonlyArray<{
  id: SettingsSectionId;
  title: string;
  keywords: string;
}> = [
  {
    id: 'logo',
    title: 'Restaurant Logo (Paste Link & Preview)',
    keywords:
      'logo brand mark image url paste google drive postimages imgbb imgur dropbox navbar header preview default logo',
  },
  {
    id: 'brand',
    title: 'Brand Identity & Contact',
    keywords:
      'brand name slogan tagline phone number whatsapp contact email physical address short location badge display currency symbol rs npr',
  },
  {
    id: 'maps',
    title: 'Map Links, Payment QR & Announcement',
    keywords:
      'google maps direct link embed iframe url location pin payment qr code fonepay esewa account display name top announcement offers bar coupon banner',
  },
  {
    id: 'hours',
    title: 'Opening Hours, Timezone & Clock Format',
    keywords:
      'opening hours schedule sunday monday tuesday wednesday thursday friday saturday closed timezone iana label clock format 12h 24h am pm live restaurant clock apply sun to all',
  },
  {
    id: 'operations',
    title: 'Prep Times, Delivery & Maintenance',
    keywords:
      'base kitchen prep time order packing takeaway delivery time estimate accepting online orders offer delivery services fee min minimum order amount paused banner maintenance mode badge message',
  },
  {
    id: 'receipts',
    title: 'Receipts & Kitchen Ticket (KOT) Copy',
    keywords:
      'receipt header title cash bill thank you note kitchen order ticket kot footer pass print',
  },
  {
    id: 'footer',
    title: 'Footer Headings & Newsletter Copy',
    keywords:
      'footer explore links heading visit us contact heading hours subheading brand description bio newsletter tea leaf dispatch',
  },
  {
    id: 'theme',
    title: 'Brand Theme Colors',
    keywords:
      'brand theme colors palette primary black accent red color picker hex reset defaults',
  },
  {
    id: 'rules',
    title: 'Firestore Security Rules',
    keywords:
      'firestore rules security permissions copy paste publish firebase console tea-o-clock',
  },
];

const QUICK_SEARCH_TERMS = [
  'Logo',
  'Hours',
  'Delivery Fee',
  'QR Payment',
  'Receipt',
  'Theme Colors',
  'Rules',
];

const COMMON_TIMEZONES = [
  'Asia/Kathmandu',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
];

export const AdminSettings: React.FC = () => {
  const { loading: authLoading, isAdmin, refreshProfile } = useAuth();
  const { settings, updateSettings } = useSiteSettings();
  const { showToast } = useToast();

  const [formData, setFormData] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sessionDiagnostics, setSessionDiagnostics] = useState<AdminSessionDiagnostics | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRules, setCopiedRules] = useState(false);
  const [showRulesPanel, setShowRulesPanel] = useState(false);

  const savingRef = useRef(false);
  const isDirtyRef = useRef(false);
  const lastSaveActionRef = useRef<'logo' | 'all'>('all');
  const rulesSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDirtyRef.current) {
      setFormData(settings);
    }
  }, [settings]);

  useEffect(() => {
    if (!saveError) {
      setSessionDiagnostics(null);
      return;
    }
    if (
      saveError.toLowerCase().includes('firestore.rules') ||
      saveError.toLowerCase().includes('permission')
    ) {
      setShowRulesPanel(true);
    }
    let active = true;
    getAdminSessionDiagnostics().then((diag) => {
      if (active) setSessionDiagnostics(diag);
    });
    return () => {
      active = false;
    };
  }, [saveError]);

  const updateForm = (updater: React.SetStateAction<typeof formData>) => {
    isDirtyRef.current = true;
    setFormData(updater);
  };

  const normalizedTerms = searchQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const visibleSectionIds = new Set<SettingsSectionId>(
    SETTINGS_SECTIONS.filter((section) => {
      if (normalizedTerms.length === 0) return true;
      const haystack = `${section.title} ${section.keywords}`.toLowerCase();
      return normalizedTerms.every((term) => haystack.includes(term));
    }).map((section) => section.id)
  );

  const matchesSection = (id: SettingsSectionId) => visibleSectionIds.has(id);
  const visibleGridCount = (
    ['brand', 'maps', 'hours', 'operations', 'receipts', 'footer', 'theme'] as SettingsSectionId[]
  ).filter((id) => visibleSectionIds.has(id)).length;

  const handleDayChange = (index: number, field: keyof DayHours, val: any) => {
    const updated = [...(formData.openingHours || [])];
    updated[index] = { ...updated[index], [field]: val };
    updateForm({ ...formData, openingHours: updated });
  };

  const handleCopySundayToAll = () => {
    const first = formData.openingHours?.[0];
    if (!first) return;
    updateForm({
      ...formData,
      openingHours: formData.openingHours.map((d) => ({
        ...d,
        open: first.open,
        close: first.close,
        isClosed: first.isClosed,
      })),
    });
    showToast({
      type: 'info',
      title: 'Hours Copied',
      message: 'Applied Sunday schedule to all 7 days. Click Save Changes to persist.',
    });
  };

  const handleSaveLogo = async () => {
    if (savingRef.current || authLoading || !isAdmin) return;
    lastSaveActionRef.current = 'logo';

    const rawLogo = (formData.logoUrl || '').trim();
    if (!rawLogo) {
      showToast({
        type: 'error',
        title: 'Logo Link Required',
        message: 'Paste an image link or click Default Logo before saving.',
      });
      return;
    }

    const normalizedLogo = normalizeImageUrl(rawLogo);
    if (!normalizedLogo || isWebpageShareLink(normalizedLogo)) {
      showToast({
        type: 'error',
        title: 'Invalid or Unresolved Logo Link',
        message: 'Wait for link extraction to finish or paste a direct https:// image URL.',
      });
      return;
    }

    const safeLogo = sanitizeImageUrl(normalizedLogo);
    if (!safeLogo) {
      showToast({
        type: 'error',
        title: 'Invalid Logo URL',
        message: 'Logo URL must be a valid public https:// URL or local /assets path.',
      });
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      setSaveError(null);
      await updateSettings({ logoUrl: safeLogo });
      setFormData((prev) => ({ ...prev, logoUrl: safeLogo }));
      showToast({
        type: 'success',
        title: 'Logo Saved!',
        message: 'Your restaurant logo is now live across the header and footer.',
      });
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setSaveError(msg);
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: msg,
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveAllSettings = async () => {
    if (savingRef.current || authLoading || !isAdmin) return;
    lastSaveActionRef.current = 'all';

    if (
      !formData.brandName.trim() ||
      !formData.phone.trim() ||
      !formData.email.trim() ||
      !formData.address.trim()
    ) {
      showToast({
        type: 'error',
        title: 'Missing Required Fields',
        message: 'Brand Name, Phone, Email, and Address are required.',
      });
      return;
    }

    if (!isValidEmail(formData.email.trim())) {
      showToast({
        type: 'error',
        title: 'Invalid Contact Email',
        message: 'Please enter a valid contact email address.',
      });
      return;
    }

    const normalizeTimeVal = (val: string) => {
      const m = (val || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
      if (!m) return '';
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    };

    const normalizedOpeningHours = (formData.openingHours || []).map((d) => ({
      ...d,
      open: d.isClosed ? d.open : normalizeTimeVal(d.open),
      close: d.isClosed ? d.close : normalizeTimeVal(d.close),
    }));

    const invalidHourDay = normalizedOpeningHours.find(
      (d) => !d.isClosed && (!d.open || !d.close)
    );
    if (invalidHourDay) {
      showToast({
        type: 'error',
        title: 'Invalid Opening Hours',
        message: `Please provide valid open and close times for ${invalidHourDay.day}.`,
      });
      return;
    }

    const rawMapsUrl = (formData.googleMapsUrl || '').trim();
    const safeMapsUrl = rawMapsUrl ? sanitizeExternalUrl(rawMapsUrl) : '';
    if (rawMapsUrl && !safeMapsUrl) {
      showToast({
        type: 'error',
        title: 'Invalid Google Maps Link',
        message: 'Please enter a valid public https:// Google Maps link.',
      });
      return;
    }

    const rawEmbedInput = (formData.mapEmbedUrl || '').trim();
    const iframeSrcMatch = rawEmbedInput.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    const rawEmbedUrl = iframeSrcMatch?.[1]?.trim() || rawEmbedInput;
    const safeEmbedUrl = rawEmbedUrl ? sanitizeGoogleMapsEmbedUrl(rawEmbedUrl) : '';
    if (rawEmbedUrl && !safeEmbedUrl) {
      showToast({
        type: 'error',
        title: 'Invalid Google Maps Embed URL',
        message: 'Embed URL must use https://www.google.com/maps... (or maps.google.com).',
      });
      return;
    }

    const rawLogo = (formData.logoUrl || '').trim();
    const normalizedLogo = rawLogo ? normalizeImageUrl(rawLogo) : '';
    const safeLogo = normalizedLogo ? sanitizeImageUrl(normalizedLogo) : '';
    if (rawLogo && (!safeLogo || isWebpageShareLink(normalizedLogo))) {
      showToast({
        type: 'error',
        title: 'Invalid Logo URL',
        message: 'Logo URL must be a valid direct https:// image URL or local /assets path.',
      });
      return;
    }

    const rawQr = (formData.qrPaymentImageUrl || '').trim();
    const normalizedQr = rawQr ? normalizeImageUrl(rawQr) : '';
    const safeQr = normalizedQr ? sanitizeImageUrl(normalizedQr) : '';
    if (rawQr && (!safeQr || isWebpageShareLink(normalizedQr))) {
      showToast({
        type: 'error',
        title: 'Invalid QR Image URL',
        message: 'Payment QR URL must be a valid direct https:// image URL.',
      });
      return;
    }

    const prepMins = Number.isFinite(Number(formData.defaultPrepTimeMinutes))
      ? Math.max(0, Math.min(300, Math.round(Number(formData.defaultPrepTimeMinutes))))
      : 25;
    const packMins = Number.isFinite(Number(formData.takeawayPrepMinutes))
      ? Math.max(0, Math.min(300, Math.round(Number(formData.takeawayPrepMinutes))))
      : 15;
    const fee = Number.isFinite(Number(formData.deliveryFee))
      ? Math.max(0, Math.min(10000, Number(formData.deliveryFee)))
      : 0;
    const minOrder = Number.isFinite(Number(formData.minOrderAmount))
      ? Math.max(0, Math.min(50000, Number(formData.minOrderAmount)))
      : 0;

    try {
      savingRef.current = true;
      setSaving(true);
      setSaveError(null);
      await updateSettings({
        ...formData,
        brandName: formData.brandName.trim(),
        phone: formData.phone.trim(),
        whatsapp: (formData.whatsapp || '').trim(),
        email: formData.email.trim(),
        address: formData.address.trim(),
        openingHours: normalizedOpeningHours,
        defaultPrepTimeMinutes: prepMins,
        takeawayPrepMinutes: packMins,
        deliveryFee: fee,
        minOrderAmount: minOrder,
        taxPercentage: 0,
        serviceChargePercentage: 0,
        googleMapsUrl: safeMapsUrl,
        mapEmbedUrl: safeEmbedUrl,
        logoUrl: safeLogo,
        qrPaymentImageUrl: safeQr,
      });
      isDirtyRef.current = false;
      showToast({
        type: 'success',
        title: 'Settings Saved!',
        message: 'All website times, schedules, and configuration saved to Firestore.',
      });
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setSaveError(msg);
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: msg,
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAllSettings();
  };

  const handleRefreshAndRetry = async () => {
    if (refreshingSession || savingRef.current) return;
    try {
      setRefreshingSession(true);
      await ensureVerifiedAdminSession(true);
      try {
        await refreshProfile();
      } catch {
        // Proceed to retry the settings save so any rules diagnostic applies directly
      }
      setSaveError(null);
      if (lastSaveActionRef.current === 'logo') {
        await handleSaveLogo();
      } else {
        await saveAllSettings();
      }
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setSaveError(msg);
      getAdminSessionDiagnostics().then(setSessionDiagnostics);
      showToast({
        type: 'error',
        title: 'Refresh Failed',
        message: msg,
      });
    } finally {
      setRefreshingSession(false);
    }
  };

  const activeTimeFmt = formData.timeFormat === '24h' ? '24h' : '12h';
  const activeTz = formData.timezone || 'Asia/Kathmandu';
  const liveTimePreview = formatDateTimeInTimezone(new Date(), {
    timezone: activeTz,
    timeFormat: activeTimeFmt,
  });

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Site, Times & Restaurant Configuration
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Customize opening hours, timezone, 12h/24h format, prep & delivery times, charges, receipts, and copy.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || authLoading || !isAdmin || refreshingSession}
          className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      {saveError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col gap-3 text-xs text-amber-950 dark:text-amber-200"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="font-bold">Could not save site settings</p>
                <p className="leading-relaxed">{saveError}</p>
                {sessionDiagnostics && (
                  <p className="text-[11px] font-mono text-amber-900/90 dark:text-amber-300/90 bg-amber-100/70 dark:bg-amber-900/40 px-2.5 py-1.5 rounded-lg inline-block">
                    Project: {sessionDiagnostics.projectId} &bull; DB: {sessionDiagnostics.databaseId} &bull;
                    User: {sessionDiagnostics.signedInEmail || 'signed out'} &bull; Token Verified:{' '}
                    {String(sessionDiagnostics.tokenEmailVerifiedClaim)}
                  </p>
                )}
              </div>
            </div>
            {(saveError.toLowerCase().includes('firestore.rules') ||
              saveError.toLowerCase().includes('permission') ||
              saveError.toLowerCase().includes('session') ||
              saveError.toLowerCase().includes('token')) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(firestoreRulesText);
                      setCopiedRules(true);
                      setTimeout(() => setCopiedRules(false), 2500);
                      showToast({
                        type: 'success',
                        title: 'Rules Copied!',
                        message: `Replace ALL rules in Firebase Console (${ACTIVE_FIREBASE_PROJECT_ID} -> Firestore -> Rules) and click Publish.`,
                      });
                    } catch {
                      showToast({
                        type: 'error',
                        title: 'Copy Failed',
                        message: 'Clipboard access blocked. Copy firestore.rules from the project files.',
                      });
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedRules ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedRules ? 'Copied Rules' : 'Copy Rules'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRulesPanel(true);
                    setSearchQuery('');
                    requestAnimationFrame(() => {
                      rulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>View Rules</span>
                </button>
                <a
                  href={`https://console.firebase.google.com/project/${ACTIVE_FIREBASE_PROJECT_ID}/firestore/rules`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Open Rules Console</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  disabled={refreshingSession || saving}
                  onClick={handleRefreshAndRetry}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-950 dark:bg-amber-600 hover:bg-zinc-800 dark:hover:bg-amber-500 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingSession ? 'animate-spin' : ''}`} />
                  <span>{refreshingSession ? 'Refreshing...' : 'Refresh Session'}</span>
                </button>
              </div>
            )}
          </div>
          {saveError.toLowerCase().includes('firestore.rules') && (
            <div className="text-[11px] leading-relaxed border-t border-amber-300/70 dark:border-amber-800/70 pt-2.5 text-amber-900 dark:text-amber-200/90">
              Quick check: (1) Click <strong>Copy Rules</strong> above, (2) in Firebase Console open project{' '}
              <span className="font-mono font-semibold">{ACTIVE_FIREBASE_PROJECT_ID}</span> &rarr; Firestore Database{' '}
              <span className="font-mono">(default)</span> &rarr; <strong>Rules</strong>, (3) select all existing text and replace it,
              (4) click <strong>Publish</strong> and wait ~15 seconds, (5) verify <strong>App Check &rarr; Cloud Firestore</strong> is not enforced, then click <strong>Refresh Session</strong>.
            </div>
          )}
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="admin-settings-search" className="sr-only">
            Search settings
          </label>
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="admin-settings-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings (e.g. logo, whatsapp, hours, delivery fee, QR, receipt, theme)..."
            className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear settings search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-zinc-500 dark:text-zinc-400 shrink-0 px-1">
          <span className="tabular-nums font-medium whitespace-nowrap">
            Showing {visibleSectionIds.size} of {SETTINGS_SECTIONS.length} sections
          </span>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              Show All
            </button>
          )}
        </div>
      </div>

      {/* Empty Search State */}
      {visibleSectionIds.size === 0 && (
        <div className="bg-white dark:bg-zinc-900 p-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-500">
            <Search className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100">
              No settings matched &ldquo;{searchQuery.trim()}&rdquo;
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Try a different keyword or jump to a common setting below.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {QUICK_SEARCH_TERMS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(term)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 whitespace-nowrap"
              >
                {term}
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-2"
            >
              <X className="w-4 h-4" />
              <span>Clear Search</span>
            </button>
          </div>
        </div>
      )}

      {/* Featured Card: Brand Logo & Live Preview */}
      {matchesSection('logo') && (
      <section
        id="brand-logo"
        className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-red-600 shrink-0" />
            <div>
              <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                Restaurant Logo (Paste Link &amp; Preview)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Paste any logo link (Google Drive, Postimages, ImgBB, Imgur, Dropbox, or copied web image) and save.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                updateForm({
                  ...formData,
                  logoUrl: DEFAULT_SITE_SETTINGS.logoUrl || '',
                });
                showToast({
                  type: 'info',
                  title: 'Default Logo Loaded',
                  message: 'Preview updated — click Save Logo to save this change.',
                });
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Default Logo</span>
            </button>
            <button
              type="button"
              onClick={handleSaveLogo}
              disabled={saving || authLoading || !isAdmin || refreshingSession}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Logo'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-2">
            <ImageInput
              label="Paste Restaurant Logo URL"
              value={formData.logoUrl || ''}
              onChange={(val) => updateForm({ ...formData, logoUrl: val })}
              placeholder="Paste logo link here (Ctrl+V / Cmd+V or tap Paste)..."
              fit="contain"
              showPasteButton
            />
          </div>

          <div className="lg:col-span-5 space-y-2">
            <span className="font-bold text-zinc-700 dark:text-zinc-300 block">
              Live Header Preview:
            </span>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAF8F5] dark:bg-zinc-950 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <SmartImage
                  src={formData.logoUrl}
                  fallback={DEFAULT_SITE_SETTINGS.logoUrl || '/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg'}
                  alt={formData.brandName || "Tea O'Clock"}
                  className="h-14 w-auto min-w-[56px] max-w-[180px] object-contain rounded-lg bg-white border border-zinc-200/90 dark:border-zinc-700 shrink-0"
                />
                <span className="font-serif text-lg font-bold text-zinc-950 dark:text-white truncate">
                  {formData.brandName || "Tea O'Clock"}
                </span>
              </div>
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                Navbar size
              </span>
            </div>
          </div>
        </div>
      </section>
      )}

      {visibleGridCount > 0 && (
      <div
        className={`grid grid-cols-1 ${
          visibleGridCount === 1 ? 'lg:grid-cols-1' : 'lg:grid-cols-2'
        } gap-6 sm:gap-8`}
      >
        {/* Section 1: Brand & Contact */}
        {matchesSection('brand') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <Store className="w-4 h-4 text-red-600" />
            <span>Brand Identity & Contact</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Brand Name:</label>
              <input
                type="text"
                value={formData.brandName}
                onChange={(e) => updateForm({ ...formData, brandName: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Slogan / Tagline:</label>
              <input
                type="text"
                maxLength={200}
                placeholder="e.g. Freshly steeped by Phewa Lake"
                value={formData.tagline}
                onChange={(e) => updateForm({ ...formData, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                Shown on the Home hero, Footer, and printed receipts. Leave blank to hide.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Phone Number:</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => updateForm({ ...formData, phone: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">WhatsApp Number:</label>
              <input
                type="text"
                value={formData.whatsapp}
                onChange={(e) => updateForm({ ...formData, whatsapp: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <div>
            <label className="font-bold block mb-1">Contact Email:</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => updateForm({ ...formData, email: e.target.value })}
              required
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Physical Address:</label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => updateForm({ ...formData, address: e.target.value })}
              required
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Short Location Badge:</label>
              <input
                type="text"
                maxLength={100}
                value={formData.shortLocation || ''}
                onChange={(e) => updateForm({ ...formData, shortLocation: e.target.value })}
                placeholder="Lakeside, Pokhara"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Display Currency Symbol:</label>
              <input
                type="text"
                maxLength={10}
                value={formData.currency || 'Rs.'}
                onChange={(e) => updateForm({ ...formData, currency: e.target.value })}
                placeholder="Rs."
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>
        </div>
        )}

        {/* Section 2: Maps & QR Payment Standee */}
        {matchesSection('maps') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <MapPin className="w-4 h-4 text-red-600" />
            <span>Map Links, Payment QR & Announcement</span>
          </h3>

          <div>
            <label className="font-bold block mb-1">Google Maps Direct Link:</label>
            <input
              type="url"
              value={formData.googleMapsUrl}
              onChange={(e) => updateForm({ ...formData, googleMapsUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Google Maps Embed Iframe URL:</label>
            <textarea
              rows={2}
              value={formData.mapEmbedUrl}
              onChange={(e) => updateForm({ ...formData, mapEmbedUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <ImageInput
            label="Payment QR Code Image URL (FonePay / eSewa)"
            value={formData.qrPaymentImageUrl || ''}
            onChange={(val) => updateForm({ ...formData, qrPaymentImageUrl: val })}
            fit="contain"
          />

          <div>
            <label className="font-bold block mb-1">QR Account Display Name:</label>
            <input
              type="text"
              maxLength={150}
              value={formData.qrAccountName || ''}
              onChange={(e) => updateForm({ ...formData, qrAccountName: e.target.value })}
              placeholder="Tea O'Clock Lakeside Pokhara"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer font-bold">
              <input
                type="checkbox"
                checked={formData.announcementEnabled}
                onChange={(e) =>
                  updateForm({ ...formData, announcementEnabled: e.target.checked })
                }
                className="rounded text-red-600"
              />
              <span>Show Top Announcement & Offers Bar</span>
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Uncheck to completely hide the top announcement & active offers bar from visitors.
            </p>
            <input
              type="text"
              value={formData.announcement}
              onChange={(e) => updateForm({ ...formData, announcement: e.target.value })}
              placeholder="e.g. Welcome to Tea O'Clock! 10% off with coupon TEAFIRST"
              className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
          </div>
        </div>
        )}

        {/* Section 3: Daily Opening Hours & Timezone */}
        {matchesSection('hours') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <div className="flex flex-wrap items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2 gap-2">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-red-600 shrink-0" />
              <span>Opening Hours, Timezone & Clock Format</span>
            </h3>
            <button
              type="button"
              onClick={handleCopySundayToAll}
              className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3 h-3" />
              <span>Apply Sun to All</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">Timezone (IANA):</label>
              <select
                value={
                  COMMON_TIMEZONES.includes(activeTz) ? activeTz : 'custom'
                }
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    updateForm({ ...formData, timezone: e.target.value });
                  }
                }}
                className="w-full px-2.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-medium"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
                {!COMMON_TIMEZONES.includes(activeTz) && (
                  <option value="custom">{activeTz}</option>
                )}
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Timezone Label:</label>
              <input
                type="text"
                maxLength={60}
                value={formData.timezoneLabel || ''}
                onChange={(e) => updateForm({ ...formData, timezoneLabel: e.target.value })}
                placeholder="Nepal Time"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Clock Display Format:</label>
              <select
                value={activeTimeFmt}
                onChange={(e) =>
                  updateForm({ ...formData, timeFormat: e.target.value as '12h' | '24h' })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-bold"
              >
                <option value="12h">12-Hour (AM / PM)</option>
                <option value="24h">24-Hour (00:00 – 23:59)</option>
              </select>
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-zinc-700 dark:text-zinc-300">
              Live Restaurant Clock ({formData.timezoneLabel || 'Local Time'}):
            </span>
            <span className="font-mono font-bold text-red-600 dark:text-red-400">
              {liveTimePreview}
            </span>
          </div>

          <div className="space-y-2">
            {formData.openingHours?.map((dayH, i) => (
              <div
                key={dayH.day}
                className="grid grid-cols-[1fr_auto] sm:flex sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
              >
                <span className="font-bold sm:w-24 shrink-0">{dayH.day}</span>

                <label className="flex items-center gap-1.5 cursor-pointer text-zinc-500 sm:order-3 shrink-0">
                  <input
                    type="checkbox"
                    checked={dayH.isClosed}
                    onChange={(e) => handleDayChange(i, 'isClosed', e.target.checked)}
                    className="rounded text-red-600"
                  />
                  <span>Closed</span>
                </label>

                <div className="col-span-2 sm:col-span-1 sm:order-2 flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <input
                    type="time"
                    value={dayH.open}
                    disabled={dayH.isClosed}
                    onChange={(e) => handleDayChange(i, 'open', e.target.value)}
                    className="flex-1 sm:flex-none min-w-0 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-[11px] disabled:opacity-40"
                  />
                  <span className="shrink-0">to</span>
                  <input
                    type="time"
                    value={dayH.close}
                    disabled={dayH.isClosed}
                    onChange={(e) => handleDayChange(i, 'close', e.target.value)}
                    className="flex-1 sm:flex-none min-w-0 px-2 py-1 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-[11px] disabled:opacity-40"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-[11px] space-y-1">
            <span className="font-bold text-zinc-500 block">Public Display Preview:</span>
            {summarizeOpeningHours(formData.openingHours, activeTimeFmt).map((line, idx) => (
              <div key={idx} className="flex justify-between">
                <span className="text-zinc-600 dark:text-zinc-300">{line.label}:</span>
                <span className={`font-semibold ${line.isClosed ? 'text-red-500' : ''}`}>
                  {line.value}
                </span>
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Section 4: Delivery, Tax, Prep Times & Operations */}
        {matchesSection('operations') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <Percent className="w-4 h-4 text-red-600 shrink-0" />
            <span>Prep Times, Delivery &amp; Maintenance</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">Base Kitchen Prep (min):</label>
              <input
                type="number"
                min={0}
                max={300}
                value={formData.defaultPrepTimeMinutes}
                onChange={(e) =>
                  updateForm({ ...formData, defaultPrepTimeMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Order Packing Prep (min):</label>
              <input
                type="number"
                min={0}
                max={300}
                value={formData.takeawayPrepMinutes ?? 15}
                onChange={(e) =>
                  updateForm({ ...formData, takeawayPrepMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Delivery Time Est.:</label>
              <input
                type="text"
                maxLength={60}
                value={formData.deliveryTimeEstimate || ''}
                onChange={(e) =>
                  updateForm({ ...formData, deliveryTimeEstimate: e.target.value })
                }
                placeholder="30–45 mins"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 space-y-3">
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formData.onlineOrdersEnabled}
                  onChange={(e) =>
                    updateForm({ ...formData, onlineOrdersEnabled: e.target.checked })
                  }
                  className="rounded text-red-600"
                />
                <span>Accepting Online Orders</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formData.deliveryEnabled}
                  onChange={(e) => updateForm({ ...formData, deliveryEnabled: e.target.checked })}
                  className="rounded text-red-600"
                />
                <span>Offer Delivery Services</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formData.maintenanceMode}
                  onChange={(e) => updateForm({ ...formData, maintenanceMode: e.target.checked })}
                  className="rounded text-red-600"
                />
                <span>Maintenance Mode</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="font-semibold block mb-1">Delivery Fee ({formData.currency || 'Rs.'}):</label>
                <input
                  type="number"
                  value={formData.deliveryFee}
                  onChange={(e) =>
                    updateForm({ ...formData, deliveryFee: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Min Order for Delivery:</label>
                <input
                  type="number"
                  value={formData.minOrderAmount}
                  onChange={(e) =>
                    updateForm({ ...formData, minOrderAmount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold block mb-1">Orders Paused Banner Message:</label>
              <input
                type="text"
                maxLength={300}
                value={formData.onlineOrdersPausedMessage || ''}
                onChange={(e) =>
                  updateForm({ ...formData, onlineOrdersPausedMessage: e.target.value })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-zinc-200 dark:border-zinc-700">
              <div>
                <label className="font-semibold block mb-1">Maintenance Badge:</label>
                <input
                  type="text"
                  maxLength={100}
                  value={formData.maintenanceBadge || ''}
                  onChange={(e) =>
                    updateForm({ ...formData, maintenanceBadge: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Maintenance Message:</label>
                <input
                  type="text"
                  maxLength={500}
                  value={formData.maintenanceMessage || ''}
                  onChange={(e) =>
                    updateForm({ ...formData, maintenanceMessage: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Section 6: Receipts & Kitchen Pass */}
        {matchesSection('receipts') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <Receipt className="w-4 h-4 text-red-600" />
            <span>Receipts & Kitchen Ticket (KOT) Copy</span>
          </h3>

          <div>
            <label className="font-bold block mb-1">Customer Receipt Header Title:</label>
            <input
              type="text"
              maxLength={100}
              value={formData.receiptHeaderTitle || ''}
              onChange={(e) => updateForm({ ...formData, receiptHeaderTitle: e.target.value })}
              placeholder="Order Receipt / Cash Bill"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Customer Receipt Thank-You Note:</label>
            <textarea
              rows={2}
              maxLength={300}
              value={formData.receiptFooterNote || ''}
              onChange={(e) => updateForm({ ...formData, receiptFooterNote: e.target.value })}
              placeholder="Thank you for visiting Tea O'Clock Lakeside Pokhara!"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Kitchen Order Ticket (KOT) Footer:</label>
            <input
              type="text"
              maxLength={150}
              value={formData.kotFooterText || ''}
              onChange={(e) => updateForm({ ...formData, kotFooterText: e.target.value })}
              placeholder="Tea O'Clock Lakeside Pokhara • Kitchen Pass"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>
        </div>
        )}

        {/* Section 7: Footer & Newsletter Copy */}
        {matchesSection('footer') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <FileText className="w-4 h-4 text-red-600" />
            <span>Footer Headings & Newsletter Copy</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">Links Col Heading:</label>
              <input
                type="text"
                maxLength={60}
                value={formData.footerExploreHeading || ''}
                onChange={(e) =>
                  updateForm({ ...formData, footerExploreHeading: e.target.value })
                }
                placeholder="Explore"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Contact Col Heading:</label>
              <input
                type="text"
                maxLength={60}
                value={formData.footerVisitHeading || ''}
                onChange={(e) =>
                  updateForm({ ...formData, footerVisitHeading: e.target.value })
                }
                placeholder="Visit Us"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Hours Subheading:</label>
              <input
                type="text"
                maxLength={100}
                value={formData.footerHoursHeading || ''}
                onChange={(e) =>
                  updateForm({ ...formData, footerHoursHeading: e.target.value })
                }
                placeholder="Daily Opening Hours:"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <div>
            <label className="font-bold block mb-1">Footer Brand Description:</label>
            <textarea
              rows={3}
              maxLength={500}
              value={formData.footerBio || ''}
              onChange={(e) => updateForm({ ...formData, footerBio: e.target.value })}
              placeholder="Nestled at the tranquil banks of Phewa Lake in Pokhara..."
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Newsletter Heading:</label>
            <input
              type="text"
              maxLength={100}
              value={formData.newsletterTitle || ''}
              onChange={(e) => updateForm({ ...formData, newsletterTitle: e.target.value })}
              placeholder="Tea Leaf Dispatch"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Newsletter Description:</label>
            <textarea
              rows={2}
              maxLength={300}
              value={formData.newsletterDescription || ''}
              onChange={(e) =>
                updateForm({ ...formData, newsletterDescription: e.target.value })
              }
              placeholder="Subscribe for secret harvest tastings and seasonal discounts..."
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>
        </div>
        )}

        {/* Section 8: Theme Palette Overrides */}
        {matchesSection('theme') && (
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <div className="flex flex-wrap items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2 gap-2">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
              <Palette className="w-4 h-4 text-red-600 shrink-0" />
              <span>Brand Theme Colors</span>
            </h3>
            <button
              type="button"
              onClick={() =>
                updateForm({
                  ...formData,
                  themePrimaryColor: DEFAULT_SITE_SETTINGS.themePrimaryColor,
                  themeAccentColor: DEFAULT_SITE_SETTINGS.themeAccentColor,
                })
              }
              className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <p className="text-zinc-500 dark:text-zinc-400">
            Customize the primary black and red accent color variables applied across the site.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label className="font-bold block mb-1.5">Primary Brand Color:</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={formData.themePrimaryColor || '#111111'}
                  onChange={(e) =>
                    updateForm({ ...formData, themePrimaryColor: e.target.value })
                  }
                  className="w-10 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent shrink-0"
                />
                <input
                  type="text"
                  maxLength={30}
                  value={formData.themePrimaryColor || '#111111'}
                  onChange={(e) =>
                    updateForm({ ...formData, themePrimaryColor: e.target.value })
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-mono"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="font-bold block mb-1.5">Accent Red Color:</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={formData.themeAccentColor || '#DC2626'}
                  onChange={(e) =>
                    updateForm({ ...formData, themeAccentColor: e.target.value })
                  }
                  className="w-10 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent shrink-0"
                />
                <input
                  type="text"
                  maxLength={30}
                  value={formData.themeAccentColor || '#DC2626'}
                  onChange={(e) =>
                    updateForm({ ...formData, themeAccentColor: e.target.value })
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-mono"
                />
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
      )}

      {/* Firestore Security Rules Viewer & Copy Section */}
      {matchesSection('rules') && (
        <div ref={rulesSectionRef} id="firestore-rules" className="scroll-mt-6 space-y-3">
          {!showRulesPanel ? (
            <div className="bg-white dark:bg-zinc-900 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
                    Firestore Security Rules
                  </h3>
                  <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                    View, select, and copy the exact <span className="font-mono">firestore.rules</span> file to publish in Firebase Console (<span className="font-mono">{ACTIVE_FIREBASE_PROJECT_ID}</span>).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesPanel(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-950 dark:bg-red-600 hover:bg-zinc-800 dark:hover:bg-red-700 text-white font-bold whitespace-nowrap shrink-0"
              >
                Show Rules
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowRulesPanel(false)}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  Hide Rules
                </button>
              </div>
              <FirestoreRulesPanel />
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Save Bar */}
      <div className="sticky bottom-4 z-20 flex justify-end">
        <button
          type="submit"
          disabled={saving || authLoading || !isAdmin || refreshingSession}
          className="px-8 py-3.5 rounded-full bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs shadow-xl flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Settings...' : 'Save All Changes'}</span>
        </button>
      </div>
    </form>
  );
};

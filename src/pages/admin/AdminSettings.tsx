import React, { useState, useEffect } from 'react';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { ImageInput } from '../../components/admin/ImageInput';
import { DayHours } from '../../types';
import { getReadableFirestoreError } from '../../lib/firebase';
import { DEFAULT_SITE_SETTINGS } from '../../lib/seedData';
import { normalizeImageUrl } from '../../lib/restaurantImages';
import {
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
} from 'lucide-react';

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
  const { settings, updateSettings } = useSiteSettings();
  const { showToast } = useToast();

  const [formData, setFormData] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  const handleDayChange = (index: number, field: keyof DayHours, val: any) => {
    const updated = [...(formData.openingHours || [])];
    updated[index] = { ...updated[index], [field]: val };
    setFormData({ ...formData, openingHours: updated });
  };

  const handleCopySundayToAll = () => {
    const first = formData.openingHours?.[0];
    if (!first) return;
    setFormData({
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    const rawEmbedUrl = (formData.mapEmbedUrl || '').trim();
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
    const safeLogo = rawLogo ? sanitizeImageUrl(normalizeImageUrl(rawLogo)) : '';
    if (rawLogo && !safeLogo) {
      showToast({
        type: 'error',
        title: 'Invalid Logo URL',
        message: 'Logo URL must be a valid public https:// URL or local /assets path.',
      });
      return;
    }

    const rawQr = (formData.qrPaymentImageUrl || '').trim();
    const safeQr = rawQr ? sanitizeImageUrl(normalizeImageUrl(rawQr)) : '';
    if (rawQr && !safeQr) {
      showToast({
        type: 'error',
        title: 'Invalid QR Image URL',
        message: 'Payment QR URL must be a valid public https:// image URL.',
      });
      return;
    }

    try {
      setSaving(true);
      await updateSettings({
        ...formData,
        googleMapsUrl: safeMapsUrl,
        mapEmbedUrl: safeEmbedUrl,
        logoUrl: safeLogo,
        qrPaymentImageUrl: safeQr,
      });
      showToast({
        type: 'success',
        title: 'Settings Saved!',
        message: 'All website times, schedules, and configuration saved to Firestore.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const activeTimeFmt = formData.timeFormat === '24h' ? '24h' : '12h';
  const activeTz = formData.timezone || 'Asia/Kathmandu';
  const liveTimePreview = formatDateTimeInTimezone(new Date(), {
    timezone: activeTz,
    timeFormat: activeTimeFmt,
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-20">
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
          disabled={saving}
          className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
        {/* Section 1: Brand & Contact */}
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
                onChange={(e) => setFormData({ ...formData, brandName: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Tagline:</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Phone Number:</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">WhatsApp Number:</label>
              <input
                type="text"
                value={formData.whatsapp}
                onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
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
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Physical Address:</label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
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
                onChange={(e) => setFormData({ ...formData, shortLocation: e.target.value })}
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
                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                placeholder="Rs."
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <ImageInput
            label="Logo Image URL (Optional)"
            value={formData.logoUrl || ''}
            onChange={(val) => setFormData({ ...formData, logoUrl: val })}
          />
        </div>

        {/* Section 2: Maps & QR Payment Standee */}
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
              onChange={(e) => setFormData({ ...formData, googleMapsUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Google Maps Embed Iframe URL:</label>
            <textarea
              rows={2}
              value={formData.mapEmbedUrl}
              onChange={(e) => setFormData({ ...formData, mapEmbedUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <ImageInput
            label="Payment QR Code Image URL (FonePay / eSewa)"
            value={formData.qrPaymentImageUrl || ''}
            onChange={(val) => setFormData({ ...formData, qrPaymentImageUrl: val })}
          />

          <div>
            <label className="font-bold block mb-1">QR Account Display Name:</label>
            <input
              type="text"
              maxLength={150}
              value={formData.qrAccountName || ''}
              onChange={(e) => setFormData({ ...formData, qrAccountName: e.target.value })}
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
                  setFormData({ ...formData, announcementEnabled: e.target.checked })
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
              onChange={(e) => setFormData({ ...formData, announcement: e.target.value })}
              placeholder="e.g. Welcome to Tea O'Clock! 10% off with coupon TEAFIRST"
              className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
          </div>
        </div>

        {/* Section 3: Daily Opening Hours & Timezone */}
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
                    setFormData({ ...formData, timezone: e.target.value });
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
                onChange={(e) => setFormData({ ...formData, timezoneLabel: e.target.value })}
                placeholder="Nepal Time"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Clock Display Format:</label>
              <select
                value={activeTimeFmt}
                onChange={(e) =>
                  setFormData({ ...formData, timeFormat: e.target.value as '12h' | '24h' })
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

        {/* Section 4: Delivery, Tax, Prep Times & Operations */}
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <Percent className="w-4 h-4 text-red-600 shrink-0" />
            <span>Prep Times, Delivery, Charges & Maintenance</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">Dine-In Prep (min):</label>
              <input
                type="number"
                min={0}
                max={300}
                value={formData.defaultPrepTimeMinutes}
                onChange={(e) =>
                  setFormData({ ...formData, defaultPrepTimeMinutes: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Takeaway Prep (min):</label>
              <input
                type="number"
                min={0}
                max={300}
                value={formData.takeawayPrepMinutes ?? 15}
                onChange={(e) =>
                  setFormData({ ...formData, takeawayPrepMinutes: Number(e.target.value) })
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
                  setFormData({ ...formData, deliveryTimeEstimate: e.target.value })
                }
                placeholder="30–45 mins"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">VAT (%):</label>
              <input
                type="number"
                value={formData.taxPercentage}
                onChange={(e) =>
                  setFormData({ ...formData, taxPercentage: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Service Charge (%):</label>
              <input
                type="number"
                value={formData.serviceChargePercentage}
                onChange={(e) =>
                  setFormData({ ...formData, serviceChargePercentage: Number(e.target.value) })
                }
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
                    setFormData({ ...formData, onlineOrdersEnabled: e.target.checked })
                  }
                  className="rounded text-red-600"
                />
                <span>Accepting Online Orders</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formData.deliveryEnabled}
                  onChange={(e) => setFormData({ ...formData, deliveryEnabled: e.target.checked })}
                  className="rounded text-red-600"
                />
                <span>Offer Delivery Services</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={formData.maintenanceMode}
                  onChange={(e) => setFormData({ ...formData, maintenanceMode: e.target.checked })}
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
                    setFormData({ ...formData, deliveryFee: Number(e.target.value) })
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
                    setFormData({ ...formData, minOrderAmount: Number(e.target.value) })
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
                  setFormData({ ...formData, onlineOrdersPausedMessage: e.target.value })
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
                    setFormData({ ...formData, maintenanceBadge: e.target.value })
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
                    setFormData({ ...formData, maintenanceMessage: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 6: Receipts & Kitchen Pass */}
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
              onChange={(e) => setFormData({ ...formData, receiptHeaderTitle: e.target.value })}
              placeholder="Tax Invoice / Cash Receipt"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">Customer Receipt Thank-You Note:</label>
            <textarea
              rows={2}
              maxLength={300}
              value={formData.receiptFooterNote || ''}
              onChange={(e) => setFormData({ ...formData, receiptFooterNote: e.target.value })}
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
              onChange={(e) => setFormData({ ...formData, kotFooterText: e.target.value })}
              placeholder="Tea O'Clock Lakeside Pokhara • Kitchen Pass"
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>
        </div>

        {/* Section 7: Footer & Newsletter Copy */}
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
                  setFormData({ ...formData, footerExploreHeading: e.target.value })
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
                  setFormData({ ...formData, footerVisitHeading: e.target.value })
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
                  setFormData({ ...formData, footerHoursHeading: e.target.value })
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
              onChange={(e) => setFormData({ ...formData, footerBio: e.target.value })}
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
              onChange={(e) => setFormData({ ...formData, newsletterTitle: e.target.value })}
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
                setFormData({ ...formData, newsletterDescription: e.target.value })
              }
              placeholder="Subscribe for secret harvest tastings and seasonal discounts..."
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>
        </div>

        {/* Section 8: Theme Palette Overrides */}
        <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4 text-xs min-w-0">
          <div className="flex flex-wrap items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2 gap-2">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
              <Palette className="w-4 h-4 text-red-600 shrink-0" />
              <span>Brand Theme Colors</span>
            </h3>
            <button
              type="button"
              onClick={() =>
                setFormData({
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
                    setFormData({ ...formData, themePrimaryColor: e.target.value })
                  }
                  className="w-10 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent shrink-0"
                />
                <input
                  type="text"
                  maxLength={30}
                  value={formData.themePrimaryColor || '#111111'}
                  onChange={(e) =>
                    setFormData({ ...formData, themePrimaryColor: e.target.value })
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
                    setFormData({ ...formData, themeAccentColor: e.target.value })
                  }
                  className="w-10 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer bg-transparent shrink-0"
                />
                <input
                  type="text"
                  maxLength={30}
                  value={formData.themeAccentColor || '#DC2626'}
                  onChange={(e) =>
                    setFormData({ ...formData, themeAccentColor: e.target.value })
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Floating Save Bar */}
      <div className="sticky bottom-4 z-20 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-8 py-3.5 rounded-full bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs shadow-xl flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Settings...' : 'Save All Changes'}</span>
        </button>
      </div>
    </form>
  );
};

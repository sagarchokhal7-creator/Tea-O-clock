import React, { useState, useEffect } from 'react';
import { addDoc, collection } from 'firebase/firestore';
import { db, getReadableFirestoreError, stripUndefined } from '../lib/firebase';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { usePageContent } from '../hooks/usePageContent';
import { summarizeOpeningHours } from '../lib/nepalTime';
import {
  getRemainingCooldownSeconds,
  isValidEmail,
  markClientCooldown,
  sanitizeExternalUrl,
  sanitizeGoogleMapsEmbedUrl,
} from '../lib/urlSafety';
import { LazyMapEmbed } from '../components/common/LazyMapEmbed';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Send,
  MessageCircle,
  Navigation,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export const ContactPage: React.FC = () => {
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const { getSection } = usePageContent('contact');
  const headerSec = getSection('header');

  const subjects: string[] = Array.isArray(headerSec?.extra?.subjects) && headerSec.extra.subjects.length > 0
    ? headerSec.extra.subjects
    : [
        'General Inquiry',
        'Private Event or Celebration',
        'Bulk Tea Order / Sourcing',
        'Feedback on Dining Experience',
      ];

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState(subjects[0]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!subjects.includes(subject)) {
      setSubject(subjects[0]);
    }
  }, [subjects, subject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setFormError('');
    setSentSuccess(false);

    if (!name.trim() || !email.trim() || !message.trim()) {
      const msg = 'Please fill in your name, email address, and message.';
      setFormError(msg);
      showToast({ type: 'error', title: 'Missing Required Fields', message: msg });
      return;
    }

    if (!isValidEmail(email.trim())) {
      const msg = 'Please enter a valid email address.';
      setFormError(msg);
      showToast({ type: 'error', title: msg });
      return;
    }

    const waitSeconds = getRemainingCooldownSeconds('contact_submit', 15000);
    if (waitSeconds > 0) {
      showToast({
        type: 'info',
        title: 'Message already sent recently',
        message: `Please wait ${waitSeconds}s before sending another message.`,
      });
      return;
    }

    try {
      setSending(true);
      await addDoc(
        collection(db, 'messages'),
        stripUndefined({
          name: name.trim().slice(0, 100),
          email: email.trim().toLowerCase().slice(0, 120),
          ...(phone.trim() ? { phone: phone.trim().slice(0, 30) } : {}),
          subject: subject.trim().slice(0, 150),
          message: message.trim().slice(0, 2000),
          isRead: false,
          createdAt: new Date().toISOString(),
        })
      );

      markClientCooldown('contact_submit');
      setSentSuccess(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');

      showToast({
        type: 'success',
        title: 'Message Sent!',
        message: 'Thank you for reaching out to Tea O’Clock. We will get back to you promptly.',
      });
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({
        type: 'error',
        title: 'Failed to Send Message',
        message: msg,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-10">
      {/* Title */}
      <div className="max-w-2xl space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
        <p className="text-xs uppercase font-semibold tracking-[0.12em] text-red-600 dark:text-red-400">
          {headerSec?.subtitle || "We'd Love to Hear From You"}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
          {headerSec?.title || 'Get In Touch & Visit Us'}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {headerSec?.description ||
            'Located along the main stretch of Lakeside Pokhara with serene lakeside views.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Contact Info Cards */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <h3 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              Direct Contact
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-zinc-950/10 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-200 flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-zinc-950 dark:text-zinc-100">Phone (Click to call):</p>
                  <a
                    href={`tel:+977${settings.phone || '9856004204'}`}
                    className="text-zinc-600 dark:text-zinc-400 hover:text-red-600 font-semibold"
                  >
                    +977 {settings.phone || '9856004204'}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-zinc-950 dark:text-zinc-100">WhatsApp Chat:</p>
                  <a
                    href={`https://wa.me/977${settings.whatsapp || '9856004204'}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 hover:underline font-semibold"
                  >
                    Chat on WhatsApp (+977 {settings.whatsapp || '9856004204'})
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-zinc-950 dark:text-zinc-100">Email Address:</p>
                  <a
                    href={`mailto:${settings.email || 'teaoclockpokhara@gmail.com'}`}
                    className="text-zinc-600 dark:text-zinc-400 hover:text-red-600 font-semibold"
                  >
                    {settings.email || 'teaoclockpokhara@gmail.com'}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-1">
                <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-zinc-950 dark:text-zinc-100">Address:</p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {settings.address || 'Lakeside, Pokhara, Gandaki Province, Nepal'}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <a
                href={sanitizeExternalUrl(
                  settings.googleMapsUrl,
                  'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" />
                <span>Get Google Maps Directions</span>
              </a>
            </div>
          </div>

          {/* Card 2: Dynamic Opening Hours */}
          <div className="bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-serif font-bold text-base">
              <Clock className="w-4 h-4" />
              <span>Opening Hours ({settings.timezoneLabel || 'Nepal Time'})</span>
            </div>
            <div className="space-y-1.5 text-zinc-600 dark:text-zinc-300">
              {summarizeOpeningHours(settings.openingHours, settings.timeFormat).map((line, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span>{line.label}:</span>
                  <span
                    className={`font-semibold ${
                      line.isClosed ? 'text-red-600 dark:text-red-400' : 'text-zinc-950 dark:text-white'
                    }`}
                  >
                    {line.value}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
              {headerSec?.extra?.hoursNote ||
                'Breakfast starts at 7:30 AM. Sunset tea tasting every day from 4:30 PM.'}
            </p>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-6 sm:p-8 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 space-y-6">
          <h3 className="font-serif font-bold text-xl text-zinc-950 dark:text-zinc-100">
            Send an Inquiry or Feedback
          </h3>

          {sentSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>Thank you! Your message has been sent to our team at Lakeside.</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Your Full Name:
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sagar Chokhal"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Email Address:
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. guest@example.com"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Phone / WhatsApp Number:
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 9856004204"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Subject:
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-semibold rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                >
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                Your Message:
              </label>
              <textarea
                rows={5}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we assist you with your visit to Tea O'Clock?"
                required
                className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="min-h-[48px] px-6 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Embedded Google Map (Lazy-loaded via IntersectionObserver) */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 space-y-4 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif font-bold text-xl text-zinc-950 dark:text-zinc-100">
              {headerSec?.extra?.mapTitle || 'Interactive Location Map'}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
              {headerSec?.extra?.mapSubtitle ||
                'Easily accessible on Lakeside 6, Pokhara. Walking distance from Phewa Lake boat jetty.'}
            </p>
          </div>
          <a
            href={sanitizeExternalUrl(
              settings.googleMapsUrl,
              'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Navigation className="w-4 h-4" />
            <span>Open in Google Maps</span>
          </a>
        </div>

        <LazyMapEmbed
          embedSrc={sanitizeGoogleMapsEmbedUrl(settings.mapEmbedUrl, '')}
          directionsUrl={settings.googleMapsUrl}
          title="Google Map of Tea O'Clock Lakeside Pokhara"
          address={settings.address || 'Lakeside, Pokhara, Nepal'}
          heightClassName="h-80 sm:h-96"
        />
      </div>
    </div>
  );
};

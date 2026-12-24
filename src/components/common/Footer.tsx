import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection } from 'firebase/firestore';
import { db, getReadableFirestoreError } from '../../lib/firebase';
import {
  getRemainingCooldownSeconds,
  isValidEmail,
  markClientCooldown,
  sanitizeExternalUrl,
} from '../../lib/urlSafety';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { summarizeOpeningHours } from '../../lib/nepalTime';
import { SmartImage } from './SmartImage';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Send,
  MessageCircle,
  Facebook,
  Instagram,
  Youtube,
  Share2,
  Compass,
  Video,
} from 'lucide-react';

const renderSocialIcon = (platform: string, iconName?: string) => {
  const key = (iconName || platform).toLowerCase();
  if (key.includes('facebook')) return <Facebook className="w-4 h-4" />;
  if (key.includes('instagram')) return <Instagram className="w-4 h-4" />;
  if (key.includes('whatsapp') || key.includes('message')) return <MessageCircle className="w-4 h-4" />;
  if (key.includes('youtube')) return <Youtube className="w-4 h-4" />;
  if (key.includes('tiktok') || key.includes('video')) return <Video className="w-4 h-4" />;
  if (key.includes('tripadvisor') || key.includes('compass')) return <Compass className="w-4 h-4" />;
  if (key.includes('map')) return <MapPin className="w-4 h-4" />;
  return <Share2 className="w-4 h-4" />;
};

export const Footer: React.FC = () => {
  const { settings, socialLinks, activeOffers } = useSiteSettings();
  const { showToast } = useToast();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const hasActiveOffers = activeOffers.length > 0;

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subscribing) return;
    const cleaned = newsletterEmail.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      showToast({
        type: 'error',
        title: 'Invalid Email',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    const waitSeconds = getRemainingCooldownSeconds('newsletter_subscribe', 15000);
    if (waitSeconds > 0) {
      showToast({
        type: 'info',
        title: 'Please wait a moment',
        message: `Try again in ${waitSeconds}s.`,
      });
      return;
    }

    try {
      setSubscribing(true);
      await addDoc(collection(db, 'subscribers'), {
        email: cleaned,
        createdAt: new Date().toISOString(),
      });
      markClientCooldown('newsletter_subscribe');
      showToast({
        type: 'success',
        title: 'Welcome to our Tea Family!',
        message: 'You are subscribed to exclusive tea tasting invites & special offers.',
      });
      setNewsletterEmail('');
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Subscription Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <footer className="bg-zinc-950 text-zinc-200 border-t border-zinc-800 pt-14 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12 transition-colors">
      <div className="site-container">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8 pb-12 border-b border-zinc-800/90">
          {/* Col 1: Brand & Bio */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <SmartImage
                src={settings.logoUrl}
                fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
                alt={settings.brandName}
                className="h-16 w-auto min-w-[64px] max-w-[180px] object-contain rounded-xl bg-white border border-zinc-800 shrink-0"
              />
              <div>
                <h3 className="font-serif text-xl font-bold text-white">
                  {settings.brandName}
                </h3>
                {settings.tagline?.trim() && (
                  <p className="text-xs text-zinc-400 italic">{settings.tagline}</p>
                )}
              </div>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {settings.footerBio ||
                'Nestled along Phewa Lake in Pokhara, Nepal. Enjoy single-estate Himalayan teas, hand-folded momos, and warm lakeside hospitality.'}
            </p>
            {/* Social Links */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {socialLinks.map((link) => {
                const safeHref = sanitizeExternalUrl(link.url, '');
                if (!safeHref) return null;
                return (
                  <a
                    key={link.id}
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-red-600 hover:border-red-600 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                    aria-label={link.platform}
                    title={link.platform}
                  >
                    {renderSocialIcon(link.platform, link.icon)}
                  </a>
                );
              })}
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div>
            <h4 className="font-serif text-base font-bold text-white mb-4 tracking-wide">
              {settings.footerExploreHeading || 'Explore'}
            </h4>
            <ul className="space-y-0.5 text-sm text-zinc-400">
              <li>
                <Link to="/menu" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Full Menu &amp; Specials
                </Link>
              </li>
              <li>
                <Link to="/orders" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  My Orders &amp; Tracking
                </Link>
              </li>
              <li>
                <Link to="/about" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Our Story &amp; Tea Heritage
                </Link>
              </li>
              <li>
                <Link to="/about#gallery" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Atmosphere &amp; Gallery
                </Link>
              </li>
              <li>
                <Link to="/reviews" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Guest Reviews
                </Link>
              </li>
              {hasActiveOffers && (
                <li>
                  <Link to="/#offers" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                    Offers &amp; Coupons
                  </Link>
                </li>
              )}
              <li>
                <Link to="/faq" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link to="/contact" className="inline-flex items-center min-h-[36px] py-1 hover:text-white transition-colors">
                  Contact &amp; Directions
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Contact & Hours */}
          <div>
            <h4 className="font-serif text-base font-bold text-white mb-4 tracking-wide">
              {settings.footerVisitHeading || 'Visit Us'}
            </h4>
            <div className="space-y-3 text-sm text-zinc-400">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-1" />
                <a
                  href={sanitizeExternalUrl(
                    settings.googleMapsUrl,
                    'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  {settings.address || 'Lakeside, Pokhara, Gandaki Province, Nepal'}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-red-500 shrink-0" />
                <a
                  href={`tel:+977${settings.phone || '9856004204'}`}
                  className="hover:text-white transition-colors py-1 tabular-nums"
                >
                  +977 {settings.phone || '9856004204'}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-red-500 shrink-0" />
                <a
                  href={`mailto:${settings.email || 'teaoclockpokhara@gmail.com'}`}
                  className="hover:text-white transition-colors py-1 break-all"
                >
                  {settings.email || 'teaoclockpokhara@gmail.com'}
                </a>
              </div>
              <div className="flex items-start gap-2.5 pt-1">
                <Clock className="w-4 h-4 text-red-500 shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-zinc-200">
                    {settings.footerHoursHeading || 'Opening Hours:'}
                  </p>
                  {summarizeOpeningHours(settings.openingHours, settings.timeFormat).map((line, i) => (
                    <p key={i} className="text-xs text-zinc-400 tabular-nums">
                      {line.label}: {line.value}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Col 4: Newsletter Box */}
          <div>
            <h4 className="font-serif text-base font-bold text-white mb-4 tracking-wide">
              {settings.newsletterTitle || 'Tea Leaf Dispatch'}
            </h4>
            <p className="text-sm text-zinc-400 mb-3 leading-relaxed">
              {settings.newsletterDescription ||
                'Occasional updates on fresh seasonal tea harvests and lakeside evenings.'}
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2">
              <div className="relative flex items-center">
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email address for newsletter
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  autoComplete="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                  className="w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm rounded-lg bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 focus:outline-none focus:border-red-500 pr-13"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="absolute right-1.5 w-10 h-10 bg-red-600 hover:bg-red-700 text-white rounded-md flex items-center justify-center transition-colors disabled:opacity-50"
                  aria-label="Subscribe to Tea Leaf Dispatch"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                No spam. Unsubscribe anytime.
              </p>
            </form>
          </div>
        </div>

        {/* Bottom Credits & Legal */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} {settings.brandName}. All rights reserved.</p>

          <p className="text-zinc-400">Website made by Sagar</p>

          <div className="flex items-center gap-4">
            <Link to="/privacy" className="py-1 hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/terms" className="py-1 hover:text-white transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

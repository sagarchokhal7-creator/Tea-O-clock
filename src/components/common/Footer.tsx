import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db, getReadableFirestoreError } from '../../lib/firebase';
import { Coupon, SocialLink } from '../../types';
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
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [hasActiveOffers, setHasActiveOffers] = useState(false);

  useEffect(() => {
    const unsubSocial = onSnapshot(
      collection(db, 'socialLinks'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as SocialLink), id: d.id }))
          .filter((l) => l.active)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setSocialLinks(list);
      },
      (err) => {
        console.error('Failed to load social links in Footer:', err);
        setSocialLinks([]);
      }
    );

    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), limit(20)),
      (snap) => {
        const active = snap.docs.some((d) => Boolean((d.data() as Coupon).active));
        setHasActiveOffers(active);
      },
      () => setHasActiveOffers(false)
    );

    return () => {
      unsubSocial();
      unsubCoupons();
    };
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newsletterEmail.trim();
    if (!cleaned || !cleaned.includes('@')) {
      showToast({
        type: 'error',
        title: 'Invalid Email',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    try {
      setSubscribing(true);
      await addDoc(collection(db, 'subscribers'), {
        email: cleaned.toLowerCase(),
        createdAt: new Date().toISOString(),
      });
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
    <footer className="bg-zinc-950 text-zinc-200 border-t-2 border-red-600 pt-16 pb-24 md:pb-12 transition-colors">
      <div className="site-container">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8 pb-12 border-b border-zinc-800">
          {/* Col 1: Brand & Bio */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <SmartImage
                src={settings.logoUrl}
                fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
                alt={settings.brandName}
                className="h-12 w-16 object-contain rounded-xl bg-white p-1 border border-zinc-800 shrink-0"
              />
              <div>
                <h3 className="font-serif text-2xl font-bold text-white">
                  {settings.brandName}
                </h3>
                <p className="text-xs text-red-400 italic">{settings.tagline}</p>
              </div>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {settings.footerBio ||
                'Nestled at the tranquil banks of Phewa Lake in Pokhara, Nepal. Where organic Himalayan tea leaves meet comforting cuisine and timeless mountain tranquility.'}
            </p>
            {/* Social Links */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {socialLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-red-600 hover:border-red-600 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                  aria-label={link.platform}
                  title={link.platform}
                >
                  {renderSocialIcon(link.platform, link.icon)}
                </a>
              ))}
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div>
            <h4 className="font-serif text-lg font-bold text-white mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              <span>{settings.footerExploreHeading || 'Explore'}</span>
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-300">
              <li>
                <Link to="/menu" className="hover:text-red-400 transition-colors">
                  Full Menu & Specials
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-red-400 transition-colors">
                  Our Story & Himalayan Gardens
                </Link>
              </li>
              <li>
                <Link to="/about#gallery" className="hover:text-red-400 transition-colors">
                  Atmosphere & Gallery
                </Link>
              </li>
              <li>
                <Link to="/reviews" className="hover:text-red-400 transition-colors">
                  Guest Reviews
                </Link>
              </li>
              {hasActiveOffers && (
                <li>
                  <Link to="/#offers" className="hover:text-red-400 transition-colors">
                    Offers & Coupons
                  </Link>
                </li>
              )}
              <li>
                <Link to="/faq" className="hover:text-red-400 transition-colors">
                  Frequently Asked Questions
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-red-400 transition-colors">
                  Contact &amp; Message Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Contact & Hours */}
          <div>
            <h4 className="font-serif text-lg font-bold text-white mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              <span>{settings.footerVisitHeading || 'Visit Us'}</span>
            </h4>
            <div className="space-y-3 text-sm text-zinc-300">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-1" />
                <a
                  href={settings.googleMapsUrl || 'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-red-400 transition-colors"
                >
                  {settings.address || 'Lakeside, Pokhara, Gandaki Province, Nepal'}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-red-500 shrink-0" />
                <a
                  href={`tel:+977${settings.phone || '9864494204'}`}
                  className="hover:text-red-400 transition-colors"
                >
                  +977 {settings.phone || '9864494204'}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-red-500 shrink-0" />
                <a
                  href={`mailto:${settings.email || 'teaoclockpkr@gmail.com'}`}
                  className="hover:text-red-400 transition-colors"
                >
                  {settings.email || 'teaoclockpkr@gmail.com'}
                </a>
              </div>
              <div className="flex items-start gap-2.5 pt-1">
                <Clock className="w-4 h-4 text-red-500 shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-zinc-200">
                    {settings.footerHoursHeading || 'Daily Opening Hours:'}
                  </p>
                  {summarizeOpeningHours(settings.openingHours, settings.timeFormat).map((line, i) => (
                    <p key={i} className="text-xs text-zinc-400">
                      {line.label}: {line.value}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Col 4: Newsletter Box */}
          <div>
            <h4 className="font-serif text-lg font-bold text-white mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              <span>{settings.newsletterTitle || 'Tea Leaf Dispatch'}</span>
            </h4>
            <p className="text-xs text-zinc-300 mb-3 leading-relaxed">
              {settings.newsletterDescription ||
                'Subscribe for secret harvest tastings, seasonal discounts, and sunset concert notifications in Pokhara.'}
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2">
              <div className="relative">
                <input
                  type="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-400 focus:outline-none focus:border-red-500 pr-10"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="absolute right-1.5 top-1.5 bottom-1.5 px-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs flex items-center justify-center transition-colors disabled:opacity-50"
                  aria-label="Subscribe"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[10px] text-zinc-400">
                We respect your inbox. Unsubscribe anytime.
              </p>
            </form>
          </div>
        </div>

        {/* Bottom Credits & Legal - CRITICAL: Hardcoded 'Website made by Sagar' */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <div>
            <p>© {new Date().getFullYear()} {settings.brandName}. All rights reserved.</p>
          </div>

          {/* HARD-CODED CREDIT REQUIRED BY BRIEF */}
          <div className="font-medium text-white tracking-wide px-3.5 py-1.5 rounded-xl bg-red-600/15 border border-red-600/40">
            Website made by Sagar
          </div>

          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

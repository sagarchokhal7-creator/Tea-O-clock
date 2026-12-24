import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, getDoc, limit, onSnapshot, query, setDoc, updateDoc } from 'firebase/firestore';
import { ADMIN_EMAILS, db, getReadableFirestoreError, stripUndefined } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { formatDateOnlyInTimezone, formatNPR } from '../lib/nepalTime';
import { RESTAURANT_IMAGES } from '../lib/restaurantImages';
import { getMenuItemBadge } from '../lib/menuItemType';
import { MenuItem } from '../types';
import { SmartImage } from '../components/common/SmartImage';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import {
  Heart,
  LogIn,
  LogOut,
  Plus,
  Minus,
  X,
  User as UserIcon,
  Mail,
  Phone,
  Save,
  Clock,
  ArrowRight,
  ChevronRight,
  Info,
  Star,
  MapPin,
  Sun,
  Moon,
  Shield,
  ShieldCheck,
  FileText,
  HelpCircle,
} from 'lucide-react';

type ProfilePanelTab = 'favorites' | 'account';

export const ProfilePage: React.FC = () => {
  const { user, profile, isAdmin, refreshProfile, resendVerification, logout } = useAuth();
  const { wishlist, toggleWishlist, addItem } = useCart();
  const { settings, theme, toggleTheme } = useSiteSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const detailPanelRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<ProfilePanelTab>('favorites');

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState<boolean>(true);

  const [nameInput, setNameInput] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [checkingVerification, setCheckingVerification] = useState<boolean>(false);
  const [resendingVerification, setResendingVerification] = useState<boolean>(false);

  // Quick variant selection modal for adding multi-variant favorite items
  const [activeModalItem, setActiveModalItem] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [itemNote, setItemNote] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    setNameInput(profile?.name || user?.displayName || '');
    setPhoneInput(profile?.phone || '');
  }, [profile, user]);

  useEffect(() => {
    if (wishlist.length === 0) {
      setMenuItems([]);
      setLoadingMenu(false);
      return;
    }

    setLoadingMenu(true);
    const unsub = onSnapshot(
      query(collection(db, 'menuItems'), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as MenuItem), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setMenuItems(list);
        setLoadingMenu(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[ProfilePage] Failed to load favorites menu:', error);
        }
        setLoadingMenu(false);
      }
    );

    return () => unsub();
  }, [wishlist.length]);

  const favoriteItems = useMemo(() => {
    const favSet = new Set(wishlist);
    return menuItems.filter((item) => favSet.has(item.id));
  }, [menuItems, wishlist]);

  const handleSelectTab = (tab: ProfilePanelTab) => {
    setActiveTab(tab);
    if (window.innerWidth < 1024 && detailPanelRef.current) {
      setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedName = nameInput.trim().slice(0, 100);
    const trimmedPhone = phoneInput.trim().slice(0, 30);

    if (!trimmedName) {
      showToast({ type: 'error', title: 'Name is required' });
      return;
    }

    try {
      setSavingProfile(true);
      const userRef = doc(db, 'users', user.uid);
      const existingSnap = await getDoc(userRef);
      if (existingSnap.exists()) {
        await updateDoc(userRef, {
          name: trimmedName,
          phone: trimmedPhone,
        });
      } else {
        const isVerifiedAdmin = Boolean(
          user.emailVerified && user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())
        );
        await setDoc(
          userRef,
          stripUndefined({
            uid: user.uid,
            name: trimmedName,
            email: (user.email || '').slice(0, 100),
            ...(trimmedPhone ? { phone: trimmedPhone } : {}),
            ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 1000) } : {}),
            role: isVerifiedAdmin ? 'admin' : 'customer',
            createdAt: new Date().toISOString(),
          })
        );
      }
      await refreshProfile();
      showToast({
        type: 'success',
        title: 'Profile Updated',
        message: 'Your account details have been saved.',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Could not update profile',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const handleOpenAdd = (item: MenuItem) => {
    if (!item.variants || item.variants.length === 0) {
      addItem(item, undefined, item.price, undefined, 1);
      return;
    }
    setActiveModalItem(item);
    setSelectedVariant(item.variants[0].name);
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

  const displayName = profile?.name || user?.displayName || user?.email?.split('@')[0] || 'Guest Visitor';
  const avatarPhoto = profile?.photoURL || user?.photoURL;
  const isUnverifiedAdminEmail = Boolean(
    user &&
      !user.emailVerified &&
      user.email &&
      ADMIN_EMAILS.includes(user.email.toLowerCase())
  );

  const handleCheckAdminVerification = async () => {
    try {
      setCheckingVerification(true);
      await refreshProfile();
      showToast({
        type: 'info',
        title: 'Verification Status Checked',
        message: 'If your email link was confirmed, your Admin CMS access is now active.',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Could Not Refresh Status',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendAdminVerification = async () => {
    try {
      setResendingVerification(true);
      await resendVerification();
      showToast({
        type: 'success',
        title: 'Verification Email Sent',
        message: `Check ${user?.email || 'your inbox'} and click the link to unlock Admin access.`,
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Could Not Send Email',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setResendingVerification(false);
    }
  };

  return (
    <div className="site-container py-6 md:py-8 min-[1200px]:py-10 pb-24 md:pb-12 space-y-6 md:space-y-8">
      {/* User Summary Header Card */}
      <div className="p-5 sm:p-6 min-[1200px]:px-7 min-[1200px]:py-6 min-h-[96px] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {user && avatarPhoto ? (
            <SmartImage
              src={avatarPhoto}
              fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
              alt={displayName}
              className="w-16 h-16 rounded-2xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-zinc-950 dark:bg-zinc-800 text-white flex items-center justify-center font-serif text-2xl font-bold uppercase shrink-0">
              {user ? displayName.trim()[0] || 'T' : <UserIcon className="w-7 h-7 text-red-400" />}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100 truncate">
              {user ? displayName : 'Guest Profile'}
            </h1>
            {user ? (
              <>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </p>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mt-1 capitalize">
                  {profile?.role || 'customer'} account
                  {profile?.createdAt
                    ? ` · Joined ${formatDateOnlyInTimezone(profile.createdAt, settings.timezone)}`
                    : ''}
                </p>
              </>
            ) : (
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                Sign in to manage your account and sync your favourites across devices.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && (
            <Link
              to="/admin"
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin CMS</span>
            </Link>
          )}
          {!user && (
            <Link
              to="/login?redirect=/profile"
              className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In / Register</span>
            </Link>
          )}
        </div>
      </div>

      {isUnverifiedAdminEmail && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
              Admin Email Verification Pending
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              For security, <span className="font-semibold">{user?.email}</span> stays as a{' '}
              <span className="font-semibold">customer</span> until email verification is confirmed.
              Click the verification link sent to your Gmail (or sign in with Google) to activate Admin CMS access.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={resendingVerification}
              onClick={handleResendAdminVerification}
              className="min-h-[44px] px-4 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 text-amber-950 dark:text-amber-200 text-xs font-bold hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors disabled:opacity-50"
            >
              {resendingVerification ? 'Sending...' : 'Resend Verification'}
            </button>
            <button
              type="button"
              disabled={checkingVerification}
              onClick={handleCheckAdminVerification}
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
            >
              {checkingVerification ? 'Checking...' : "I've Verified — Refresh"}
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Left Organized Sidebar + Right Active Panel */}
      <div className="profile-grid">
        {/* LEFT COLUMN: Structured Profile Navigation */}
        <aside className="min-w-0 space-y-5">
          {/* Group 1: Profile */}
          <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            <h2 className="px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Profile
            </h2>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              <button
                type="button"
                onClick={() => handleSelectTab('account')}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                  activeTab === 'account'
                    ? 'bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <UserIcon className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>My Account</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('favorites')}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                  activeTab === 'favorites'
                    ? 'bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <Heart
                    className={`w-4 h-4 text-red-600 dark:text-red-400 shrink-0 ${
                      favoriteItems.length > 0 ? 'fill-red-600 dark:fill-red-400' : ''
                    }`}
                  />
                  <span>Favorites</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {favoriteItems.length > 0 && (
                    <span className="text-xs font-bold text-red-600 dark:text-red-400 tabular-nums">
                      {favoriteItems.length}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </span>
              </button>
            </div>
          </section>

          {/* Group 2: Discover Tea O'Clock */}
          <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            <h2 className="px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Discover {settings.brandName || "Tea O'Clock"}
            </h2>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              <Link
                to="/about"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <Info className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>About Us</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>

              <Link
                to="/reviews"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <Star className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Reviews</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>

              <Link
                to="/contact"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <MapPin className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Location &amp; Contact</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>

              <Link
                to="/faq"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <HelpCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Help &amp; FAQs</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>
            </div>
          </section>

          {/* Group 3: Settings */}
          <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            <h2 className="px-4 py-2.5 bg-zinc-50/80 dark:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Settings
            </h2>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors text-left"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  {theme === 'dark' ? (
                    <Moon className="w-4 h-4 text-red-400 shrink-0" />
                  ) : (
                    <Sun className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span>Appearance</span>
                </span>
                <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 capitalize">
                  {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </span>
              </button>

              <Link
                to="/privacy"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <Shield className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Privacy Policy</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>

              <Link
                to="/terms"
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-900 dark:text-zinc-100 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Terms of Service</span>
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
              </Link>
            </div>
          </section>

          {/* Sign Out (shown when signed in) */}
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 text-xs font-bold transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </aside>

        {/* RIGHT COLUMN: Active Panel (Favorites or My Account) */}
        <div ref={detailPanelRef} className="min-w-0 scroll-mt-24">
          {activeTab === 'account' ? (
            <section className="p-5 sm:p-6 min-[1200px]:p-7 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-4">
                <div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
                    <UserIcon className="w-5 h-5 text-red-600 dark:text-red-400" />
                    <span>My Account</span>
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    Update your name and phone number used during checkout.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('favorites')}
                  className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>View Favorites ({favoriteItems.length})</span>
                </button>
              </div>

              {!user ? (
                <div className="py-8 px-4 text-center space-y-3 bg-zinc-50/70 dark:bg-zinc-800/30 rounded-xl border border-zinc-200/60 dark:border-zinc-800">
                  <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                    <LogIn className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100">
                      Sign in to manage your account
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                      Save your phone number, track kitchen preparation in real time, and sync your favourite teas across devices.
                    </p>
                  </div>
                  <Link
                    to="/login?redirect=/profile"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors"
                  >
                    <span>Sign In / Register</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="space-y-5 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 mb-1.5 text-sm">
                        <UserIcon className="w-4 h-4 text-red-600" />
                        <span>Full Name</span>
                      </label>
                      <input
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={100}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Your full name"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 mb-1.5 text-sm">
                        <Phone className="w-4 h-4 text-red-600" />
                        <span>Phone Number</span>
                      </label>
                      <input
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        maxLength={30}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="e.g. 98XXXXXXXX"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 mb-1.5 text-sm">
                      <Mail className="w-4 h-4 text-red-600" />
                      <span>Email Address</span>
                    </label>
                    <input
                      type="email"
                      disabled
                      value={user.email || ''}
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400 cursor-not-allowed"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="min-h-[44px] px-5 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingProfile ? 'Saving...' : 'Save Account'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          ) : (
            <section className="p-5 sm:p-6 min-[1200px]:p-7 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-4">
                <div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
                    <Heart className="w-5 h-5 text-red-600 fill-red-600" />
                    <span>Favorites</span>
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    {favoriteItems.length === 0
                      ? 'Tap the heart button on any menu item to save it here.'
                      : `${favoriteItems.length} saved ${favoriteItems.length === 1 ? 'item' : 'items'} ready for quick ordering.`}
                  </p>
                </div>

                <Link
                  to="/menu"
                  className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Browse Menu</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {loadingMenu ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {[1, 2].map((i) => (
                    <CardSkeleton key={i} />
                  ))}
                </div>
              ) : favoriteItems.length === 0 ? (
                <div className="py-8 px-4 text-center bg-zinc-50/70 dark:bg-zinc-800/30 rounded-xl border border-zinc-200/60 dark:border-zinc-800 space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                    <Heart className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-100">
                      No favourites saved yet
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                      Explore our Ilam loose-leaf teas, Himalayan momos, and lakeside dishes, and tap the heart icon on any item to save it here.
                    </p>
                  </div>
                  <Link
                    to="/menu"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors"
                  >
                    <span>Explore Menu</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {favoriteItems.map((item) => (
                    <div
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

                        {!item.isAvailable && (
                          <div className="absolute inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center">
                            <span className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold text-xs uppercase tracking-wider">
                              Sold Out Today
                            </span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleWishlist(item.id)}
                          className="absolute top-2.5 right-2.5 w-10 h-10 rounded-lg bg-black/55 hover:bg-black/80 flex items-center justify-center text-white transition-colors"
                          aria-label={`Remove ${item.name} from favourites`}
                          title="Remove from favourites"
                        >
                          <Heart className="w-4 h-4 fill-red-500 text-red-500" />
                        </button>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                            {(() => {
                              const typeBadge = getMenuItemBadge(item);
                              return typeBadge ? <span>{typeBadge.label}</span> : null;
                            })()}
                            {item.isBestseller && (
                              <>
                                {getMenuItemBadge(item) && <span aria-hidden="true">·</span>}
                                <span className="text-red-600 dark:text-red-400">Bestseller</span>
                              </>
                            )}
                            {item.isSpicy && (
                              <>
                                {(getMenuItemBadge(item) || item.isBestseller) && (
                                  <span aria-hidden="true">·</span>
                                )}
                                <span>Spicy</span>
                              </>
                            )}
                          </div>

                          <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100">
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

                        <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                          <div>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400 block font-medium">
                              Price
                            </span>
                            <span className="font-serif text-xl font-bold tabular-nums text-zinc-950 dark:text-white">
                              {formatNPR(item.price)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={!item.isAvailable}
                            onClick={() => handleOpenAdd(item)}
                            className="min-h-[42px] px-4 rounded-lg bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{item.isAvailable ? 'Add to Tray' : 'Unavailable'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Variant Picker Modal */}
      {activeModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto"
          onClick={() => setActiveModalItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100">
                  {activeModalItem.name}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  {activeModalItem.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                aria-label="Close item customization"
                className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeModalItem.variants && activeModalItem.variants.length > 0 && (
              <div className="mb-4">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-2">
                  Select Size / Style:
                </label>
                <div className="space-y-2">
                  {activeModalItem.variants.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => setSelectedVariant(v.name)}
                      className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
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
              <label
                htmlFor="profile-item-note"
                className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5"
              >
                Special Requests (Optional):
              </label>
              <input
                id="profile-item-note"
                type="text"
                placeholder="e.g. Less sugar, extra hot..."
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="flex items-center justify-between mb-6">
              <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Quantity</span>
              <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-xl bg-zinc-50 dark:bg-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold tabular-nums min-w-[28px] text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddToCart}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow transition-colors"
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

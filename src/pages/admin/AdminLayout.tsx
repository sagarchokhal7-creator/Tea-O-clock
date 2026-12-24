import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, Link, useNavigate, Navigate } from 'react-router-dom';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { TeaSteamAnimation } from '../../components/common/TeaSteamAnimation';
import { SmartImage } from '../../components/common/SmartImage';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { FirestoreRulesPanel } from '../../components/admin/FirestoreRulesPanel';
import {
  ACTIVE_FIREBASE_PROJECT_ID,
  ADMIN_EMAILS,
  AdminSessionDiagnostics,
  db,
  ensureVerifiedAdminSession,
  getAdminSessionDiagnostics,
  getReadableFirestoreError,
} from '../../lib/firebase';
import { playOrderChime } from '../../lib/audio';
import {
  LayoutDashboard,
  ShoppingBag,
  UtensilsCrossed,
  FileEdit,
  Settings,
  Share2,
  Image as ImageIcon,
  Star,
  Inbox,
  Tag,
  Users,
  ExternalLink,
  Power,
  ArrowLeft,
  Menu as MenuIcon,
  X,
  Sun,
  Moon,
  LogOut,
  HelpCircle,
  ShieldAlert,
  Copy,
  Check,
  FileText,
} from 'lucide-react';
import firestoreRulesText from '../../../firestore.rules?raw';

export const AdminLayout: React.FC = () => {
  const { user, isAdmin, loading, resendVerification, refreshProfile, logout } = useAuth();
  const { settings, updateSettings, theme, toggleTheme } = useSiteSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [togglingOrders, setTogglingOrders] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [firestorePermissionError, setFirestorePermissionError] = useState(false);
  const [sessionDiagnostics, setSessionDiagnostics] = useState<AdminSessionDiagnostics | null>(null);
  const [recheckingAccess, setRecheckingAccess] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const prevPendingIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(200)),
      (snap) => {
        setFirestorePermissionError(false);
        const pendingDocs = snap.docs.filter((d) => d.data().status === 'Pending');
        const currentIds = new Set(pendingDocs.map((d) => d.id));
        setPendingOrdersCount(pendingDocs.length);

        if (prevPendingIdsRef.current !== null) {
          const hasNewPending = pendingDocs.some((d) => !prevPendingIdsRef.current?.has(d.id));
          if (hasNewPending) {
            playOrderChime();
            showToast({
              type: 'order',
              title: 'New Incoming Order!',
              message: 'A new order just arrived in Live Orders.',
            });
          }
        }
        prevPendingIdsRef.current = currentIds;
      },
      (err) => {
        const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        if (msg.includes('permission') || msg.includes('insufficient')) {
          setFirestorePermissionError(true);
        }
      }
    );

    const unsubMsg = onSnapshot(
      query(collection(db, 'messages'), limit(200)),
      (snap) => {
        setFirestorePermissionError(false);
        setUnreadMessagesCount(snap.docs.filter((d) => !d.data().isRead).length);
      },
      (err) => {
        const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        if (msg.includes('permission') || msg.includes('insufficient')) {
          setFirestorePermissionError(true);
        }
      }
    );

    return () => {
      unsubOrders();
      unsubMsg();
    };
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!firestorePermissionError) {
      setSessionDiagnostics(null);
      return;
    }
    let active = true;
    getAdminSessionDiagnostics().then((diag) => {
      if (active) setSessionDiagnostics(diag);
    });
    return () => {
      active = false;
    };
  }, [firestorePermissionError]);

  const handleRecheckAccess = async () => {
    try {
      setRecheckingAccess(true);
      await ensureVerifiedAdminSession(true);
      try {
        await refreshProfile();
      } catch {
        // Non-blocking if users/{uid} check is waiting on rules publish
      }
      setFirestorePermissionError(false);
      showToast({
        type: 'info',
        title: 'Refreshed Auth Token',
        message: 'If Firestore rules are published on your Firebase project, data will load shortly.',
      });
    } catch (err) {
      getAdminSessionDiagnostics().then(setSessionDiagnostics);
      showToast({
        type: 'error',
        title: 'Permission Check Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setRecheckingAccess(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      showToast({ type: 'info', title: 'Signed out' });
      navigate('/login', { replace: true });
    } catch (err: any) {
      showToast({ type: 'error', title: 'Logout Failed', message: err.message });
    }
  };

  const handleToggleOnlineOrders = async () => {
    const nextState = !settings.onlineOrdersEnabled;
    try {
      setTogglingOrders(true);
      await updateSettings({ onlineOrdersEnabled: nextState });
      showToast({
        type: nextState ? 'success' : 'info',
        title: nextState ? 'Online Orders Opened' : 'Online Orders Paused',
        message: nextState
          ? 'Customers can place online orders.'
          : 'Online checkout is currently stopped.',
      });
    } catch (err) {
      const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
      if (raw.includes('permission') || raw.includes('insufficient')) {
        setFirestorePermissionError(true);
      }
      showToast({
        type: 'error',
        title: 'Failed to update ordering status',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setTogglingOrders(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white dark:bg-zinc-950">
        <TeaSteamAnimation size="lg" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  if (!isAdmin) {
    const isUnverifiedAdmin = Boolean(
      user.email && !user.emailVerified && ADMIN_EMAILS.includes(user.email.toLowerCase())
    );

    const handleCheckVerification = async () => {
      try {
        setCheckingVerify(true);
        await refreshProfile();
        showToast({
          type: 'info',
          title: 'Checked Verification Status',
          message: 'If your email link was confirmed, Admin CMS will open automatically.',
        });
      } catch (err) {
        showToast({ type: 'error', title: 'Check Failed', message: getReadableFirestoreError(err) });
      } finally {
        setCheckingVerify(false);
      }
    };

    const handleResend = async () => {
      try {
        await resendVerification();
        showToast({
          type: 'success',
          title: 'Verification Email Sent',
          message: `Check ${user.email} and click the verification link.`,
        });
      } catch (err) {
        showToast({ type: 'error', title: 'Failed to Send', message: getReadableFirestoreError(err) });
      }
    };

    return (
      <div className="min-h-dvh flex items-center justify-center bg-white dark:bg-zinc-950 px-4">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-2xl p-8 border border-zinc-200 dark:border-zinc-800 shadow-xl text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100">
              {isUnverifiedAdmin ? 'Verify Admin Email' : 'Admin Access Required'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {isUnverifiedAdmin ? (
                <>
                  You are signed in as <span className="font-semibold">{user.email}</span>. Click the
                  verification link sent to your inbox (or sign in with Google) to activate Admin CMS
                  access.
                </>
              ) : (
                <>
                  You are signed in as <span className="font-semibold">{user.email}</span>. Only a
                  verified restaurant admin account can modify CMS settings and orders.
                </>
              )}
            </p>
          </div>
          {isUnverifiedAdmin && (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleResend}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                Resend Email
              </button>
              <button
                type="button"
                disabled={checkingVerify}
                onClick={handleCheckVerification}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {checkingVerify ? 'Checking...' : "I've Verified"}
              </button>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              to="/"
              className="flex-1 min-h-[44px] inline-flex items-center justify-center py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
            >
              Return Home
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const menuItems = [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard, end: true },
    {
      label: 'Live Orders',
      path: '/admin/orders',
      icon: ShoppingBag,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { label: 'Menu Manager', path: '/admin/menu', icon: UtensilsCrossed },
    { label: 'Content Editor', path: '/admin/content', icon: FileEdit },
    { label: 'Site Settings', path: '/admin/settings', icon: Settings },
    { label: 'Social Media', path: '/admin/social', icon: Share2 },
    { label: 'Photo Gallery', path: '/admin/gallery', icon: ImageIcon },
    { label: 'Guest Reviews', path: '/admin/reviews', icon: Star },
    {
      label: 'Inquiries / Inbox',
      path: '/admin/messages',
      icon: Inbox,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    { label: 'Offers & Coupons', path: '/admin/coupons', icon: Tag },
    { label: 'FAQs', path: '/admin/faqs', icon: HelpCircle },
    { label: 'Customers', path: '/admin/customers', icon: Users },
  ];

  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 flex flex-col lg:flex-row">
      {/* Mobile Top Header */}
      <div className="lg:hidden bg-zinc-950 text-white px-4 py-2.5 flex items-center justify-between gap-2 border-b border-zinc-800">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="w-11 h-11 rounded-xl text-red-400 hover:bg-white/10 flex items-center justify-center shrink-0"
            aria-label={sidebarOpen ? 'Close admin menu' : 'Open admin menu'}
          >
            {sidebarOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
          </button>
          <SmartImage
            src={settings.logoUrl}
            fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
            alt={settings.brandName || "Tea O'Clock"}
            className="h-9 w-auto max-w-[120px] object-contain rounded bg-white shrink-0"
          />
          <span className="font-serif font-bold text-base text-white truncate">Tea O'Clock CMS</span>
        </div>
        <Link to="/" className="text-xs text-red-400 flex items-center gap-1 font-semibold shrink-0">
          <span>Live Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-zinc-950 text-zinc-200 border-r border-zinc-800 p-4 flex flex-col justify-between transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-2">
            <SmartImage
              src={settings.logoUrl}
              fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
              alt={settings.brandName || "Tea O'Clock"}
              className="h-12 w-auto max-w-[140px] object-contain rounded-lg bg-white shrink-0"
            />
            <div>
              <h2 className="font-serif font-bold text-base text-white">Tea O'Clock</h2>
              <span className="text-[10px] font-bold uppercase tracking-wider text-red-400 bg-red-600/20 px-1.5 py-0.2 rounded">
                Master Admin CMS
              </span>
            </div>
          </div>

          <nav className="space-y-1 max-h-[calc(100vh-250px)] overflow-y-auto pr-1">
            {menuItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <div className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold ring-1 ring-white/20">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-zinc-800 space-y-2">

          <Link
            to="/"
            className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View Public Site</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main CMS Area */}
      <main className="flex-1 min-w-0 max-w-full overflow-x-clip flex flex-col min-h-dvh">
        <header className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-xs font-semibold text-zinc-500 hidden sm:inline">Online Ordering Status:</span>
            <span className="text-xs font-semibold text-zinc-500 sm:hidden">Ordering:</span>
            <button
              type="button"
              onClick={handleToggleOnlineOrders}
              disabled={loading || !isAdmin || togglingOrders}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                settings.onlineOrdersEnabled
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-400'
                  : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-400'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{settings.onlineOrdersEnabled ? 'Taking Orders' : 'Orders Paused'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 ml-auto">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-11 h-11 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
              aria-label="Toggle Dark / Light Mode"
              title="Toggle Dark / Light Mode"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-red-400" />
              ) : (
                <Moon className="w-4 h-4 text-zinc-700" />
              )}
            </button>

            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-zinc-950 dark:text-zinc-100">
                {user.displayName || 'Restaurant Manager'}
              </p>
              <p className="text-xs text-zinc-400 font-mono">{user.email}</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <div className="p-4 sm:p-6 lg:p-8 flex-1 space-y-6">
          {firestorePermissionError && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-zinc-950 dark:text-zinc-100">
                    Firestore Permissions Required
                  </p>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    Firebase denied access to admin collections on project{' '}
                    <span className="font-mono font-semibold">{ACTIVE_FIREBASE_PROJECT_ID}</span>.
                    Replace all rules in Firebase Console (Firestore Database &rarr; Rules &rarr; Publish), then click
                    Recheck Access.
                  </p>
                  {sessionDiagnostics && (
                    <p className="text-[11px] font-mono text-amber-900/90 dark:text-amber-300/90 bg-amber-100/70 dark:bg-amber-900/40 px-2.5 py-1 rounded-lg inline-block">
                      Project: {sessionDiagnostics.projectId} &bull; DB: {sessionDiagnostics.databaseId} &bull;
                      User: {sessionDiagnostics.signedInEmail || 'signed out'} &bull; Token Verified:{' '}
                      {String(sessionDiagnostics.tokenEmailVerifiedClaim)}
                    </p>
                  )}
                </div>
              </div>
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
                        message: `Paste into Firebase Console (${ACTIVE_FIREBASE_PROJECT_ID} -> Firestore -> Rules) and click Publish.`,
                      });
                    } catch {
                      showToast({
                        type: 'error',
                        title: 'Copy Failed',
                        message: 'Clipboard access blocked. Copy firestore.rules from the project files.',
                      });
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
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
                  onClick={() => setShowRules((prev) => !prev)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{showRules ? 'Hide Rules' : 'View Rules'}</span>
                </button>
                <a
                  href={`https://console.firebase.google.com/project/${ACTIVE_FIREBASE_PROJECT_ID}/firestore/rules`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-zinc-900 hover:bg-amber-100/70 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Open Rules Console</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  disabled={recheckingAccess}
                  onClick={handleRecheckAccess}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-950 dark:bg-amber-600 hover:bg-zinc-800 dark:hover:bg-amber-500 text-white text-xs font-bold shrink-0 disabled:opacity-50 whitespace-nowrap"
                >
                  {recheckingAccess ? 'Checking...' : 'Recheck Access'}
                </button>
              </div>
            </div>
          )}
          {firestorePermissionError && showRules && <FirestoreRulesPanel compact />}
          <ErrorBoundary scopeLabel="Admin Section">
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
};

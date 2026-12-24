/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';

import { PublicLayout } from './components/common/PublicLayout';
import { TeaSteamAnimation } from './components/common/TeaSteamAnimation';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { lazyWithRetry } from './lib/lazyWithRetry';
import { HomePage } from './pages/HomePage';
import { ProfilePage } from './pages/ProfilePage';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { useSiteSettings } from './context/SiteSettingsContext';

// Lazy-loaded secondary public routes with automatic retry on transient fetch errors
const MenuPage = lazyWithRetry(() => import('./pages/MenuPage').then((m) => ({ default: m.MenuPage })));
const CartPage = lazyWithRetry(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazyWithRetry(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrdersPage = lazyWithRetry(() => import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const AboutPage = lazyWithRetry(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ReviewsPage = lazyWithRetry(() => import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })));
const ContactPage = lazyWithRetry(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const OffersPage = lazyWithRetry(() => import('./pages/OffersPage').then((m) => ({ default: m.OffersPage })));
const FaqPage = lazyWithRetry(() => import('./pages/FaqPage').then((m) => ({ default: m.FaqPage })));
const PrivacyPage = lazyWithRetry(() => import('./pages/LegalPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazyWithRetry(() => import('./pages/LegalPage').then((m) => ({ default: m.TermsPage })));
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const NotFoundPage = lazyWithRetry(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

// Lazy-loaded Admin CMS bundle with automatic retry
const AdminLayout = lazyWithRetry(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminDashboard = lazyWithRetry(() => import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const AdminOrders = lazyWithRetry(() => import('./pages/admin/AdminOrders').then((m) => ({ default: m.AdminOrders })));
const AdminMenu = lazyWithRetry(() => import('./pages/admin/AdminMenu').then((m) => ({ default: m.AdminMenu })));
const AdminContent = lazyWithRetry(() => import('./pages/admin/AdminContent').then((m) => ({ default: m.AdminContent })));
const AdminSettings = lazyWithRetry(() => import('./pages/admin/AdminSettings').then((m) => ({ default: m.AdminSettings })));
const AdminSocial = lazyWithRetry(() => import('./pages/admin/AdminSocial').then((m) => ({ default: m.AdminSocial })));
const AdminGallery = lazyWithRetry(() => import('./pages/admin/AdminGallery').then((m) => ({ default: m.AdminGallery })));
const AdminReviews = lazyWithRetry(() => import('./pages/admin/AdminReviews').then((m) => ({ default: m.AdminReviews })));
const AdminMessages = lazyWithRetry(() => import('./pages/admin/AdminMessages').then((m) => ({ default: m.AdminMessages })));
const AdminCoupons = lazyWithRetry(() => import('./pages/admin/AdminCoupons').then((m) => ({ default: m.AdminCoupons })));
const AdminFaqs = lazyWithRetry(() => import('./pages/admin/AdminFaqs').then((m) => ({ default: m.AdminFaqs })));
const AdminCustomers = lazyWithRetry(() => import('./pages/admin/AdminCustomers').then((m) => ({ default: m.AdminCustomers })));

const RouteFallback: React.FC = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <TeaSteamAnimation size="lg" />
  </div>
);

const ScrollToTop: React.FC = () => {
  const { pathname, search, hash } = useLocation();

  useLayoutEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      return;
    }

    const targetId = decodeURIComponent(hash.slice(1));
    if (!targetId) return;

    const scrollToTarget = () => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return true;
      }
      return false;
    };

    if (scrollToTarget()) return;

    let attempts = 0;
    const interval = window.setInterval(() => {
      attempts += 1;
      if (scrollToTarget() || attempts >= 25) {
        window.clearInterval(interval);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [pathname, search, hash]);

  return null;
};

const DocumentMetaManager: React.FC = () => {
  const { settings } = useSiteSettings();
  useDocumentMeta(settings.brandName);
  return null;
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <SiteSettingsProvider>
          <DocumentMetaManager />
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
              <ErrorBoundary scopeLabel="Application">
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                  {/* Public Website Routes */}
                  <Route element={<PublicLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/menu" element={<MenuPage />} />
                    <Route path="/cart" element={<CartPage />} />
                    <Route path="/checkout" element={<CheckoutPage />} />
                    <Route path="/orders" element={<OrdersPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/gallery" element={<Navigate to="/about#gallery" replace />} />
                    <Route path="/reviews" element={<ReviewsPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/offers" element={<OffersPage />} />
                    <Route path="/faq" element={<FaqPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>

                  {/* Admin CMS Nested Routes */}
                  <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<AdminDashboard />} />
                    <Route path="orders" element={<AdminOrders />} />
                    <Route path="menu" element={<AdminMenu />} />
                    <Route path="content" element={<AdminContent />} />
                    <Route path="settings" element={<AdminSettings />} />
                    <Route path="social" element={<AdminSocial />} />
                    <Route path="gallery" element={<AdminGallery />} />
                    <Route path="reviews" element={<AdminReviews />} />
                    <Route path="messages" element={<AdminMessages />} />
                    <Route path="coupons" element={<AdminCoupons />} />
                    <Route path="faqs" element={<AdminFaqs />} />
                    <Route path="customers" element={<AdminCustomers />} />
                  </Route>
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </SiteSettingsProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

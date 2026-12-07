/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';

import { PublicLayout } from './components/common/PublicLayout';
import { HomePage } from './pages/HomePage';
import { MenuPage } from './pages/MenuPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { AboutPage } from './pages/AboutPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { ContactPage } from './pages/ContactPage';
import { OffersPage } from './pages/OffersPage';
import { FaqPage } from './pages/FaqPage';
import { PrivacyPage, TermsPage } from './pages/LegalPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotFoundPage } from './pages/NotFoundPage';

// Admin CMS pages
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminOrders } from './pages/admin/AdminOrders';
import { AdminMenu } from './pages/admin/AdminMenu';
import { AdminContent } from './pages/admin/AdminContent';
import { AdminSettings } from './pages/admin/AdminSettings';
import { AdminSocial } from './pages/admin/AdminSocial';
import { AdminGallery } from './pages/admin/AdminGallery';
import { AdminReviews } from './pages/admin/AdminReviews';
import { AdminMessages } from './pages/admin/AdminMessages';
import { AdminCoupons } from './pages/admin/AdminCoupons';
import { AdminFaqs } from './pages/admin/AdminFaqs';
import { AdminCustomers } from './pages/admin/AdminCustomers';

export default function App() {
  return (
    <BrowserRouter>
      <SiteSettingsProvider>
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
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
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </SiteSettingsProvider>
    </BrowserRouter>
  );
}

# Security Summary

## Reviewed Files
- Firebase configuration and error handling: `src/lib/firebase.ts`, `firebase.json`, `firestore.rules`
- Auth, settings, and image URL safety helpers: `src/context/AuthContext.tsx`, `src/context/SiteSettingsContext.tsx`, `src/lib/urlSafety.ts`, `src/lib/restaurantImages.ts`, `src/components/common/SmartImage.tsx`, `src/components/admin/ImageInput.tsx`
- Public pages and navigation: `src/App.tsx`, `src/components/common/Navbar.tsx`, `src/components/common/AnnouncementBar.tsx`, `src/components/common/Footer.tsx`, `src/components/common/PublicLayout.tsx`, `src/pages/HomePage.tsx`, `src/pages/MenuPage.tsx`, `src/pages/GalleryPage.tsx`, `src/pages/CartPage.tsx`, `src/pages/CheckoutPage.tsx`, `src/pages/OrdersPage.tsx`, `src/pages/ProfilePage.tsx`, `src/pages/ReviewsPage.tsx`, `src/pages/ContactPage.tsx`, `src/pages/OffersPage.tsx`, `src/pages/FaqPage.tsx`, `src/pages/LoginPage.tsx`
- Admin CMS pages and build config: `src/pages/admin/AdminLayout.tsx`, `src/pages/admin/AdminDashboard.tsx`, `src/pages/admin/AdminOrders.tsx`, `src/pages/admin/AdminMenu.tsx`, `src/pages/admin/AdminContent.tsx`, `src/pages/admin/AdminSettings.tsx`, `src/pages/admin/AdminSocial.tsx`, `src/pages/admin/AdminGallery.tsx`, `src/pages/admin/AdminReviews.tsx`, `src/pages/admin/AdminMessages.tsx`, `src/pages/admin/AdminCoupons.tsx`, `src/pages/admin/AdminFaqs.tsx`, `src/pages/admin/AdminCustomers.tsx`, `vite.config.ts`

## Issues Resolved
1. **External Image & URL Scheme Validation (Client + Firestore Rules)**: Blocked dangerous URI schemes (`javascript:`, `data:`, `vbscript:`, `file:`, `blob:`) and private/loopback/metadata IP hosts in `src/lib/urlSafety.ts`, `src/lib/restaurantImages.ts`, `src/components/common/SmartImage.tsx`, `src/components/admin/ImageInput.tsx`, public forms, admin save handlers, and `firestore.rules` (`isSafeUrl`, `isSafeHttpsUrl`, `isValidGoogleMapsEmbed`).
2. **Inactive Coupon Exposure**: Scoped `/coupons/{couponId}` reads in `firestore.rules` (`isAdmin() || existing().active == true`) and updated `src/pages/CartPage.tsx` to query `where('active', '==', true)` with `limit(50)` instead of scanning the entire collection.
3. **Open Redirect & Reverse Tabnabbing**: Guarded `?redirect=` targets on `/login` (`src/pages/LoginPage.tsx`) using `isSafeRedirectPath()` and standardized `rel="noopener noreferrer"` across external links in public and admin components.
4. **CSV Formula Injection in Admin Exports**: Replaced string-concatenated `data:text/csv` downloads in `src/pages/admin/AdminOrders.tsx` and `src/pages/admin/AdminMessages.tsx` with `downloadCsvSafely()` (formula prefix neutralization, strict quoting, `Blob` download, and UTF-8 BOM).
5. **Unbounded Firestore Queries & Duplicate Listeners**: Consolidated duplicate `socialLinks` and `activeOffers` listeners into `SiteSettingsContext` and added `limit(...)` bounds to all public and admin Firestore queries (`50`–`500` depending on view).
6. **Abuse Prevention, Error Sanitization & App Check**: Added Firebase App Check support (`initializeAppCheck` with `ReCaptchaV3Provider`) in `src/lib/firebase.ts`, redacted raw error logging in production, mapped Firestore error codes to safe user-facing messages, enforced stronger signup password complexity (`>= 8` chars with letter + digit), and added client-side submit cooldowns on checkout, reviews, contact, newsletter, and login actions.
7. **HTTP Security Headers, Code Splitting & Image Performance**: Added `firebase.json` hosting security headers (`CSP`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and asset caching, lazy-loaded secondary public routes and Admin CMS routes in `src/App.tsx`, configured Vite `manualChunks` in `vite.config.ts`, and enabled lazy decoding (`loading="lazy"`, `decoding="async"`, `referrerPolicy="no-referrer"`) for non-hero images while prioritizing hero and logo images (`priority`).

## Safeguards Verified
- Verified zero remaining occurrences of `eval(`, `innerHTML`, `dangerouslySetInnerHTML`, or unsafe `http://` string literals across `src/`.
- Verified `firestore.rules` syntax and security rules linting (`npx eslint firestore.rules`) and deployed rules cleanly to project `regal-crane-lwx5p`.
- Verified production TypeScript compilation and Vite bundle generation (`npm run lint` and `npm run build`).

## PoC Verification

### 1. Unsafe Image & Map URL Rejection (Firestore Rules + Client)
- **Attack Vector**: Submitting `imageUrl: "javascript:alert(1)"`, `"data:text/html,<script>alert(1)</script>"`, or `"http://169.254.169.254/latest/meta-data"` on menu items, gallery photos, reviews, social links, or site settings (`mapEmbedUrl: "https://evil.example/phish"`).
- **Trace**:
  - Client: `sanitizeImageUrl()` / `sanitizeExternalUrl()` / `sanitizeGoogleMapsEmbedUrl()` in `src/lib/urlSafety.ts` reject dangerous schemes, private/loopback/link-local hosts, and non-Google-Maps embed origins before rendering (`SmartImage`) or writing to Firestore (`ReviewsPage`, `AdminMenu`, `AdminGallery`, `AdminSocial`, `AdminContent`, `AdminSettings`).
  - Rules: `firestore.rules` `isSafeUrl()`, `isSafeHttpsUrl()`, and `isValidGoogleMapsEmbed()` reject any direct API write lacking `^https://...` (or allowed `/assets/` and `/src/assets/` paths for images) or matching non-Google-Maps embed hosts.

### 2. Inactive Coupon Enumeration Block
- **Attack Vector**: Unauthenticated client executing `getDocs(collection(db, 'coupons'))` to dump disabled or expired discount codes.
- **Trace**:
  - `firestore.rules` `/coupons/{couponId}` enforces `allow read: if isAdmin() || existing().active == true;`.
  - Unfiltered reads from non-admins are denied by Firestore; legitimate cart checks query `where('active', '==', true), limit(50)` (`src/pages/CartPage.tsx`).

### 3. Open Redirect Prevention on `/login`
- **Attack Vector**: Navigating user to `/login?redirect=https://evil.example` or `/login?redirect=//evil.example`.
- **Trace**:
  - `isSafeRedirectPath()` in `src/lib/urlSafety.ts` enforces `^\/(?!\/)[^\s"'<>\\]*$` (must begin with a single `/` and cannot begin with `//`).
  - `src/pages/LoginPage.tsx` falls back to `/admin` or `/` when `isSafeRedirectPath(explicitRedirect)` returns `false`.

### 4. CSV Formula Injection Mitigation
- **Attack Vector**: Submitting an order customer name or inquiry value like `=cmd|' /C calc'!A0` or `+HYPERLINK(...)` and triggering Admin CSV export.
- **Trace**:
  - `sanitizeCsvCell()` in `src/lib/urlSafety.ts` inspects raw and whitespace-trimmed values for leading `=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, prepends a single quote `'`, escapes double quotes, wraps in `"..."`, and writes via `Blob` URL instead of `encodeURI('data:text/csv...')`.

### 5. Email Format & Rate-Limit Cooldown Enforcement
- **Attack Vector**: Submitting malformed emails or rapidly spamming checkout/contact/review/newsletter forms.
- **Trace**:
  - `isValidEmail()` validates client inputs in `Footer`, `ContactPage`, `LoginPage`, and `firestore.rules` (`subscribers`, `messages`, `users`, `siteSettings`, non-empty `orders.customerEmail`).
  - `getRemainingCooldownSeconds()` / `markClientCooldown()` throttle rapid repeat submissions per session on auth, checkout, contact, review, and newsletter actions.

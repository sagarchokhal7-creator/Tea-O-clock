# Tea O'Clock Security Specification

## Data Invariants
1. Admin privilege is strictly restricted to `request.auth.token.email` matching the restaurant admin allowlist with `request.auth.token.email_verified == true`.
2. Public collections (`siteSettings`, `pages`, `categories`, `menuItems`, `gallery`, `socialLinks`, `coupons`, `faqs`) are world-readable and admin-only writable with strict schema/size checks.
3. Reviews are publicly readable only when `status == 'approved'`. Authenticated users may read their own reviews, create reviews strictly with `status == 'pending'`, and edit only non-moderation fields (`rating`, `title`, `comment`, `photoUrl`) unless `isAdmin()`.
4. Orders may be created only by authenticated users with `userId == request.auth.uid`, `status == 'Pending'`, and `paymentStatus == 'pending'`. Only the owner or admin may read an order; only admin may update or delete orders.
5. Reservations, messages, and subscribers may be created by visitors with strict field allowlists, size bounds, and initial state (`status == 'pending'`, `isRead == false`). Only admin can read, update, or delete them.
6. User profiles (`users/{userId}`) isolate PII to owner/admin on `get`, admin-only on `list`, allow authenticated owners (`request.auth.uid == userId`) to create `role == 'customer'` profiles and update safe profile/wishlist fields, and block non-admins from setting or mutating `role` or `email`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `siteSettings/main` -> PERMISSION_DENIED
2. Non-admin customer write to `menuItems/item1` -> PERMISSION_DENIED
3. Unverified email spoof with `teaoclockpkr@gmail.com` (`email_verified: false`) writing `categories/cat1` -> PERMISSION_DENIED
4. Customer creating an order with `userId` belonging to another user -> PERMISSION_DENIED
5. Customer creating an order already marked `status: 'Completed'` or `paymentStatus: 'paid'` -> PERMISSION_DENIED
6. Customer updating their own order's `status` or `total` -> PERMISSION_DENIED
7. Customer creating a review with `status: 'approved'` or `reply` field -> PERMISSION_DENIED
8. Customer updating another user's review or adding `isFeatured: true` -> PERMISSION_DENIED
9. Unauthenticated user reading `reservations` or `messages` or `users` -> PERMISSION_DENIED
10. User creating `users/{uid}` with `role: 'admin'` when email is not verified admin -> PERMISSION_DENIED
11. User updating own `users/{uid}` to escalate `role: 'admin'` -> PERMISSION_DENIED
12. Shadow/Ghost field injection (`isAdmin: true` or 100KB payload) on `messages` or `reservations` -> PERMISSION_DENIED

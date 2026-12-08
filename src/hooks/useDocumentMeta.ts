import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface RouteMeta {
  title: string;
  description: string;
}

const ROUTE_META_MAP: Record<string, RouteMeta> = {
  '/': {
    title: "Tea O'Clock | Himalayan Tea House & Kitchen — Lakeside, Pokhara",
    description:
      "Hand-crafted Nepali masala chiya, organic Himalayan loose-leaf teas, steamed momos, and fresh meals by Phewa Lake in Lakeside, Pokhara. Order online or visit us daily.",
  },
  '/menu': {
    title: "Menu | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Browse organic Himalayan teas, Masala Chiya, steamed & jhol momos, wraps, platters, and desserts at Tea O'Clock Pokhara. Filter vegetarian, spicy, and bestsellers.",
  },
  '/cart': {
    title: "Order Tray | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Review items in your Tea O'Clock order tray, apply promo codes, and proceed to fast dine-in, takeaway, or Pokhara delivery checkout.",
  },
  '/checkout': {
    title: "Checkout | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Complete your Tea O'Clock order for Dine-in, Takeaway, or Delivery in Lakeside, Pokhara with Cash or QR payment.",
  },
  '/orders': {
    title: "My Orders | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Track live kitchen preparation status and review past Tea O'Clock orders.",
  },
  '/about': {
    title: "Our Story & Atmosphere | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Discover the story behind Tea O'Clock in Lakeside, Pokhara — single-origin Ilam & Himalayan teas paired with warm Nepali hospitality.",
  },
  '/reviews': {
    title: "Guest Reviews | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Read verified guest reviews and tea house ratings from travelers and locals visiting Tea O'Clock in Pokhara.",
  },
  '/contact': {
    title: "Contact & Directions | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Call, WhatsApp, send a message, or get Google Maps directions to Tea O'Clock at Lakeside, Pokhara, Nepal.",
  },
  '/offers': {
    title: "Offers & Coupons | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Explore seasonal Himalayan tea specials and active promo codes at Tea O'Clock Pokhara.",
  },
  '/faq': {
    title: "FAQs | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Answers to common questions about opening hours, delivery in Lakeside Pokhara, vegetarian options, and payments at Tea O'Clock.",
  },
  '/profile': {
    title: "Account & Favorites | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Manage your Tea O'Clock profile, saved favorites, order history, and display theme.",
  },
  '/login': {
    title: "Sign In | Tea O'Clock — Lakeside, Pokhara",
    description:
      "Sign in or create a Tea O'Clock account to track orders and save favorite Himalayan teas and dishes.",
  },
  '/privacy': {
    title: "Privacy Policy | Tea O'Clock — Lakeside, Pokhara",
    description: "Privacy Policy for Tea O'Clock website and online ordering in Pokhara, Nepal.",
  },
  '/terms': {
    title: "Terms of Service | Tea O'Clock — Lakeside, Pokhara",
    description: "Terms of Service for Tea O'Clock in Lakeside, Pokhara, Nepal.",
  },
};

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

export function useDocumentMeta(brandName?: string) {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanPath = pathname.startsWith('/admin')
      ? '/admin'
      : ROUTE_META_MAP[pathname]
      ? pathname
      : '*';

    const meta =
      cleanPath === '/admin'
        ? {
            title: `Admin Dashboard | ${brandName || "Tea O'Clock"}`,
            description: "Tea O'Clock order management, menu editor, expenses, and analytics.",
          }
        : ROUTE_META_MAP[cleanPath] || {
            title: `${brandName || "Tea O'Clock"} — Lakeside, Pokhara`,
            description:
              "Authentic Himalayan teas, steamed momos, and fresh meals by Phewa Lake in Lakeside, Pokhara.",
          };

    const resolvedTitle = brandName
      ? meta.title.replace("Tea O'Clock", brandName)
      : meta.title;

    document.title = resolvedTitle;
    setMetaContent('meta[name="description"]', meta.description);
    setMetaContent('meta[property="og:title"]', resolvedTitle);
    setMetaContent('meta[property="og:description"]', meta.description);
  }, [pathname, brandName]);
}

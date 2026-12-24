export interface DayHours {
  day: 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  open: string; // e.g. "07:30"
  close: string; // e.g. "22:00"
  isClosed: boolean;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  googleMapsUrl: string;
  mapEmbedUrl: string;
  currency: string;
  qrPaymentImageUrl: string;
  logoUrl?: string;
  shortLocation?: string;
  footerBio?: string;
  newsletterTitle?: string;
  newsletterDescription?: string;
  announcement: string;
  announcementEnabled: boolean;
  onlineOrdersEnabled: boolean;
  defaultPrepTimeMinutes: number;
  takeawayPrepMinutes?: number;
  deliveryTimeEstimate?: string;
  onlineOrdersPausedMessage?: string;
  timezone?: string;
  timezoneLabel?: string;
  timeFormat?: '12h' | '24h';
  reservationsEnabled?: boolean;
  reservationTimeSlots?: string[];
  reservationHoldMinutes?: number;
  reservationMaxGuests?: number;
  reservationAdvanceDays?: number;
  reservationsPausedMessage?: string;
  qrAccountName?: string;
  receiptHeaderTitle?: string;
  receiptFooterNote?: string;
  kotFooterText?: string;
  maintenanceBadge?: string;
  maintenanceMessage?: string;
  footerHoursHeading?: string;
  footerExploreHeading?: string;
  footerVisitHeading?: string;
  deliveryEnabled: boolean;
  deliveryFee: number;
  minOrderAmount: number;
  taxPercentage: number;
  serviceChargePercentage: number;
  maintenanceMode: boolean;
  openingHours: DayHours[];
  themePrimaryColor?: string;
  themeAccentColor?: string;
  galleryCategories?: GalleryCategory[];
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon?: string;
  sortOrder: number;
  active: boolean;
}

export interface MenuItemVariant {
  name: string; // e.g. "Cup", "Pot", "Small", "Large"
  price: number;
}

export type MenuItemType =
  | 'veg'
  | 'non-veg'
  | 'vegan'
  | 'beverage'
  | 'hookah'
  | 'dessert'
  | 'other'
  | 'none';

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  price: number;
  variants?: MenuItemVariant[];
  imageUrl: string;
  isVeg: boolean;
  itemType?: MenuItemType;
  customTag?: string;
  isSpicy: boolean;
  isBestseller: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  preparationTime?: number; // in mins
  sortOrder: number;
}

export interface CartItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  selectedVariant?: string;
  imageUrl: string;
  notes?: string;
}

export type OrderType = 'dine-in' | 'takeaway' | 'delivery';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready'
  | 'Completed'
  | 'Cancelled';

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  orderType: OrderType;
  tableNo?: string;
  deliveryAddress?: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  tax: number;
  serviceCharge: number;
  total: number;
  status: OrderStatus;
  paymentMethod: 'cash' | 'qr_counter';
  paymentStatus: 'pending' | 'paid';
  notes?: string;
  couponCode?: string;
  estimatedTime?: number; // minutes
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory?: { status: OrderStatus; timestamp: string; note?: string }[];
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  rating: number; // 1 to 5
  title: string;
  comment: string;
  photoUrl?: string;
  status: 'pending' | 'approved' | 'hidden';
  reply?: string;
  isFeatured?: boolean;
  createdAt: string;
}

export interface Reservation {
  id: string;
  name: string;
  phone: string;
  email: string;
  date: string;
  time: string;
  guests: number;
  note?: string;
  status: 'pending' | 'confirmed' | 'declined' | 'completed';
  createdAt: string;
}

export interface Message {
  id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'flat';
  discountValue: number;
  minOrder: number;
  maxDiscount?: number;
  description: string;
  expiryDate: string;
  active: boolean;
}

export interface GalleryCategory {
  id: string;
  label: string;
}

export interface GalleryItem {
  id: string;
  imageUrl: string;
  caption: string;
  category: string;
  sortOrder: number;
  createdAt: string;
}

export interface SocialLink {
  id: string;
  platform: string;
  url: string;
  icon: string;
  sortOrder: number;
  active: boolean;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  photoURL?: string;
  role: 'customer' | 'admin' | 'staff';
  wishlist?: string[]; // menuItem IDs
  createdAt: string;
}

export interface PageSection {
  id: string;
  name: string;
  visible: boolean;
  title?: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  buttonText?: string;
  buttonLink?: string;
  extra?: Record<string, any>;
}

export interface PageContent {
  pageId: string;
  title: string;
  metaDescription: string;
  sections: PageSection[];
  updatedAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  active: boolean;
  createdAt?: string;
}

export interface Subscriber {
  id: string;
  email: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Ingredients & Produce'
  | 'Tea, Coffee & Dairy'
  | 'Staff & Payroll'
  | 'Rent & Utilities'
  | 'Packaging & Supplies'
  | 'Marketing & Other';

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMethod?: 'cash' | 'bank_qr' | 'card';
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

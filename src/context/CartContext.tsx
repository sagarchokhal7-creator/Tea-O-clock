import React, { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CartItem, Coupon, MenuItem } from '../types';
import { useSiteSettings } from './SiteSettingsContext';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';
import { getRestaurantDateISO } from '../lib/nepalTime';

interface CartContextType {
  items: CartItem[];
  addItem: (item: MenuItem, variantName?: string, variantPrice?: number, notes?: string, quantity?: number) => void;
  updateQuantity: (itemId: string, selectedVariant: string | undefined, delta: number) => void;
  removeItem: (itemId: string, selectedVariant: string | undefined) => void;
  clearCart: () => void;
  appliedCoupon: Coupon | null;
  applyCoupon: (coupon: Coupon) => boolean;
  removeCoupon: () => void;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  totalItemsCount: number;
  subtotal: number;
  discount: number;
  wishlist: string[];
  toggleWishlist: (itemId: string) => void;
  isWishlisted: (itemId: string) => boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const { user, profile, refreshProfile } = useAuth();
  const syncedUidRef = useRef<string | null>(null);

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('tea_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('tea_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(() => {
    try {
      const saved = localStorage.getItem('tea_coupon');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('tea_cart', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('tea_wishlist', JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    if (items.length === 0 && appliedCoupon) {
      setAppliedCoupon(null);
    }
  }, [items.length, appliedCoupon]);

  useEffect(() => {
    if (appliedCoupon) {
      localStorage.setItem('tea_coupon', JSON.stringify(appliedCoupon));
    } else {
      localStorage.removeItem('tea_coupon');
    }
  }, [appliedCoupon]);

  // Hydrate & merge user's saved favorites from Firestore profile on sign-in
  useEffect(() => {
    if (!user) {
      syncedUidRef.current = null;
      return;
    }
    if (!profile || profile.uid !== user.uid) return;
    if (syncedUidRef.current === user.uid) return;

    syncedUidRef.current = user.uid;
    const remoteWishlist = Array.isArray(profile.wishlist)
      ? profile.wishlist.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];

    setWishlist((localPrev) => {
      const merged = Array.from(new Set([...remoteWishlist, ...localPrev])).slice(0, 200);
      const changedRemote =
        merged.length !== remoteWishlist.length ||
        merged.some((id, idx) => remoteWishlist[idx] !== id);

      if (changedRemote) {
        updateDoc(doc(db, 'users', user.uid), { wishlist: merged })
          .then(() => refreshProfile())
          .catch((err) => {
            console.warn('Could not sync wishlist to user profile:', err);
          });
      }
      return merged;
    });
  }, [user, profile, refreshProfile]);

  const addItem = (
    item: MenuItem,
    variantName?: string,
    variantPrice?: number,
    notes?: string,
    quantity = 1
  ) => {
    const finalPrice = variantPrice !== undefined ? variantPrice : item.price;
    const finalVariant = variantName?.trim() || undefined;
    const finalNotes = notes?.trim() || undefined;

    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (ci) => ci.itemId === item.id && ci.selectedVariant === finalVariant
      );

      if (existingIndex > -1) {
        const copy = [...prev];
        copy[existingIndex] = {
          ...copy[existingIndex],
          quantity: copy[existingIndex].quantity + quantity,
          ...(finalNotes ? { notes: finalNotes } : {}),
        };
        return copy;
      }

      const newItem: CartItem = {
        itemId: item.id,
        name: item.name,
        price: finalPrice,
        quantity,
        imageUrl: item.imageUrl,
        ...(finalVariant ? { selectedVariant: finalVariant } : {}),
        ...(finalNotes ? { notes: finalNotes } : {}),
      };

      return [...prev, newItem];
    });

    showToast({
      type: 'success',
      title: 'Added to your order',
      message: `${quantity}x ${item.name}${finalVariant ? ` (${finalVariant})` : ''}`,
    });
  };

  const updateQuantity = (itemId: string, selectedVariant: string | undefined, delta: number) => {
    setItems((prev) => {
      return prev
        .map((item) => {
          if (item.itemId === itemId && item.selectedVariant === selectedVariant) {
            const newQ = item.quantity + delta;
            return { ...item, quantity: newQ };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const removeItem = (itemId: string, selectedVariant: string | undefined) => {
    setItems((prev) =>
      prev.filter((item) => !(item.itemId === itemId && item.selectedVariant === selectedVariant))
    );
  };

  const clearCart = () => {
    setItems([]);
    setAppliedCoupon(null);
  };

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const todayISO = getRestaurantDateISO(0, settings.timezone);

  const applyCoupon = (coupon: Coupon): boolean => {
    if (!coupon.active) {
      showToast({ type: 'error', title: 'Invalid Coupon', message: 'This coupon is no longer active.' });
      return false;
    }
    if (coupon.expiryDate && coupon.expiryDate < todayISO) {
      showToast({
        type: 'error',
        title: 'Coupon Expired',
        message: `Promo code ${coupon.code} expired on ${coupon.expiryDate}.`,
      });
      return false;
    }
    if (subtotal < coupon.minOrder) {
      showToast({
        type: 'error',
        title: 'Minimum order not met',
        message: `Add ${settings.currency} ${coupon.minOrder - subtotal} more to use coupon ${coupon.code}.`,
      });
      return false;
    }
    setAppliedCoupon(coupon);
    showToast({
      type: 'success',
      title: 'Coupon applied!',
      message: `Promo code ${coupon.code} activated for your order.`,
    });
    return true;
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast({ type: 'info', title: 'Coupon removed' });
  };

  // Calculate discount
  let discount = 0;
  const isCouponDateValid = !appliedCoupon?.expiryDate || appliedCoupon.expiryDate >= todayISO;
  if (appliedCoupon && appliedCoupon.active && isCouponDateValid && subtotal >= appliedCoupon.minOrder) {
    if (appliedCoupon.discountType === 'percentage') {
      discount = (subtotal * appliedCoupon.discountValue) / 100;
      if (appliedCoupon.maxDiscount && discount > appliedCoupon.maxDiscount) {
        discount = appliedCoupon.maxDiscount;
      }
    } else {
      discount = Math.min(appliedCoupon.discountValue, subtotal);
    }
    discount = Math.round(discount * 100) / 100;
  }

  const totalItemsCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const toggleWishlist = (itemId: string) => {
    const exists = wishlist.includes(itemId);
    const nextWishlist = exists
      ? wishlist.filter((id) => id !== itemId)
      : [...wishlist, itemId].slice(0, 200);

    setWishlist(nextWishlist);

    if (exists) {
      showToast({ type: 'info', title: 'Removed from Favorites' });
    } else {
      showToast({
        type: 'success',
        title: 'Saved to Favorites',
        message: user
          ? 'Added to your profile favorites.'
          : 'Saved locally. Sign in to keep favorites in your profile.',
      });
    }

    if (user && profile?.uid === user.uid) {
      updateDoc(doc(db, 'users', user.uid), { wishlist: nextWishlist })
        .then(() => refreshProfile())
        .catch((err) => {
          if (import.meta.env.DEV) {
            console.warn('Failed to update profile wishlist in Firestore:', err);
          }
        });
    }
  };

  const isWishlisted = (itemId: string) => wishlist.includes(itemId);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        appliedCoupon,
        applyCoupon,
        removeCoupon,
        isCartOpen,
        openCart: () => setIsCartOpen(true),
        closeCart: () => setIsCartOpen(false),
        toggleCart: () => setIsCartOpen((prev) => !prev),
        totalItemsCount,
        subtotal,
        discount,
        wishlist,
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

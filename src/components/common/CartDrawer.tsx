import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatNPR } from '../../lib/nepalTime';
import { SmartImage } from './SmartImage';
import { RESTAURANT_IMAGES } from '../../lib/restaurantImages';
import { motion, AnimatePresence } from 'motion/react';
import { X, Plus, Minus, Trash2, ArrowRight, ShoppingBag } from 'lucide-react';

export const CartDrawer: React.FC = () => {
  const {
    items,
    isCartOpen,
    closeCart,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    discount,
    totalItemsCount,
  } = useCart();
  const navigate = useNavigate();

  const handleCheckoutClick = () => {
    closeCart();
    navigate('/checkout');
  };

  const finalTotal = Math.max(0, subtotal - discount);

  return (
    <AnimatePresence>
      {isCartOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeCart}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 240 }}
              className="w-[calc(100vw-1.5rem)] sm:w-screen max-w-md bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col"
            >
              {/* Drawer Header */}
              <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShoppingBag className="w-5 h-5 text-red-600 dark:text-red-500 shrink-0" />
                  <h3 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100 truncate">
                    Your Order Tray
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 font-semibold shrink-0 tabular-nums">
                    {totalItemsCount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={closeCart}
                  className="shrink-0 inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors text-xs font-semibold"
                  aria-label="Close cart drawer"
                >
                  <span>Close</span>
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Items List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
                {items.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-600 dark:text-zinc-400">
                    <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/40 flex items-center justify-center text-red-600 dark:text-red-500 mb-4">
                      <ShoppingBag className="w-8 h-8" />
                    </div>
                    <h4 className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-200 mb-1">
                      Your tray is empty
                    </h4>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xs mb-6">
                      Explore our artisanal Himalayan teas, hand-folded momos, and Pokhara favorites.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        closeCart();
                        navigate('/menu');
                      }}
                      className="min-h-[44px] px-6 rounded-xl bg-zinc-950 text-white hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 font-bold text-sm transition-colors"
                    >
                      Browse Menu
                    </button>
                  </div>
                ) : (
                  items.map((item, idx) => (
                    <div
                      key={`${item.itemId}-${item.selectedVariant || 'def'}-${idx}`}
                      className="flex items-start gap-3 p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800"
                    >
                      <SmartImage
                        src={item.imageUrl}
                        fallback={RESTAURANT_IMAGES.himalayanMomo}
                        alt={item.name}
                        className="w-20 aspect-[4/3] rounded-xl object-cover shrink-0 border border-zinc-200/80 dark:border-zinc-800"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1">
                          <h4 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                            {item.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => removeItem(item.itemId, item.selectedVariant)}
                            className="w-11 h-11 -mr-2 -mt-2 rounded-xl flex items-center justify-center text-zinc-400 hover:text-red-600 transition-colors shrink-0"
                            aria-label={`Remove ${item.name} from tray`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {item.selectedVariant && (
                          <span className="inline-block text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded-lg mt-0.5">
                            {item.selectedVariant}
                          </span>
                        )}

                        {item.notes && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 italic truncate mt-1">
                            &ldquo;{item.notes}&rdquo;
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 mt-2.5">
                          <span className="text-sm font-bold tabular-nums text-zinc-950 dark:text-white">
                            {formatNPR(item.price * item.quantity)}
                          </span>

                          {/* Quantity selector with 44px height controls */}
                          <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-xl bg-zinc-50 dark:bg-zinc-800 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.itemId, item.selectedVariant, -1)}
                              className="w-10 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                              aria-label={`Decrease quantity of ${item.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-sm font-bold tabular-nums px-2 min-w-[24px] text-center">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.itemId, item.selectedVariant, 1)}
                              className="w-10 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
                              aria-label={`Increase quantity of ${item.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Drawer Footer */}
              {items.length > 0 && (
                <div className="p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/90 space-y-3">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>Subtotal</span>
                      <span className="font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
                        {formatNPR(subtotal)}
                      </span>
                    </div>

                    {discount > 0 && (
                      <div className="flex justify-between text-red-600 dark:text-red-400 font-medium tabular-nums">
                        <span>Discount</span>
                        <span>-{formatNPR(discount)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-zinc-500 text-xs">
                      <span>Delivery &amp; Taxes</span>
                      <span>Calculated at checkout</span>
                    </div>

                    <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex justify-between text-sm font-bold text-zinc-950 dark:text-zinc-100">
                      <span>Estimated Total</span>
                      <span className="text-base tabular-nums text-red-600 dark:text-red-500">
                        {formatNPR(finalTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCheckoutClick}
                      className="w-full min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="flex items-center justify-between text-xs gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          closeCart();
                          navigate('/cart');
                        }}
                        className="min-h-[44px] px-2 text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200 underline underline-offset-2"
                      >
                        View Full Tray &amp; Coupons
                      </button>
                      <button
                        type="button"
                        onClick={clearCart}
                        className="min-h-[44px] px-2 text-red-600 hover:text-red-700 hover:underline font-medium"
                      >
                        Clear Tray
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

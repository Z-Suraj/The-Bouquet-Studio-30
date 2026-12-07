import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Minus, Pencil, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/commerce';

export function CartDrawer() {
  const {
    cart,
    cartTotals,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    updateCartItemPersonalization,
    removeFromCart,
    settings,
  } = useStore();

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftMessage, setDraftMessage] = useState('');

  const freeShippingProgress = Math.min(
    100,
    Math.round((cartTotals.subtotal / Math.max(1, settings.freeShippingThreshold)) * 100)
  );

  const startEdit = (key: string, currentMsg: string) => {
    setEditingKey(key);
    setDraftMessage(currentMsg);
  };

  const saveEdit = (itemKey: string, currentPersonalization?: typeof cart[number]['personalization']) => {
    updateCartItemPersonalization(itemKey, {
      ...currentPersonalization,
      giftMessage: draftMessage.trim() || undefined,
    });
    setEditingKey(null);
    setDraftMessage('');
  };

  return (
    <AnimatePresence>
      {cartDrawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#512D3B]/40"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
          onClick={() => setCartDrawerOpen(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col bg-[#FFF9FB] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#D88CA0]/25 px-6 py-5">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#C2185B]" />
                <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                  Your Shopping Bag
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close shopping bag"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#512D3B] hover:bg-[#FCE4EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Free Delivery Progress */}
            {cart.length > 0 && (
              <div className="border-b border-[#D88CA0]/20 bg-[#FCE4EC]/40 px-6 py-3">
                <p className="text-xs text-[#512D3B]">
                  {cartTotals.amountToFreeShipping === 0
                    ? 'You unlocked complimentary studio delivery across India.'
                    : `Add ${formatINR(cartTotals.amountToFreeShipping)} more for complimentary delivery.`}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-[#C2185B] transition-all duration-300"
                    style={{ width: `${freeShippingProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="h-10 w-10 text-[#D88CA0]" />
                  <p className="mt-4 font-display text-xl text-[#512D3B]">Your bag is empty</p>
                  <p className="mt-2 max-w-xs text-sm text-[#512D3B]/70">
                    Explore handcrafted chocolate bouquets, forever flowers, and bespoke keepsakes.
                  </p>
                  <Link
                    to="/shop"
                    onClick={() => setCartDrawerOpen(false)}
                    className="mt-6 rounded-full bg-[#C2185B] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#a6144d]"
                  >
                    Explore Collection
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[#D88CA0]/20">
                  {cart.map((item) => {
                    const itemKey = item.lineItemId || item.productId;
                    const p = item.personalization;
                    const currentGiftMsg = p?.giftMessage || item.customNote || '';
                    const isEditing = editingKey === itemKey;

                    return (
                      <li key={itemKey} className="flex gap-4 py-4 first:pt-0">
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-24 w-20 shrink-0 rounded-xl bg-[#FCE4EC] object-cover"
                        />
                        <div className="flex flex-1 flex-col justify-between min-w-0">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to={`/product/${item.productId}`}
                                onClick={() => setCartDrawerOpen(false)}
                                className="font-display text-sm font-medium text-[#512D3B] hover:text-[#C2185B]"
                              >
                                {item.name}
                              </Link>
                              <button
                                type="button"
                                onClick={() => removeFromCart(itemKey)}
                                aria-label={`Remove ${item.name} from bag`}
                                className="p-1.5 text-[#512D3B]/45 hover:text-[#C2185B]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="mt-0.5 text-xs text-[#512D3B]/60 tabular-nums">
                              {formatINR(item.price)} each
                            </p>

                            {/* Structured Personalization Details */}
                            {(p?.recipientName ||
                              p?.wrappingColor ||
                              p?.preferredDeliveryDate ||
                              currentGiftMsg ||
                              p?.specialInstructions ||
                              p?.photoUploadDeferred) && (
                              <div className="mt-1.5 space-y-0.5 text-[11px] leading-relaxed text-[#512D3B]/75">
                                {p?.recipientName && (
                                  <p>
                                    <span className="font-medium text-[#512D3B]">For:</span>{' '}
                                    {p.recipientName}
                                  </p>
                                )}
                                {p?.wrappingColor && (
                                  <p>
                                    <span className="font-medium text-[#512D3B]">Wrap:</span>{' '}
                                    {p.wrappingColor}
                                  </p>
                                )}
                                {p?.preferredDeliveryDate && (
                                  <p>
                                    <span className="font-medium text-[#512D3B]">Date:</span>{' '}
                                    {p.preferredDeliveryDate}
                                  </p>
                                )}
                                {currentGiftMsg && !isEditing && (
                                  <p className="italic text-[#C2185B]">“{currentGiftMsg}”</p>
                                )}
                                {p?.specialInstructions && (
                                  <p>
                                    <span className="font-medium text-[#512D3B]">Notes:</span>{' '}
                                    {p.specialInstructions}
                                  </p>
                                )}
                                {p?.photoUploadDeferred && (
                                  <p className="text-[#9E2A4B]">
                                    Photo upload awaits studio storage integration
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Inline Gift Note Edit */}
                            {isEditing ? (
                              <div className="mt-2 flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={draftMessage}
                                  maxLength={240}
                                  onChange={(e) => setDraftMessage(e.target.value)}
                                  aria-label={`Edit gift message for ${item.name}`}
                                  placeholder="Gift message..."
                                  className="min-w-0 flex-1 rounded-lg border border-[#D88CA0]/50 bg-white px-2.5 py-1 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => saveEdit(itemKey, p)}
                                  aria-label={`Save gift message for ${item.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C2185B] text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(itemKey, currentGiftMsg)}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#C2185B] hover:underline"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>{currentGiftMsg ? 'Edit gift note' : 'Add gift note'}</span>
                              </button>
                            )}
                          </div>

                          <div className="mt-2 flex items-center justify-between">
                            <div className="flex items-center rounded-full border border-[#D88CA0]/35 bg-white">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(itemKey, item.quantity - 1)}
                                aria-label={`Decrease quantity for ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-medium tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(itemKey, item.quantity + 1)}
                                aria-label={`Increase quantity for ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <span className="text-sm font-semibold text-[#512D3B] tabular-nums">
                              {formatINR(item.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer Totals */}
            {cart.length > 0 && (
              <div className="border-t border-[#D88CA0]/25 bg-white px-6 py-5">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#512D3B]/75">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatINR(cartTotals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#512D3B]/75">
                    <span>Studio Delivery</span>
                    <span className="tabular-nums">
                      {cartTotals.shippingFee === 0 ? 'Complimentary' : formatINR(cartTotals.shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#FCE4EC] pt-2.5 text-base font-semibold text-[#512D3B]">
                    <span>Total</span>
                    <span className="tabular-nums">{formatINR(cartTotals.totalAmount)}</span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <Link
                    to="/cart"
                    onClick={() => setCartDrawerOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-full border border-[#D88CA0]/50 px-4 py-2.5 text-center text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
                  >
                    View Cart
                  </Link>
                  <Link
                    to="/checkout"
                    onClick={() => setCartDrawerOpen(false)}
                    className="flex min-h-[44px] items-center justify-center rounded-full bg-[#C2185B] px-4 py-2.5 text-center text-xs font-medium text-white transition-colors hover:bg-[#a6144d]"
                  >
                    Checkout
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="mt-3 w-full py-1.5 text-center text-xs font-medium text-[#512D3B]/70 transition-colors hover:text-[#C2185B]"
                >
                  Continue Shopping
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

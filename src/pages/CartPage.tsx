import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Minus, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { WRAPPING_COLOR_OPTIONS } from '../data/catalog';
import { CartPersonalization } from '../types/store';
import { formatINR } from '../utils/commerce';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

export function CartPage() {
  const {
    cart,
    cartTotals,
    updateCartQuantity,
    updateCartItemPersonalization,
    removeFromCart,
    clearCart,
  } = useStore();

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftRecipient, setDraftRecipient] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const [draftInstructions, setDraftInstructions] = useState('');
  const [draftWrap, setDraftWrap] = useState(WRAPPING_COLOR_OPTIONS[0]);

  const beginEdit = (
    key: string,
    p?: CartPersonalization,
    legacyNote?: string
  ) => {
    setEditingKey(key);
    setDraftRecipient(p?.recipientName || '');
    setDraftMessage(p?.giftMessage || legacyNote || '');
    setDraftInstructions(p?.specialInstructions || '');
    setDraftWrap(p?.wrappingColor || WRAPPING_COLOR_OPTIONS[0]);
  };

  const saveEdit = (key: string, existing?: CartPersonalization) => {
    updateCartItemPersonalization(key, {
      ...existing,
      recipientName: draftRecipient.trim() || undefined,
      giftMessage: draftMessage.trim() || undefined,
      specialInstructions: draftInstructions.trim() || undefined,
      wrappingColor: draftWrap !== WRAPPING_COLOR_OPTIONS[0] ? draftWrap : undefined,
    });
    setEditingKey(null);
  };

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
        <ChapterRibbonHeader
          chapter="Shopping Bag"
          title="Review your selected gifts"
        />

        {cart.length === 0 ? (
          <div className="mt-12 rounded-[2rem] border border-[#D88CA0]/25 bg-white p-14 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#D88CA0]" />
            <h2 className="mt-4 font-display text-2xl text-[#512D3B]">Your shopping bag is empty</h2>
            <p className="mt-2 text-sm text-[#512D3B]/70">
              Add handcrafted bouquets or chocolate hampers to begin checkout.
            </p>
            <Link
              to="/shop"
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#C2185B] px-7 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
            >
              <span>Browse Bouquets</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Cart Items List */}
            <div className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-5 sm:p-8 lg:col-span-8">
              <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-4">
                <p className="text-xs font-medium text-[#512D3B]/70 tabular-nums">
                  {cartTotals.itemCount} {cartTotals.itemCount === 1 ? 'item' : 'items'} in bag
                </p>
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-[#C2185B] hover:underline"
                >
                  Clear bag
                </button>
              </div>

              <ul className="divide-y divide-[#FCE4EC]">
                {cart.map((item) => {
                  const itemKey = item.lineItemId || item.productId;
                  const p = item.personalization;
                  const displayMessage = p?.giftMessage || item.customNote;
                  const isEditing = editingKey === itemKey;

                  return (
                    <li key={itemKey} className="py-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-28 w-24 shrink-0 rounded-2xl bg-[#FCE4EC] object-cover"
                        />
                        <div className="flex-1 min-w-0">
                          <Link
                            to={`/product/${item.productId}`}
                            className="font-display text-lg font-medium text-[#512D3B] hover:text-[#C2185B]"
                          >
                            {item.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#512D3B]/60 tabular-nums">
                            {item.productId} · {formatINR(item.price)} each
                          </p>

                          {!isEditing && (
                            <div className="mt-2 space-y-1 text-xs text-[#512D3B]/80">
                              {p?.recipientName && (
                                <p>
                                  <span className="font-medium text-[#512D3B]">Recipient:</span>{' '}
                                  {p.recipientName}
                                </p>
                              )}
                              {p?.wrappingColor && (
                                <p>
                                  <span className="font-medium text-[#512D3B]">Wrapping Colour:</span>{' '}
                                  {p.wrappingColor}
                                </p>
                              )}
                              {p?.preferredDeliveryDate && (
                                <p>
                                  <span className="font-medium text-[#512D3B]">Preferred Date:</span>{' '}
                                  {p.preferredDeliveryDate}
                                </p>
                              )}
                              {displayMessage && (
                                <p className="italic text-[#C2185B]">
                                  Gift message: “{displayMessage}”
                                </p>
                              )}
                              {p?.specialInstructions && (
                                <p>
                                  <span className="font-medium text-[#512D3B]">Instructions:</span>{' '}
                                  {p.specialInstructions}
                                </p>
                              )}
                              {p?.photoUploadDeferred && (
                                <p className="text-[11px] text-[#9E2A4B]">
                                  Polaroid photo upload awaits studio cloud storage integration.
                                </p>
                              )}
                              <button
                                type="button"
                                onClick={() => beginEdit(itemKey, p, item.customNote)}
                                className="mt-1 inline-flex items-center gap-1 font-medium text-[#C2185B] hover:underline"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>
                                  {p || displayMessage
                                    ? 'Edit personalization'
                                    : 'Add recipient & gift message'}
                                </span>
                              </button>
                            </div>
                          )}

                          {isEditing && (
                            <div className="mt-3 space-y-2.5 rounded-2xl border border-[#D88CA0]/35 bg-[#FFF9FB] p-4">
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={draftRecipient}
                                  maxLength={80}
                                  onChange={(e) => setDraftRecipient(e.target.value)}
                                  placeholder="Recipient name"
                                  aria-label={`Recipient name for ${item.name}`}
                                  className="rounded-xl border border-[#D88CA0]/40 bg-white px-3 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                                />
                                <select
                                  value={draftWrap}
                                  onChange={(e) => setDraftWrap(e.target.value)}
                                  aria-label={`Wrapping colour for ${item.name}`}
                                  className="rounded-xl border border-[#D88CA0]/40 bg-white px-3 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                                >
                                  {WRAPPING_COLOR_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <textarea
                                rows={2}
                                maxLength={240}
                                value={draftMessage}
                                onChange={(e) => setDraftMessage(e.target.value)}
                                placeholder="Personalized gift message..."
                                aria-label={`Gift message for ${item.name}`}
                                className="w-full rounded-xl border border-[#D88CA0]/40 bg-white px-3 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                              />
                              <input
                                type="text"
                                maxLength={240}
                                value={draftInstructions}
                                onChange={(e) => setDraftInstructions(e.target.value)}
                                placeholder="Special studio instructions..."
                                aria-label={`Special instructions for ${item.name}`}
                                className="w-full rounded-xl border border-[#D88CA0]/40 bg-white px-3 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => saveEdit(itemKey, p)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#C2185B] px-4 py-1.5 text-xs font-medium text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Save Personalization</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingKey(null)}
                                  className="min-h-[36px] rounded-full px-3 py-1.5 text-xs text-[#512D3B]/75 hover:text-[#C2185B]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-5 sm:justify-end">
                          <div className="flex items-center rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB]">
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(itemKey, item.quantity - 1)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="flex h-10 w-10 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-7 text-center text-sm font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(itemKey, item.quantity + 1)}
                              aria-label={`Increase quantity of ${item.name}`}
                              className="flex h-10 w-10 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <span className="min-w-[82px] text-right text-base font-semibold text-[#512D3B] tabular-nums">
                            {formatINR(item.price * item.quantity)}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeFromCart(itemKey)}
                            aria-label={`Remove ${item.name}`}
                            className="flex h-10 w-10 items-center justify-center text-[#512D3B]/45 hover:text-[#C2185B]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Order Summary */}
            <aside className="rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 sm:p-8 lg:sticky lg:top-28 lg:col-span-4 lg:self-start">
              <h2 className="font-display text-xl font-medium text-[#512D3B]">Order Summary</h2>
              <div className="mt-6 space-y-3 text-sm">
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
                {cartTotals.amountToFreeShipping > 0 && (
                  <p className="text-xs text-[#C2185B]">
                    Add {formatINR(cartTotals.amountToFreeShipping)} more for complimentary delivery.
                  </p>
                )}
                <div className="flex justify-between border-t border-[#FCE4EC] pt-4 text-lg font-semibold text-[#512D3B]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatINR(cartTotals.totalAmount)}</span>
                </div>
              </div>

              <Link
                to="/checkout"
                className="mt-7 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#C2185B] px-6 py-3.5 text-sm font-medium text-white hover:bg-[#a6144d]"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/shop"
                className="mt-3 flex min-h-[40px] items-center justify-center text-xs font-medium text-[#512D3B]/70 hover:text-[#C2185B]"
              >
                Continue Shopping
              </Link>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/commerce';

export function QuickViewModal() {
  const {
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    toggleWishlist,
    isWishlisted,
    setCartDrawerOpen,
  } = useStore();
  const [quantity, setQuantity] = useState(1);
  const [giftMessage, setGiftMessage] = useState('');

  useEffect(() => {
    setQuantity(1);
    setGiftMessage('');
  }, [quickViewProduct?.id]);

  const handleClose = () => {
    setQuantity(1);
    setGiftMessage('');
    setQuickViewProduct(null);
  };

  const handleAdd = () => {
    if (!quickViewProduct || !quickViewProduct.inStock) return;
    const trimmed = giftMessage.trim();
    addToCart(
      quickViewProduct,
      quantity,
      undefined,
      trimmed ? { giftMessage: trimmed } : undefined
    );
    handleClose();
    setCartDrawerOpen(true);
  };

  return (
    <AnimatePresence>
      {quickViewProduct && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view for ${quickViewProduct.name}`}
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid max-h-[90vh] w-full max-w-3xl grid-cols-1 overflow-y-auto rounded-[2rem] border border-[#D88CA0]/35 bg-[#FFF9FB] shadow-2xl md:grid-cols-2"
          >
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close quick view"
              className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF9FB]/92 text-[#512D3B] shadow-sm hover:text-[#C2185B]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="aspect-[4/5] w-full overflow-hidden bg-[#FCE4EC]/50 md:aspect-auto md:h-full">
              <img
                src={quickViewProduct.image}
                alt={quickViewProduct.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-8">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#C2185B] uppercase">
                  {quickViewProduct.category} · {quickViewProduct.id}
                </p>
                <h2 className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B]">
                  {quickViewProduct.name}
                </h2>
                <p className="mt-3 text-2xl font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(quickViewProduct.price)}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#512D3B]/75">
                  {quickViewProduct.description}
                </p>

                <div className="mt-5 space-y-1.5 border-y border-[#D88CA0]/25 py-4 text-xs text-[#512D3B]/75">
                  <p>
                    Preparation time: {quickViewProduct.leadTimeDays}{' '}
                    {quickViewProduct.leadTimeDays === 1 ? 'studio day' : 'studio days'}
                  </p>
                  <p>
                    Personalization:{' '}
                    {quickViewProduct.customizable
                      ? 'Available (recipient note, wrap colour & instructions on product page)'
                      : 'Standard studio wrap'}
                  </p>
                  <p>
                    Availability: {quickViewProduct.inStock ? 'In Stock' : 'Out of Stock'}
                  </p>
                </div>

                {quickViewProduct.customizable && (
                  <div className="mt-4">
                    <label
                      htmlFor="quick-view-gift-message"
                      className="block text-xs font-medium text-[#512D3B]"
                    >
                      Quick Gift Message (Optional)
                    </label>
                    <input
                      id="quick-view-gift-message"
                      type="text"
                      maxLength={240}
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      placeholder="Write a short card note..."
                      className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-white px-3.5 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center rounded-full border border-[#D88CA0]/40 bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="flex h-11 w-10 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      aria-label="Increase quantity"
                      className="flex h-11 w-10 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAdd}
                    disabled={!quickViewProduct.inStock}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#C2185B] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#a6144d] disabled:bg-[#D88CA0]/60"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{quickViewProduct.inStock ? 'Add to Bag' : 'Out of Stock'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleWishlist(quickViewProduct.id)}
                    aria-label={
                      isWishlisted(quickViewProduct.id)
                        ? `Remove ${quickViewProduct.name} from wishlist`
                        : `Save ${quickViewProduct.name} to wishlist`
                    }
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D88CA0]/40 bg-white text-[#C2185B] hover:bg-[#FCE4EC]"
                  >
                    <Heart
                      className={`h-4 w-4 ${isWishlisted(quickViewProduct.id) ? 'fill-[#C2185B]' : ''}`}
                    />
                  </button>
                </div>

                <Link
                  to={`/product/${quickViewProduct.id}`}
                  onClick={handleClose}
                  className="block text-center text-xs font-medium text-[#512D3B]/75 underline-offset-4 hover:text-[#C2185B] hover:underline"
                >
                  Customize & open full product page →
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

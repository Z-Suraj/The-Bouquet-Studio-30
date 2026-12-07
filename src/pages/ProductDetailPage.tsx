import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { buildWhatsAppClickToChatUrl } from '../utils/whatsapp';
import {
  ArrowLeft,
  Camera,
  Check,
  Heart,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { WRAPPING_COLOR_OPTIONS } from '../data/catalog';
import { CartPersonalization } from '../types/store';
import {
  formatINR,
  getCollectionsForProduct,
  isPhotoPersonalizableProduct,
} from '../utils/commerce';
import { ProductCard } from '../components/storefront/ProductCard';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { products, addToCart, toggleWishlist, isWishlisted, setCartDrawerOpen } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id.toLowerCase() === (id || '').toLowerCase()),
    [products, id]
  );

  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [hoverZoom, setHoverZoom] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Personalization fields (non-sensitive customization stored in cart; photo kept strictly in memory)
  const [recipientName, setRecipientName] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [wrappingColor, setWrappingColor] = useState(WRAPPING_COLOR_OPTIONS[0]);
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');
  const [sessionPhotoUrl, setSessionPhotoUrl] = useState<string | null>(null);
  const [sessionPhotoName, setSessionPhotoName] = useState<string | null>(null);

  useEffect(() => {
    setQuantity(1);
    setActiveImageIndex(0);
    setHoverZoom(false);
    setLightboxOpen(false);
    setAddedFeedback(false);
    setRecipientName('');
    setGiftMessage('');
    setSpecialInstructions('');
    setWrappingColor(WRAPPING_COLOR_OPTIONS[0]);
    setPreferredDeliveryDate('');
    setSessionPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSessionPhotoName(null);
  }, [product?.id]);

  useEffect(() => {
    return () => {
      if (sessionPhotoUrl) URL.revokeObjectURL(sessionPhotoUrl);
    };
  }, [sessionPhotoUrl]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const extras = (product.gallery || []).filter((url) => url && url !== product.image);
    return [product.image, ...extras];
  }, [product]);

  const productCollections = useMemo(
    () => (product ? getCollectionsForProduct(product) : []),
    [product]
  );

  const related = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4);
  }, [products, product]);

  if (!product) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-24 text-center">
        <h1 className="font-editorial text-4xl font-semibold text-[#512D3B]">
          Bouquet not found
        </h1>
        <p className="mt-3 text-sm text-[#512D3B]/70">
          This design may have been moved or is no longer available in the active collection.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
        >
          Return to Boutique
        </Link>
      </div>
    );
  }

  const wishlisted = isWishlisted(product.id);
  const supportsPhoto = isPhotoPersonalizableProduct(product);
  const activeImage = galleryImages[activeImageIndex] || product.image;
  const minDateIso = new Date().toISOString().split('T')[0];

  const buildPersonalization = (): CartPersonalization | undefined => {
    const raw: CartPersonalization = {
      recipientName: recipientName.trim() || undefined,
      giftMessage: giftMessage.trim() || undefined,
      specialInstructions: specialInstructions.trim() || undefined,
      wrappingColor: wrappingColor !== WRAPPING_COLOR_OPTIONS[0] ? wrappingColor : undefined,
      preferredDeliveryDate: preferredDeliveryDate || undefined,
      photoUploadDeferred: Boolean(supportsPhoto && sessionPhotoUrl),
    };
    const hasAny = Object.values(raw).some(Boolean);
    return hasAny ? raw : undefined;
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (sessionPhotoUrl) URL.revokeObjectURL(sessionPhotoUrl);
    const objectUrl = URL.createObjectURL(file);
    setSessionPhotoUrl(objectUrl);
    setSessionPhotoName(file.name);
  };

  const clearPhoto = () => {
    if (sessionPhotoUrl) URL.revokeObjectURL(sessionPhotoUrl);
    setSessionPhotoUrl(null);
    setSessionPhotoName(null);
  };

  const handleAddToBag = () => {
    if (!product.inStock) return;
    addToCart(product, quantity, undefined, buildPersonalization());
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1600);
    setCartDrawerOpen(true);
  };

  const handleBuyNow = () => {
    if (!product.inStock) return;
    addToCart(product, quantity, undefined, buildPersonalization());
    navigate('/checkout');
  };

  const handleImageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  return (
    <div className="paper-grain min-h-screen pb-24 pt-8 sm:py-12 lg:py-16">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-7 flex flex-wrap items-center gap-2 text-xs text-[#512D3B]/65">
          <Link to="/shop" className="inline-flex items-center gap-1 hover:text-[#C2185B]">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Continue Shopping</span>
          </Link>
          <span>/</span>
          <Link
            to={`/shop?category=${encodeURIComponent(product.category)}`}
            className="hover:text-[#C2185B]"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-[#512D3B]">{product.id}</span>
        </nav>

        {/* Contiguous PDP Split */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-14">
          {/* Left Sticky Interactive Image Viewer */}
          <div className="lg:sticky lg:top-28 lg:col-span-6">
            <div
              onMouseEnter={() => setHoverZoom(true)}
              onMouseLeave={() => setHoverZoom(false)}
              onMouseMove={handleImageMouseMove}
              className="relative overflow-hidden rounded-[2rem] border border-[#D88CA0]/30 bg-white shadow-[0_20px_50px_rgba(81,45,59,0.07)]"
            >
              <img
                src={activeImage}
                alt={product.name}
                referrerPolicy="no-referrer"
                style={{
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                }}
                className={`aspect-[4/5] w-full cursor-zoom-in object-cover transition-transform duration-300 ease-out ${
                  hoverZoom ? 'scale-[1.45]' : 'scale-100'
                }`}
                onClick={() => setLightboxOpen(true)}
              />

              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label={`Zoom image for ${product.name}`}
                className="absolute bottom-4 right-4 flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#FFF9FB]/92 px-3.5 py-2 text-xs font-medium text-[#512D3B] shadow-sm transition-colors hover:text-[#C2185B]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>Zoom</span>
              </button>
            </div>

            {/* Secondary Gallery Thumbnails — rendered strictly ONLY when product has additional gallery images */}
            {galleryImages.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`${product.id}-gal-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`View image ${idx + 1} of ${product.name}`}
                    className={`h-20 w-16 overflow-hidden rounded-xl border-2 transition-all ${
                      activeImageIndex === idx
                        ? 'border-[#C2185B]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} angle ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Contiguous Purchase & Personalization Module */}
          <div className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-6 shadow-sm sm:p-10 lg:col-span-6">
            <div className="flex items-center justify-between text-xs text-[#C2185B]">
              <span className="font-medium tracking-wider uppercase">{product.category}</span>
              <span className="text-[#512D3B]/55 tabular-nums">ID: {product.id}</span>
            </div>

            <h1 className="mt-2 font-editorial text-3xl font-semibold leading-tight text-[#512D3B] sm:text-5xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-semibold text-[#512D3B] tabular-nums">
                {formatINR(product.price)}
              </span>
              <span
                className={`text-xs font-medium ${
                  product.inStock ? 'text-[#C2185B]' : 'text-[#9E2A4B]'
                }`}
              >
                {product.inStock ? 'In Stock · Handcrafted to order' : 'Out of Stock'}
              </span>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#512D3B]/80 sm:text-base">
              {product.description}
            </p>

            {/* Studio Metadata */}
            <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-[#FCE4EC] py-5 text-xs">
              <div>
                <dt className="text-[#512D3B]/55">Crafting Lead Time</dt>
                <dd className="mt-1 font-medium text-[#512D3B]">
                  {product.leadTimeDays} {product.leadTimeDays === 1 ? 'studio day' : 'studio days'}
                </dd>
              </div>
              <div>
                <dt className="text-[#512D3B]/55">Occasions</dt>
                <dd className="mt-1 font-medium text-[#512D3B]">
                  {product.occasions.join(' · ')}
                </dd>
              </div>
              {productCollections.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-[#512D3B]/55">Collections</dt>
                  <dd className="mt-1 font-medium text-[#512D3B]">
                    {productCollections.map((c) => c.name).join(' · ')}
                  </dd>
                </div>
              )}
            </dl>

            {/* Structured Personalization Section */}
            <div className="mt-6 space-y-4">
              <h2 className="font-display text-base font-medium text-[#512D3B]">
                Personalize This Gift (Optional)
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pdp-recipient" className="block text-xs font-medium text-[#512D3B]">
                    Recipient Name
                  </label>
                  <input
                    id="pdp-recipient"
                    type="text"
                    maxLength={80}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="e.g., Ananya"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2 text-sm text-[#512D3B] placeholder:text-[#512D3B]/40 focus:border-[#C2185B] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="pdp-wrap" className="block text-xs font-medium text-[#512D3B]">
                    Preferred Wrapping Colour
                  </label>
                  <select
                    id="pdp-wrap"
                    value={wrappingColor}
                    onChange={(e) => setWrappingColor(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2 text-sm text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                  >
                    {WRAPPING_COLOR_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pdp-gift-message" className="block text-xs font-medium text-[#512D3B]">
                  Personalized Gift Message
                </label>
                <textarea
                  id="pdp-gift-message"
                  rows={2}
                  maxLength={240}
                  value={giftMessage}
                  onChange={(e) => setGiftMessage(e.target.value)}
                  placeholder="Write a heartfelt note for the keepsake card..."
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2.5 text-sm text-[#512D3B] placeholder:text-[#512D3B]/40 focus:border-[#C2185B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pdp-date" className="block text-xs font-medium text-[#512D3B]">
                    Preferred Delivery Date (Optional)
                  </label>
                  <input
                    id="pdp-date"
                    type="date"
                    min={minDateIso}
                    value={preferredDeliveryDate}
                    onChange={(e) => setPreferredDeliveryDate(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2 text-sm text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pdp-instructions"
                    className="block text-xs font-medium text-[#512D3B]"
                  >
                    Special Instructions
                  </label>
                  <input
                    id="pdp-instructions"
                    type="text"
                    maxLength={240}
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="Ribbon note, timing request..."
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3.5 py-2 text-sm text-[#512D3B] placeholder:text-[#512D3B]/40 focus:border-[#C2185B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Photo Personalization Preview (Strictly Session-Only Memory) */}
              {supportsPhoto && (
                <div className="rounded-2xl border border-[#D88CA0]/35 bg-[#FFF9FB] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <label
                        htmlFor="pdp-photo-input"
                        className="flex items-center gap-1.5 text-xs font-medium text-[#512D3B]"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#C2185B]" />
                        <span>Preview Your Polaroid Photo (Session-Only)</span>
                      </label>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#512D3B]/70">
                        Select a photo to preview locally during this visit. Personal photographs are never uploaded or saved to browser storage—encrypted cloud photo upload is pending backend storage integration.
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <input
                      id="pdp-photo-input"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="block w-full max-w-xs text-xs text-[#512D3B] file:mr-3 file:rounded-full file:border-0 file:bg-[#FCE4EC] file:px-3.5 file:py-1.5 file:text-xs file:font-medium file:text-[#C2185B] hover:file:bg-[#f8d0de]"
                    />
                    {sessionPhotoUrl && (
                      <div className="flex items-center gap-2.5">
                        <img
                          src={sessionPhotoUrl}
                          alt="Session Polaroid preview"
                          className="h-12 w-12 rounded-lg border border-[#D88CA0]/40 object-cover"
                        />
                        <div className="text-[11px]">
                          <p className="max-w-[140px] truncate font-medium text-[#512D3B]">
                            {sessionPhotoName}
                          </p>
                          <button
                            type="button"
                            onClick={clearPhoto}
                            className="text-[#C2185B] hover:underline"
                          >
                            Remove preview
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {sessionPhotoUrl && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-[#FCE4EC]/60 px-3 py-2 text-[11px] text-[#512D3B]">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C2185B]" />
                      <span>
                        Preview stays in active tab memory only and is not transmitted yet. Permanent Polaroid submission awaits backend storage integration.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quantity & Primary Actions */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-full border border-[#D88CA0]/45 bg-[#FFF9FB]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-11 w-11 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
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
                  className="flex h-11 w-11 items-center justify-center text-[#512D3B] hover:text-[#C2185B]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToBag}
                disabled={!product.inStock}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d] disabled:bg-[#D88CA0]/60"
              >
                {addedFeedback ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                <span>
                  {!product.inStock ? 'Out of Stock' : addedFeedback ? 'Added to Bag' : 'Add to Bag'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                  wishlisted
                    ? 'border-[#C2185B] bg-[#FCE4EC] text-[#C2185B]'
                    : 'border-[#D88CA0]/45 bg-white text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]'
                }`}
              >
                <Heart className={`h-5 w-5 ${wishlisted ? 'fill-[#C2185B]' : ''}`} />
              </button>
            </div>

            {product.inStock && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="min-h-[44px] rounded-full border border-[#512D3B] px-5 py-2.5 text-xs font-medium tracking-wider text-[#512D3B] uppercase transition-colors hover:bg-[#512D3B] hover:text-white"
                >
                  Buy Now
                </button>
                <Link
                  to="/shop"
                  className="flex min-h-[44px] items-center justify-center rounded-full border border-[#D88CA0]/45 px-5 py-2.5 text-xs font-medium tracking-wider text-[#512D3B] uppercase transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
                >
                  Continue Shopping
                </Link>
              </div>
            )}

            <a
              href={buildWhatsAppClickToChatUrl(
                `Hello The Bouquet Studio 30! I am interested in "${product.name}" (${product.id}, ${formatINR(
                  product.price
                )}). Could you share customization details?`
              )}
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#D88CA0]/45 bg-[#FFF9FB] px-5 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <span>Ask about this bouquet on WhatsApp (+91 98740 41803)</span>
            </a>

            <div className="mt-6 flex items-center justify-between rounded-2xl bg-[#FFF9FB] px-4 py-3 text-xs text-[#512D3B]/75">
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                Need a full bespoke arrangement?
              </span>
              <Link to="/custom-bouquet" className="font-medium text-[#C2185B] hover:underline">
                Custom Studio
              </Link>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-20">
            <h2 className="font-editorial text-3xl font-semibold text-[#512D3B]">
              More from {product.category}
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Add-to-Bag Bar (< 15% viewport height) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#D88CA0]/35 bg-[#FFF9FB]/96 px-4 py-2.5 shadow-[0_-8px_24px_rgba(81,45,59,0.08)] lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#512D3B]">{product.name}</p>
            <p className="text-sm font-semibold text-[#C2185B] tabular-nums">
              {formatINR(product.price * quantity)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddToBag}
            disabled={!product.inStock}
            className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d] disabled:bg-[#D88CA0]/60"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{product.inStock ? 'Add to Bag' : 'Out of Stock'}</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Image Zoom Lightbox */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Zoomed view of ${product.name}`}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B121D]/85 p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close zoomed image"
              className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#512D3B]"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={activeImage}
              alt={product.name}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

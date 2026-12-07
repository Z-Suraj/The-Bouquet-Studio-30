import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, ShoppingBag, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { Product } from '../../types/store';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/commerce';
import { TiltedCard } from '../motion/ReactBitsPrimitives';

interface ProductCardProps {
  product: Product;
  compact?: boolean;
  variant?: 'light' | 'dark';
}

export function ProductCard({ product, compact = false, variant = 'light' }: ProductCardProps) {
  const { addToCart, toggleWishlist, isWishlisted, setQuickViewProduct } = useStore();
  const [justAdded, setJustAdded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const wishlisted = isWishlisted(product.id);
  const isDark = variant === 'dark';

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!product.inStock) return;
    addToCart(product, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <TiltedCard
      maxTilt={5.5}
      glare
      className={`group flex h-full flex-col overflow-hidden rounded-[1.5rem] border transition-shadow duration-300 ${
        isDark
          ? 'border-[#D4AF37]/25 bg-[#26141C]/90 text-[#FFF9FB] shadow-[0_18px_45px_rgba(12,4,8,0.45)] hover:border-[#F8C8DC]/50'
          : 'border-[#D88CA0]/28 bg-[#FFF9FB] text-[#512D3B] shadow-[0_14px_38px_rgba(81,45,59,0.07)] hover:shadow-[0_24px_54px_rgba(81,45,59,0.14)]'
      }`}
    >
      <article className="flex h-full flex-col">
        {/* Portrait Product Image Frame */}
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#FCE4EC]/30">
          <Link to={`/product/${product.id}`} className="block h-full w-full">
            {!imgFailed ? (
              <img
                src={product.image}
                alt={product.name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.07]"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FCE4EC] to-[#FFF9FB] p-6 text-center">
                <span className="font-editorial text-xl text-[#512D3B]">{product.name}</span>
                <span className="mt-1 text-xs text-[#C2185B]">{product.id}</span>
              </div>
            )}
          </Link>

          {/* Subtle luxury bottom vignette for crisp button legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#2B121D]/55 via-[#2B121D]/15 to-transparent opacity-80 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100"
          />

          {/* Top-right Animated Wishlist Heart */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.82 }}
            onClick={() => toggleWishlist(product.id)}
            aria-label={
              wishlisted
                ? `Remove ${product.name} from wishlist`
                : `Save ${product.name} to wishlist`
            }
            className={`absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF9FB]/92 shadow-sm transition-colors ${
              wishlisted ? 'text-[#C2185B]' : 'text-[#512D3B]/75 hover:text-[#C2185B]'
            }`}
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'fill-[#C2185B]' : ''}`} />
          </motion.button>

          {/* Quick View + Quick Add Controls */}
          <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 opacity-100 transition-all duration-300 sm:translate-y-1.5 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:focus-within:translate-y-0 sm:focus-within:opacity-100">
            <button
              type="button"
              onClick={() => setQuickViewProduct(product)}
              aria-label={`Quick view ${product.name}`}
              className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FFF9FB]/95 px-3.5 py-2 text-xs font-medium text-[#512D3B] shadow-sm transition-colors hover:text-[#C2185B]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Quick View</span>
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={handleQuickAdd}
              disabled={!product.inStock}
              aria-label={`Add ${product.name} to bag`}
              className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#C2185B] px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d] disabled:bg-[#D88CA0]/60"
            >
              {justAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{product.inStock ? 'Add to Bag' : 'Sold Out'}</span>
                </>
              )}
            </motion.button>
          </div>
        </div>

        {/* Clean Unboxed Editorial Metadata */}
        <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-4' : 'p-5'}`}>
          <div>
            <div
              className={`flex items-center justify-between gap-2 text-[11px] ${
                isDark ? 'text-[#F8C8DC]/70' : 'text-[#512D3B]/60'
              }`}
            >
              <span className="truncate">{product.category}</span>
              <span className="shrink-0 tabular-nums">{product.id}</span>
            </div>

            <Link to={`/product/${product.id}`} className="mt-1.5 block">
              <h3
                className={`font-display text-base font-medium leading-snug transition-colors sm:text-[17px] ${
                  isDark
                    ? 'text-[#FFF9FB] group-hover:text-[#F8C8DC]'
                    : 'text-[#512D3B] group-hover:text-[#C2185B]'
                }`}
              >
                {product.name}
              </h3>
            </Link>

            {!compact && (
              <p
                className={`mt-1.5 line-clamp-2 text-xs leading-relaxed ${
                  isDark ? 'text-[#FCE4EC]/70' : 'text-[#512D3B]/68'
                }`}
              >
                {product.shortDescription}
              </p>
            )}
          </div>

          <div
            className={`mt-4 flex items-baseline justify-between border-t pt-3 ${
              isDark ? 'border-[#D4AF37]/20' : 'border-[#D88CA0]/20'
            }`}
          >
            <span
              className={`text-base font-semibold tabular-nums ${
                isDark ? 'text-[#FFF9FB]' : 'text-[#512D3B]'
              }`}
            >
              {formatINR(product.price)}
            </span>
            <span
              className={`text-[11px] font-medium ${
                !product.inStock
                  ? 'text-[#9E2A4B]'
                  : isDark
                    ? 'text-[#D4AF37]'
                    : 'text-[#C2185B]'
              }`}
            >
              {product.inStock ? 'In Stock' : 'Out of Stock'}
            </span>
          </div>
        </div>
      </article>
    </TiltedCard>
  );
}

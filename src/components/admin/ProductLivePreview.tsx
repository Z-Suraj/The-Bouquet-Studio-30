import { useState } from 'react';
import { Eye, Heart, Monitor, ShoppingBag, Smartphone } from 'lucide-react';
import { ProductAvailabilityStatus, ProductCategory } from '../../types/store';
import { formatINR } from '../../utils/commerce';

export interface LivePreviewProductData {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  promoPrice?: number;
  category: ProductCategory;
  shortDescription: string;
  image: string;
  imageAlt?: string;
  inStock: boolean;
  availabilityStatus?: ProductAvailabilityStatus;
  featured: boolean;
  badge?: string;
  published: boolean;
}

const AVAILABILITY_BADGE: Record<ProductAvailabilityStatus, string> = {
  available: 'In Stock',
  out_of_stock: 'Sold Out',
  made_to_order: 'Made to Order',
  temporarily_unavailable: 'Temporarily Unavailable',
};

export function ProductLivePreview({ product }: { product: LivePreviewProductData }) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  const displayPrice =
    product.promoPrice && product.promoPrice > 0 && product.promoPrice < product.price
      ? product.promoPrice
      : product.price;
  const showOriginal =
    product.originalPrice && product.originalPrice > displayPrice ? product.originalPrice : null;

  const statusLabel = product.availabilityStatus
    ? AVAILABILITY_BADGE[product.availabilityStatus]
    : product.inStock
    ? 'In Stock'
    : 'Sold Out';

  return (
    <aside className="rounded-[2rem] border border-[#D88CA0]/35 bg-white p-5 shadow-sm lg:sticky lg:top-24">
      <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-3.5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#C2185B] uppercase">
            Live Storefront Preview
          </p>
          <p className="text-xs text-[#512D3B]/65">Matches customer product card</p>
        </div>

        <div className="inline-flex rounded-full border border-[#D88CA0]/40 bg-[#FFF9FB] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            aria-label="Desktop preview"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
              viewport === 'desktop'
                ? 'bg-[#C2185B] text-white'
                : 'text-[#512D3B]/70 hover:text-[#C2185B]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            aria-label="Mobile preview"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
              viewport === 'mobile'
                ? 'bg-[#C2185B] text-white'
                : 'text-[#512D3B]/70 hover:text-[#C2185B]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Mobile</span>
          </button>
        </div>
      </div>

      <div className="mt-4 flex justify-center rounded-2xl bg-[#FFF4F8]/70 p-4">
        <article
          className={`flex flex-col overflow-hidden rounded-[1.5rem] border border-[#D88CA0]/28 bg-[#FFF9FB] text-[#512D3B] shadow-[0_14px_38px_rgba(81,45,59,0.07)] transition-all ${
            viewport === 'mobile' ? 'w-[250px]' : 'w-full max-w-[320px]'
          }`}
        >
          <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#FCE4EC]/40">
            {product.image ? (
              <img
                src={product.image}
                alt={product.imageAlt || product.name || 'Product preview'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#FCE4EC] to-[#FFF9FB] p-6 text-center">
                <span className="font-editorial text-lg text-[#512D3B]">
                  {product.name || 'Your Bouquet Name'}
                </span>
                <span className="mt-1 text-xs text-[#C2185B]">{product.id}</span>
              </div>
            )}

            <span
              aria-hidden="true"
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#FFF9FB]/92 text-[#512D3B]/75 shadow-sm"
            >
              <Heart className="h-4 w-4" />
            </span>

            {product.badge && (
              <span className="absolute left-3 top-3 rounded-full bg-[#FFF9FB]/92 px-3 py-1 text-[10px] font-semibold tracking-wider text-[#C2185B] uppercase shadow-sm">
                {product.badge}
              </span>
            )}

            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF9FB]/95 px-3 py-1.5 text-[11px] font-medium text-[#512D3B] shadow-sm">
                <Eye className="h-3 w-3" />
                <span>Quick View</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#C2185B] px-3 py-1.5 text-[11px] font-medium text-white shadow-sm">
                <ShoppingBag className="h-3 w-3" />
                <span>{product.inStock ? 'Add to Bag' : 'Sold Out'}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col p-4">
            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider text-[#C2185B] uppercase">
              <span className="truncate">{product.category}</span>
              <span className="shrink-0 text-[#512D3B]/55">{product.id}</span>
            </div>

            <h3 className="mt-1.5 line-clamp-2 font-editorial text-lg font-semibold leading-snug text-[#512D3B]">
              {product.name.trim() || 'Untitled Studio Creation'}
            </h3>

            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#512D3B]/70">
              {product.shortDescription.trim() ||
                'Add a short description to preview how this bouquet appears to customers.'}
            </p>

            <div className="mt-4 flex items-center justify-between border-t border-[#FCE4EC] pt-3">
              <div className="flex items-baseline gap-2">
                <span className="font-editorial text-xl font-semibold text-[#512D3B] tabular-nums">
                  {formatINR(Number.isFinite(displayPrice) && displayPrice > 0 ? displayPrice : 0)}
                </span>
                {showOriginal && (
                  <span className="text-xs text-[#512D3B]/45 line-through tabular-nums">
                    {formatINR(showOriginal)}
                  </span>
                )}
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                  product.inStock
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {statusLabel}
              </span>
            </div>
          </div>
        </article>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#512D3B]/65">
        <span>Status: {product.published ? 'Published Live' : 'Draft'}</span>
        <span>{product.featured ? 'Featured on Storefront' : 'Standard Listing'}</span>
      </div>
    </aside>
  );
}

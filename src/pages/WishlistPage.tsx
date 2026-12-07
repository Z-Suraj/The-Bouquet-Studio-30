import { Link } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/store';
import { ProductCard } from '../components/storefront/ProductCard';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

export function WishlistPage() {
  const { products, wishlist, addToCart, toggleWishlist, setCartDrawerOpen } = useStore();
  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  const handleMoveToBag = (product: Product) => {
    if (!product.inStock) return;
    addToCart(product, 1);
    toggleWishlist(product.id);
    setCartDrawerOpen(true);
  };

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1340px] px-4 sm:px-8">
        <ChapterRibbonHeader
          chapter="Saved Keepsakes"
          title={`Your Wishlist (${savedProducts.length})`}
          subtitle="Keep track of the bouquets and hampers you love, ready to move directly to your bag when the occasion arrives."
        />

        {savedProducts.length === 0 ? (
          <div className="mt-12 rounded-[2rem] border border-[#D88CA0]/25 bg-white p-14 text-center">
            <Heart className="mx-auto h-10 w-10 text-[#D88CA0]" />
            <h2 className="mt-4 font-display text-2xl text-[#512D3B]">No saved bouquets yet</h2>
            <p className="mt-2 text-sm text-[#512D3B]/70">
              Tap the heart icon on any bouquet to save it here.
            </p>
            <Link
              to="/shop"
              className="mt-6 inline-flex min-h-[44px] items-center rounded-full bg-[#C2185B] px-7 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
            >
              Explore Collection
            </Link>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4">
            {savedProducts.map((product) => (
              <div key={product.id} className="flex flex-col gap-3">
                <div className="flex-1">
                  <ProductCard product={product} />
                </div>
                <button
                  type="button"
                  onClick={() => handleMoveToBag(product)}
                  disabled={!product.inStock}
                  aria-label={`Move ${product.name} to bag`}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#C2185B] bg-white px-4 py-2.5 text-xs font-medium text-[#C2185B] transition-colors hover:bg-[#C2185B] hover:text-white disabled:border-[#D88CA0]/40 disabled:text-[#512D3B]/45"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{product.inStock ? 'Move to Bag' : 'Currently Out of Stock'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

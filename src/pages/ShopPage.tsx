import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { SHOP_COLLECTIONS } from '../data/catalog';
import { ProductSortOption } from '../types/store';
import { ProductCard } from '../components/storefront/ProductCard';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';
import { filterAndSortProducts, formatINR } from '../utils/commerce';

const OCCASION_FILTERS = ['All', 'Birthday', 'Anniversary', 'Best Friend', 'Just Because'];

const PRICE_PRESETS = [
  { id: 'all', label: 'All Prices', min: 0, max: 2000 },
  { id: 'under-300', label: 'Under ₹300', min: 0, max: 299 },
  { id: '300-799', label: '₹300 – ₹799', min: 300, max: 799 },
  { id: '800-plus', label: '₹800+', min: 800, max: 2000 },
];

function resolveCollectionParam(raw: string | null): string {
  if (!raw) return 'All';
  const target = raw.trim().toLowerCase();
  if (!target || target === 'all') return 'All';
  const match = SHOP_COLLECTIONS.find(
    (c) => c.id.toLowerCase() === target || c.name.toLowerCase() === target
  );
  if (match) return match.id;
  // Support legacy homepage category links like "Forever Flowers" or "Luxury Hampers"
  if (target === 'forever flowers') return 'handmade-flowers';
  if (target === 'luxury hampers') return 'chocolate-hampers';
  return raw;
}

export function ShopPage() {
  const { products } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [collection, setCollection] = useState<string>(() =>
    resolveCollectionParam(searchParams.get('collection') || searchParams.get('category'))
  );
  const [occasion, setOccasion] = useState<string>(searchParams.get('occasion') || 'All');
  const [search, setSearch] = useState<string>(searchParams.get('q') || '');
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(2000);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<ProductSortOption>('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  useEffect(() => {
    const nextCol = resolveCollectionParam(
      searchParams.get('collection') || searchParams.get('category')
    );
    const occParam = searchParams.get('occasion');
    const qParam = searchParams.get('q');
    setCollection(nextCol);
    setOccasion(occParam && OCCASION_FILTERS.includes(occParam) ? occParam : 'All');
    if (qParam !== null) setSearch(qParam);
  }, [searchParams]);

  const updateCollectionParam = (next: string) => {
    setCollection(next);
    const params = new URLSearchParams(searchParams);
    params.delete('category');
    if (next === 'All') params.delete('collection');
    else params.set('collection', next);
    setSearchParams(params, { replace: true });
  };

  const updateOccasionParam = (next: string) => {
    setOccasion(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'All') params.delete('occasion');
    else params.set('occasion', next);
    setSearchParams(params, { replace: true });
  };

  const activeCollectionMeta = useMemo(
    () => SHOP_COLLECTIONS.find((c) => c.id === collection),
    [collection]
  );

  const filteredProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        collection,
        occasion,
        search,
        minPrice: minPrice > 0 ? minPrice : undefined,
        maxPrice: maxPrice < 2000 ? maxPrice : undefined,
        inStockOnly,
        sortBy,
      }),
    [products, collection, occasion, search, minPrice, maxPrice, inStockOnly, sortBy]
  );

  const hasActiveFilters =
    collection !== 'All' ||
    occasion !== 'All' ||
    search.trim().length > 0 ||
    minPrice > 0 ||
    maxPrice < 2000 ||
    inStockOnly ||
    sortBy !== 'featured';

  const resetFilters = () => {
    setCollection('All');
    setOccasion('All');
    setSearch('');
    setMinPrice(0);
    setMaxPrice(2000);
    setInStockOnly(false);
    setSortBy('featured');
    setSearchParams({}, { replace: true });
  };

  const applyPricePreset = (min: number, max: number) => {
    setMinPrice(min);
    setMaxPrice(max);
  };

  return (
    <div className="paper-grain min-h-screen py-10 lg:py-16">
      <div className="mx-auto max-w-[1340px] px-4 sm:px-8">
        <ChapterRibbonHeader
          chapter={activeCollectionMeta ? 'Curated Collection' : 'The Boutique Catalogue'}
          title={
            activeCollectionMeta
              ? activeCollectionMeta.name
              : 'Handcrafted Bouquets & Personalized Gifts'
          }
          subtitle={
            activeCollectionMeta
              ? activeCollectionMeta.description
              : 'Browse our complete studio catalogue of handcrafted chocolate bouquets, forever florals, and memory keepsakes.'
          }
        />

        {/* Curated 10-Collection Navigation */}
        <div
          className="mt-8 flex items-center gap-2 overflow-x-auto pb-2 md:flex-wrap md:overflow-visible"
          role="tablist"
          aria-label="Filter by curated collection"
        >
          <button
            type="button"
            role="tab"
            aria-selected={collection === 'All'}
            onClick={() => updateCollectionParam('All')}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
              collection === 'All'
                ? 'border-[#C2185B] bg-[#C2185B] text-white'
                : 'border-[#D88CA0]/35 bg-white text-[#512D3B]/85 hover:border-[#C2185B] hover:text-[#C2185B]'
            }`}
          >
            All Designs ({products.length})
          </button>
          {SHOP_COLLECTIONS.map((col) => (
            <button
              key={col.id}
              type="button"
              role="tab"
              aria-selected={collection === col.id}
              onClick={() => updateCollectionParam(col.id)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
                collection === col.id
                  ? 'border-[#C2185B] bg-[#C2185B] text-white'
                  : 'border-[#D88CA0]/35 bg-white text-[#512D3B]/85 hover:border-[#C2185B] hover:text-[#C2185B]'
              }`}
            >
              {col.name}
            </button>
          ))}
        </div>

        {/* Search + Mobile Filter Trigger + Desktop Filter Panel */}
        <div className="mt-4 rounded-[1.75rem] border border-[#D88CA0]/25 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bouquets, KitKat, satin rose, Polaroid, BQ017…"
                aria-label="Search products"
                className="min-h-[44px] w-full rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] py-2.5 pl-10 pr-4 text-sm text-[#512D3B] placeholder:text-[#512D3B]/45 focus:border-[#C2185B] focus:outline-none"
              />
            </div>

            {/* Mobile Filter Drawer Trigger */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                aria-label="Open filters and sorting"
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[#D88CA0]/45 bg-[#FFF9FB] px-4 py-2 text-xs font-medium text-[#512D3B]"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#C2185B]" />
                <span>Filters & Sort</span>
              </button>
              <select
                id="mobile-sort-select"
                aria-label="Sort products (mobile)"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
                className="min-h-[44px] rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name: A to Z</option>
              </select>
            </div>

            {/* Desktop Inline Controls */}
            <div className="hidden items-center gap-3 md:flex">
              <div className="w-44">
                <label htmlFor="occasion-select" className="sr-only">
                  Occasion
                </label>
                <select
                  id="occasion-select"
                  value={occasion}
                  onChange={(e) => updateOccasionParam(e.target.value)}
                  className="min-h-[44px] w-full rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] px-4 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                >
                  {OCCASION_FILTERS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ === 'All' ? 'All Occasions' : occ}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-48">
                <label htmlFor="sort-select" className="sr-only">
                  Sort products
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
                  className="min-h-[44px] w-full rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] px-4 py-2 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </div>
            </div>
          </div>

          {/* Desktop Price Range & Availability Bar */}
          <div className="mt-4 hidden flex-wrap items-center justify-between gap-4 border-t border-[#FCE4EC] pt-4 md:flex">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#512D3B]/70">Price range:</span>
              {PRICE_PRESETS.map((preset) => {
                const active = minPrice === preset.min && maxPrice === preset.max;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPricePreset(preset.min, preset.max)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#512D3B] text-white'
                        : 'bg-[#FFF9FB] text-[#512D3B]/75 hover:bg-[#FCE4EC] hover:text-[#C2185B]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <div className="ml-2 flex items-center gap-2 text-xs">
                <label htmlFor="desktop-min-price" className="text-[#512D3B]/65">
                  Min ₹
                </label>
                <input
                  id="desktop-min-price"
                  type="number"
                  min={0}
                  max={2000}
                  step={50}
                  value={minPrice}
                  onChange={(e) => {
                    const nextMin = Math.max(0, Math.min(2000, Number(e.target.value) || 0));
                    setMinPrice(Math.min(nextMin, maxPrice));
                  }}
                  className="w-20 rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-2.5 py-1 text-xs text-[#512D3B] tabular-nums focus:border-[#C2185B] focus:outline-none"
                />
                <label htmlFor="desktop-max-price" className="text-[#512D3B]/65">
                  Max ₹
                </label>
                <input
                  id="desktop-max-price"
                  type="number"
                  min={149}
                  max={2000}
                  step={50}
                  value={maxPrice}
                  onChange={(e) => {
                    const nextMax = Math.max(149, Math.min(2000, Number(e.target.value) || 2000));
                    setMaxPrice(Math.max(nextMax, minPrice));
                  }}
                  className="w-20 rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-2.5 py-1 text-xs text-[#512D3B] tabular-nums focus:border-[#C2185B] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#512D3B]">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 accent-[#C2185B]"
              />
              <span>In stock only</span>
            </label>
          </div>
        </div>

        {/* Result Count & Clear Filters */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#512D3B]/75">
          <p className="tabular-nums" data-testid="shop-results-count">
            Showing <strong className="text-[#512D3B]">{filteredProducts.length}</strong> of{' '}
            {products.length} handcrafted designs
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[36px] items-center gap-1 font-medium text-[#C2185B] hover:underline"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>

        {/* Product Grid or Meaningful Empty State */}
        {filteredProducts.length === 0 ? (
          <div className="mt-10 rounded-[2rem] border border-[#D88CA0]/25 bg-white p-10 text-center sm:p-14">
            <p className="font-editorial text-3xl text-[#512D3B]">No matching bouquets found</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#512D3B]/70">
              {search.trim()
                ? `Nothing in our studio catalogue matched "${search.trim()}" under the active price or collection filters.`
                : 'Try adjusting your price range, occasion, or availability filter to explore more designs.'}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 min-h-[44px] rounded-full bg-[#C2185B] px-7 py-2.5 text-xs font-medium text-white hover:bg-[#a6144d]"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>

      {/* Accessible Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end bg-[#512D3B]/45 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Filter and sort bouquets"
            onClick={() => setMobileFiltersOpen(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] w-full overflow-y-auto rounded-t-[2rem] bg-[#FFF9FB] p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#D88CA0]/25 pb-4">
                <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                  Filter & Sort
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters drawer"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#512D3B] hover:bg-[#FCE4EC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-6">
                <div>
                  <label htmlFor="mobile-occasion" className="block text-xs font-medium text-[#512D3B]">
                    Occasion
                  </label>
                  <select
                    id="mobile-occasion"
                    value={occasion}
                    onChange={(e) => updateOccasionParam(e.target.value)}
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-[#D88CA0]/40 bg-white px-4 py-2 text-sm text-[#512D3B]"
                  >
                    {OCCASION_FILTERS.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ === 'All' ? 'All Occasions' : occ}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#512D3B]">
                    Price Range ({formatINR(minPrice)} – {formatINR(maxPrice)})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {PRICE_PRESETS.map((preset) => {
                      const active = minPrice === preset.min && maxPrice === preset.max;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPricePreset(preset.min, preset.max)}
                          className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-medium ${
                            active
                              ? 'bg-[#512D3B] text-white'
                              : 'border border-[#D88CA0]/35 bg-white text-[#512D3B]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium text-[#512D3B]">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="h-5 w-5 accent-[#C2185B]"
                  />
                  <span>Show in-stock designs only</span>
                </label>
              </div>

              <div className="mt-7 grid grid-cols-2 gap-3 border-t border-[#D88CA0]/25 pt-5">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] rounded-full border border-[#D88CA0]/50 px-4 py-2.5 text-xs font-medium text-[#512D3B]"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="min-h-[44px] rounded-full bg-[#C2185B] px-4 py-2.5 text-xs font-medium text-white"
                >
                  Show {filteredProducts.length} Results
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

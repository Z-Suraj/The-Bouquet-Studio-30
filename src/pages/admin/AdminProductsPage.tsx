import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Product, ProductAvailabilityStatus, ProductCategory } from '../../types/store';
import { formatINR } from '../../utils/commerce';

const CATEGORIES: Array<'All' | ProductCategory> = [
  'All',
  'Chocolate Bouquets',
  'Forever Flowers',
  'Personalized Gifts',
  'Luxury Hampers',
];

type StatusFilter = 'all' | 'published' | 'draft' | 'archived';
type AvailabilityFilter = 'all' | ProductAvailabilityStatus;
type SortKey = 'id-asc' | 'price-asc' | 'price-desc' | 'name-asc' | 'updated-desc';

const AVAILABILITY_LABELS: Record<ProductAvailabilityStatus, string> = {
  available: 'Available',
  out_of_stock: 'Out of stock',
  made_to_order: 'Made to order',
  temporarily_unavailable: 'Temporarily unavailable',
};

function resolveAvailability(p: Product): ProductAvailabilityStatus {
  if (p.availabilityStatus) return p.availabilityStatus;
  return p.inStock ? 'available' : 'out_of_stock';
}

function formatShortDate(iso?: string): string {
  if (!iso) return 'Catalog Base';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Catalog Base';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function AdminProductsPage() {
  const navigate = useNavigate();
  const { allProducts, saveProductAdmin, showToast, firestoreWriteReady, firestoreStatusNote } =
    useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('id-asc');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState<Product | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null && q !== search) {
      setSearch(q);
    }
  }, [searchParams]);

  const inventorySummary = useMemo(() => {
    let available = 0;
    let outOfStock = 0;
    let madeToOrder = 0;
    let drafts = 0;
    let archived = 0;

    for (const p of allProducts) {
      if (p.archived) {
        archived += 1;
        continue;
      }
      if (!p.published) drafts += 1;
      const av = resolveAvailability(p);
      if (av === 'available') available += 1;
      else if (av === 'out_of_stock' || av === 'temporarily_unavailable') outOfStock += 1;
      else if (av === 'made_to_order') madeToOrder += 1;
    }

    return {
      total: allProducts.length,
      available,
      outOfStock,
      madeToOrder,
      drafts,
      archived,
    };
  }, [allProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProducts
      .filter((p) => {
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (availabilityFilter !== 'all' && resolveAvailability(p) !== availabilityFilter) {
          return false;
        }
        if (statusFilter === 'published' && (!p.published || p.archived)) return false;
        if (statusFilter === 'draft' && (p.published || p.archived)) return false;
        if (statusFilter === 'archived' && !p.archived) return false;
        if (
          q &&
          !`${p.id} ${p.name} ${p.category} ${p.shortDescription} ${(p.tags || []).join(' ')}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
        if (sortBy === 'updated-desc') {
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        }
        return a.id.localeCompare(b.id);
      });
  }, [allProducts, search, categoryFilter, availabilityFilter, statusFilter, sortBy]);

  const handleTogglePublished = async (product: Product) => {
    setSavingId(product.id);
    try {
      const nextPublished = !product.published;
      await saveProductAdmin({
        ...product,
        published: nextPublished,
        archived: nextPublished ? false : product.archived,
      });
      showToast(
        `${product.id} is now ${nextPublished ? 'published live on storefront' : 'saved as draft'}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update publication status.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAvailabilityChange = async (
    product: Product,
    nextAvailability: ProductAvailabilityStatus
  ) => {
    setSavingId(product.id);
    try {
      const nextInStock = nextAvailability === 'available' || nextAvailability === 'made_to_order';
      await saveProductAdmin({
        ...product,
        availabilityStatus: nextAvailability,
        inStock: nextInStock,
      });
      showToast(`${product.id} availability updated to "${AVAILABILITY_LABELS[nextAvailability]}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveConfirm) return;
    setSavingId(archiveConfirm.id);
    try {
      const nextArchived = !archiveConfirm.archived;
      await saveProductAdmin({
        ...archiveConfirm,
        archived: nextArchived,
        published: nextArchived ? false : archiveConfirm.published,
        inStock: nextArchived ? false : archiveConfirm.inStock,
      });
      showToast(
        nextArchived
          ? `${archiveConfirm.id} archived safely (hidden from store while preserving order history).`
          : `${archiveConfirm.id} restored to draft status.`
      );
      setArchiveConfirm(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to archive product.');
    } finally {
      setSavingId(null);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('All');
    setAvailabilityFilter('all');
    setStatusFilter('all');
    setSortBy('id-asc');
    if (searchParams.has('q')) {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
            Catalog & Inventory
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
            Studio Products ({filtered.length} of {allProducts.length})
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            All 22 original products and new studio creations. Changes synchronize with the live
            storefront.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-full border border-[#D88CA0]/40 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#FCE4EC] text-[#C2185B]'
                  : 'text-[#512D3B]/70 hover:text-[#C2185B]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#FCE4EC] text-[#C2185B]'
                  : 'text-[#512D3B]/70 hover:text-[#C2185B]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
          </div>

          <Link
            to="/admin/test-preview"
            className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/60 bg-white px-4 py-2.5 text-xs font-medium text-[#512D3B] shadow-sm transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
          >
            <span>Private Test Preview</span>
          </Link>

          <Link
            to="/admin/products/new"
            className="inline-flex items-center gap-2 rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#a6144d]"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Product</span>
          </Link>
        </div>
      </div>

      {/* Firestore Write Status Banner if Service Account is not configured */}
      {!firestoreWriteReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#D4AF37]/50 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
          <div>
            <p className="font-semibold">Cloud Firestore Write Credentials Required</p>
            <p className="mt-0.5 text-[#512D3B]/75">
              {firestoreStatusNote ||
                'Configure GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON on the server to persist product edits to Cloud Firestore. Reads remain active.'}
            </p>
          </div>
        </div>
      )}

      {/* Inventory Overview Strip (Section 12) */}
      <section aria-label="Inventory Overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Total Products</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#512D3B] tabular-nums">
            {inventorySummary.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Available</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-emerald-700 tabular-nums">
            {inventorySummary.available}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Out of Stock</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#C2185B] tabular-nums">
            {inventorySummary.outOfStock}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Made to Order</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#512D3B] tabular-nums">
            {inventorySummary.madeToOrder}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Drafts</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#D4AF37] tabular-nums">
            {inventorySummary.drafts}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white p-4">
          <p className="text-[11px] text-[#512D3B]/65">Archived</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-neutral-500 tabular-nums">
            {inventorySummary.archived}
          </p>
        </div>
      </section>

      {/* Search, Category, Availability, Publication & Sort Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D88CA0]/25 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, tags…"
            aria-label="Search studio products"
            className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] py-2 pl-9 pr-3 text-xs text-[#512D3B] focus:border-[#C2185B] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | ProductCategory)}
            aria-label="Filter by category"
            className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs text-[#512D3B]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
            aria-label="Filter by availability"
            className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs text-[#512D3B]"
          >
            <option value="all">All Availability</option>
            <option value="available">Available</option>
            <option value="out_of_stock">Out of stock</option>
            <option value="made_to_order">Made to order</option>
            <option value="temporarily_unavailable">Temporarily unavailable</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by publication status"
            className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs text-[#512D3B]"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published Live</option>
            <option value="draft">Drafts</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort products"
            className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-3 py-2 text-xs text-[#512D3B]"
          >
            <option value="id-asc">Sort: Product ID</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="name-asc">Name: A to Z</option>
            <option value="updated-desc">Recently Updated</option>
          </select>
        </div>
      </div>

      {/* Empty State or Grid/Table View */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#D88CA0]/25 bg-white px-6 py-12 text-center">
          <p className="text-xs text-[#512D3B]/65">No products match your current filter criteria.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 rounded-full border border-[#D88CA0]/50 px-4 py-1.5 text-xs font-medium text-[#C2185B] hover:bg-[#FCE4EC]/50"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((product) => {
            const busy = savingId === product.id;
            const av = resolveAvailability(product);
            return (
              <div
                key={product.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#D88CA0]/25 bg-white shadow-sm"
              >
                <div className="relative aspect-[4/3] bg-[#FCE4EC]/30">
                  <img
                    src={product.image}
                    alt={product.imageAlt || product.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#C2185B]">
                    {product.id}
                  </span>
                  {product.featured && (
                    <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#512D3B] px-2.5 py-0.5 text-[10px] font-medium text-[#FFF9FB]">
                      <Star className="h-2.5 w-2.5 fill-[#D4AF37] text-[#D4AF37]" />
                      Featured
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-[10px] font-semibold tracking-wider text-[#C2185B] uppercase">
                    {product.category}
                  </p>
                  <h3 className="mt-1 line-clamp-1 font-editorial text-lg font-semibold text-[#512D3B]">
                    {product.name}
                  </h3>
                  <p className="mt-1 font-editorial text-lg font-semibold text-[#512D3B] tabular-nums">
                    {formatINR(product.price)}
                  </p>

                  <div className="mt-3 space-y-2">
                    <select
                      value={av}
                      disabled={busy || !firestoreWriteReady}
                      onChange={(e) =>
                        void handleAvailabilityChange(
                          product,
                          e.target.value as ProductAvailabilityStatus
                        )
                      }
                      aria-label={`Availability for ${product.name}`}
                      className="w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-2.5 py-1.5 text-[11px] text-[#512D3B] disabled:opacity-60"
                    >
                      <option value="available">Available</option>
                      <option value="out_of_stock">Out of stock</option>
                      <option value="made_to_order">Made to order</option>
                      <option value="temporarily_unavailable">Temporarily unavailable</option>
                    </select>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#FCE4EC] pt-3">
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/admin/products/${encodeURIComponent(product.id)}/edit`}
                        className="rounded-lg border border-[#D88CA0]/40 px-2.5 py-1 text-[11px] font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                      >
                        Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/admin/products/new?duplicate=${encodeURIComponent(product.id)}`)
                        }
                        className="rounded-lg border border-[#D88CA0]/40 px-2.5 py-1 text-[11px] font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                      >
                        Duplicate
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busy || !firestoreWriteReady}
                      onClick={() => void handleTogglePublished(product)}
                      className="rounded-lg bg-[#FCE4EC] px-2.5 py-1 text-[11px] font-medium text-[#C2185B] disabled:opacity-50"
                    >
                      {product.published ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#D88CA0]/25 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#FCE4EC] bg-[#FFF9FB] text-[11px] font-semibold tracking-wider text-[#512D3B]/70 uppercase">
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">ID</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Price</th>
                  <th className="px-4 py-3.5">Availability</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Featured</th>
                  <th className="px-4 py-3.5">Updated</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FCE4EC]">
                {filtered.map((product) => {
                  const busy = savingId === product.id;
                  const av = resolveAvailability(product);
                  return (
                    <tr
                      key={product.id}
                      className={`hover:bg-[#FFF9FB] ${product.archived ? 'opacity-65' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={product.image}
                            alt={product.imageAlt || product.name}
                            referrerPolicy="no-referrer"
                            className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-[#D88CA0]/30"
                          />
                          <div className="min-w-0">
                            <p className="max-w-[200px] truncate font-medium text-[#512D3B]">
                              {product.name}
                            </p>
                            {typeof product.stockQuantity === 'number' &&
                              product.stockQuantity <= 3 && (
                                <span className="text-[10px] font-medium text-[#C2185B]">
                                  Low stock: {product.stockQuantity} left
                                </span>
                              )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#C2185B] tabular-nums">
                        {product.id}
                      </td>
                      <td className="px-4 py-3 text-[#512D3B]/80">{product.category}</td>
                      <td className="px-4 py-3 font-semibold text-[#512D3B] tabular-nums">
                        {formatINR(product.price)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={av}
                          disabled={busy || !firestoreWriteReady}
                          onChange={(e) =>
                            void handleAvailabilityChange(
                              product,
                              e.target.value as ProductAvailabilityStatus
                            )
                          }
                          aria-label={`Availability for ${product.name}`}
                          className="rounded-lg border border-[#D88CA0]/40 bg-[#FFF9FB] px-2.5 py-1 text-[11px] font-medium text-[#512D3B] disabled:opacity-60"
                        >
                          <option value="available">Available</option>
                          <option value="out_of_stock">Out of stock</option>
                          <option value="made_to_order">Made to order</option>
                          <option value="temporarily_unavailable">Temporarily unavailable</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            product.archived
                              ? 'bg-neutral-100 text-neutral-600'
                              : product.published
                              ? 'bg-[#FCE4EC] text-[#C2185B]'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {product.archived ? 'Archived' : product.published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {product.featured ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF9FB] px-2.5 py-0.5 text-[11px] font-medium text-[#512D3B] ring-1 ring-[#D4AF37]/40">
                            <Star className="h-3 w-3 fill-[#D4AF37] text-[#D4AF37]" />
                            Yes
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#512D3B]/45">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#512D3B]/65">
                        {formatShortDate(product.updatedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/product/${product.id}`}
                            title="View on Storefront"
                            aria-label={`View ${product.name} on storefront`}
                            className="rounded-lg border border-[#D88CA0]/35 p-1.5 text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            to={`/admin/products/${encodeURIComponent(product.id)}/edit`}
                            title="Edit Product"
                            aria-label={`Edit ${product.name}`}
                            className="rounded-lg border border-[#D88CA0]/35 p-1.5 text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/admin/products/new?duplicate=${encodeURIComponent(product.id)}`
                              )
                            }
                            title="Duplicate Product"
                            aria-label={`Duplicate ${product.name}`}
                            className="rounded-lg border border-[#D88CA0]/35 p-1.5 text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || !firestoreWriteReady}
                            onClick={() => void handleTogglePublished(product)}
                            title={product.published ? 'Unpublish' : 'Publish'}
                            aria-label={`${product.published ? 'Unpublish' : 'Publish'} ${product.name}`}
                            className="rounded-lg border border-[#D88CA0]/35 p-1.5 text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-50"
                          >
                            {product.published ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy || !firestoreWriteReady}
                            onClick={() => setArchiveConfirm(product)}
                            title={product.archived ? 'Restore Product' : 'Archive Product'}
                            aria-label={`${product.archived ? 'Restore' : 'Archive'} ${product.name}`}
                            className="rounded-lg border border-[#D88CA0]/35 p-1.5 text-[#512D3B]/75 hover:border-[#C2185B] hover:text-[#C2185B] disabled:opacity-50"
                          >
                            {product.archived ? (
                              <ArchiveRestore className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Archive / Restore Confirmation Modal */}
      {archiveConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Product Archive"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#D88CA0]/40 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                {archiveConfirm.archived ? 'Restore Product?' : 'Archive Product?'}
              </h2>
              <button
                type="button"
                onClick={() => setArchiveConfirm(null)}
                aria-label="Close confirmation"
                className="rounded-lg p-1 text-[#512D3B]/60 hover:bg-[#FFF4F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#512D3B]/75">
              {archiveConfirm.archived
                ? `Restoring "${archiveConfirm.name}" (${archiveConfirm.id}) will return it to Draft status so you can review and publish it again.`
                : `Archiving "${archiveConfirm.name}" (${archiveConfirm.id}) removes it from the public storefront while preserving historical order records and purchase prices.`}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setArchiveConfirm(null)}
                className="rounded-full border border-[#D88CA0]/45 px-4 py-2 text-xs font-medium text-[#512D3B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingId === archiveConfirm.id}
                onClick={() => void handleConfirmArchive()}
                className="rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
              >
                {archiveConfirm.archived ? 'Restore to Draft' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

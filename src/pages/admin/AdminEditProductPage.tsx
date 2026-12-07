import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Image as ImageIcon,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  MediaAssetItem,
  ProductAvailabilityStatus,
  ProductCategory,
  ProductCustomizationOptions,
} from '../../types/store';
import { ProductLivePreview } from '../../components/admin/ProductLivePreview';

const CATEGORIES: ProductCategory[] = [
  'Chocolate Bouquets',
  'Forever Flowers',
  'Personalized Gifts',
  'Luxury Hampers',
];

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const DEFAULT_CUSTOMIZATION: ProductCustomizationOptions = {
  giftMessage: true,
  recipientName: true,
  wrappingColor: true,
  chocolatePreferences: false,
  referencePhoto: false,
  specialInstructions: true,
};

export function AdminEditProductPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getAdminHeaders } = useAuth();
  const { allProducts, saveProductAdmin, showToast, firestoreWriteReady, firestoreStatusNote } =
    useStore();

  const existing = useMemo(
    () => allProducts.find((p) => p.id.toUpperCase() === (id || '').toUpperCase()) || null,
    [allProducts, id]
  );

  const [form, setForm] = useState({
    name: '',
    price: 0,
    originalPrice: '' as string | number,
    promoPrice: '' as string | number,
    category: 'Forever Flowers' as ProductCategory,
    tagsText: '',
    shortDescription: '',
    description: '',
    images: [] as string[],
    imageAlt: '',
    availabilityStatus: 'available' as ProductAvailabilityStatus,
    stockQuantity: '' as string | number,
    published: true,
    archived: false,
    featured: false,
    showOnHomepage: true,
    customizable: true,
    customizationOptions: DEFAULT_CUSTOMIZATION,
    badge: '',
    leadTimeDays: 2,
  });

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>([]);

  useEffect(() => {
    if (!existing) return;
    const galleryList =
      existing.gallery && existing.gallery.length > 0
        ? Array.from(new Set([existing.image, ...existing.gallery]))
        : [existing.image];

    setForm({
      name: existing.name,
      price: existing.price,
      originalPrice: existing.originalPrice || '',
      promoPrice: existing.promoPrice || '',
      category: existing.category,
      tagsText: (existing.tags || []).join(', '),
      shortDescription: existing.shortDescription || '',
      description: existing.description || '',
      images: galleryList.filter(Boolean),
      imageAlt: existing.imageAlt || '',
      availabilityStatus:
        existing.availabilityStatus || (existing.inStock ? 'available' : 'out_of_stock'),
      stockQuantity: typeof existing.stockQuantity === 'number' ? existing.stockQuantity : '',
      published: existing.published,
      archived: Boolean(existing.archived),
      featured: existing.featured,
      showOnHomepage: existing.showOnHomepage ?? true,
      customizable: existing.customizable,
      customizationOptions: existing.customizationOptions || DEFAULT_CUSTOMIZATION,
      badge: existing.badge || '',
      leadTimeDays: existing.leadTimeDays ?? 2,
    });
  }, [existing]);

  if (!existing) {
    return (
      <div className="max-w-xl rounded-3xl border border-[#D88CA0]/30 bg-white p-8 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-[#512D3B]">
          Product Not Found
        </h1>
        <p className="mt-2 text-xs text-[#512D3B]/70">
          No studio product matches ID “{id}”.
        </p>
        <Link
          to="/admin/products"
          className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2.5 text-xs font-medium text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Products</span>
        </Link>
      </div>
    );
  }

  const loadMediaLibrary = async () => {
    setPickerOpen(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/admin/media', { headers, credentials: 'include' });
      if (res.ok) {
        const body = (await res.json()) as { assets?: MediaAssetItem[] };
        setMediaAssets(body.assets || []);
      }
    } catch {
      // ignore
    }
  };

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const headers = await getAdminHeaders();
      const urls: string[] = [];
      for (const file of files.slice(0, 6)) {
        if (!ALLOWED_TYPES.includes(file.type)) {
          throw new Error('Only JPG, JPEG, PNG, and WebP images are supported.');
        }
        const fd = new FormData();
        fd.append('image', file);
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: fd,
        });
        const body = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !body.url) throw new Error(body.error || 'Upload failed.');
        urls.push(body.url);
      }
      setForm((prev) => ({
        ...prev,
        images: Array.from(new Set([...prev.images, ...urls])).slice(0, 8),
      }));
      showToast(`Uploaded ${urls.length} photograph(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await uploadFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    await uploadFiles(files);
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= form.images.length) return;
    const next = [...form.images];
    [next[index], next[target]] = [next[target], next[index]];
    setForm((prev) => ({ ...prev, images: next }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(Number(form.price)) || Number(form.price) < 1) {
      setError('Price must be at least INR 1.');
      return;
    }
    const origNum = form.originalPrice !== '' ? Number(form.originalPrice) : undefined;
    const promoNum = form.promoPrice !== '' ? Number(form.promoPrice) : undefined;
    if (origNum !== undefined && origNum <= Number(form.price)) {
      setError('Original price must be higher than selling price.');
      return;
    }
    if (promoNum !== undefined && (promoNum < 1 || promoNum >= Number(form.price))) {
      setError('Promotional price must be between INR 1 and the selling price.');
      return;
    }
    if (form.images.length === 0) {
      setError('At least one product photograph is required.');
      return;
    }

    const parsedTags = form.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15);

    const inStock =
      form.availabilityStatus === 'available' || form.availabilityStatus === 'made_to_order';

    setSaving(true);
    try {
      await saveProductAdmin({
        ...existing,
        id: existing.id, // Permanent ID preserved
        name: form.name.trim(),
        price: Math.round(Number(form.price)),
        pricePaise: Math.round(Number(form.price) * 100),
        originalPrice: origNum ? Math.round(origNum) : undefined,
        originalPricePaise: origNum ? Math.round(origNum * 100) : undefined,
        promoPrice: promoNum ? Math.round(promoNum) : undefined,
        promoPricePaise: promoNum ? Math.round(promoNum * 100) : undefined,
        category: form.category,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        image: form.images[0],
        imageAlt: form.imageAlt.trim() || undefined,
        gallery: form.images,
        availabilityStatus: form.availabilityStatus,
        stockQuantity:
          form.stockQuantity !== '' && Number.isFinite(Number(form.stockQuantity))
            ? Math.max(0, Math.round(Number(form.stockQuantity)))
            : undefined,
        inStock,
        published: form.archived ? false : form.published,
        archived: form.archived,
        featured: form.featured,
        showOnHomepage: form.showOnHomepage,
        customizable: form.customizable,
        customizationOptions: form.customizable ? form.customizationOptions : undefined,
        badge: form.badge.trim() || undefined,
        leadTimeDays: Math.max(0, Math.round(Number(form.leadTimeDays) || 2)),
      });
      showToast(`Saved changes for ${existing.id} (${form.name.trim()}).`);
      navigate('/admin/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product edits.');
    } finally {
      setSaving(false);
    }
  };

  const previewInStock =
    form.availabilityStatus === 'available' || form.availabilityStatus === 'made_to_order';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
            Permanent ID: {existing.id}
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
            Edit {existing.name}
          </h1>
          <p className="mt-1 text-xs text-[#512D3B]/65">
            Changes sync immediately to the live storefront while preserving historical order
            prices.
          </p>
        </div>

        <Link
          to="/admin/products"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D88CA0]/45 bg-white px-4 py-2 text-xs font-medium text-[#512D3B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>All Products</span>
        </Link>
      </div>

      {!firestoreWriteReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#D4AF37]/50 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
          <p>
            <strong>Database Write Disabled:</strong>{' '}
            {firestoreStatusNote ||
              'Configure GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON on the server to save edits to Cloud Firestore.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8 xl:col-span-8"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="edit-name" className="block text-xs font-medium text-[#512D3B]">
                Product Name *
              </label>
              <input
                id="edit-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-id" className="block text-xs font-medium text-[#512D3B]">
                Permanent ID (Locked)
              </label>
              <input
                id="edit-id"
                type="text"
                readOnly
                value={existing.id}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/30 bg-[#FFF4F8] px-3.5 py-2.5 text-sm font-semibold text-[#C2185B] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-price" className="block text-xs font-medium text-[#512D3B]">
                Selling Price (INR ₹) *
              </label>
              <input
                id="edit-price"
                type="number"
                min={1}
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[#512D3B]/60 tabular-nums">
                DB: {Math.max(0, Math.round((Number(form.price) || 0) * 100))} paise
              </p>
            </div>

            <div>
              <label htmlFor="edit-orig" className="block text-xs font-medium text-[#512D3B]">
                Optional Original Price (INR ₹)
              </label>
              <input
                id="edit-orig"
                type="number"
                min={1}
                value={form.originalPrice}
                onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="edit-promo" className="block text-xs font-medium text-[#512D3B]">
                Optional Promo Price (INR ₹)
              </label>
              <input
                id="edit-promo"
                type="number"
                min={1}
                value={form.promoPrice}
                onChange={(e) => setForm({ ...form, promoPrice: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-category" className="block text-xs font-medium text-[#512D3B]">
                Category
              </label>
              <select
                id="edit-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-avail" className="block text-xs font-medium text-[#512D3B]">
                Availability Status
              </label>
              <select
                id="edit-avail"
                value={form.availabilityStatus}
                onChange={(e) =>
                  setForm({
                    ...form,
                    availabilityStatus: e.target.value as ProductAvailabilityStatus,
                  })
                }
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
              >
                <option value="available">Available</option>
                <option value="out_of_stock">Out of stock</option>
                <option value="made_to_order">Made to order</option>
                <option value="temporarily_unavailable">Temporarily unavailable</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-stock" className="block text-xs font-medium text-[#512D3B]">
                Optional Stock Quantity
              </label>
              <input
                id="edit-stock"
                type="number"
                min={0}
                value={form.stockQuantity}
                onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                placeholder="Optional"
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-tags" className="block text-xs font-medium text-[#512D3B]">
                Product Tags (comma-separated)
              </label>
              <input
                id="edit-tags"
                type="text"
                value={form.tagsText}
                onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-badge" className="block text-xs font-medium text-[#512D3B]">
                Optional Ribbon Badge
              </label>
              <input
                id="edit-badge"
                type="text"
                maxLength={40}
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-short" className="block text-xs font-medium text-[#512D3B]">
              Short Description
            </label>
            <input
              id="edit-short"
              type="text"
              maxLength={240}
              value={form.shortDescription}
              onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="edit-desc" className="block text-xs font-medium text-[#512D3B]">
              Detailed Description
            </label>
            <textarea
              id="edit-desc"
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
            />
          </div>

          {/* Product Photographs */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-[#512D3B]">
              Product Photographs (Drag & Drop or Upload)
            </label>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => void handleDrop(e)}
              className={`rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
                dragActive
                  ? 'border-[#C2185B] bg-[#FCE4EC]/40'
                  : 'border-[#D88CA0]/45 bg-[#FFF9FB]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#C2185B] px-4 py-2 text-xs font-medium text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading…' : 'Upload Replacement / Extra Photos'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void loadMediaLibrary()}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/50 bg-white px-4 py-2 text-xs font-medium text-[#512D3B]"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Choose from Media Library</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {form.images.map((url, idx) => (
                <div
                  key={url}
                  className={`relative overflow-hidden rounded-2xl border bg-[#FFF9FB] ${
                    idx === 0 ? 'border-[#C2185B] ring-2 ring-[#F8C8DC]' : 'border-[#D88CA0]/35'
                  }`}
                >
                  <img
                    src={url}
                    alt={form.imageAlt || `Product view ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#C2185B] px-2 py-0.5 text-[10px] font-medium text-white">
                      Primary
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-1 p-1.5 text-[10px]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        aria-label="Move image left"
                        className="rounded border border-[#D88CA0]/40 p-1 text-[#512D3B] disabled:opacity-35"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === form.images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        aria-label="Move image right"
                        className="rounded border border-[#D88CA0]/40 p-1 text-[#512D3B] disabled:opacity-35"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    {idx !== 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            images: [url, ...prev.images.filter((u) => u !== url)],
                          }))
                        }
                        className="font-medium text-[#C2185B] hover:underline"
                      >
                        Primary
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          images: prev.images.filter((u) => u !== url),
                        }))
                      }
                      aria-label="Remove image"
                      className="rounded p-1 text-[#512D3B]/60 hover:text-[#C2185B]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="edit-alt" className="block text-xs font-medium text-[#512D3B]">
                Image Alternative Text
              </label>
              <input
                id="edit-alt"
                type="text"
                maxLength={200}
                value={form.imageAlt}
                onChange={(e) => setForm({ ...form, imageAlt: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap gap-5 rounded-2xl bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => setForm({ ...form, published: e.target.checked, archived: false })}
                className="accent-[#C2185B]"
              />
              <span>Published Live</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                className="accent-[#C2185B]"
              />
              <span>Featured Product</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.showOnHomepage}
                onChange={(e) => setForm({ ...form, showOnHomepage: e.target.checked })}
                className="accent-[#C2185B]"
              />
              <span>Show on Homepage</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.customizable}
                onChange={(e) => setForm({ ...form, customizable: e.target.checked })}
                className="accent-[#C2185B]"
              />
              <span>Personalization Enabled</span>
            </label>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-[#FCE4EC] px-4 py-3 text-xs text-[#C2185B]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#FCE4EC] pt-5">
            <Link
              to="/admin/products"
              className="rounded-full border border-[#D88CA0]/50 px-5 py-2.5 text-xs font-medium text-[#512D3B]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving || !firestoreWriteReady}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-6 py-2.5 text-xs font-medium text-white shadow-sm hover:bg-[#a6144d] disabled:opacity-50"
            >
              <Star className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving…' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Live Product Preview */}
        <div className="xl:col-span-4">
          <ProductLivePreview
            product={{
              id: existing.id,
              name: form.name,
              price: Number(form.price) || 0,
              originalPrice: form.originalPrice !== '' ? Number(form.originalPrice) : undefined,
              promoPrice: form.promoPrice !== '' ? Number(form.promoPrice) : undefined,
              category: form.category,
              shortDescription: form.shortDescription,
              image: form.images[0] || '',
              imageAlt: form.imageAlt,
              inStock: previewInStock,
              availabilityStatus: form.availabilityStatus,
              featured: form.featured,
              badge: form.badge,
              published: form.published && !form.archived,
            }}
          />
        </div>
      </div>

      {/* Media Library Picker */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose from Studio Media Library"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#512D3B]/45 p-4 backdrop-blur-[1px]"
        >
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#D88CA0]/40 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-4">
              <h2 className="font-editorial text-2xl font-semibold text-[#512D3B]">
                Select Studio Photography
              </h2>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close media picker"
                className="rounded-lg p-1 text-[#512D3B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {mediaAssets.map((asset) => {
                const chosen = form.images.includes(asset.url);
                return (
                  <button
                    key={asset.url}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        images: chosen
                          ? prev.images.filter((u) => u !== asset.url)
                          : [...prev.images, asset.url].slice(0, 8),
                      }));
                    }}
                    className={`relative overflow-hidden rounded-xl border text-left ${
                      chosen ? 'border-[#C2185B] ring-2 ring-[#F8C8DC]' : 'border-[#D88CA0]/35'
                    }`}
                  >
                    <img
                      src={asset.url}
                      alt={asset.filename}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-cover"
                    />
                    {chosen && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#C2185B] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <p className="truncate px-2 py-1 text-[10px] text-[#512D3B]/75">
                      {asset.filename}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white"
              >
                Done Selecting
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

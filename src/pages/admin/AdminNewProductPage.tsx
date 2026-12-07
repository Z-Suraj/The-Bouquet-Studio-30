import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Image as ImageIcon,
  Save,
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
import { generateNextProductId } from '../../utils/adminAuth';
import { recordAdminAuditLog } from '../../utils/auditLog';
import { ProductLivePreview } from '../../components/admin/ProductLivePreview';

const CATEGORIES: ProductCategory[] = [
  'Chocolate Bouquets',
  'Forever Flowers',
  'Personalized Gifts',
  'Luxury Hampers',
];

const OCCASION_OPTIONS = [
  'Birthday',
  'Anniversary',
  'Valentine’s & Romance',
  'Congratulations',
  'Thank You',
  'Festive Gifting',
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

export function AdminNewProductPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get('duplicate');
  const { getAdminHeaders, adminProfile } = useAuth();
  const { allProducts, saveProductAdmin, showToast, firestoreWriteReady, firestoreStatusNote } =
    useStore();

  const autoId = generateNextProductId(allProducts);
  const duplicateSource = useMemo(
    () =>
      duplicateId
        ? allProducts.find((p) => p.id.toUpperCase() === duplicateId.toUpperCase()) || null
        : null,
    [allProducts, duplicateId]
  );

  const [form, setForm] = useState({
    id: autoId,
    name: '',
    price: 499,
    originalPrice: '' as string | number,
    promoPrice: '' as string | number,
    category: 'Forever Flowers' as ProductCategory,
    shortDescription: '',
    description: '',
    tagsText: '',
    images: [] as string[],
    imageAlt: '',
    availabilityStatus: 'available' as ProductAvailabilityStatus,
    stockQuantity: '' as string | number,
    leadTimeDays: 2,
    featured: false,
    showOnHomepage: true,
    customizable: true,
    customizationOptions: DEFAULT_CUSTOMIZATION,
    badge: '',
    occasions: ['Birthday'] as string[],
  });

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'publish' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>([]);

  useEffect(() => {
    setForm((prev) => (prev.id ? prev : { ...prev, id: autoId }));
  }, [autoId]);

  useEffect(() => {
    if (!duplicateSource) return;
    const galleryList =
      duplicateSource.gallery && duplicateSource.gallery.length > 0
        ? Array.from(new Set([duplicateSource.image, ...duplicateSource.gallery]))
        : [duplicateSource.image];
    setForm({
      id: autoId,
      name: `${duplicateSource.name} (Copy)`,
      price: duplicateSource.price,
      originalPrice: duplicateSource.originalPrice || '',
      promoPrice: duplicateSource.promoPrice || '',
      category: duplicateSource.category,
      shortDescription: duplicateSource.shortDescription || '',
      description: duplicateSource.description || '',
      tagsText: (duplicateSource.tags || []).join(', '),
      images: galleryList.filter(Boolean),
      imageAlt: duplicateSource.imageAlt || '',
      availabilityStatus: duplicateSource.availabilityStatus || (duplicateSource.inStock ? 'available' : 'out_of_stock'),
      stockQuantity:
        typeof duplicateSource.stockQuantity === 'number' ? duplicateSource.stockQuantity : '',
      leadTimeDays: duplicateSource.leadTimeDays ?? 2,
      featured: duplicateSource.featured,
      showOnHomepage: duplicateSource.showOnHomepage ?? true,
      customizable: duplicateSource.customizable,
      customizationOptions: duplicateSource.customizationOptions || DEFAULT_CUSTOMIZATION,
      badge: duplicateSource.badge || '',
      occasions: duplicateSource.occasions || ['Birthday'],
    });
  }, [duplicateSource, autoId]);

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
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 6)) {
        if (!ALLOWED_TYPES.includes(file.type)) {
          throw new Error('Only JPG, JPEG, PNG, and WebP photographs are supported.');
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 5 MB limit.`);
        }
        const data = new FormData();
        data.append('image', file);
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: data,
        });
        const body = (await res.json()) as { url?: string; filename?: string; error?: string };
        if (!res.ok || !body.url) {
          throw new Error(body.error || 'Image upload failed.');
        }
        uploadedUrls.push(body.url);

        if (adminProfile) {
          void recordAdminAuditLog({
            actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
            action: 'MEDIA_UPLOADED',
            targetType: 'media',
            targetId: body.filename || body.url,
            summary: `Uploaded product image ${body.url}.`,
          });
        }
      }

      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploadedUrls].slice(0, 8),
      }));
      showToast(`Uploaded ${uploadedUrls.length} product photograph(s).`);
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

  const setAsPrimary = (url: string) => {
    setForm((prev) => ({
      ...prev,
      images: [url, ...prev.images.filter((u) => u !== url)],
    }));
  };

  const removeImage = (url: string) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((u) => u !== url),
    }));
  };

  const toggleOccasion = (occ: string) => {
    setForm((prev) => ({
      ...prev,
      occasions: prev.occasions.includes(occ)
        ? prev.occasions.filter((o) => o !== occ)
        : [...prev.occasions, occ],
    }));
  };

  const handleSubmit = async (publishNow: boolean) => {
    setError(null);
    if (form.name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(Number(form.price)) || Number(form.price) < 1) {
      setError('Selling price must be at least INR 1.');
      return;
    }
    const origNum = form.originalPrice !== '' ? Number(form.originalPrice) : undefined;
    const promoNum = form.promoPrice !== '' ? Number(form.promoPrice) : undefined;
    if (origNum !== undefined && origNum <= Number(form.price)) {
      setError('Original price must be higher than selling price to avoid misleading discounts.');
      return;
    }
    if (promoNum !== undefined && (promoNum < 1 || promoNum >= Number(form.price))) {
      setError('Promotional price must be between INR 1 and the selling price.');
      return;
    }
    if (form.shortDescription.trim().length < 5) {
      setError('Please enter a short description (minimum 5 characters).');
      return;
    }
    if (form.images.length === 0) {
      setError('Please upload or select at least one product photograph.');
      return;
    }

    setSavingMode(publishNow ? 'publish' : 'draft');
    try {
      const slug = form.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      const parsedTags = form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15);

      const inStock =
        form.availabilityStatus === 'available' || form.availabilityStatus === 'made_to_order';

      await saveProductAdmin({
        id: form.id,
        name: form.name.trim(),
        slug: slug || form.id.toLowerCase(),
        price: Math.round(Number(form.price)),
        pricePaise: Math.round(Number(form.price) * 100),
        ...(origNum ? { originalPrice: Math.round(origNum), originalPricePaise: Math.round(origNum * 100) } : {}),
        ...(promoNum ? { promoPrice: Math.round(promoNum), promoPricePaise: Math.round(promoNum * 100) } : {}),
        category: form.category,
        occasions: form.occasions.length > 0 ? form.occasions : ['Birthday'],
        ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim() || form.shortDescription.trim(),
        image: form.images[0],
        ...(form.imageAlt.trim() ? { imageAlt: form.imageAlt.trim() } : {}),
        gallery: form.images,
        published: publishNow,
        archived: false,
        featured: form.featured,
        showOnHomepage: form.showOnHomepage,
        inStock,
        availabilityStatus: form.availabilityStatus,
        ...(form.stockQuantity !== '' && Number.isFinite(Number(form.stockQuantity))
          ? { stockQuantity: Math.max(0, Math.round(Number(form.stockQuantity))) }
          : {}),
        badge: form.badge.trim() || undefined,
        customizable: form.customizable,
        ...(form.customizable ? { customizationOptions: form.customizationOptions } : {}),
        leadTimeDays: Math.max(0, Math.round(Number(form.leadTimeDays) || 2)),
        sortOrder: allProducts.length + 1,
      });

      showToast(
        publishNow
          ? `${form.name} (${form.id}) published live to the customer storefront!`
          : `${form.name} (${form.id}) saved as a draft.`
      );
      navigate('/admin/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingMode(null);
    }
  };

  const previewInStock =
    form.availabilityStatus === 'available' || form.availabilityStatus === 'made_to_order';

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.2em] text-[#C2185B] uppercase">
          Catalog Builder
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
          {duplicateSource ? `Duplicate ${duplicateSource.id}` : 'Add New Product'}
        </h1>
        <p className="mt-1 text-xs text-[#512D3B]/65">
          Create a new bouquet or gift. Published items appear immediately on the customer
          storefront.
        </p>
      </div>

      {!firestoreWriteReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#D4AF37]/50 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
          <p>
            <strong>Database Write Disabled:</strong>{' '}
            {firestoreStatusNote ||
              'Configure GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON on the server to save products to Cloud Firestore.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div className="space-y-6 rounded-[2rem] border border-[#D88CA0]/30 bg-white p-6 shadow-sm sm:p-8 xl:col-span-8">
          {/* 1. Basic Information */}
          <section className="space-y-4">
            <h2 className="border-b border-[#FCE4EC] pb-2 font-display text-base font-medium text-[#512D3B]">
              1. Basic Information
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#512D3B]">
                  Product Name *
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Velvet Rose & Ferrero Keepsake"
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm focus:border-[#C2185B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prod-id" className="block text-xs font-medium text-[#512D3B]">
                  Unique Product ID
                </label>
                <input
                  id="prod-id"
                  type="text"
                  readOnly
                  value={form.id}
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/30 bg-[#FFF4F8] px-3.5 py-2.5 text-sm font-semibold text-[#C2185B] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-category" className="block text-xs font-medium text-[#512D3B]">
                  Category *
                </label>
                <select
                  id="prod-category"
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
                <label htmlFor="prod-tags" className="block text-xs font-medium text-[#512D3B]">
                  Product Tags (comma-separated)
                </label>
                <input
                  id="prod-tags"
                  type="text"
                  value={form.tagsText}
                  onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                  placeholder="e.g., satin roses, ferrero, anniversary"
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-short" className="block text-xs font-medium text-[#512D3B]">
                Short Description *
              </label>
              <input
                id="prod-short"
                type="text"
                maxLength={240}
                value={form.shortDescription}
                onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                placeholder="One-line boutique summary shown on product cards"
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prod-desc" className="block text-xs font-medium text-[#512D3B]">
                Detailed Description
              </label>
              <textarea
                id="prod-desc"
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Materials, wrapping, chocolates, dimensions, and gifting notes…"
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm"
              />
            </div>
          </section>

          {/* 2. Pricing */}
          <section className="space-y-4">
            <h2 className="border-b border-[#FCE4EC] pb-2 font-display text-base font-medium text-[#512D3B]">
              2. Pricing (Stored as Integer Paise)
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="prod-price" className="block text-xs font-medium text-[#512D3B]">
                  Selling Price (INR ₹) *
                </label>
                <input
                  id="prod-price"
                  type="number"
                  min={1}
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
                />
                <p className="mt-1 text-[11px] text-[#512D3B]/60 tabular-nums">
                  DB value: {Math.max(0, Math.round((Number(form.price) || 0) * 100))} paise
                </p>
              </div>

              <div>
                <label htmlFor="prod-orig-price" className="block text-xs font-medium text-[#512D3B]">
                  Optional Original Price (INR ₹)
                </label>
                <input
                  id="prod-orig-price"
                  type="number"
                  min={1}
                  value={form.originalPrice}
                  onChange={(e) => setForm({ ...form, originalPrice: e.target.value })}
                  placeholder="Optional"
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="prod-promo-price" className="block text-xs font-medium text-[#512D3B]">
                  Optional Promotional Price (INR ₹)
                </label>
                <input
                  id="prod-promo-price"
                  type="number"
                  min={1}
                  value={form.promoPrice}
                  onChange={(e) => setForm({ ...form, promoPrice: e.target.value })}
                  placeholder="Optional"
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* 3. Product Media */}
          <section className="space-y-4">
            <h2 className="border-b border-[#FCE4EC] pb-2 font-display text-base font-medium text-[#512D3B]">
              3. Product Media (JPG, JPEG, PNG, WebP)
            </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => void handleDrop(e)}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? 'border-[#C2185B] bg-[#FCE4EC]/40'
                  : 'border-[#D88CA0]/50 bg-[#FFF9FB]'
              }`}
            >
              <p className="text-xs font-medium text-[#512D3B]">
                Drag & drop product photographs here, or use the buttons below
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#C2185B] px-4 py-2 text-xs font-medium text-white hover:bg-[#a6144d]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading…' : 'Upload Photos'}</span>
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
                  className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/50 bg-white px-4 py-2 text-xs font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Choose from Media Library</span>
                </button>
              </div>
            </div>

            {form.images.length > 0 && (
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
                      alt={form.imageAlt || `Product preview ${idx + 1}`}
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
                          onClick={() => setAsPrimary(url)}
                          className="font-medium text-[#C2185B] hover:underline"
                        >
                          Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(url)}
                        aria-label="Remove image"
                        className="rounded p-1 text-[#512D3B]/60 hover:text-[#C2185B]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label htmlFor="prod-alt" className="block text-xs font-medium text-[#512D3B]">
                Image Alternative Text (Accessibility & SEO)
              </label>
              <input
                id="prod-alt"
                type="text"
                maxLength={200}
                value={form.imageAlt}
                onChange={(e) => setForm({ ...form, imageAlt: e.target.value })}
                placeholder="e.g., Handcrafted crimson satin rose bouquet wrapped in ivory paper"
                className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>
          </section>

          {/* 4. Availability */}
          <section className="space-y-4">
            <h2 className="border-b border-[#FCE4EC] pb-2 font-display text-base font-medium text-[#512D3B]">
              4. Availability & Crafting Lead Time
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="prod-avail" className="block text-xs font-medium text-[#512D3B]">
                  Availability Status *
                </label>
                <select
                  id="prod-avail"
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
                <label htmlFor="prod-stock" className="block text-xs font-medium text-[#512D3B]">
                  Optional Inventory Quantity
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min={0}
                  value={form.stockQuantity}
                  onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                  placeholder="Leave blank if made-to-order"
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="prod-lead" className="block text-xs font-medium text-[#512D3B]">
                  Crafting Lead Time (Days)
                </label>
                <input
                  id="prod-lead"
                  type="number"
                  min={0}
                  max={60}
                  value={form.leadTimeDays}
                  onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
                  className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* 5. Customization */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#FCE4EC] pb-2">
              <h2 className="font-display text-base font-medium text-[#512D3B]">
                5. Customization Options
              </h2>
              <label className="flex items-center gap-2 text-xs font-medium text-[#512D3B]">
                <input
                  type="checkbox"
                  checked={form.customizable}
                  onChange={(e) => setForm({ ...form, customizable: e.target.checked })}
                  className="accent-[#C2185B]"
                />
                <span>Enable Personalization</span>
              </label>
            </div>

            {form.customizable && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  { key: 'giftMessage', label: 'Gift message' },
                  { key: 'recipientName', label: 'Recipient name' },
                  { key: 'wrappingColor', label: 'Wrapping colour' },
                  { key: 'chocolatePreferences', label: 'Chocolate preferences' },
                  { key: 'referencePhoto', label: 'Customer reference photo' },
                  { key: 'specialInstructions', label: 'Special instructions' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2 rounded-xl border border-[#FCE4EC] bg-[#FFF9FB] px-3 py-2 text-xs text-[#512D3B]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(
                        form.customizationOptions[opt.key as keyof ProductCustomizationOptions]
                      )}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          customizationOptions: {
                            ...form.customizationOptions,
                            [opt.key]: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#C2185B]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            )}
          </section>

          {/* 6. Visibility & Occasions */}
          <section className="space-y-4">
            <h2 className="border-b border-[#FCE4EC] pb-2 font-display text-base font-medium text-[#512D3B]">
              6. Visibility & Collections
            </h2>

            <div className="flex flex-wrap gap-5 text-xs text-[#512D3B]">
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
            </div>

            <div>
              <label htmlFor="prod-badge" className="block text-xs font-medium text-[#512D3B]">
                Optional Ribbon Badge
              </label>
              <input
                id="prod-badge"
                type="text"
                maxLength={40}
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                placeholder="e.g., Bestseller, New Arrival"
                className="mt-1.5 w-full max-w-xs rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] px-3.5 py-2 text-xs"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#512D3B]">Occasion / Collection Tags</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {OCCASION_OPTIONS.map((occ) => {
                  const selected = form.occasions.includes(occ);
                  return (
                    <button
                      key={occ}
                      type="button"
                      onClick={() => toggleOccasion(occ)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                        selected
                          ? 'border-[#C2185B] bg-[#FCE4EC] font-medium text-[#C2185B]'
                          : 'border-[#D88CA0]/40 bg-[#FFF9FB] text-[#512D3B]/75'
                      }`}
                    >
                      {occ}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {error && (
            <div role="alert" className="rounded-xl bg-[#FCE4EC] px-4 py-3 text-xs text-[#C2185B]">
              {error}
            </div>
          )}

          {/* Three Mandatory Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#FCE4EC] pt-5">
            <button
              type="button"
              onClick={() => navigate('/admin/products')}
              className="rounded-full border border-[#D88CA0]/50 px-5 py-2.5 text-xs font-medium text-[#512D3B] hover:border-[#C2185B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingMode !== null || !firestoreWriteReady}
              onClick={() => void handleSubmit(false)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#512D3B] px-5 py-2.5 text-xs font-medium text-[#512D3B] hover:bg-[#FFF4F8] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingMode === 'draft' ? 'Saving Draft…' : 'Save Draft'}</span>
            </button>
            <button
              type="button"
              disabled={savingMode !== null || !firestoreWriteReady}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-6 py-2.5 text-xs font-medium text-white shadow-sm hover:bg-[#a6144d] disabled:opacity-50"
            >
              <Star className="h-3.5 w-3.5" />
              <span>{savingMode === 'publish' ? 'Publishing…' : 'Publish Product'}</span>
            </button>
          </div>
        </div>

        {/* Live Product Preview Panel */}
        <div className="xl:col-span-4">
          <ProductLivePreview
            product={{
              id: form.id,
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
              published: true,
            }}
          />
        </div>
      </div>

      {/* Media Library Picker Modal */}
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

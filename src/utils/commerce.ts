import {
  CartItem,
  CartPersonalization,
  Product,
  ProductFilterOptions,
  ShopCollectionDefinition,
  StoreSettingsRecord,
} from '../types/store';
import { SHOP_COLLECTIONS } from '../data/catalog';

export const PHOTO_PERSONALIZABLE_PRODUCT_IDS = new Set(['BQ017', 'BQ021', 'BQ022']);

export function isPhotoPersonalizableProduct(product: Pick<Product, 'id'>): boolean {
  return PHOTO_PERSONALIZABLE_PRODUCT_IDS.has(product.id.toUpperCase());
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  amountToFreeShipping: number;
}

export function calculateCartTotals(
  items: CartItem[],
  settings: Pick<StoreSettingsRecord, 'shippingFee' | 'freeShippingThreshold'>
): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.price) * Math.max(0, Math.floor(item.quantity)),
    0
  );
  if (subtotal === 0) {
    return {
      itemCount: 0,
      subtotal: 0,
      shippingFee: 0,
      totalAmount: 0,
      amountToFreeShipping: settings.freeShippingThreshold,
    };
  }
  const isFreeShippingOnly =
    items.length > 0 &&
    items.every((item) => item.freeShippingOverride || item.productId === 'TBS-TEST-001');
  const qualifiesFree = isFreeShippingOnly || subtotal >= settings.freeShippingThreshold;
  const shippingFee = qualifiesFree ? 0 : settings.shippingFee;
  const amountToFreeShipping = qualifiesFree ? 0 : Math.max(0, settings.freeShippingThreshold - subtotal);
  return {
    itemCount,
    subtotal,
    shippingFee,
    totalAmount: subtotal + shippingFee,
    amountToFreeShipping,
  };
}

export function sanitizeCartPersonalization(
  input?: CartPersonalization
): CartPersonalization | undefined {
  if (!input) return undefined;
  const cleaned: CartPersonalization = {};
  if (input.recipientName?.trim()) cleaned.recipientName = sanitizeText(input.recipientName, 80);
  if (input.giftMessage?.trim()) cleaned.giftMessage = sanitizeText(input.giftMessage, 240);
  if (input.specialInstructions?.trim()) {
    cleaned.specialInstructions = sanitizeText(input.specialInstructions, 240);
  }
  if (input.wrappingColor?.trim() && input.wrappingColor.trim() !== 'Studio Signature Wrap') {
    cleaned.wrappingColor = sanitizeText(input.wrappingColor, 60);
  }
  if (input.preferredDeliveryDate?.trim()) {
    cleaned.preferredDeliveryDate = sanitizeText(input.preferredDeliveryDate, 20);
  }
  if (input.photoUploadDeferred) {
    cleaned.photoUploadDeferred = true;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function formatPersonalizationSummary(
  personalization?: CartPersonalization,
  customNote?: string
): string {
  const parts: string[] = [];
  if (personalization?.recipientName) parts.push(`For: ${personalization.recipientName}`);
  if (personalization?.wrappingColor) parts.push(`Wrap: ${personalization.wrappingColor}`);
  if (personalization?.preferredDeliveryDate) {
    parts.push(`Preferred date: ${personalization.preferredDeliveryDate}`);
  }
  if (personalization?.giftMessage) parts.push(`Message: ${personalization.giftMessage}`);
  if (personalization?.specialInstructions) {
    parts.push(`Instructions: ${personalization.specialInstructions}`);
  }
  if (personalization?.photoUploadDeferred) {
    parts.push('Photo selection deferred (upload pending studio integration)');
  }
  const structured = parts.join(' | ');
  if (structured && customNote?.trim() && customNote.trim() !== structured) {
    return `${structured} | ${sanitizeText(customNote, 180)}`;
  }
  if (structured) return sanitizeText(structured, 200);
  if (customNote?.trim()) return sanitizeText(customNote, 200);
  return '';
}

export function buildCartLineItemId(
  productId: string,
  personalization?: CartPersonalization,
  customNote?: string
): string {
  const cleanP = sanitizeCartPersonalization(personalization);
  const cleanNote = customNote?.trim() ? sanitizeText(customNote, 200) : '';
  if (!cleanP && !cleanNote) return productId;
  const sig = JSON.stringify({
    r: cleanP?.recipientName || '',
    m: cleanP?.giftMessage || '',
    s: cleanP?.specialInstructions || '',
    w: cleanP?.wrappingColor || '',
    d: cleanP?.preferredDeliveryDate || '',
    p: Boolean(cleanP?.photoUploadDeferred),
    n: cleanNote,
  });
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i++) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${productId}__${(hash >>> 0).toString(36)}`;
}

export function normalizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const result: CartItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<CartItem>;
    if (!item.productId || typeof item.productId !== 'string') continue;
    if (!item.name || typeof item.name !== 'string') continue;
    const price = Number(item.price);
    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(qty) || qty <= 0) continue;
    const personalization = sanitizeCartPersonalization(item.personalization);
    const customNote =
      typeof item.customNote === 'string' && item.customNote.trim()
        ? sanitizeText(item.customNote, 200)
        : undefined;
    const lineItemId =
      typeof item.lineItemId === 'string' && item.lineItemId.trim()
        ? item.lineItemId.trim()
        : buildCartLineItemId(item.productId, personalization, customNote);
    result.push({
      lineItemId,
      productId: item.productId,
      name: item.name,
      price,
      image: typeof item.image === 'string' ? item.image : '',
      quantity: Math.min(20, Math.max(1, qty)),
      ...(customNote ? { customNote } : {}),
      ...(personalization ? { personalization } : {}),
    });
  }
  return result;
}

export interface CustomBouquetOption {
  id: string;
  label: string;
  price: number;
}

export const CUSTOM_BASE_STYLES: CustomBouquetOption[] = [
  { id: 'forever-floral', label: 'Forever Velvet & Satin Florals', price: 349 },
  { id: 'chocolate-luxe', label: 'Artisanal Chocolate Bouquet', price: 399 },
  { id: 'memory-polaroid', label: 'Polaroid Memories Arrangement', price: 449 },
  { id: 'combo-keepsake', label: 'Chocolate + Forever Flowers Duet', price: 549 },
  { id: 'surprise-box', label: 'Luxury Explosion Surprise Box', price: 999 },
];

export const CUSTOM_ADDONS: CustomBouquetOption[] = [
  { id: 'polaroids-5', label: '5 Matte Polaroid Photo Prints', price: 149 },
  { id: 'vintage-letter', label: 'Vintage Handwritten Gift Letter', price: 149 },
  { id: 'plush-teddy', label: 'Mini Blush Plush Teddy', price: 249 },
  { id: 'silk-bars', label: '2 Cadbury Dairy Milk Silk Bars', price: 220 },
  { id: 'kinder-trio', label: '3 Kinder Joy Treats', price: 165 },
  { id: 'gold-topper', label: 'Gold Acrylic Occasion Topper', price: 99 },
  { id: 'fairy-lights', label: 'Warm Micro Fairy Lights', price: 89 },
  { id: 'evil-eye', label: 'Hand-Crochet Evil Eye Charm', price: 129 },
];

export function calculateCustomBouquetEstimate(baseStyleId: string, selectedAddonIds: string[]): number {
  const base = CUSTOM_BASE_STYLES.find((b) => b.id === baseStyleId)?.price ?? 349;
  const uniqueAddons = Array.from(new Set(selectedAddonIds));
  const addonSum = uniqueAddons.reduce((sum, id) => {
    const found = CUSTOM_ADDONS.find((a) => a.id === id);
    return sum + (found ? found.price : 0);
  }, 0);
  return base + addonSum;
}

export function generateOrderCode(prefix: 'TBS' | 'REQ' = 'TBS', now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}

export function getCollectionsForProduct(product: Product): ShopCollectionDefinition[] {
  return SHOP_COLLECTIONS.filter((col) => {
    if (col.productIds.includes(product.id)) return true;
    // Dynamically include future admin-created products matching primary category or keywords
    if (col.id === 'chocolate-bouquets' && product.category === 'Chocolate Bouquets') return true;
    if (col.id === 'handmade-flowers' && product.category === 'Forever Flowers') return true;
    if (col.id === 'personalized-gifts' && product.category === 'Personalized Gifts') return true;
    if (col.id === 'chocolate-hampers' && product.category === 'Luxury Hampers') {
      return /chocolate|hamper|box/i.test(product.name);
    }
    return false;
  });
}

export function matchesCollectionFilter(product: Product, collectionFilter: string): boolean {
  const target = collectionFilter.trim().toLowerCase();
  if (!target || target === 'all') return true;
  if (product.category.toLowerCase() === target) return true;
  const matched = SHOP_COLLECTIONS.find(
    (c) => c.id.toLowerCase() === target || c.name.toLowerCase() === target
  );
  if (!matched) return false;
  return getCollectionsForProduct(product).some((c) => c.id === matched.id);
}

export function filterAndSortProducts(products: Product[], options: ProductFilterOptions): Product[] {
  const query = (options.search || '').trim().toLowerCase();
  const collectionOrCat =
    options.collection && options.collection !== 'All'
      ? options.collection
      : options.category && options.category !== 'All'
        ? options.category
        : undefined;

  const filtered = products.filter((p) => {
    if (!options.includeUnpublished && !p.published) return false;
    if (options.inStockOnly && !p.inStock) return false;
    if (collectionOrCat && !matchesCollectionFilter(p, collectionOrCat)) return false;
    if (options.occasion && options.occasion !== 'All' && !p.occasions.includes(options.occasion)) {
      return false;
    }
    if (typeof options.minPrice === 'number' && options.minPrice > 0 && p.price < options.minPrice) {
      return false;
    }
    if (typeof options.maxPrice === 'number' && options.maxPrice > 0 && p.price > options.maxPrice) {
      return false;
    }
    if (query) {
      const colNames = getCollectionsForProduct(p)
        .map((c) => c.name)
        .join(' ');
      const hay = `${p.id} ${p.name} ${p.category} ${colNames} ${p.shortDescription} ${p.occasions.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  switch (options.sortBy) {
    case 'price-asc':
      sorted.sort((a, b) => a.price - b.price || a.sortOrder - b.sortOrder);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.price - a.price || a.sortOrder - b.sortOrder);
      break;
    case 'name-asc':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'featured':
    default:
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder);
      break;
  }
  return sorted;
}

export interface CheckoutFormInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  giftNote?: string;
}

export function validateCheckoutForm(input: CheckoutFormInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.customerName || input.customerName.trim().length < 2) {
    errors.customerName = 'Please enter the recipient or buyer full name.';
  }
  if (!input.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail.trim())) {
    errors.customerEmail = 'Please enter a valid email address for order updates.';
  }
  const cleanPhone = (input.customerPhone || '').replace(/[\s\-+]/g, '');
  if (cleanPhone.length < 10 || cleanPhone.length > 13 || !/^\d+$/.test(cleanPhone)) {
    errors.customerPhone = 'Please enter a valid 10-digit Indian phone number.';
  }
  if (!input.shippingAddress || input.shippingAddress.trim().length < 6) {
    errors.shippingAddress = 'Please enter the complete street and landmark address.';
  }
  if (!input.city || input.city.trim().length < 2) {
    errors.city = 'City is required.';
  }
  if (!input.state || input.state.trim().length < 2) {
    errors.state = 'State is required.';
  }
  if (!input.pincode || !/^\d{6}$/.test(input.pincode.trim())) {
    errors.pincode = 'Please enter a valid 6-digit Indian PIN code.';
  }
  return errors;
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLength);
}

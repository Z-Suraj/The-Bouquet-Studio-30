import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  CartItem,
  CartPersonalization,
  CategoryRecord,
  ContactMessageRecord,
  CustomBouquetRequest,
  OrderRecord,
  OrderTrackingRecord,
  PaymentMethod,
  Product,
  StoreSettingsRecord,
} from '../types/store';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_PRODUCTS,
} from '../data/catalog';
import { db, handleFirestoreError, isFirebaseConfigured, OperationType } from '../lib/firebase';
import {
  buildCartLineItemId,
  calculateCartTotals,
  CartTotals,
  formatPersonalizationSummary,
  generateOrderCode,
  normalizeCartItems,
  sanitizeCartPersonalization,
  sanitizeText,
} from '../utils/commerce';
import { useAuth } from './AuthContext';
import { recordAdminAuditLog } from '../utils/auditLog';
import { sanitizeCmsPlainText } from '../utils/adminAuth';

const CART_STORAGE_KEY = 'tbs30_cart_v1';
const WISHLIST_STORAGE_KEY = 'tbs30_wishlist_v1';
const LOCAL_ORDERS_KEY = 'tbs30_recent_orders_v1';

interface StoreContextValue {
  products: Product[];
  allProducts: Product[];
  categories: CategoryRecord[];
  settings: StoreSettingsRecord;
  catalogLoading: boolean;
  dbConnected: boolean;
  firestoreWriteReady: boolean;
  firestoreStatusNote: string | null;
  cart: CartItem[];
  cartTotals: CartTotals;
  cartPulse: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  quickViewProduct: Product | null;
  setQuickViewProduct: (product: Product | null) => void;
  wishlist: string[];
  addToCart: (
    product: Product,
    quantity?: number,
    customNote?: string,
    personalization?: CartPersonalization
  ) => void;
  updateCartQuantity: (lineItemIdOrProductId: string, quantity: number) => void;
  updateCartItemPersonalization: (
    lineItemIdOrProductId: string,
    personalization?: CartPersonalization,
    customNote?: string
  ) => void;
  removeFromCart: (lineItemIdOrProductId: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  placeOrder: (input: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    shippingAddress: string;
    city: string;
    state: string;
    pincode: string;
    giftNote?: string;
    paymentMethod: PaymentMethod;
  }) => Promise<OrderRecord>;
  lookupOrderTracking: (orderNumber: string) => Promise<OrderTrackingRecord | null>;
  submitCustomBouquetRequest: (input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    occasion: string;
    baseStyle: string;
    wrapPalette: string;
    ribbonColor?: string;
    addons: string[];
    personalMessage?: string;
    estimatedBudget: number;
    preferredDate?: string;
  }) => Promise<CustomBouquetRequest>;
  submitContactMessage: (input: {
    name: string;
    email: string;
    phone?: string;
    subject?: string;
    message: string;
  }) => Promise<void>;
  // Admin catalog operations (enforced by Firestore rules)
  seedInitialCatalogToFirestore: () => Promise<number>;
  saveProductAdmin: (product: Product) => Promise<void>;
  deleteProductAdmin: (productId: string) => Promise<void>;
  saveCategoryAdmin: (category: CategoryRecord) => Promise<void>;
  saveStoreSettingsAdmin: (settings: StoreSettingsRecord & { reauthPassword?: string }) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, adminVerifiedOnServer, adminProfile, getAdminHeaders } = useAuth();
  const [firestoreProducts, setFirestoreProducts] = useState<Product[] | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>(INITIAL_CATEGORIES);
  const [settings, setSettings] = useState<StoreSettingsRecord>(DEFAULT_STORE_SETTINGS);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [dbConnected, setDbConnected] = useState(isFirebaseConfigured);
  const [firestoreWriteReady, setFirestoreWriteReady] = useState(false);
  const [firestoreStatusNote, setFirestoreStatusNote] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() =>
    normalizeCartItems(readLocalJson<unknown>(CART_STORAGE_KEY, []))
  );
  const [wishlist, setWishlist] = useState<string[]>(() => {
    const raw = readLocalJson<unknown>(WISHLIST_STORAGE_KEY, []);
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  });
  const [cartPulse, setCartPulse] = useState(0);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // Ignore storage quota issues
    }
  }, [wishlist]);

  // Load public storefront config (WhatsApp, tax, delivery, UPI readiness) from server
  useEffect(() => {
    fetch('/api/store/public-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: Partial<StoreSettingsRecord> | null) => {
        if (cfg) {
          setSettings((prev) => ({ ...prev, ...cfg }));
        }
      })
      .catch(() => {});
  }, []);

  // Load published products from server Firestore endpoint for public storefront
  useEffect(() => {
    if (isAdmin && adminVerifiedOnServer) return;
    let cancelled = false;
    fetch('/api/store/products', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { products?: Product[] } | null) => {
        if (!cancelled && data?.products && data.products.length > 0) {
          setFirestoreProducts(data.products);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin, adminVerifiedOnServer]);

  // Check server-side Firestore write readiness and load full admin catalog (including drafts/archived)
  useEffect(() => {
    if (!isAdmin || !adminVerifiedOnServer) {
      setFirestoreWriteReady(false);
      setFirestoreStatusNote(null);
      return;
    }

    if (user) {
      setFirestoreWriteReady(true);
      setFirestoreStatusNote('Cloud Firestore client session active.');
    }

    let cancelled = false;
    fetch('/api/admin/status', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { firestoreWriteReady?: boolean; firestoreNote?: string } | null) => {
        if (cancelled || !data) return;
        if (!user) {
          setFirestoreWriteReady(Boolean(data.firestoreWriteReady));
          setFirestoreStatusNote(data.firestoreNote || null);
        }
        fetch('/api/admin/products', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((prodData: { products?: Product[] } | null) => {
            if (!cancelled && prodData?.products && prodData.products.length > 0) {
              setFirestoreProducts(prodData.products);
            }
          })
          .catch(() => {});
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isAdmin, adminVerifiedOnServer, user]);

  // Live Firestore catalog subscription (published products for storefront, all products for verified admin)
  useEffect(() => {
    if (!db || !isFirebaseConfigured) return;

    setCatalogLoading(true);
    const productsRef = collection(db, 'products');
    const q = isAdmin ? query(productsRef) : query(productsRef, where('published', '==', true));

    const unsubProducts = onSnapshot(
      q,
      (snapshot) => {
        setDbConnected(true);
        if (snapshot.empty) {
          setFirestoreProducts(null);
        } else {
          const list = snapshot.docs
            .map((d) => d.data() as Product)
            .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
          setFirestoreProducts(list);
        }
        setCatalogLoading(false);
      },
      (err) => {
        setCatalogLoading(false);
        console.warn('Firestore products listener fallback active:', err.message);
      }
    );

    const catQ = isAdmin
      ? query(collection(db, 'categories'))
      : query(collection(db, 'categories'), where('active', '==', true));

    const unsubCategories = onSnapshot(
      catQ,
      (snapshot) => {
        if (!snapshot.empty) {
          const cats = snapshot.docs
            .map((d) => d.data() as CategoryRecord)
            .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
          setCategories(cats);
        }
      },
      () => {
        // Keep initial categories on read fallback
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'storeSettings', 'public'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as StoreSettingsRecord);
        }
      },
      () => {
        // Keep default settings
      }
    );

    return () => {
      unsubProducts();
      unsubCategories();
      unsubSettings();
    };
  }, [isAdmin]);

  // Merge Firestore live products over initial 22-product catalog so storefront always shows the full verified catalog
  const allProducts = useMemo(() => {
    if (!firestoreProducts || firestoreProducts.length === 0) {
      return INITIAL_PRODUCTS;
    }
    const byId = new Map<string, Product>();
    for (const base of INITIAL_PRODUCTS) {
      byId.set(base.id, base);
    }
    for (const live of firestoreProducts) {
      byId.set(live.id, live);
    }
    return Array.from(byId.values()).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }, [firestoreProducts]);

  const products = useMemo(
    () => allProducts.filter((p) => p.published && !p.archived && !p.isPrivateTest),
    [allProducts]
  );

  const cartTotals = useMemo(() => calculateCartTotals(cart, settings), [cart, settings]);

  const addToCart = useCallback(
    (
      product: Product,
      quantity = 1,
      customNote?: string,
      personalization?: CartPersonalization
    ) => {
      if (!product.inStock) {
        showToast(`${product.name} is currently out of stock.`);
        return;
      }
      const cleanPersonalization = sanitizeCartPersonalization(personalization);
      const cleanCustomNote = customNote?.trim() ? sanitizeText(customNote, 200) : undefined;
      const lineItemId = buildCartLineItemId(product.id, cleanPersonalization, cleanCustomNote);
      const safeQty = Math.min(20, Math.max(1, Math.floor(quantity)));

      setCart((prev) => {
        const idx = prev.findIndex((i) => (i.lineItemId || i.productId) === lineItemId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            lineItemId,
            quantity: Math.min(20, next[idx].quantity + safeQty),
          };
          return next;
        }
        return [
          ...prev,
          {
            lineItemId,
            productId: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity: safeQty,
            ...(product.freeShippingOverride ? { freeShippingOverride: true } : {}),
            ...(cleanCustomNote ? { customNote: cleanCustomNote } : {}),
            ...(cleanPersonalization ? { personalization: cleanPersonalization } : {}),
          },
        ];
      });
      setCartPulse((p) => p + 1);
      showToast(`Added "${product.name}" to your shopping bag`);
    },
    [showToast]
  );

  const updateCartQuantity = useCallback((lineItemIdOrProductId: string, quantity: number) => {
    const safeQty = Math.floor(quantity);
    if (safeQty <= 0) {
      setCart((prev) =>
        prev.filter((item) => (item.lineItemId || item.productId) !== lineItemIdOrProductId)
      );
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        (item.lineItemId || item.productId) === lineItemIdOrProductId
          ? { ...item, quantity: Math.min(20, safeQty) }
          : item
      )
    );
  }, []);

  const updateCartItemPersonalization = useCallback(
    (
      lineItemIdOrProductId: string,
      nextPersonalization?: CartPersonalization,
      nextCustomNote?: string
    ) => {
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) => (item.lineItemId || item.productId) === lineItemIdOrProductId
        );
        if (idx < 0) return prev;
        const current = prev[idx];
        const cleanPersonalization = sanitizeCartPersonalization(nextPersonalization);
        const cleanCustomNote =
          nextCustomNote !== undefined
            ? nextCustomNote.trim()
              ? sanitizeText(nextCustomNote, 200)
              : undefined
            : current.customNote;
        const nextLineItemId = buildCartLineItemId(
          current.productId,
          cleanPersonalization,
          cleanCustomNote
        );

        const existingMatchIdx = prev.findIndex(
          (item, i) => i !== idx && (item.lineItemId || item.productId) === nextLineItemId
        );

        if (existingMatchIdx >= 0) {
          const merged = [...prev];
          merged[existingMatchIdx] = {
            ...merged[existingMatchIdx],
            lineItemId: nextLineItemId,
            quantity: Math.min(20, merged[existingMatchIdx].quantity + current.quantity),
          };
          merged.splice(idx, 1);
          return merged;
        }

        const updated: CartItem = {
          lineItemId: nextLineItemId,
          productId: current.productId,
          name: current.name,
          price: current.price,
          image: current.image,
          quantity: current.quantity,
          ...(cleanCustomNote ? { customNote: cleanCustomNote } : {}),
          ...(cleanPersonalization ? { personalization: cleanPersonalization } : {}),
        };
        const next = [...prev];
        next[idx] = updated;
        return next;
      });
    },
    []
  );

  const removeFromCart = useCallback((lineItemIdOrProductId: string) => {
    setCart((prev) =>
      prev.filter((item) => (item.lineItemId || item.productId) !== lineItemIdOrProductId)
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast('Removed from your wishlist');
          return prev.filter((id) => id !== productId);
        }
        showToast('Saved to your wishlist');
        return [...prev, productId];
      });
    },
    [showToast]
  );

  const isWishlisted = useCallback((productId: string) => wishlist.includes(productId), [wishlist]);

  const placeOrder: StoreContextValue['placeOrder'] = useCallback(
    async (input) => {
      const orderNumber = generateOrderCode('TBS');
      const totals = calculateCartTotals(cart, settings);
      if (cart.length === 0 || totals.totalAmount <= 0) {
        throw new Error('Your shopping bag is empty.');
      }

      const paymentStatus =
        input.paymentMethod === 'Cash on Delivery' ? 'Awaiting Payment' : 'Pending Verification';

      const orderDoc: OrderRecord = {
        orderNumber,
        ...(user?.uid ? { customerUid: user.uid } : {}),
        customerName: sanitizeText(input.customerName, 120),
        customerEmail: sanitizeText(input.customerEmail, 160),
        customerPhone: sanitizeText(input.customerPhone, 20),
        shippingAddress: sanitizeText(input.shippingAddress, 400),
        city: sanitizeText(input.city, 80),
        state: sanitizeText(input.state, 80),
        pincode: sanitizeText(input.pincode, 10),
        ...(input.giftNote?.trim() ? { giftNote: sanitizeText(input.giftNote, 500) } : {}),
        items: cart.map((i) => {
          const serializedNote = formatPersonalizationSummary(i.personalization, i.customNote);
          return {
            productId: i.productId,
            name: sanitizeText(i.name, 140),
            price: i.price,
            image: i.image,
            quantity: i.quantity,
            ...(serializedNote ? { customNote: serializedNote } : {}),
          };
        }),
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        totalAmount: totals.totalAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        status: 'Order Received',
        trackingNote:
          'Your order has been received by The Bouquet Studio 30. Payment verification and studio crafting schedule will follow shortly.',
      };

      const trackingDoc: OrderTrackingRecord = {
        orderNumber,
        status: 'Order Received',
        paymentStatus,
        itemCount: totals.itemCount,
        totalAmount: totals.totalAmount,
        city: orderDoc.city,
        trackingNote: orderDoc.trackingNote,
      };

      if (db && isFirebaseConfigured) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'orders', orderNumber), {
            ...orderDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'orderTracking', orderNumber), {
            ...trackingDoc,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `orders/${orderNumber}`);
        }
      }

      // Store non-sensitive summary locally for immediate order confirmation & recent tracking lookup
      try {
        const recent = readLocalJson<OrderTrackingRecord[]>(LOCAL_ORDERS_KEY, []);
        localStorage.setItem(
          LOCAL_ORDERS_KEY,
          JSON.stringify([{ ...trackingDoc, updatedAt: new Date().toISOString() }, ...recent].slice(0, 10))
        );
      } catch {
        // ignore
      }

      setCart([]);
      return { ...orderDoc, createdAt: new Date().toISOString() };
    },
    [cart, settings, user]
  );

  const lookupOrderTracking = useCallback(
    async (rawOrderNumber: string): Promise<OrderTrackingRecord | null> => {
      const code = rawOrderNumber.trim().toUpperCase();
      if (!/^[A-Z0-9-]+$/.test(code) || code.length < 5) {
        return null;
      }

      if (db && isFirebaseConfigured) {
        try {
          const snap = await getDoc(doc(db, 'orderTracking', code));
          if (snap.exists()) {
            return snap.data() as OrderTrackingRecord;
          }
        } catch (err) {
          console.warn('Order tracking lookup notice:', err);
        }
      }

      const recent = readLocalJson<OrderTrackingRecord[]>(LOCAL_ORDERS_KEY, []);
      return recent.find((o) => o.orderNumber.toUpperCase() === code) ?? null;
    },
    []
  );

  const submitCustomBouquetRequest: StoreContextValue['submitCustomBouquetRequest'] = useCallback(
    async (input) => {
      const requestCode = generateOrderCode('REQ');
      const payload: CustomBouquetRequest = {
        requestCode,
        ...(user?.uid ? { customerUid: user.uid } : {}),
        customerName: sanitizeText(input.customerName, 120),
        customerPhone: sanitizeText(input.customerPhone, 20),
        ...(input.customerEmail?.trim() ? { customerEmail: sanitizeText(input.customerEmail, 160) } : {}),
        occasion: sanitizeText(input.occasion, 80),
        baseStyle: sanitizeText(input.baseStyle, 80),
        wrapPalette: sanitizeText(input.wrapPalette, 80),
        ...(input.ribbonColor ? { ribbonColor: sanitizeText(input.ribbonColor, 80) } : {}),
        addons: input.addons.slice(0, 15).map((a) => sanitizeText(a, 80)),
        ...(input.personalMessage?.trim() ? { personalMessage: sanitizeText(input.personalMessage, 500) } : {}),
        estimatedBudget: Math.max(149, Math.min(200000, Math.round(input.estimatedBudget))),
        ...(input.preferredDate ? { preferredDate: sanitizeText(input.preferredDate, 32) } : {}),
        status: 'New Inquiry',
      };

      if (db && isFirebaseConfigured) {
        try {
          await setDoc(doc(db, 'customRequests', requestCode), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `customRequests/${requestCode}`);
        }
      }

      return { ...payload, createdAt: new Date().toISOString() };
    },
    [user]
  );

  const submitContactMessage: StoreContextValue['submitContactMessage'] = useCallback(async (input) => {
    const id = `MSG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const payload: ContactMessageRecord = {
      name: sanitizeText(input.name, 120),
      email: sanitizeText(input.email, 160),
      ...(input.phone?.trim() ? { phone: sanitizeText(input.phone, 20) } : {}),
      ...(input.subject?.trim() ? { subject: sanitizeText(input.subject, 120) } : {}),
      message: sanitizeText(input.message, 1500),
      status: 'Unread',
    };
    if (db && isFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'contactMessages', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `contactMessages/${id}`);
      }
    }
  }, []);

  const seedInitialCatalogToFirestore = useCallback(async (): Promise<number> => {
    if (!db || !isFirebaseConfigured) {
      throw new Error('Firebase Firestore is not configured.');
    }
    try {
      const batch = writeBatch(db);
      for (const product of INITIAL_PRODUCTS) {
        batch.set(doc(db, 'products', product.id), {
          ...product,
          updatedAt: new Date().toISOString(),
        });
      }
      for (const category of INITIAL_CATEGORIES) {
        batch.set(doc(db, 'categories', category.id), category);
      }
      batch.set(doc(db, 'storeSettings', 'public'), {
        ...DEFAULT_STORE_SETTINGS,
        updatedAt: new Date().toISOString(),
      });
      await batch.commit();
      return INITIAL_PRODUCTS.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, []);

  const saveProductAdmin = useCallback(
    async (product: Product) => {
      const previous = allProducts.find((p) => p.id === product.id);
      const cleanGallery = (product.gallery || [])
        .map((u) => sanitizeText(u, 500))
        .filter(Boolean)
        .slice(0, 10);
      const cleanTags = (product.tags || [])
        .map((t) => sanitizeText(t, 40))
        .filter(Boolean)
        .slice(0, 15);

      const cleanPrice = Math.max(1, Math.round(product.price));
      const clean: Product = {
        id: sanitizeText(product.id, 32),
        name: sanitizeText(product.name, 140),
        slug: sanitizeText(
          product.slug ||
            product.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, ''),
          160
        ),
        price: cleanPrice,
        pricePaise: Math.round(cleanPrice * 100),
        ...(product.originalPrice && product.originalPrice > cleanPrice
          ? {
              originalPrice: Math.round(product.originalPrice),
              originalPricePaise: Math.round(product.originalPrice * 100),
            }
          : {}),
        ...(product.promoPrice && product.promoPrice > 0 && product.promoPrice <= cleanPrice
          ? {
              promoPrice: Math.round(product.promoPrice),
              promoPricePaise: Math.round(product.promoPrice * 100),
            }
          : {}),
        category: product.category,
        occasions: (product.occasions || []).slice(0, 10),
        ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
        shortDescription: sanitizeText(product.shortDescription || '', 260),
        description: sanitizeText(product.description || '', 2000),
        image: sanitizeText(product.image, 500),
        ...(product.imageAlt?.trim() ? { imageAlt: sanitizeText(product.imageAlt, 200) } : {}),
        ...(cleanGallery.length > 0 ? { gallery: cleanGallery } : {}),
        published: Boolean(product.published),
        ...(product.archived !== undefined ? { archived: Boolean(product.archived) } : {}),
        featured: Boolean(product.featured),
        ...(product.showOnHomepage !== undefined
          ? { showOnHomepage: Boolean(product.showOnHomepage) }
          : {}),
        inStock: Boolean(product.inStock),
        ...(product.availabilityStatus ? { availabilityStatus: product.availabilityStatus } : {}),
        ...(typeof product.stockQuantity === 'number' && Number.isFinite(product.stockQuantity)
          ? { stockQuantity: Math.max(0, Math.round(product.stockQuantity)) }
          : {}),
        ...(product.badge?.trim() ? { badge: sanitizeText(product.badge, 40) } : {}),
        customizable: Boolean(product.customizable),
        ...(product.customizationOptions
          ? { customizationOptions: product.customizationOptions }
          : {}),
        leadTimeDays: Math.max(0, Math.min(60, Math.round(product.leadTimeDays ?? 2))),
        sortOrder: Math.max(0, Math.round(product.sortOrder ?? 99)),
        updatedAt: new Date().toISOString(),
      };

      if (db && isFirebaseConfigured && user) {
        try {
          await setDoc(doc(db, 'products', clean.id), clean);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
        }
      } else if (isAdmin && adminVerifiedOnServer) {
        const headers = await getAdminHeaders();
        const res = await fetch('/api/admin/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          credentials: 'include',
          body: JSON.stringify(clean),
        });
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          product?: Product;
          error?: string;
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error || 'Unable to persist product to Cloud Firestore.');
        }
        setFirestoreProducts((prev) => {
          const list = prev ? [...prev] : [];
          const idx = list.findIndex((p) => p.id === clean.id);
          if (idx >= 0) list[idx] = clean;
          else list.push(clean);
          return list;
        });
      } else {
        throw new Error('Administrator authorization required to save products.');
      }

      const actor = adminProfile
        ? { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role }
        : null;

      if (!previous) {
        void recordAdminAuditLog({
          actor,
          action: 'PRODUCT_CREATED',
          targetType: 'product',
          targetId: clean.id,
          summary: `Created product ${clean.id} (${clean.name}) at INR ${clean.price}.`,
        });
      } else if (previous.price !== clean.price) {
        void recordAdminAuditLog({
          actor,
          action: 'PRICE_CHANGED',
          targetType: 'product',
          targetId: clean.id,
          summary: `Updated price of ${clean.id} (${clean.name}) from INR ${previous.price} to INR ${clean.price}.`,
        });
      } else if (previous.published !== clean.published || previous.archived !== clean.archived) {
        void recordAdminAuditLog({
          actor,
          action: 'PRODUCT_PUBLISHED',
          targetType: 'product',
          targetId: clean.id,
          summary: clean.archived
            ? `Archived product ${clean.id} (${clean.name}).`
            : `${clean.published ? 'Published' : 'Unpublished'} product ${clean.id} (${clean.name}).`,
        });
      } else {
        void recordAdminAuditLog({
          actor,
          action: 'PRODUCT_UPDATED',
          targetType: 'product',
          targetId: clean.id,
          summary: `Updated product details for ${clean.id} (${clean.name}).`,
        });
      }
    },
    [allProducts, adminProfile, user, isAdmin, adminVerifiedOnServer, getAdminHeaders]
  );

  const deleteProductAdmin = useCallback(async (productId: string) => {
    if (!db || !isFirebaseConfigured) {
      throw new Error('Firebase Firestore is not configured.');
    }
    try {
      await deleteDoc(doc(db, 'products', productId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  }, []);

  const saveCategoryAdmin = useCallback(
    async (category: CategoryRecord) => {
      const cleanProductIds = (category.productIds || [])
        .map((pid) => sanitizeText(pid, 32))
        .filter(Boolean)
        .slice(0, 100);
      const payload: CategoryRecord = {
        id: sanitizeText(category.id, 64),
        name: sanitizeCmsPlainText(category.name, 80),
        description: sanitizeCmsPlainText(category.description || '', 400),
        featuredImage: sanitizeText(category.featuredImage || '', 500),
        active: Boolean(category.active),
        sortOrder: Math.max(0, Math.round(category.sortOrder ?? 1)),
        ...(cleanProductIds.length > 0 ? { productIds: cleanProductIds } : {}),
      };

      if (db && isFirebaseConfigured && user) {
        try {
          await setDoc(doc(db, 'categories', payload.id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `categories/${category.id}`);
        }
      } else if (isAdmin && adminVerifiedOnServer) {
        const headers = await getAdminHeaders();
        const res = await fetch('/api/admin/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          credentials: 'include',
          body: JSON.stringify(payload),
        });
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !body.ok) {
          throw new Error(body.error || 'Unable to save collection to Cloud Firestore.');
        }
        setCategories((prev) => {
          const idx = prev.findIndex((c) => c.id === payload.id);
          const next = [...prev];
          if (idx >= 0) next[idx] = payload;
          else next.push(payload);
          return next.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        });
      } else {
        throw new Error('Administrator authorization required to save collections.');
      }

      if (adminProfile) {
        void recordAdminAuditLog({
          actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
          action: 'COLLECTION_UPDATED',
          targetType: 'category',
          targetId: payload.id,
          summary: `Saved collection "${payload.name}" (${payload.active ? 'Published' : 'Hidden'}).`,
        });
      }
    },
    [adminProfile, user, isAdmin, adminVerifiedOnServer, getAdminHeaders]
  );

  const saveStoreSettingsAdmin = useCallback(
    async (nextSettings: StoreSettingsRecord & { reauthPassword?: string }) => {
      const cleanMarquee = (nextSettings.marqueeItems || [])
        .map((item) => sanitizeCmsPlainText(item, 80))
        .filter(Boolean)
        .slice(0, 12);
      const cleanFeatured = (nextSettings.featuredProductIds || [])
        .map((pid) => sanitizeText(pid, 32))
        .filter(Boolean)
        .slice(0, 24);

      const clean: StoreSettingsRecord = {
        ...nextSettings,
        announcementText: sanitizeCmsPlainText(nextSettings.announcementText, 200) || 'Handcrafted Bouquets & Hampers',
        shippingFee: Math.max(0, Math.round(nextSettings.shippingFee)),
        freeShippingThreshold: Math.max(0, Math.round(nextSettings.freeShippingThreshold)),
        instagramHandle: sanitizeCmsPlainText(nextSettings.instagramHandle, 60) || '@thebouquetstudio30',
        studioCity: sanitizeCmsPlainText(nextSettings.studioCity || 'India', 80),
        acceptingCustomOrders: Boolean(nextSettings.acceptingCustomOrders),
        ...(cleanMarquee.length > 0 ? { marqueeItems: cleanMarquee } : {}),
        ...(nextSettings.promoBannerText?.trim()
          ? { promoBannerText: sanitizeCmsPlainText(nextSettings.promoBannerText, 220) }
          : {}),
        ...(cleanFeatured.length > 0 ? { featuredProductIds: cleanFeatured } : {}),
        ...(nextSettings.contactEmail?.trim()
          ? { contactEmail: sanitizeCmsPlainText(nextSettings.contactEmail, 160) }
          : {}),
        ...(nextSettings.contactPhone?.trim()
          ? { contactPhone: sanitizeCmsPlainText(nextSettings.contactPhone, 30) }
          : {}),
        ...(nextSettings.founderDescription?.trim()
          ? { founderDescription: sanitizeCmsPlainText(nextSettings.founderDescription, 1200) }
          : {}),
        updatedAt: new Date().toISOString(),
      };

      if (isAdmin && adminVerifiedOnServer) {
        const headers = await getAdminHeaders();
        const res = await fetch('/api/admin/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          credentials: 'include',
          body: JSON.stringify(clean),
        });
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          settings?: StoreSettingsRecord;
          error?: string;
        };
        if (!res.ok || !body.ok) {
          throw new Error(body.error || 'Unable to save store settings.');
        }
        if (body.settings) {
          setSettings(body.settings);
        }
        return;
      }

      if (!db || !isFirebaseConfigured) {
        throw new Error('Firebase Firestore is not configured.');
      }
      try {
        const ref = doc(db, 'storeSettings', 'public');
        try {
          await updateDoc(ref, { ...clean });
        } catch {
          await setDoc(ref, clean);
        }
        if (adminProfile) {
          void recordAdminAuditLog({
            actor: { uid: adminProfile.uid, email: adminProfile.email, role: adminProfile.role },
            action: 'SETTINGS_UPDATED',
            targetType: 'storeSettings',
            targetId: 'public',
            summary: 'Updated storefront settings and Website Manager content.',
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'storeSettings/public');
      }
    },
    [adminProfile, isAdmin, adminVerifiedOnServer, getAdminHeaders]
  );

  const contextValue = useMemo(
    () => ({
      products,
      allProducts,
      categories,
      settings,
      catalogLoading,
      dbConnected,
      firestoreWriteReady,
      firestoreStatusNote,
      cart,
      cartTotals,
      cartPulse,
      cartDrawerOpen,
      setCartDrawerOpen,
      quickViewProduct,
      setQuickViewProduct,
      wishlist,
      addToCart,
      updateCartQuantity,
      updateCartItemPersonalization,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
      toastMessage,
      showToast,
      placeOrder,
      lookupOrderTracking,
      submitCustomBouquetRequest,
      submitContactMessage,
      seedInitialCatalogToFirestore,
      saveProductAdmin,
      deleteProductAdmin,
      saveCategoryAdmin,
      saveStoreSettingsAdmin,
    }),
    [
      products,
      allProducts,
      categories,
      settings,
      catalogLoading,
      dbConnected,
      firestoreWriteReady,
      firestoreStatusNote,
      cart,
      cartTotals,
      cartPulse,
      cartDrawerOpen,
      quickViewProduct,
      wishlist,
      addToCart,
      updateCartQuantity,
      updateCartItemPersonalization,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
      toastMessage,
      showToast,
      placeOrder,
      lookupOrderTracking,
      submitCustomBouquetRequest,
      submitContactMessage,
      seedInitialCatalogToFirestore,
      saveProductAdmin,
      deleteProductAdmin,
      saveCategoryAdmin,
      saveStoreSettingsAdmin,
    ]
  );

  return (
    <StoreContext.Provider value={contextValue}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

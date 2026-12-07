import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Firestore } from 'firebase-admin/firestore';
import { DEFAULT_STORE_SETTINGS } from './src/data/catalog';
import { AuditLogRecord, OrderRecord, Product, StoreSettingsRecord } from './src/types/store';
import { isValidUpiId } from './src/utils/upi';
import { buildWhatsAppClickToChatUrl, OFFICIAL_WHATSAPP_NUMBER } from './src/utils/whatsapp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'studio-db.json');

export const PRIVATE_TEST_PRODUCT_ID = 'TBS-TEST-001';

export function createDefaultPrivateTestProduct(): Product {
  return {
    id: PRIVATE_TEST_PRODUCT_ID,
    name: 'Mini Rose Bouquet',
    slug: 'mini-rose-bouquet-test-001',
    price: 1,
    pricePaise: 100,
    category: 'Forever Flowers',
    occasions: ['Just Because'],
    shortDescription: 'Private checkout test bouquet — ₹1 non-payable test item.',
    description:
      'Temporary private test product for verifying server-side checkout calculation, non-payable QR rendering, and order lifecycle.',
    image: '/assets/aistudio/4485f8dc-5ad3-44c9-8be1-bb76bc733fdc_1b893279.png',
    published: false,
    archived: false,
    isPrivateTest: true,
    freeShippingOverride: true,
    featured: false,
    showOnHomepage: false,
    inStock: true,
    availabilityStatus: 'available',
    customizable: false,
    leadTimeDays: 1,
    sortOrder: 999,
    updatedAt: new Date().toISOString(),
  };
}

export interface StudioDatabaseState {
  settings: StoreSettingsRecord;
  products: Record<string, Product>;
  orders: Record<string, OrderRecord>;
  demoOrders: Record<string, OrderRecord>;
  idempotencyMap: Record<string, string>;
  verifiedUtrs: Record<string, string>;
  sentNotificationKeys: Record<string, string>;
  auditLogs: AuditLogRecord[];
}

function createInitialState(): StudioDatabaseState {
  const testProduct = createDefaultPrivateTestProduct();
  return {
    settings: { ...DEFAULT_STORE_SETTINGS },
    products: { [testProduct.id]: testProduct },
    orders: {},
    demoOrders: {},
    idempotencyMap: {},
    verifiedUtrs: {},
    sentNotificationKeys: {},
    auditLogs: [],
  };
}

let cachedState: StudioDatabaseState | null = null;

export function loadStudioDb(): StudioDatabaseState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<StudioDatabaseState>;
      const products = parsed.products && typeof parsed.products === 'object' ? { ...parsed.products } : {};
      let seededTestProduct = false;
      if (!products[PRIVATE_TEST_PRODUCT_ID]) {
        products[PRIVATE_TEST_PRODUCT_ID] = createDefaultPrivateTestProduct();
        seededTestProduct = true;
      }
      cachedState = {
        settings: { ...DEFAULT_STORE_SETTINGS, ...(parsed.settings || {}) },
        products,
        orders: parsed.orders || {},
        demoOrders: parsed.demoOrders || {},
        idempotencyMap: parsed.idempotencyMap || {},
        verifiedUtrs: parsed.verifiedUtrs || {},
        sentNotificationKeys: parsed.sentNotificationKeys || {},
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
      if (seededTestProduct) {
        saveStudioDb(cachedState);
      }
      return cachedState;
    }
  } catch {
    // Fall back to fresh state if corrupted
  }
  cachedState = createInitialState();
  return cachedState;
}

export function saveStudioDb(state: StudioDatabaseState): void {
  cachedState = state;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export function appendServerAuditLog(
  state: StudioDatabaseState,
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>
): void {
  const log: AuditLogRecord = {
    id: `AUD_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(log);
  if (state.auditLogs.length > 500) {
    state.auditLogs = state.auditLogs.slice(0, 500);
  }
}

export function findOrderRecord(
  state: StudioDatabaseState,
  orderNumber: string
): { order: OrderRecord; isDemo: boolean } | null {
  if (state.orders[orderNumber]) {
    return { order: state.orders[orderNumber], isDemo: false };
  }
  if (state.demoOrders[orderNumber]) {
    return { order: state.demoOrders[orderNumber], isDemo: true };
  }
  return null;
}

export function getPublicStoreConfig(settings: StoreSettingsRecord) {
  const paymentMode = settings.paymentMode === 'LIVE' ? 'LIVE' : 'DEMO';
  const hasValidUpi = isValidUpiId(settings.merchantUpiId);
  const upiEnabled = settings.upiEnabled !== false;
  const paymentActive = Boolean(paymentMode === 'LIVE' && upiEnabled && hasValidUpi);
  return {
    businessName: settings.businessName || 'The Bouquet Studio 30',
    announcementText: settings.announcementText,
    shippingFee: settings.shippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
    taxRatePercent: settings.taxRatePercent ?? 0,
    instagramHandle: settings.instagramHandle,
    whatsappNumber: settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER,
    supportPhone: settings.supportPhone || '+91 98740 41803',
    paymentMode,
    upiEnabled,
    upiConfigured: hasValidUpi,
    paymentActive,
    qrReady: paymentActive,
    paymentReceiverName: settings.paymentReceiverName || 'Anushka (The Bouquet Studio 30)',
    serviceablePincodes: settings.serviceablePincodes || [],
    acceptingCustomOrders: settings.acceptingCustomOrders,
  };
}

export function buildOrderNotificationSummary(params: {
  orderNumber: string;
  items: Array<{ name: string; quantity: number }>;
  totalAmount: number;
  paymentStatus: string;
  orderDateIso: string;
  adminDashboardUrl?: string;
}): string {
  const itemSummary = params.items.map((i) => `${i.name} x${i.quantity}`).join(', ');
  const dateLabel = new Date(params.orderDateIso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const baseUrl = (params.adminDashboardUrl || process.env.APP_URL || '').replace(/\/$/, '');
  const adminRef = baseUrl
    ? `${baseUrl}/admin/orders/${params.orderNumber}`
    : `/admin/orders/${params.orderNumber}`;
  return [
    `Order ID: ${params.orderNumber}`,
    `Items: ${itemSummary}`,
    `Total: INR ${params.totalAmount}`,
    `Payment Status: ${params.paymentStatus}`,
    `Order Date: ${dateLabel}`,
    `Admin Ref: ${adminRef}`,
  ].join(' | ');
}

export async function dispatchWhatsAppNotification(params: {
  state: StudioDatabaseState;
  eventType: 'NEW_ORDER' | 'PAYMENT_SUBMITTED' | 'CUSTOM_REQUEST' | 'ORDER_CANCELLED';
  dedupeKey: string;
  summaryText: string;
  adminDb?: Firestore | null;
  orderNumber?: string;
}): Promise<{
  status: 'Sent' | 'Manual Fallback' | 'Failed';
  mode: 'automatic' | 'manual_fallback';
  attempts: number;
  note: string;
  fallbackUrl: string;
}> {
  const targetPhone = params.state.settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER;
  const fallbackUrl = buildWhatsAppClickToChatUrl(params.summaryText, targetPhone);

  // Prevent duplicate notifications (check local state & Firestore notificationLogs)
  let alreadySent = Boolean(params.state.sentNotificationKeys[params.dedupeKey]);
  if (!alreadySent && params.adminDb) {
    try {
      const existingLog = await params.adminDb
        .collection('notificationLogs')
        .doc(params.dedupeKey)
        .get();
      if (existingLog.exists && existingLog.data()?.status === 'Sent') {
        alreadySent = true;
        params.state.sentNotificationKeys[params.dedupeKey] =
          String(existingLog.data()?.sentAt || new Date().toISOString());
      }
    } catch {
      // Continue with local check
    }
  }

  if (alreadySent) {
    return {
      status: 'Sent',
      mode: 'automatic',
      attempts: 0,
      note: 'Automatic WhatsApp notification already dispatched (duplicate prevented).',
      fallbackUrl,
    };
  }

  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const templateName = (process.env.WHATSAPP_TEMPLATE_NAME || '').trim();

  if (!accessToken || !phoneNumberId || !templateName) {
    const note =
      'WhatsApp Business Cloud API is not configured. Manual click-to-chat fallback generated.';
    if (params.adminDb) {
      try {
        await params.adminDb.collection('notificationLogs').doc(params.dedupeKey).set(
          {
            dedupeKey: params.dedupeKey,
            eventType: params.eventType,
            ...(params.orderNumber ? { orderNumber: params.orderNumber } : {}),
            status: 'Manual Fallback',
            mode: 'manual_fallback',
            attempts: 0,
            note,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Non-blocking audit log write
      }
    }
    return {
      status: 'Manual Fallback',
      mode: 'manual_fallback',
      attempts: 0,
      note,
      fallbackUrl,
    };
  }

  const maxAttempts = 3;
  let lastErrorNote = 'Unable to reach WhatsApp Cloud API.';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: targetPhone,
            type: 'template',
            template: {
              name: templateName,
              language: { code: 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [{ type: 'text', text: params.summaryText.slice(0, 900) }],
                },
              ],
            },
          }),
        }
      );

      if (res.ok) {
        const sentAt = new Date().toISOString();
        params.state.sentNotificationKeys[params.dedupeKey] = sentAt;
        saveStudioDb(params.state);
        const note = `Automatic notification sent via WhatsApp Business API (attempt ${attempt}/${maxAttempts}).`;
        if (params.adminDb) {
          try {
            await params.adminDb.collection('notificationLogs').doc(params.dedupeKey).set(
              {
                dedupeKey: params.dedupeKey,
                eventType: params.eventType,
                ...(params.orderNumber ? { orderNumber: params.orderNumber } : {}),
                status: 'Sent',
                mode: 'automatic',
                attempts: attempt,
                sentAt,
                note,
                updatedAt: sentAt,
              },
              { merge: true }
            );
          } catch {
            // Non-blocking audit log write
          }
        }
        return {
          status: 'Sent',
          mode: 'automatic',
          attempts: attempt,
          note,
          fallbackUrl,
        };
      }

      lastErrorNote = `WhatsApp Cloud API returned HTTP ${res.status} on attempt ${attempt}/${maxAttempts}.`;
      // Retry only on transient rate-limit or server errors
      if (res.status !== 429 && res.status < 500) {
        break;
      }
    } catch {
      lastErrorNote = `Network error reaching WhatsApp Cloud API on attempt ${attempt}/${maxAttempts}.`;
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }

  const failedNote = `${lastErrorNote} Manual click-to-chat fallback available.`;
  if (params.adminDb) {
    try {
      await params.adminDb.collection('notificationLogs').doc(params.dedupeKey).set(
        {
          dedupeKey: params.dedupeKey,
          eventType: params.eventType,
          ...(params.orderNumber ? { orderNumber: params.orderNumber } : {}),
          status: 'Failed',
          mode: 'automatic',
          attempts: maxAttempts,
          note: failedNote,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {
      // Non-blocking audit log write
    }
  }

  return {
    status: 'Failed',
    mode: 'automatic',
    attempts: maxAttempts,
    note: failedNote,
    fallbackUrl,
  };
}

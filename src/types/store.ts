export type ProductCategory =
  | 'Chocolate Bouquets'
  | 'Forever Flowers'
  | 'Personalized Gifts'
  | 'Luxury Hampers';

export type OrderStatus =
  | 'Pending'
  | 'Pending Payment'
  | 'Awaiting Verification'
  | 'Order Received'
  | 'Confirmed'
  | 'Preparing'
  | 'Handcrafting'
  | 'Quality Check'
  | 'Ready for Dispatch'
  | 'Out for Delivery'
  | 'Shipped'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'UPI Verification Pending'
  | 'Bank Transfer Pending'
  | 'Cash on Delivery';

export type PaymentStatus =
  | 'Pending Verification'
  | 'Awaiting Verification'
  | 'Awaiting Payment'
  | 'Verified'
  | 'Rejected'
  | 'Needs Info'
  | 'Refunded';

export type SettlementStatus = 'Unsettled' | 'Pending Payout' | 'Settled';

export type CustomRequestStatus =
  | 'New Inquiry'
  | 'Quoted'
  | 'Confirmed'
  | 'In Crafting'
  | 'Completed'
  | 'Declined'
  | 'Archived';

export type ProductAvailabilityStatus =
  | 'available'
  | 'out_of_stock'
  | 'made_to_order'
  | 'temporarily_unavailable';

export interface ProductCustomizationOptions {
  giftMessage?: boolean;
  recipientName?: boolean;
  wrappingColor?: boolean;
  chocolatePreferences?: boolean;
  referencePhoto?: boolean;
  specialInstructions?: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  price: number;
  pricePaise?: number;
  originalPrice?: number;
  originalPricePaise?: number;
  promoPrice?: number;
  promoPricePaise?: number;
  category: ProductCategory;
  occasions: string[];
  tags?: string[];
  shortDescription: string;
  description: string;
  image: string;
  imageAlt?: string;
  gallery?: string[];
  published: boolean;
  archived?: boolean;
  isPrivateTest?: boolean;
  freeShippingOverride?: boolean;
  featured: boolean;
  showOnHomepage?: boolean;
  inStock: boolean;
  availabilityStatus?: ProductAvailabilityStatus;
  stockQuantity?: number;
  badge?: string;
  customizable: boolean;
  customizationOptions?: ProductCustomizationOptions;
  leadTimeDays: number;
  sortOrder: number;
  updatedAt?: string;
}

export interface CategoryRecord {
  id: string;
  name: ProductCategory | string;
  description: string;
  featuredImage: string;
  active: boolean;
  sortOrder: number;
  productIds?: string[];
}

export type ShopCollectionId =
  | 'chocolate-bouquets'
  | 'chocolate-hampers'
  | 'handmade-flowers'
  | 'satin-rose-bouquets'
  | 'personalized-gifts'
  | 'photo-bouquets'
  | 'hot-wheels-gifts'
  | 'teddy-bouquets'
  | 'gift-letters'
  | 'mini-bouquets';

export interface ShopCollectionDefinition {
  id: ShopCollectionId;
  name: string;
  description: string;
  featuredImage: string;
  productIds: string[];
}

export type ProductSortOption = 'featured' | 'price-asc' | 'price-desc' | 'name-asc';

export interface ProductFilterOptions {
  category?: string;
  collection?: string;
  occasion?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sortBy?: ProductSortOption;
  includeUnpublished?: boolean;
}

export interface CartPersonalization {
  recipientName?: string;
  giftMessage?: string;
  specialInstructions?: string;
  wrappingColor?: string;
  preferredDeliveryDate?: string;
  photoUploadDeferred?: boolean;
}

export interface CartItem {
  lineItemId?: string;
  productId: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  freeShippingOverride?: boolean;
  customNote?: string;
  personalization?: CartPersonalization;
}

export interface OrderRecord {
  orderNumber: string;
  customerUid?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  state: string;
  pincode: string;
  preferredDeliveryDate?: string;
  giftNote?: string;
  items: CartItem[];
  subtotal: number;
  shippingFee: number;
  taxAmount?: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  paymentSubmittedAt?: string;
  paymentNotes?: string;
  paymentDestinationSnapshot?: {
    receiverName: string;
    upiId: string;
  };
  upiUri?: string;
  trackingToken?: string;
  paymentMode?: 'DEMO' | 'LIVE';
  isDemoOrder?: boolean;
  notificationStatus?: 'Pending' | 'Sent' | 'Manual Fallback' | 'Failed' | 'Demo Disabled';
  notificationMode?: 'automatic' | 'manual_fallback' | 'disabled';
  notificationAttempts?: number;
  notificationNote?: string;
  status: OrderStatus;
  trackingNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingRecord {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  itemCount: number;
  totalAmount: number;
  city?: string;
  preferredDeliveryDate?: string;
  trackingNote?: string;
  items?: Array<{ name: string; quantity: number; price: number }>;
  updatedAt?: unknown;
}

export interface CustomBouquetRequest {
  requestCode: string;
  customerUid?: string;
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
  quotedPrice?: number;
  referencePhotoUrl?: string;
  preferredDate?: string;
  status: CustomRequestStatus;
  adminNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentLedgerRecord {
  id?: string;
  orderNumber: string;
  amount: number;
  method: string;
  referenceId?: string;
  paymentStatus: PaymentStatus;
  settlementStatus: SettlementStatus;
  notes?: string;
  updatedAt?: unknown;
}

export interface ContactMessageRecord {
  id?: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  status: 'Unread' | 'Replied' | 'Resolved';
  createdAt?: unknown;
}

export interface StoreSettingsRecord {
  businessName?: string;
  announcementText: string;
  shippingFee: number;
  freeShippingThreshold: number;
  taxRatePercent?: number;
  instagramHandle: string;
  whatsappNumber?: string;
  supportPhone?: string;
  paymentReceiverName?: string;
  merchantUpiId?: string;
  paymentMode?: 'DEMO' | 'LIVE';
  upiEnabled?: boolean;
  serviceablePincodes?: string[];
  orderNotificationsEnabled?: boolean;
  studioCity: string;
  acceptingCustomOrders: boolean;
  marqueeItems?: string[];
  promoBannerText?: string;
  featuredProductIds?: string[];
  contactEmail?: string;
  contactPhone?: string;
  founderDescription?: string;
  updatedAt?: string;
}

export type AdminUserRole =
  | 'owner'
  | 'store_manager'
  | 'order_manager'
  | 'product_manager'
  | 'admin';

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName?: string;
  nickname?: string;
  role: AdminUserRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerProfileRecord {
  uid: string;
  name: string;
  nickname: string;
  roleLabel: string;
  businessName: string;
  email: string;
  bio: string;
  studioLocation: string;
  portraitUrl: string;
  updatedAt?: unknown;
}

export type AuditLogAction =
  | 'ADMIN_LOGIN'
  | 'ADMIN_LOGOUT'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'PRICE_CHANGED'
  | 'PRODUCT_PUBLISHED'
  | 'COLLECTION_UPDATED'
  | 'MEDIA_UPLOADED'
  | 'MEDIA_DELETED'
  | 'ORDER_STATUS_CHANGED'
  | 'PAYMENT_VERIFIED'
  | 'PAYMENT_REJECTED'
  | 'ADMIN_ROLE_CHANGED'
  | 'PROFILE_UPDATED'
  | 'SETTINGS_UPDATED';

export interface AuditLogRecord {
  id?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: AuditLogAction;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface MediaAssetItem {
  filename: string;
  url: string;
  source: 'uploads' | 'catalog';
  size: number;
  updatedAt: string;
  deletable: boolean;
}

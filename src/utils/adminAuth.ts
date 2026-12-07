import { CustomBouquetRequest, OrderRecord, OrderStatus, PaymentStatus, Product } from '../types/store';

export type AdminRole =
  | 'owner'
  | 'store_manager'
  | 'order_manager'
  | 'product_manager'
  | 'admin';

export type AdminPermission =
  | 'dashboard:view'
  | 'products:view'
  | 'products:write'
  | 'media:manage'
  | 'categories:write'
  | 'orders:view'
  | 'orders:write'
  | 'delivery:manage'
  | 'custom_requests:view'
  | 'custom_requests:write'
  | 'customers:view'
  | 'payments:view'
  | 'payments:write'
  | 'website:manage'
  | 'analytics:view'
  | 'settings:write'
  | 'roles:manage'
  | 'profile:manage'
  | 'audit:view'
  | 'audit:write';

export const ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Owner',
  store_manager: 'Store Manager',
  order_manager: 'Order Manager',
  product_manager: 'Product Manager',
  admin: 'Owner',
};

const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  owner: [
    'dashboard:view',
    'products:view',
    'products:write',
    'media:manage',
    'categories:write',
    'orders:view',
    'orders:write',
    'delivery:manage',
    'custom_requests:view',
    'custom_requests:write',
    'customers:view',
    'payments:view',
    'payments:write',
    'website:manage',
    'analytics:view',
    'settings:write',
    'roles:manage',
    'profile:manage',
    'audit:view',
    'audit:write',
  ],
  admin: [
    'dashboard:view',
    'products:view',
    'products:write',
    'media:manage',
    'categories:write',
    'orders:view',
    'orders:write',
    'delivery:manage',
    'custom_requests:view',
    'custom_requests:write',
    'customers:view',
    'payments:view',
    'payments:write',
    'website:manage',
    'analytics:view',
    'settings:write',
    'roles:manage',
    'profile:manage',
    'audit:view',
    'audit:write',
  ],
  store_manager: [
    'dashboard:view',
    'products:view',
    'products:write',
    'media:manage',
    'categories:write',
    'orders:view',
    'orders:write',
    'delivery:manage',
    'custom_requests:view',
    'custom_requests:write',
    'customers:view',
    'payments:view',
    'payments:write',
    'website:manage',
    'analytics:view',
    'settings:write',
    'audit:view',
    'audit:write',
  ],
  order_manager: [
    'dashboard:view',
    'orders:view',
    'orders:write',
    'delivery:manage',
    'custom_requests:view',
    'custom_requests:write',
    'customers:view',
    'payments:view',
    'payments:write',
    'audit:write',
  ],
  product_manager: [
    'dashboard:view',
    'products:view',
    'products:write',
    'media:manage',
    'categories:write',
    'audit:write',
  ],
};

export const ROUTE_REQUIRED_PERMISSIONS: Record<string, AdminPermission> = {
  '/admin/dashboard': 'dashboard:view',
  '/admin/products': 'products:view',
  '/admin/products/new': 'products:write',
  '/admin/media': 'media:manage',
  '/admin/categories': 'categories:write',
  '/admin/collections': 'categories:write',
  '/admin/orders': 'orders:view',
  '/admin/custom-requests': 'custom_requests:view',
  '/admin/customers': 'customers:view',
  '/admin/payments': 'payments:view',
  '/admin/delivery': 'delivery:manage',
  '/admin/website': 'website:manage',
  '/admin/analytics': 'analytics:view',
  '/admin/settings': 'settings:write',
};

export function normalizeAdminRole(rawRole: unknown): AdminRole | null {
  if (typeof rawRole !== 'string') return null;
  const cleaned = rawRole.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (
    cleaned === 'owner' ||
    cleaned === 'store_manager' ||
    cleaned === 'order_manager' ||
    cleaned === 'product_manager' ||
    cleaned === 'admin'
  ) {
    return cleaned;
  }
  return null;
}

export function getPermissionsForRole(role: AdminRole | null | undefined): readonly AdminPermission[] {
  if (!role) return [];
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasAdminPermission(
  role: AdminRole | null | undefined,
  permission: AdminPermission
): boolean {
  if (!role) return false;
  return getPermissionsForRole(role).includes(permission);
}

export function canAccessAdminRoute(
  role: AdminRole | null | undefined,
  pathname: string
): boolean {
  if (!role) return false;
  const normalizedPath = pathname.replace(/\/+$/, '') || '/admin/dashboard';
  if (ROUTE_REQUIRED_PERMISSIONS[normalizedPath]) {
    return hasAdminPermission(role, ROUTE_REQUIRED_PERMISSIONS[normalizedPath]);
  }
  if (/^\/admin\/products\/[^/]+\/edit$/.test(normalizedPath)) {
    return hasAdminPermission(role, 'products:write');
  }
  if (/^\/admin\/orders\/[^/]+$/.test(normalizedPath)) {
    return hasAdminPermission(role, 'orders:view');
  }
  return true;
}

export function isTokenExpired(
  expirationUnixSeconds: number,
  nowUnixSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!Number.isFinite(expirationUnixSeconds) || expirationUnixSeconds <= 0) return true;
  return expirationUnixSeconds <= nowUnixSeconds;
}

export function validateAdminLoginInputs(email: string, password: string): string | null {
  const cleanEmail = email.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Please enter a valid studio administrator email address.';
  }
  if (!password || password.length < 6) {
    return 'Please enter your administrator password (minimum 6 characters).';
  }
  return null;
}

export function mapFirebaseAuthError(errorOrCode: unknown): {
  code: string;
  message: string;
  expired?: boolean;
  disabled?: boolean;
} {
  const raw =
    typeof errorOrCode === 'string'
      ? errorOrCode
      : errorOrCode && typeof errorOrCode === 'object' && 'code' in errorOrCode
      ? String((errorOrCode as { code?: unknown }).code || '')
      : errorOrCode instanceof Error
      ? errorOrCode.message
      : '';

  const lower = raw.toLowerCase();

  if (lower.includes('auth/user-disabled') || lower.includes('account_disabled') || lower.includes('user_disabled')) {
    return {
      code: 'auth/user-disabled',
      message: 'This administrator account has been disabled. Contact the studio owner.',
      disabled: true,
    };
  }
  if (
    lower.includes('auth/invalid-credential') ||
    lower.includes('auth/wrong-password') ||
    lower.includes('auth/user-not-found') ||
    lower.includes('invalid_login_credentials')
  ) {
    return {
      code: 'auth/invalid-credential',
      message: 'Invalid email address or password. Please verify your credentials and try again.',
    };
  }
  if (lower.includes('auth/invalid-email')) {
    return {
      code: 'auth/invalid-email',
      message: 'The email address format is invalid.',
    };
  }
  if (lower.includes('auth/too-many-requests')) {
    return {
      code: 'auth/too-many-requests',
      message: 'Too many unsuccessful sign-in attempts. Please wait a few minutes or reset your password.',
    };
  }
  if (lower.includes('auth/user-token-expired') || lower.includes('token_expired') || lower.includes('session_expired')) {
    return {
      code: 'auth/session-expired',
      message: 'Your administrator session has expired. Please sign in again.',
      expired: true,
    };
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      message:
        'Email/Password authentication is not yet enabled in Firebase Console. Enable Email/Password under Authentication -> Sign-in method, or sign in with your authorized Google account.',
    };
  }
  if (lower.includes('auth/network-request-failed')) {
    return {
      code: 'auth/network-request-failed',
      message: 'Authentication service is temporarily unreachable. Please check your connection and try again.',
    };
  }
  if (lower.includes('auth/popup-closed-by-user') || lower.includes('auth/cancelled-popup-request')) {
    return {
      code: 'auth/popup-closed-by-user',
      message: 'Sign-in window was closed before completing verification.',
    };
  }

  return {
    code: raw || 'auth/unknown',
    message: 'Unable to authenticate right now. Please verify your credentials or contact the studio owner.',
  };
}

/** Safe plain-text sanitizer for Website Manager CMS inputs (rejects HTML/script injection). */
export function sanitizeCmsPlainText(input: string, maxLength = 500): string {
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function containsUnsafeMarkup(input: string): boolean {
  return /<\s*\/?\s*[a-z][^>]*>|javascript:|on(?:click|load|error|mouseover)\s*=/i.test(input);
}

/** Valid order lifecycle statuses (keeps legacy statuses compatible). */
export const ADMIN_ORDER_STATUSES: readonly OrderStatus[] = [
  'Pending',
  'Pending Payment',
  'Awaiting Verification',
  'Order Received',
  'Confirmed',
  'Preparing',
  'Handcrafting',
  'Quality Check',
  'Ready for Dispatch',
  'Out for Delivery',
  'Shipped',
  'Dispatched',
  'Delivered',
  'Cancelled',
];

const PENDING_ORDER_STATUSES = new Set<OrderStatus>([
  'Pending',
  'Pending Payment',
  'Awaiting Verification',
  'Order Received',
  'Confirmed',
  'Preparing',
  'Handcrafting',
  'Quality Check',
  'Ready for Dispatch',
  'Out for Delivery',
  'Shipped',
  'Dispatched',
]);

export function canTransitionPaymentStatus(
  currentStatus: PaymentStatus,
  nextStatus: PaymentStatus,
  role: AdminRole | null | undefined
): boolean {
  if (currentStatus === nextStatus) return true;
  // Verified payment records cannot be arbitrarily reverted; only Owner may mark Refunded
  if (currentStatus === 'Verified') {
    return nextStatus === 'Refunded' && (role === 'owner' || role === 'admin');
  }
  return hasAdminPermission(role, 'payments:write');
}

export interface DashboardMetrics {
  totalProducts: number;
  publishedProducts: number;
  inStockProducts: number;
  outOfStockProducts: number;
  archivedProducts: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  customRequestsCount: number;
  verifiedRevenue: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
}

export function computeDashboardMetrics(
  products: readonly Product[],
  orders: readonly OrderRecord[],
  requests: readonly CustomBouquetRequest[]
): DashboardMetrics {
  const archivedProducts = products.filter((p) => p.archived).length;
  const activeProducts = products.filter((p) => !p.archived);
  const publishedProducts = activeProducts.filter((p) => p.published).length;
  const inStockProducts = activeProducts.filter((p) => p.inStock).length;
  const outOfStockProducts = activeProducts.filter((p) => !p.inStock).length;

  const pendingOrders = orders.filter((o) => PENDING_ORDER_STATUSES.has(o.status)).length;
  const completedOrders = orders.filter((o) => o.status === 'Delivered').length;

  const verifiedRevenue = orders
    .filter((o) => o.paymentStatus === 'Verified' && o.status !== 'Cancelled')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const pendingPaymentOrders = orders.filter(
    (o) =>
      (o.paymentStatus === 'Pending Verification' || o.paymentStatus === 'Awaiting Payment') &&
      o.status !== 'Cancelled'
  );

  return {
    totalProducts: products.length,
    publishedProducts,
    inStockProducts,
    outOfStockProducts,
    archivedProducts,
    totalOrders: orders.length,
    pendingOrders,
    completedOrders,
    customRequestsCount: requests.length,
    verifiedRevenue,
    pendingPaymentsCount: pendingPaymentOrders.length,
    pendingPaymentsAmount: pendingPaymentOrders.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    ),
  };
}

export function generateNextProductId(products: readonly Pick<Product, 'id'>[]): string {
  let maxNum = 22;
  for (const p of products) {
    const match = /^BQ(\d+)$/i.exec(p.id.trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `BQ${String(maxNum + 1).padStart(3, '0')}`;
}

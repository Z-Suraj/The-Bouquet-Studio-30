import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdminRoute,
  canTransitionPaymentStatus,
  computeDashboardMetrics,
  containsUnsafeMarkup,
  generateNextProductId,
  hasAdminPermission,
  isTokenExpired,
  mapFirebaseAuthError,
  normalizeAdminRole,
  sanitizeCmsPlainText,
  validateAdminLoginInputs,
} from './adminAuth';
import { OrderRecord, Product } from '../types/store';

test('normalizeAdminRole validates supported studio RBAC roles', () => {
  assert.equal(normalizeAdminRole('Owner'), 'owner');
  assert.equal(normalizeAdminRole('store manager'), 'store_manager');
  assert.equal(normalizeAdminRole('order-manager'), 'order_manager');
  assert.equal(normalizeAdminRole('product_manager'), 'product_manager');
  assert.equal(normalizeAdminRole('admin'), 'admin');
  assert.equal(normalizeAdminRole('customer'), null);
  assert.equal(normalizeAdminRole(undefined), null);
});

test('RBAC role permissions isolate owner, product manager, and order manager routes', () => {
  assert.equal(hasAdminPermission('owner', 'roles:manage'), true);
  assert.equal(hasAdminPermission('store_manager', 'roles:manage'), false);

  assert.equal(canAccessAdminRoute('product_manager', '/admin/products'), true);
  assert.equal(canAccessAdminRoute('product_manager', '/admin/products/BQ001/edit'), true);
  assert.equal(canAccessAdminRoute('product_manager', '/admin/media'), true);
  assert.equal(canAccessAdminRoute('product_manager', '/admin/orders'), false);
  assert.equal(canAccessAdminRoute('product_manager', '/admin/delivery'), false);
  assert.equal(canAccessAdminRoute('product_manager', '/admin/website'), false);

  assert.equal(canAccessAdminRoute('order_manager', '/admin/orders'), true);
  assert.equal(canAccessAdminRoute('order_manager', '/admin/orders/TBS-12345'), true);
  assert.equal(canAccessAdminRoute('order_manager', '/admin/delivery'), true);
  assert.equal(canAccessAdminRoute('order_manager', '/admin/products/new'), false);
  assert.equal(canAccessAdminRoute(null, '/admin/dashboard'), false);
});

test('isTokenExpired detects expired and malformed expiration timestamps', () => {
  assert.equal(isTokenExpired(1000, 1001), true);
  assert.equal(isTokenExpired(1000, 1000), true);
  assert.equal(isTokenExpired(2000, 1000), false);
  assert.equal(isTokenExpired(0, 1000), true);
  assert.equal(isTokenExpired(Number.NaN, 1000), true);
});

test('validateAdminLoginInputs enforces email format and password length', () => {
  assert.notEqual(validateAdminLoginInputs('invalid-email', 'secret123'), null);
  assert.notEqual(validateAdminLoginInputs('owner@studio.in', '123'), null);
  assert.equal(validateAdminLoginInputs('owner@studio.in', 'StrongPass123!'), null);
});

test('mapFirebaseAuthError surfaces clear messages for disabled, invalid, and expired states', () => {
  const disabled = mapFirebaseAuthError({ code: 'auth/user-disabled' });
  assert.equal(disabled.disabled, true);
  assert.match(disabled.message, /disabled/i);

  const invalid = mapFirebaseAuthError({ code: 'auth/invalid-credential' });
  assert.match(invalid.message, /Invalid email address or password/i);

  const expired = mapFirebaseAuthError({ code: 'auth/user-token-expired' });
  assert.equal(expired.expired, true);
  assert.match(expired.message, /expired/i);
});

test('CMS plain-text sanitizer strips HTML tags, script tags, and javascript URLs', () => {
  assert.equal(containsUnsafeMarkup('<script>alert(1)</script>Hello'), true);
  assert.equal(containsUnsafeMarkup('javascript:alert(1)'), true);
  assert.equal(containsUnsafeMarkup('Handcrafted Bouquets & Hampers'), false);
  assert.equal(
    sanitizeCmsPlainText('  <script>evil()</script><b>Free Delivery</b> over ₹999  '),
    'Free Delivery over ₹999'
  );
});

test('canTransitionPaymentStatus protects verified payment records from unauthorized modification', () => {
  assert.equal(canTransitionPaymentStatus('Pending Verification', 'Verified', 'order_manager'), true);
  assert.equal(canTransitionPaymentStatus('Verified', 'Pending Verification', 'owner'), false);
  assert.equal(canTransitionPaymentStatus('Verified', 'Refunded', 'order_manager'), false);
  assert.equal(canTransitionPaymentStatus('Verified', 'Refunded', 'owner'), true);
});

test('computeDashboardMetrics calculates zero fake numbers when empty and accurate real sums', () => {
  const empty = computeDashboardMetrics([], [], []);
  assert.equal(empty.totalProducts, 0);
  assert.equal(empty.verifiedRevenue, 0);
  assert.equal(empty.pendingPaymentsCount, 0);

  const sampleProducts: Product[] = [
    {
      id: 'BQ001',
      name: 'Test Bouquet',
      slug: 'test',
      price: 499,
      category: 'Forever Flowers',
      occasions: [],
      shortDescription: '',
      description: '',
      image: '/a.jpg',
      published: true,
      featured: false,
      inStock: true,
      stockQuantity: 5,
      customizable: true,
      leadTimeDays: 2,
      sortOrder: 1,
    },
    {
      id: 'BQ002',
      name: 'Archived Item',
      slug: 'archived',
      price: 599,
      category: 'Forever Flowers',
      occasions: [],
      shortDescription: '',
      description: '',
      image: '/b.jpg',
      published: false,
      archived: true,
      featured: false,
      inStock: false,
      stockQuantity: 0,
      customizable: false,
      leadTimeDays: 2,
      sortOrder: 2,
    },
  ];

  const sampleOrders: OrderRecord[] = [
    {
      orderNumber: 'TBS-1001',
      customerName: 'Aarav',
      customerEmail: 'a@example.com',
      customerPhone: '9876543210',
      shippingAddress: '12 Rose Lane',
      city: 'Mumbai',
      state: 'MH',
      pincode: '400001',
      items: [],
      subtotal: 499,
      shippingFee: 79,
      totalAmount: 578,
      paymentMethod: 'UPI Verification Pending',
      paymentStatus: 'Verified',
      status: 'Delivered',
    },
    {
      orderNumber: 'TBS-1002',
      customerName: 'Meera',
      customerEmail: 'm@example.com',
      customerPhone: '9876543211',
      shippingAddress: '14 Silk Road',
      city: 'Delhi',
      state: 'DL',
      pincode: '110001',
      items: [],
      subtotal: 999,
      shippingFee: 0,
      totalAmount: 999,
      paymentMethod: 'UPI Verification Pending',
      paymentStatus: 'Pending Verification',
      status: 'Pending',
    },
  ];

  const metrics = computeDashboardMetrics(sampleProducts, sampleOrders, []);
  assert.equal(metrics.totalProducts, 2);
  assert.equal(metrics.publishedProducts, 1);
  assert.equal(metrics.archivedProducts, 1);
  assert.equal(metrics.totalOrders, 2);
  assert.equal(metrics.pendingOrders, 1);
  assert.equal(metrics.completedOrders, 1);
  assert.equal(metrics.verifiedRevenue, 578);
  assert.equal(metrics.pendingPaymentsCount, 1);
  assert.equal(metrics.pendingPaymentsAmount, 999);
});

test('generateNextProductId increments safely past existing BQ IDs', () => {
  assert.equal(generateNextProductId([]), 'BQ023');
  assert.equal(generateNextProductId([{ id: 'BQ022' }, { id: 'BQ025' }]), 'BQ026');
});

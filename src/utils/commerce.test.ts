import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_PRODUCTS, SHOP_COLLECTIONS } from '../data/catalog';
import {
  buildCartLineItemId,
  calculateCartTotals,
  calculateCustomBouquetEstimate,
  filterAndSortProducts,
  formatINR,
  generateOrderCode,
  getCollectionsForProduct,
  normalizeCartItems,
  validateCheckoutForm,
} from './commerce';

test('catalog preserves all 22 permanent product IDs and exact INR prices', () => {
  assert.equal(INITIAL_PRODUCTS.length, 22);
  const expected: Record<string, number> = {
    BQ001: 799,
    BQ002: 499,
    BQ003: 199,
    BQ004: 1499,
    BQ005: 1499,
    BQ006: 449,
    BQ007: 449,
    BQ008: 799,
    BQ009: 399,
    BQ010: 249,
    BQ011: 149,
    BQ012: 249,
    BQ013: 699,
    BQ014: 349,
    BQ015: 299,
    BQ016: 249,
    BQ017: 599,
    BQ018: 149,
    BQ019: 699,
    BQ020: 899,
    BQ021: 449,
    BQ022: 699,
  };
  for (const [id, price] of Object.entries(expected)) {
    const product = INITIAL_PRODUCTS.find((p) => p.id === id);
    assert.ok(product, `Missing product ${id}`);
    assert.equal(product.price, price, `Price mismatch for ${id}`);
    assert.ok(product.image.startsWith('/assets/aistudio/'), `Expected verified uploaded photo for ${id}`);
  }
});

test('all 10 curated collections map cleanly to existing products without duplication', () => {
  assert.equal(SHOP_COLLECTIONS.length, 10);
  const bq017 = INITIAL_PRODUCTS.find((p) => p.id === 'BQ017')!;
  const bq017Collections = getCollectionsForProduct(bq017).map((c) => c.name);
  assert.ok(bq017Collections.includes('Chocolate Bouquets'));
  assert.ok(bq017Collections.includes('Personalized Gifts'));
  assert.ok(bq017Collections.includes('Photo Bouquets'));

  const hotWheels = filterAndSortProducts(INITIAL_PRODUCTS, { collection: 'hot-wheels-gifts' });
  assert.deepEqual(
    hotWheels.map((p) => p.id),
    ['BQ005']
  );

  const teddy = filterAndSortProducts(INITIAL_PRODUCTS, { collection: 'Teddy Bouquets' });
  assert.deepEqual(
    teddy.map((p) => p.id),
    ['BQ020']
  );

  const letters = filterAndSortProducts(INITIAL_PRODUCTS, { collection: 'Gift Letters' });
  assert.deepEqual(
    letters.map((p) => p.id),
    ['BQ018']
  );
});

test('formatINR formats Indian rupee amounts cleanly', () => {
  assert.equal(formatINR(799), '₹799');
  assert.equal(formatINR(1499), '₹1,499');
  assert.equal(formatINR(125000), '₹1,25,000');
});

test('calculateCartTotals applies shipping fee below threshold and waives above threshold', () => {
  const settings = { shippingFee: 79, freeShippingThreshold: 999 };
  const smallCart = calculateCartTotals(
    [{ productId: 'BQ002', name: 'Royal Chocolate Bouquet', price: 499, image: '', quantity: 1 }],
    settings
  );
  assert.equal(smallCart.subtotal, 499);
  assert.equal(smallCart.shippingFee, 79);
  assert.equal(smallCart.totalAmount, 578);
  assert.equal(smallCart.amountToFreeShipping, 500);

  const freeCart = calculateCartTotals(
    [{ productId: 'BQ001', name: 'Birthday Chocolate Box Hamper', price: 799, image: '', quantity: 2 }],
    settings
  );
  assert.equal(freeCart.subtotal, 1598);
  assert.equal(freeCart.shippingFee, 0);
  assert.equal(freeCart.totalAmount, 1598);
  assert.equal(freeCart.amountToFreeShipping, 0);
});

test('different personalized versions of the same product generate distinct cart line IDs', () => {
  const plain = buildCartLineItemId('BQ002');
  const noteA = buildCartLineItemId('BQ002', { recipientName: 'Aarav', giftMessage: 'Happy Birthday!' });
  const noteB = buildCartLineItemId('BQ002', { recipientName: 'Riya', giftMessage: 'Happy Anniversary!' });
  const noteASame = buildCartLineItemId('BQ002', { recipientName: 'Aarav', giftMessage: 'Happy Birthday!' });

  assert.notEqual(plain, noteA);
  assert.notEqual(noteA, noteB);
  assert.equal(noteA, noteASame);
});

test('normalizeCartItems clamps quantities and discards invalid entries safely', () => {
  const normalized = normalizeCartItems([
    { productId: 'BQ002', name: 'Royal Chocolate Bouquet', price: 499, image: '/a.png', quantity: 99 },
    { productId: 'BAD', name: 'Invalid Zero Qty', price: 199, quantity: 0 },
    { productId: 'BAD2', name: 'Negative Price', price: -50, quantity: 2 },
  ]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].quantity, 20);
  assert.ok(normalized[0].lineItemId);
});

test('calculateCustomBouquetEstimate sums base style and unique add-ons accurately', () => {
  const estimate = calculateCustomBouquetEstimate('combo-keepsake', ['polaroids-5', 'vintage-letter', 'polaroids-5']);
  assert.equal(estimate, 549 + 149 + 149);
});

test('filterAndSortProducts filters by category, price range, availability, search, and sorts cleanly', () => {
  const chocolates = filterAndSortProducts(INITIAL_PRODUCTS, {
    category: 'Chocolate Bouquets',
    sortBy: 'price-asc',
  });
  assert.ok(chocolates.length >= 5);
  assert.equal(chocolates[0].id, 'BQ003'); // ₹199

  const highToLow = filterAndSortProducts(INITIAL_PRODUCTS, {
    minPrice: 800,
    maxPrice: 1500,
    sortBy: 'price-desc',
  });
  assert.equal(highToLow[0].price, 1499);
  assert.ok(highToLow.every((p) => p.price >= 800 && p.price <= 1500));

  const searchResult = filterAndSortProducts(INITIAL_PRODUCTS, { search: 'Hot Wheels' });
  assert.equal(searchResult.length, 1);
  assert.equal(searchResult[0].id, 'BQ005');

  const withSoldOut = [
    ...INITIAL_PRODUCTS.slice(0, 1),
    { ...INITIAL_PRODUCTS[1], inStock: false },
  ];
  const availableOnly = filterAndSortProducts(withSoldOut, { inStockOnly: true });
  assert.equal(availableOnly.length, 1);
});

test('validateCheckoutForm rejects invalid Indian pincode and short phone numbers', () => {
  const bad = validateCheckoutForm({
    customerName: 'A',
    customerEmail: 'bad-email',
    customerPhone: '12345',
    shippingAddress: '123',
    city: '',
    state: '',
    pincode: '40001',
  });
  assert.ok(bad.customerName);
  assert.ok(bad.customerEmail);
  assert.ok(bad.customerPhone);
  assert.ok(bad.shippingAddress);
  assert.ok(bad.pincode);

  const valid = validateCheckoutForm({
    customerName: 'Ananya Sharma',
    customerEmail: 'ananya@example.com',
    customerPhone: '9876543210',
    shippingAddress: '14 Rose Villa, Park Street',
    city: 'Kolkata',
    state: 'West Bengal',
    pincode: '700016',
  });
  assert.equal(Object.keys(valid).length, 0);
});

test('generateOrderCode produces valid alphanumeric tracking IDs', () => {
  const code = generateOrderCode('TBS', new Date('2026-11-30T00:00:00Z'));
  assert.match(code, /^TBS-261130-[A-Z0-9]{4}$/);
});
